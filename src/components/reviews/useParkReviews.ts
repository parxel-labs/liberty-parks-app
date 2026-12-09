import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/supabase-client';
import { useAuth } from '@/contexts/useAuth';
import { ParkReview, REVIEW_COLUMNS, removeReviewPhoto } from './reviewData';

async function fetchReviews(): Promise<ParkReview[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('park_reviews')
    .select(REVIEW_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(1000);
  return error || !data ? null : (data as unknown as ParkReview[]);
}

export interface RatingSummary {
  average: number;
  count: number;
}

/**
 * Loads the reviews this visitor can see: approved reviews for everyone,
 * plus their own pending ones, plus every pending one for admins.
 */
export function useParkReviews() {
  const { user, isAdmin } = useAuth();
  const [reviews, setReviews] = useState<ParkReview[]>([]);
  const [loaded, setLoaded] = useState(!supabase);

  const reload = useCallback(async () => {
    const data = await fetchReviews();
    if (data) setReviews(data);
    setLoaded(true);
  }, []);

  // Reload when someone signs in or out, so their own and pending reviews show.
  useEffect(() => {
    let cancelled = false;
    fetchReviews().then((data) => {
      if (cancelled) return;
      if (data) setReviews(data);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, isAdmin]);

  const summaries = useMemo(() => {
    const totals: Record<string, { sum: number; count: number }> = {};
    for (const r of reviews) {
      if (r.status !== 'approved') continue;
      const t = (totals[r.park_id] ??= { sum: 0, count: 0 });
      t.sum += r.rating;
      t.count += 1;
    }
    const out: Record<string, RatingSummary> = {};
    for (const [id, t] of Object.entries(totals)) out[id] = { average: t.sum / t.count, count: t.count };
    return out;
  }, [reviews]);

  const pending = useMemo(() => reviews.filter((r) => r.status === 'pending'), [reviews]);

  const approve = useCallback(
    async (id: string) => {
      if (!supabase) return false;
      const { error } = await supabase
        .from('park_reviews')
        .update({ status: 'approved', approved_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return false;
      await reload();
      return true;
    },
    [reload],
  );

  /** Deletes a review and its photo (authors their own, admins any). */
  const remove = useCallback(
    async (review: ParkReview) => {
      if (!supabase) return false;
      const { error } = await supabase.from('park_reviews').delete().eq('id', review.id);
      if (error) return false;
      await removeReviewPhoto(review.photo_path);
      await reload();
      return true;
    },
    [reload],
  );

  return { reviews, loaded, summaries, pending, reload, approve, remove, userId: user?.id ?? null, isAdmin };
}

export type ParkReviewsApi = ReturnType<typeof useParkReviews>;
