import { createContext } from 'react';

/**
 * off      admins see the live site, like visitors do
 * edit     admins see unpublished changes, with editing controls
 * preview  admins see unpublished changes, without editing controls
 */
export type EditorMode = 'off' | 'edit' | 'preview';

export interface SiteContentHistoryEntry {
  id: number;
  key: string;
  value: string | null;
  previous_value: string | null;
  published_at: string;
}

export interface SiteContentContextType {
  /** True once the published content has loaded (or failed to). */
  ready: boolean;
  isEditor: boolean;
  mode: EditorMode;
  setMode: (mode: EditorMode) => void;
  /** The value to show for a key, or the fallback from the code. */
  get: (key: string, fallback: string) => string;
  /** Whether a key has a change that is not yet published. */
  hasDraft: (key: string) => boolean;
  /** Save an unpublished change. null goes back to the text in the code. */
  saveDraft: (key: string, value: string | null) => Promise<boolean>;
  /** Drop one unpublished change. */
  discardDraft: (key: string) => Promise<boolean>;
  draftCount: number;
  discardAll: () => Promise<boolean>;
  publish: () => Promise<number | null>;
  loadHistory: () => Promise<SiteContentHistoryEntry[]>;
  /** Make a draft that undoes a published change. */
  undoChange: (entry: SiteContentHistoryEntry) => Promise<boolean>;
}

export const SiteContentContext = createContext<SiteContentContextType | undefined>(undefined);
