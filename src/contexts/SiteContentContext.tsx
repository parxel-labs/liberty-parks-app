import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/supabase-client';
import { useAuth } from './useAuth';
import { EditorMode, SiteContentContext, SiteContentHistoryEntry } from './site-content-context';

const LOAD_TIMEOUT_MS = 3000;
const MODE_STORAGE_KEY = 'site-editor-mode';

function readStoredMode(): EditorMode {
  try {
    const stored = sessionStorage.getItem(MODE_STORAGE_KEY);
    return stored === 'edit' || stored === 'preview' ? stored : 'off';
  } catch {
    return 'off';
  }
}

/**
 * Loads the text, photos and section layout admins have changed, and holds
 * the editor's state. Anything not changed falls back to what is in the code.
 */
export function SiteContentProvider({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  const [published, setPublished] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string | null>>({});
  const [ready, setReady] = useState(!supabase);
  const [storedMode, setStoredMode] = useState<EditorMode>(readStoredMode);

  const isEditor = Boolean(supabase) && isAdmin;
  const mode: EditorMode = isEditor ? storedMode : 'off';

  const setMode = useCallback((next: EditorMode) => {
    setStoredMode(next);
    try {
      sessionStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private windows); the mode just won't persist.
    }
  }, []);

  const loadPublished = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('site_content').select('key, value');
    if (error) {
      console.error('Error loading site content:', error);
      return;
    }
    setPublished(Object.fromEntries((data ?? []).map((row) => [row.key, row.value])));
  }, []);

  const loadDrafts = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('site_content_drafts').select('key, value');
    if (error) {
      console.error('Error loading site drafts:', error);
      return;
    }
    setDrafts(Object.fromEntries((data ?? []).map((row) => [row.key, row.value])));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        setReady(true);
      }
    };
    // Don't hold the page for long if the database is slow; it falls back to
    // the text in the code and updates when the content arrives.
    const timer = setTimeout(finish, LOAD_TIMEOUT_MS);
    loadPublished().finally(() => {
      clearTimeout(timer);
      finish();
    });
    return () => clearTimeout(timer);
  }, [loadPublished]);

  useEffect(() => {
    if (isEditor) void loadDrafts();
  }, [isEditor, loadDrafts]);

  const showDrafts = isEditor && mode !== 'off';

  const get = useCallback(
    (key: string, fallback: string) => {
      if (showDrafts && key in drafts) {
        return drafts[key] ?? fallback;
      }
      return published[key] ?? fallback;
    },
    [showDrafts, drafts, published],
  );

  // Drafts only count for admins (they stay loaded briefly after signing out).
  const hasDraft = useCallback((key: string) => isEditor && key in drafts, [isEditor, drafts]);

  const discardDraft = useCallback(async (key: string) => {
    if (!supabase) return false;
    const { error } = await supabase.from('site_content_drafts').delete().eq('key', key);
    if (error) {
      console.error('Error discarding draft:', error);
      return false;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    return true;
  }, []);

  const saveDraft = useCallback(
    async (key: string, value: string | null) => {
      if (!supabase) return false;
      // A change back to what is already live isn't a change.
      const matchesLive = value === null ? !(key in published) : published[key] === value;
      if (matchesLive) {
        return key in drafts ? discardDraft(key) : true;
      }
      const { error } = await supabase
        .from('site_content_drafts')
        .upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) {
        console.error('Error saving draft:', error);
        return false;
      }
      setDrafts((prev) => ({ ...prev, [key]: value }));
      return true;
    },
    [published, drafts, discardDraft],
  );

  const discardAll = useCallback(async () => {
    if (!supabase) return false;
    const { error } = await supabase.from('site_content_drafts').delete().neq('key', '');
    if (error) {
      console.error('Error discarding drafts:', error);
      return false;
    }
    setDrafts({});
    return true;
  }, []);

  const publish = useCallback(async () => {
    if (!supabase) return null;
    const { data, error } = await supabase.rpc('publish_site_content');
    if (error) {
      console.error('Error publishing site content:', error);
      return null;
    }
    await Promise.all([loadPublished(), loadDrafts()]);
    return (data as number) ?? 0;
  }, [loadPublished, loadDrafts]);

  const loadHistory = useCallback(async () => {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('site_content_history')
      .select('id, key, value, previous_value, published_at')
      .order('published_at', { ascending: false })
      .limit(100);
    if (error) {
      console.error('Error loading site history:', error);
      return [];
    }
    return (data ?? []) as SiteContentHistoryEntry[];
  }, []);

  const undoChange = useCallback(
    (entry: SiteContentHistoryEntry) => saveDraft(entry.key, entry.previous_value),
    [saveDraft],
  );

  const value = useMemo(
    () => ({
      ready,
      isEditor,
      mode,
      setMode,
      get,
      hasDraft,
      saveDraft,
      discardDraft,
      draftCount: isEditor ? Object.keys(drafts).length : 0,
      discardAll,
      publish,
      loadHistory,
      undoChange,
    }),
    [ready, isEditor, mode, setMode, get, hasDraft, saveDraft, discardDraft, drafts, discardAll, publish, loadHistory, undoChange],
  );

  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>;
}
