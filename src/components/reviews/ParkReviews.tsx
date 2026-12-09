import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Camera, Clock, Loader2, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/supabase-client';
import { EditableText } from '@/components/editor/EditableText';
import { Stars, StarInput } from './StarRating';
import { ParkReview, REVIEW_MAX_LENGTH, removeReviewPhoto, reviewerName, reviewPhotoUrl, uploadReviewPhoto } from './reviewData';
import type { ParkReviewsApi } from './useParkReviews';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function ReviewItem({ review, onDelete, canDelete }: { review: ParkReview; onDelete?: () => void; canDelete: boolean }) {
  return (
    <li className="space-y-2 border-b pb-5 last:border-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium text-foreground">{reviewerName(review)}</span>
        <Stars rating={review.rating} className="text-sm" />
        <span className="text-xs text-muted-foreground">{dateFormat.format(new Date(review.created_at))}</span>
        {review.status === 'pending' && (
          <Badge variant="secondary" className="gap-1 bg-amber-500/10 text-amber-700">
            <Clock className="h-3 w-3" />
            Waiting for approval
          </Badge>
        )}
        {canDelete && (
          <Button variant="ghost" size="sm" className="ml-auto h-7 px-2 text-muted-foreground" onClick={onDelete}>
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            Delete
          </Button>
        )}
      </div>
      {review.body && <p className="whitespace-pre-line text-muted-foreground">{review.body}</p>}
      {review.photo_path && (
        <a href={reviewPhotoUrl(review.photo_path)} target="_blank" rel="noopener noreferrer" className="inline-block">
          <img
            src={reviewPhotoUrl(review.photo_path)}
            alt={`Photo from ${reviewerName(review)}'s review`}
            loading="lazy"
            className="h-32 w-44 rounded-lg object-cover transition-opacity hover:opacity-90"
          />
        </a>
      )}
    </li>
  );
}

function ReviewForm({ parkId, parkName, userId, onPosted }: { parkId: string; parkName: string; userId: string; onPosted: () => void }) {
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const choosePhoto = (file: File | undefined) => {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file ?? null);
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !rating) return;
    setSaving(true);

    let photoPath: string | null = null;
    if (photo) {
      const result = await uploadReviewPhoto(userId, photo);
      if ('error' in result) {
        setSaving(false);
        toast({ title: 'Photo not added', description: result.error, variant: 'destructive' });
        return;
      }
      photoPath = result.path;
    }

    const { error } = await supabase
      .from('park_reviews')
      .insert({ park_id: parkId, rating, body: body.trim(), photo_path: photoPath });
    setSaving(false);

    if (error) {
      await removeReviewPhoto(photoPath);
      toast({
        title: 'Review not posted',
        description: error.code === '54000' ? error.message : 'Please try again.',
        variant: 'destructive',
      });
      return;
    }
    choosePhoto(undefined);
    toast({ title: 'Thanks for your review!', description: "It'll appear once it's been approved." });
    onPosted();
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-muted/30 p-4 md:p-5">
      <p className="font-medium">Review {parkName}</p>
      <StarInput value={rating} onChange={setRating} disabled={saving} />
      <div className="space-y-1.5">
        <Label htmlFor={`review-${parkId}`} className="sr-only">
          Your review
        </Label>
        <Textarea
          id={`review-${parkId}`}
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, REVIEW_MAX_LENGTH))}
          placeholder="What did you like? Anything others should know? (optional)"
          rows={3}
          disabled={saving}
        />
        {body.length > REVIEW_MAX_LENGTH - 100 && (
          <p className="text-right text-xs text-muted-foreground">
            {body.length}/{REVIEW_MAX_LENGTH}
          </p>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          choosePhoto(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {preview ? (
        <div className="relative inline-block">
          <img src={preview} alt="Your photo" className="h-28 w-40 rounded-lg object-cover" />
          <button
            type="button"
            onClick={() => choosePhoto(undefined)}
            disabled={saving}
            className="absolute -right-2 -top-2 rounded-full bg-foreground p-1 text-background shadow"
            aria-label="Remove photo"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={saving}>
          <Camera className="mr-2 h-4 w-4" />
          Add a photo
        </Button>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Reviews are checked before they appear.</p>
        <Button type="submit" disabled={!rating || saving} className="shrink-0">
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Post review
        </Button>
      </div>
    </form>
  );
}

/** Ratings, reviews and the review form for one park. */
export function ParkReviews({
  parkId,
  parkName,
  api,
  scrollIntoView = false,
}: {
  parkId: string;
  parkName: string;
  api: ParkReviewsApi;
  /** Scroll to this section when it opens (from "Leave a Review"). */
  scrollIntoView?: boolean;
}) {
  const { toast } = useToast();
  const section = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollIntoView) return;
    // Wait for the dialog's opening animation before scrolling.
    const timer = window.setTimeout(() => section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    return () => window.clearTimeout(timer);
  }, [scrollIntoView, parkId]);
  const { pathname, search } = useLocation();
  const { reviews, summaries, userId, isAdmin, remove, reload } = api;
  const parkReviews = reviews.filter((r) => r.park_id === parkId && (r.status === 'approved' || r.user_id === userId));
  const mine = parkReviews.find((r) => r.user_id === userId);
  const summary = summaries[parkId];
  const signInLink = `/signin?next=${encodeURIComponent(`${pathname}${search || `?park=${parkId}`}`)}`;

  const handleDelete = async (review: ParkReview) => {
    const ok = await remove(review);
    toast(ok ? { title: 'Review deleted' } : { title: 'Could not delete', description: 'Please try again.', variant: 'destructive' });
  };

  return (
    <div ref={section} className="scroll-mt-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <EditableText id="parks.details.reviews" as="h3" fallback="Reviews" className="block text-xl font-semibold" />
        {summary && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="text-lg font-semibold text-foreground">{summary.average.toFixed(1)}</span>
            <Stars rating={summary.average} />
            <span>
              ({summary.count} review{summary.count === 1 ? '' : 's'})
            </span>
          </div>
        )}
      </div>

      <div className="space-y-6">
        {!userId ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">Been to {parkName}? Sign in to leave a review.</p>
            <Button asChild size="sm">
              <Link to={signInLink}>Sign in to review</Link>
            </Button>
          </div>
        ) : (
          !mine && <ReviewForm parkId={parkId} parkName={parkName} userId={userId} onPosted={reload} />
        )}

        {parkReviews.length > 0 ? (
          <ul className="space-y-5">
            {parkReviews.map((r) => (
              <ReviewItem key={r.id} review={r} canDelete={r.user_id === userId || isAdmin} onDelete={() => handleDelete(r)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No reviews yet. Be the first!</p>
        )}
      </div>
    </div>
  );
}
