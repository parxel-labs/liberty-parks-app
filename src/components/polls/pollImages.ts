import { supabase } from '@/supabase-client';

export const POLL_IMAGE_BUCKET = 'poll-images';
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Only show pictures uploaded to the poll-images bucket. */
export function isPollImageUrl(url: string | null | undefined): url is string {
  const base = import.meta.env.VITE_SUPABASE_URL;
  return Boolean(url && base && url.startsWith(`${base}/storage/v1/object/public/${POLL_IMAGE_BUCKET}/`));
}

/** Upload a picture for a poll choice. Returns its public URL, or an error message. */
export async function uploadPollImage(file: File): Promise<{ url: string } | { error: string }> {
  if (!supabase) return { error: 'Not connected to the database.' };
  const ext = TYPES[file.type];
  if (!ext) return { error: 'Use a JPG, PNG or WebP picture.' };
  if (file.size > MAX_BYTES) return { error: 'Use a picture under 10 MB.' };
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(POLL_IMAGE_BUCKET).upload(path, file, { contentType: file.type });
  if (error) return { error: error.message };
  return { url: supabase.storage.from(POLL_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl };
}

/** A poll choice while an admin is editing it. */
export interface ChoiceDraft {
  /** Stable key for React while editing. */
  key: string;
  choice: string;
  image_url: string | null;
}

export const newChoiceDraft = (choice = '', image_url: string | null = null): ChoiceDraft => ({
  key: crypto.randomUUID(),
  choice,
  image_url,
});
