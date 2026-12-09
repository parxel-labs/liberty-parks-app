import { supabase } from '@/supabase-client';

export const REVIEW_PHOTO_BUCKET = 'park-review-photos';
export const REVIEW_MAX_LENGTH = 1000;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_PHOTO_SIDE = 1600;

export interface ParkReview {
  id: string;
  park_id: string;
  user_id: string;
  rating: number;
  body: string;
  photo_path: string | null;
  status: 'pending' | 'approved';
  created_at: string;
  profiles: { full_name: string | null } | null;
}

export const REVIEW_COLUMNS = 'id, park_id, user_id, rating, body, photo_path, status, created_at, profiles(full_name)';

/** Public URL of a review photo. */
export function reviewPhotoUrl(path: string) {
  return supabase?.storage.from(REVIEW_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl ?? '';
}

/**
 * "Jane D." from a full name. Accounts made with only an email have the
 * email's first part as their name, so one-word names aren't shown.
 */
export function reviewerName(review: ParkReview) {
  const parts = (review.profiles?.full_name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2 || /^google user$/i.test(parts.join(' '))) return 'Park visitor';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Shrinks a photo to at most 1600px and re-saves it as a JPEG. Re-saving
 * also drops hidden data such as the GPS location where it was taken.
 */
async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read the photo.'))), 'image/jpeg', 0.85),
  );
}

/** Uploads a review photo into the user's own folder. Returns its storage path. */
export async function uploadReviewPhoto(userId: string, file: File): Promise<{ path: string } | { error: string }> {
  if (!supabase) return { error: 'Not connected to the database.' };
  if (!file.type.startsWith('image/')) return { error: 'Choose a photo.' };
  if (file.size > MAX_INPUT_BYTES) return { error: 'That photo is too large. Try one under 25 MB.' };
  let blob: Blob;
  try {
    blob = await preparePhoto(file);
  } catch {
    return { error: "That photo couldn't be read. Try a JPG or PNG." };
  }
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(REVIEW_PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) return { error: error.message };
  return { path };
}

export async function removeReviewPhoto(path: string | null) {
  if (supabase && path) await supabase.storage.from(REVIEW_PHOTO_BUCKET).remove([path]);
}
