import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ImageOff, Loader2, Pencil, Trash2 } from 'lucide-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/supabase-client';
import { reportCategories } from '@/data/parkData';
import { cn } from '@/lib/utils';

type ReportStatus = 'pending' | 'dismissed' | 'in_progress' | 'resolved';

interface StaffReport {
  id: string;
  created_at: string;
  brief_description: string;
  detailed_description: string;
  type_of_issue: string;
  park_id: string;
  email: string | null;
  image_url: string | null;
  status: ReportStatus;
}

const STATUS_OPTIONS: { value: ReportStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const statusColors: Record<ReportStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  dismissed: 'bg-red-100 text-red-800 border-red-300',
  in_progress: 'bg-purple-100 text-purple-800 border-purple-300',
  resolved: 'bg-green-100 text-green-800 border-green-300',
};

function reportImagePath(url: string): string | null {
  const marker = '/report-images/';
  const index = url.indexOf(marker);
  if (index === -1) return null;
  return decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
}

export default function AdminReports() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [reports, setReports] = useState<StaffReport[]>([]);
  const [parks, setParks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<StaffReport | null>(null);
  const [editForm, setEditForm] = useState({ brief: '', detailed: '' });
  const [pendingDelete, setPendingDelete] = useState<StaffReport | null>(null);

  const loadReports = async () => {
    if (!supabase) return;
    setLoading(true);

    const [reportResult, parkResult] = await Promise.all([
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      supabase.from('parks').select('id, park_name'),
    ]);

    if (reportResult.error) {
      toast({
        title: 'Could not load reports',
        description: reportResult.error.message,
        variant: 'destructive',
      });
    } else {
      setReports((reportResult.data ?? []) as StaffReport[]);
    }

    if (!parkResult.error && parkResult.data) {
      const map: Record<string, string> = {};
      parkResult.data.forEach((park) => {
        map[park.id] = park.park_name;
      });
      setParks(map);
    }

    setLoading(false);
  };

  useEffect(() => {
    if (authLoading || !isAdmin) {
      if (!authLoading) setLoading(false);
      return;
    }
    loadReports();
    // loadReports is recreated each render; auth gate is the intended trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAdmin]);

  const updateStatus = async (report: StaffReport, status: ReportStatus) => {
    if (!supabase || status === report.status) return;
    setSavingId(report.id);
    const { data, error } = await supabase
      .from('reports')
      .update({ status })
      .eq('id', report.id)
      .select('id')
      .maybeSingle();
    setSavingId(null);

    if (error || !data) {
      toast({
        title: 'Could not update status',
        description: error?.message ?? 'Only staff can change report status.',
        variant: 'destructive',
      });
      return;
    }

    setReports((current) =>
      current.map((item) => (item.id === report.id ? { ...item, status } : item))
    );
  };

  const saveEdits = async () => {
    if (!supabase || !editing) return;
    if (!editForm.brief.trim() || !editForm.detailed.trim()) {
      toast({
        title: 'Missing information',
        description: 'Both descriptions are required.',
        variant: 'destructive',
      });
      return;
    }

    setSavingId(editing.id);
    const { data, error } = await supabase
      .from('reports')
      .update({
        brief_description: editForm.brief.trim(),
        detailed_description: editForm.detailed.trim(),
      })
      .eq('id', editing.id)
      .select('id')
      .maybeSingle();
    setSavingId(null);

    if (error || !data) {
      toast({
        title: 'Could not save report',
        description: error?.message ?? 'Only staff can edit reports.',
        variant: 'destructive',
      });
      return;
    }

    setReports((current) =>
      current.map((item) =>
        item.id === editing.id
          ? {
              ...item,
              brief_description: editForm.brief.trim(),
              detailed_description: editForm.detailed.trim(),
            }
          : item
      )
    );
    setEditing(null);
    toast({ title: 'Saved', description: 'Residents will see the updated report.' });
  };

  const removePhoto = async (report: StaffReport) => {
    if (!supabase || !report.image_url) return;
    const path = reportImagePath(report.image_url);
    setSavingId(report.id);

    if (path) {
      const { error: storageError } = await supabase.storage.from('report-images').remove([path]);
      if (storageError) {
        setSavingId(null);
        toast({
          title: 'Could not remove photo',
          description: storageError.message,
          variant: 'destructive',
        });
        return;
      }
    }

    const { data, error } = await supabase
      .from('reports')
      .update({ image_url: null })
      .eq('id', report.id)
      .select('id')
      .maybeSingle();
    setSavingId(null);

    if (error || !data) {
      toast({
        title: 'Could not remove photo',
        description: error?.message ?? 'Only staff can remove photos.',
        variant: 'destructive',
      });
      return;
    }

    setReports((current) =>
      current.map((item) => (item.id === report.id ? { ...item, image_url: null } : item))
    );
    toast({ title: 'Photo removed', description: 'The photo is no longer shown to residents.' });
  };

  const deleteReport = async () => {
    if (!supabase || !pendingDelete) return;
    const report = pendingDelete;
    setSavingId(report.id);

    if (report.image_url) {
      const path = reportImagePath(report.image_url);
      if (path) {
        const { error: storageError } = await supabase.storage.from('report-images').remove([path]);
        if (storageError) {
          setSavingId(null);
          toast({
            title: 'Could not delete report',
            description: storageError.message,
            variant: 'destructive',
          });
          return;
        }
      }
    }

    const { data, error } = await supabase
      .from('reports')
      .delete()
      .eq('id', report.id)
      .select('id')
      .maybeSingle();
    setSavingId(null);
    setPendingDelete(null);

    if (error || !data) {
      toast({
        title: 'Could not delete report',
        description: error?.message ?? 'Only staff can delete reports.',
        variant: 'destructive',
      });
      return;
    }

    setReports((current) => current.filter((item) => item.id !== report.id));
    toast({ title: 'Report deleted', description: 'Residents will no longer see it.' });
  };

  const visibleReports =
    statusFilter === 'all' ? reports : reports.filter((report) => report.status === statusFilter);

  if (authLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <Loader2 className="mr-2 h-6 w-6 animate-spin" />
          Loading…
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="container max-w-lg py-16 text-center">
          <h1 className="mb-3 text-3xl font-bold text-foreground">Staff only</h1>
          <p className="mb-6 text-muted-foreground">
            Sign in with a parks staff account to review reports and change their status.
          </p>
          {!user && <Button onClick={() => navigate('/signin')}>Sign in</Button>}
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container max-w-4xl py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="mb-2 text-3xl font-bold text-foreground md:text-4xl">Manage reports</h1>
            <p className="text-muted-foreground">
              Review every concern, update its status, edit the text residents see, or remove it.
            </p>
          </div>
          <div className="w-full sm:w-48">
            <Label htmlFor="status-filter" className="mb-2 block">
              Status
            </Label>
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as 'all' | ReportStatus)}>
              <SelectTrigger id="status-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="mr-2 h-6 w-6 animate-spin" />
            Loading reports…
          </div>
        )}

        {!loading && visibleReports.length === 0 && (
          <div className="rounded-lg border bg-muted/20 py-12 text-center text-muted-foreground">
            No reports in this view.
          </div>
        )}

        {!loading && visibleReports.length > 0 && (
          <div className="grid gap-4">
            {visibleReports.map((report) => {
              const category = reportCategories.find((item) => item.id === report.type_of_issue);
              const busy = savingId === report.id;
              return (
                <Card key={report.id}>
                  <CardContent className="space-y-4 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <Badge className={cn('text-xs', statusColors[report.status])}>
                            {STATUS_OPTIONS.find((option) => option.value === report.status)?.label}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {category?.name ?? report.type_of_issue}
                          </span>
                        </div>
                        <h2 className="font-semibold text-foreground">{report.brief_description}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {parks[report.park_id] ?? 'Unknown park'} · {format(new Date(report.created_at), 'MMM d, yyyy')}
                        </p>
                      </div>
                      <Select
                        value={report.status}
                        onValueChange={(value) => updateStatus(report, value as ReportStatus)}
                        disabled={busy}
                      >
                        <SelectTrigger className="w-full sm:w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <p className="whitespace-pre-wrap text-sm text-foreground/90">{report.detailed_description}</p>
                    {report.email && (
                      <p className="text-sm text-muted-foreground">Contact: {report.email}</p>
                    )}
                    {report.image_url && (
                      <img
                        src={report.image_url}
                        alt="Report attachment"
                        className="h-40 w-full rounded-md border object-cover"
                      />
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setEditing(report);
                          setEditForm({
                            brief: report.brief_description,
                            detailed: report.detailed_description,
                          });
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      {report.image_url && (
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => removePhoto(report)}>
                          <ImageOff className="h-4 w-4" />
                          Remove photo
                        </Button>
                      )}
                      <Button variant="destructive" size="sm" disabled={busy} onClick={() => setPendingDelete(report)}>
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit report</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="brief">Brief description</Label>
              <Input
                id="brief"
                value={editForm.brief}
                onChange={(event) => setEditForm((current) => ({ ...current, brief: event.target.value }))}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="detailed">Detailed description</Label>
              <Textarea
                id="detailed"
                rows={5}
                value={editForm.detailed}
                onChange={(event) => setEditForm((current) => ({ ...current, detailed: event.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdits} disabled={savingId === editing?.id}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this report?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `"${pendingDelete.brief_description}" will be removed, including its photo.`
                : 'This report will be removed.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteReport} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
