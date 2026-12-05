import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ChevronDown, Eye, FileText, History, Loader2, Pencil, Undo2, Upload, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSiteContent } from '@/contexts/useSiteContent';
import type { SiteContentHistoryEntry } from '@/contexts/site-content-context';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/** Pages admins can jump to while editing (links edit their text instead). */
const PAGES = [
  { path: '/', label: 'Home' },
  { path: '/parks', label: 'Our Parks' },
  { path: '/map', label: 'Map' },
  { path: '/calendar', label: 'Calendar' },
  { path: '/voting', label: 'Voting' },
  { path: '/announcements', label: 'Announcements' },
  { path: '/report', label: 'Share a Concern' },
  { path: '/about', label: 'About' },
  { path: '/privacy-policy', label: 'Privacy Policy' },
  { path: '/terms-of-service', label: 'Terms of Service' },
  { path: '/signin', label: 'Sign In' },
  { path: '/signup', label: 'Sign Up' },
];

/** "home.hero.title" → "Home › Hero › Title" */
function describeKey(key: string) {
  return key
    .split('.')
    .map((part) => part.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase()))
    .join(' › ');
}

function describeValue(key: string, value: string | null) {
  if (value === null) return 'Original';
  if (key.startsWith('layout.')) return 'Section layout';
  if (/^https?:\/\//.test(value)) return 'New photo';
  return value.length > 80 ? `${value.slice(0, 80)}…` : value;
}

/** The editing controls admins see at the bottom of every page. */
export function EditorBar() {
  const { isEditor, mode, setMode, draftCount, discardAll, publish, loadHistory, undoChange } = useSiteContent();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const currentPage = PAGES.find((p) => p.path === pathname)?.label ?? 'Page';
  const [publishing, setPublishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<SiteContentHistoryEntry[] | null>(null);

  if (!isEditor) return null;

  const startEditing = () => {
    setMode('edit');
    toast({
      title: 'Editing the site',
      description: 'Click outlined text or photos to change them. Visitors only see changes after you publish.',
    });
  };

  const handlePublish = async () => {
    setPublishing(true);
    const count = await publish();
    setPublishing(false);
    if (count === null) {
      toast({ title: 'Publish failed', description: 'Nothing was changed. Try again.', variant: 'destructive' });
    } else {
      toast({ title: 'Published', description: `${count} change${count === 1 ? '' : 's'} are now live.` });
    }
  };

  const handleDiscard = async () => {
    const ok = await discardAll();
    toast(ok ? { title: 'Unpublished changes discarded' } : { title: 'Could not discard changes', variant: 'destructive' });
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    setHistory(null);
    setHistory(await loadHistory());
  };

  const handleUndo = async (entry: SiteContentHistoryEntry) => {
    const ok = await undoChange(entry);
    toast(
      ok
        ? { title: 'Added to unpublished changes', description: 'Publish to make the undo live.' }
        : { title: 'Could not undo', variant: 'destructive' },
    );
  };

  const changesLabel = `${draftCount} unpublished change${draftCount === 1 ? '' : 's'}`;

  return (
    <>
      <div className="fixed bottom-4 left-1/2 z-60 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border bg-card/95 p-1.5 text-sm shadow-lg backdrop-blur">
        {mode === 'off' ? (
          <>
            <Button size="sm" className="rounded-full" onClick={startEditing}>
              <Pencil className="h-4 w-4" />
              Edit site
            </Button>
            {draftCount > 0 && <span className="px-2 text-xs text-amber-600">{changesLabel}</span>}
          </>
        ) : (
          <>
            <div className="flex rounded-full bg-muted p-0.5">
              {(['edit', 'preview'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
                    mode === m ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
                  )}
                >
                  {m === 'edit' ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {m === 'edit' ? 'Edit' : 'Preview'}
                </button>
              ))}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="rounded-full" aria-label="Go to page">
                  <FileText className="h-4 w-4" />
                  <span className="hidden max-w-28 truncate lg:inline">{currentPage}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="center" className="z-70">
                {PAGES.map((page) => (
                  <DropdownMenuItem key={page.path} onSelect={() => navigate(page.path)}>
                    {page.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <span className={cn('hidden whitespace-nowrap px-2 text-xs xl:inline', draftCount ? 'text-amber-600' : 'text-muted-foreground')}>
              {draftCount ? changesLabel : 'No changes yet'}
            </span>
            <Button size="sm" variant="ghost" className="rounded-full" onClick={openHistory} aria-label="History">
              <History className="h-4 w-4" />
              <span className="hidden md:inline">History</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="rounded-full"
              disabled={!draftCount}
              onClick={() => setConfirmDiscard(true)}
            >
              Discard
            </Button>
            <Button size="sm" className="rounded-full" disabled={!draftCount || publishing} onClick={handlePublish}>
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Publish{draftCount ? ` (${draftCount})` : ''}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="rounded-full px-2"
              onClick={() => setMode('off')}
              aria-label="Stop editing and view the live site"
              title="View the live site"
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        )}
      </div>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard {changesLabel}?</AlertDialogTitle>
            <AlertDialogDescription>
              The site goes back to what visitors see now. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={handleDiscard}>Discard</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Published changes</DialogTitle>
            <DialogDescription>
              The last 100 changes. Undo adds the previous version to your unpublished changes.
            </DialogDescription>
          </DialogHeader>
          {history === null ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing has been published yet.</p>
          ) : (
            <ul className="divide-y">
              {history.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium">{describeKey(entry.key)}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="line-through">{describeValue(entry.key, entry.previous_value)}</span>
                      {' → '}
                      <span className="text-foreground">{describeValue(entry.key, entry.value)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(entry.published_at), { addSuffix: true })}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleUndo(entry)}>
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
