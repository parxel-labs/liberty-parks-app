import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Layout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Info, Loader2, CalendarOff, Plus, Pencil, Trash2, RotateCcw } from "lucide-react";
import { format, parseISO } from "date-fns";
import { CALENDAR_ENABLED } from "@/config/features";
import { supabase } from "@/supabase-client";
import { useAuth } from "@/contexts/useAuth";
import { useToast } from "@/hooks/use-toast";
import { EditableText } from '@/components/editor/EditableText';

const EDGE_FUNCTION_URL =
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-emails`;

interface StoredAnnouncement {
  id: number;
  gmail_id: string;
  title: string;
  date: string;
  body: string | null;
  hidden: boolean;
}

interface VisibleAnnouncement {
  gmailId: string;
  title: string;
  date: string;
  body: string;
}

interface EditorState {
  mode: "create" | "edit";
  gmailId: string;
  title: string;
  date: string;
  body: string;
}

function normalizeHiddenIds(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    if (typeof item === "string") return [item];
    if (item && typeof item === "object" && "hidden_announcement_ids" in item) {
      const value = (item as { hidden_announcement_ids?: unknown }).hidden_announcement_ids;
      return typeof value === "string" ? [value] : [];
    }
    return [];
  });
}

function mergeAnnouncements(
  emails: { id: string; title: string; date: string; body: string }[],
  stored: StoredAnnouncement[],
  hiddenIds: string[],
): VisibleAnnouncement[] {
  const hidden = new Set(hiddenIds);
  const byGmail = new Map(stored.map((row) => [row.gmail_id, row]));
  const seen = new Set<string>();
  const result: VisibleAnnouncement[] = [];

  for (const email of emails) {
    seen.add(email.id);
    const row = byGmail.get(email.id);
    if (hidden.has(email.id) || row?.hidden) continue;
    result.push({
      gmailId: email.id,
      title: row?.title || email.title,
      date: (row?.date || email.date).slice(0, 10),
      body: row?.body ?? email.body,
    });
  }

  for (const row of stored) {
    if (row.hidden || seen.has(row.gmail_id)) continue;
    result.push({
      gmailId: row.gmail_id,
      title: row.title,
      date: row.date.slice(0, 10),
      body: row.body ?? "",
    });
  }

  result.sort((a, b) => b.date.localeCompare(a.date));
  return result;
}

function formatAnnouncementDate(value: string) {
  try {
    return format(parseISO(value), "MMMM d, yyyy");
  } catch {
    return value;
  }
}

export default function Announcements() {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [announcements, setAnnouncements] = useState<VisibleAnnouncement[]>([]);
  const [hiddenRows, setHiddenRows] = useState<StoredAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>({
    mode: "create",
    gmailId: "",
    title: "",
    date: "",
    body: "",
  });
  const [saving, setSaving] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError(null);

    let emails: { id: string; title: string; date: string; body: string }[] = [];
    let emailError: string | null = null;

    try {
      const res = await fetch(EDGE_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error ?? `HTTP ${res.status}`);
      }

      const payload = await res.json();
      if (!Array.isArray(payload)) {
        throw new Error(payload?.error ?? "Failed to load announcements.");
      }
      emails = payload;
    } catch (err: unknown) {
      emailError = err instanceof Error ? err.message : "Failed to load announcements.";
    }

    let stored: StoredAnnouncement[] = [];
    let hiddenIds: string[] = [];

    if (supabase) {
      const [storedResult, hiddenResult] = await Promise.all([
        supabase.from("announcements").select("id, gmail_id, title, date, body, hidden"),
        supabase.rpc("hidden_announcement_ids"),
      ]);

      if (!storedResult.error && storedResult.data) {
        stored = storedResult.data as StoredAnnouncement[];
      }
      if (!hiddenResult.error) {
        hiddenIds = normalizeHiddenIds(hiddenResult.data);
      }
    }

    const visible = mergeAnnouncements(emails, stored, hiddenIds);
    setAnnouncements(visible);
    setHiddenRows(stored.filter((row) => row.hidden));
    setError(emailError);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const openCreate = () => {
    setEditor({
      mode: "create",
      gmailId: "",
      title: "",
      date: new Date().toISOString().slice(0, 10),
      body: "",
    });
    setEditorOpen(true);
  };

  const openEdit = (item: VisibleAnnouncement) => {
    setEditor({
      mode: "edit",
      gmailId: item.gmailId,
      title: item.title,
      date: item.date.slice(0, 10),
      body: item.body,
    });
    setEditorOpen(true);
  };

  const saveAnnouncement = async () => {
    if (!supabase) return;
    if (!editor.title.trim() || !editor.date) {
      toast({
        title: "Missing information",
        description: "Title and date are required.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    const gmailId = editor.gmailId || `manual-${crypto.randomUUID()}`;
    const { data, error: saveError } = await supabase
      .from("announcements")
      .upsert(
        {
          gmail_id: gmailId,
          title: editor.title.trim(),
          date: editor.date,
          body: editor.body,
          hidden: false,
        },
        { onConflict: "gmail_id" },
      )
      .select("id")
      .maybeSingle();
    setSaving(false);

    if (saveError || !data) {
      toast({
        title: "Could not save announcement",
        description: saveError?.message ?? "Only staff can edit announcements.",
        variant: "destructive",
      });
      return;
    }

    setEditorOpen(false);
    toast({ title: "Saved", description: "Residents will see this announcement." });
    loadAnnouncements();
  };

  const hideAnnouncement = async (item: VisibleAnnouncement) => {
    if (!supabase) return;
    const { data, error: hideError } = await supabase
      .from("announcements")
      .upsert(
        {
          gmail_id: item.gmailId,
          title: item.title,
          date: item.date,
          body: item.body,
          hidden: true,
        },
        { onConflict: "gmail_id" },
      )
      .select("id")
      .maybeSingle();

    if (hideError || !data) {
      toast({
        title: "Could not remove announcement",
        description: hideError?.message ?? "Only staff can remove announcements.",
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Removed", description: "Residents will no longer see this announcement." });
    loadAnnouncements();
  };

  const restoreAnnouncement = async (row: StoredAnnouncement) => {
    if (!supabase) return;
    const { data, error: restoreError } = await supabase
      .from("announcements")
      .update({ hidden: false })
      .eq("gmail_id", row.gmail_id)
      .select("id")
      .maybeSingle();

    if (restoreError || !data) {
      toast({
        title: "Could not restore announcement",
        description: restoreError?.message ?? "Only staff can restore announcements.",
        variant: "destructive",
      });
      return;
    }

    toast({ title: "Restored", description: "The announcement is visible again." });
    loadAnnouncements();
  };

  return (
    <Layout>
      <div className="container py-8 max-w-4xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <EditableText id="announcements.title" as="h1" fallback="Announcements & News" className="block text-3xl font-bold text-foreground md:text-4xl mb-2" />
            <EditableText id="announcements.intro" as="p" multiline fallback="Stay updated with the latest news and announcements for Liberty Township Parks." className="text-muted-foreground" />
          </div>
          {isAdmin && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add announcement
            </Button>
          )}
        </div>

        {!CALENDAR_ENABLED && (
          <Alert className="mb-8 border-primary/30 bg-primary/5">
          <CalendarOff className="h-4 w-4" />
          <AlertTitle>Event calendar temporarily retired</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              The in-app event calendar has been temporarily retired while we improve how events
              are listed, reviewed, and kept up to date across Liberty Township parks.
            </p>
            <p>
              Past event information is being preserved, and we will post here when the calendar
              returns.               In the meantime, use this page for official announcements, or visit{" "}
              <Link to="/parks" className="font-medium text-primary underline-offset-4 hover:underline">
                Our Parks
              </Link>{" "}
              and the{" "}
              <Link to="/map" className="font-medium text-primary underline-offset-4 hover:underline">
                Interactive Map
              </Link>{" "}
              to plan your visit.
            </p>
          </AlertDescription>
        </Alert>
        )}

        {loading && (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin mr-2" />
            <span>Loading announcements…</span>
          </div>
        )}

        {!loading && error && (
          <Alert className="mb-6">
            <Info className="h-4 w-4" />
            <AlertTitle>Email announcements could not be loaded</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!loading && announcements.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Info className="h-12 w-12 mx-auto mb-4 opacity-20" />
            <p><EditableText id="announcements.none" fallback="No announcements at this time." /></p>
          </div>
        )}

        {!loading && announcements.length > 0 && (
          <div className="grid gap-6">
            {announcements.map((item) => (
              <Card key={item.gmailId} className="overflow-hidden transition-all hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg font-semibold">{item.title}</CardTitle>
                      <div className="text-sm text-muted-foreground mt-1">
                        {formatAnnouncementDate(item.date)}
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-2">
                        <Button variant="secondary" size="sm" className="h-8 w-8 p-0" aria-label="Edit announcement" onClick={() => openEdit(item)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="sm" className="h-8 w-8 p-0" aria-label="Remove announcement">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remove this announcement?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Residents will no longer see "{item.title}". You can restore it later.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => hideAnnouncement(item)} className="bg-red-600 hover:bg-red-700">
                                Remove
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-foreground/90 leading-relaxed whitespace-pre-wrap">
                    {item.body}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {isAdmin && hiddenRows.length > 0 && (
          <div className="mt-10">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Removed announcements</h2>
            <div className="grid gap-3">
              {hiddenRows.map((row) => (
                <div key={row.gmail_id} className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">{row.title}</p>
                    <p className="text-sm text-muted-foreground">{formatAnnouncementDate(row.date)}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => restoreAnnouncement(row)}>
                    <RotateCcw className="h-4 w-4" />
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editor.mode === "create" ? "Add announcement" : "Edit announcement"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="announcement-title">Title</Label>
              <Input
                id="announcement-title"
                value={editor.title}
                onChange={(event) => setEditor((current) => ({ ...current, title: event.target.value }))}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="announcement-date">Date</Label>
              <Input
                id="announcement-date"
                type="date"
                value={editor.date}
                onChange={(event) => setEditor((current) => ({ ...current, date: event.target.value }))}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="announcement-body">Body</Label>
              <Textarea
                id="announcement-body"
                rows={6}
                value={editor.body}
                onChange={(event) => setEditor((current) => ({ ...current, body: event.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button onClick={saveAnnouncement} disabled={saving}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
