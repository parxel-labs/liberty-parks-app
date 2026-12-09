import { useState } from 'react';
import { Check, MessageSquareText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Stars } from './StarRating';
import { ParkReview, reviewerName, reviewPhotoUrl } from './reviewData';
import type { ParkReviewsApi } from './useParkReviews';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** For admins: a banner with the number of reviews waiting, and a list to approve or remove them. */
export function PendingReviews({ api, parkName }: { api: ParkReviewsApi; parkName: (id: string) => string }) {
  const { toast } = useToast();
  const { pending, approve, remove, isAdmin } = api;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  if (!isAdmin || pending.length === 0) return null;

  const act = async (review: ParkReview, action: 'approve' | 'remove') => {
    setBusy(review.id);
    const ok = action === 'approve' ? await approve(review.id) : await remove(review);
    setBusy(null);
    if (!ok) toast({ title: 'Something went wrong', description: 'Please try again.', variant: 'destructive' });
    else if (pending.length === 1) setOpen(false);
  };

  return (
    <>
      <div className="mb-8 flex flex-col items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <MessageSquareText className="h-5 w-5 text-amber-700" />
          <p className="text-sm">
            <span className="font-semibold">
              {pending.length} review{pending.length === 1 ? '' : 's'}
            </span>{' '}
            waiting for approval
          </p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          Review now
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Reviews waiting for approval</DialogTitle>
            <DialogDescription>Approved reviews appear on the park's page. Removed reviews and their photos are deleted.</DialogDescription>
          </DialogHeader>
          <ul className="divide-y">
            {pending.map((r) => (
              <li key={r.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold">{parkName(r.park_id)}</span>
                  <Stars rating={r.rating} />
                  <span className="text-muted-foreground">
                    {r.profiles?.full_name || 'Unknown'} · shown as {reviewerName(r)} · {dateFormat.format(new Date(r.created_at))}
                  </span>
                </div>
                {r.body && <p className="whitespace-pre-line text-sm text-muted-foreground">{r.body}</p>}
                {r.photo_path && (
                  <a href={reviewPhotoUrl(r.photo_path)} target="_blank" rel="noopener noreferrer" className="inline-block">
                    <img src={reviewPhotoUrl(r.photo_path)} alt="Review photo" className="h-40 w-56 rounded-lg object-cover" />
                  </a>
                )}
                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={() => act(r, 'approve')} disabled={busy === r.id}>
                    <Check className="mr-1.5 h-4 w-4" />
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => act(r, 'remove')} disabled={busy === r.id}>
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
