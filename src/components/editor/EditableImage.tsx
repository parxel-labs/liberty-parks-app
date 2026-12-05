import { ReactNode, useRef, useState } from 'react';
import { ImageIcon, Loader2, RotateCcw } from 'lucide-react';
import { useSiteContent } from '@/contexts/useSiteContent';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/supabase-client';
import { cn } from '@/lib/utils';

const BUCKET = 'site-images';
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Only photos uploaded through the editor are used; anything else falls back. */
function isSiteImageUrl(url: string) {
  const base = import.meta.env.VITE_SUPABASE_URL;
  return Boolean(base) && url.startsWith(`${base}/storage/v1/object/public/${BUCKET}/`);
}

interface EditableImageProps {
  /** Unique key, e.g. "home.hero.image". */
  id: string;
  fallbackSrc: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  /** Where the "Replace photo" button sits. The parent must be positioned. */
  buttonClassName?: string;
  /** Shown instead of the photo when there is none. */
  placeholder?: ReactNode;
}

/**
 * A photo admins can replace while editing the site. Put it inside a
 * positioned element (relative or absolute) so the button lands on it.
 */
export function EditableImage({
  id,
  fallbackSrc,
  alt,
  className,
  loading,
  buttonClassName = 'bottom-4 right-4',
  placeholder = null,
}: EditableImageProps) {
  const { get, mode, saveDraft, hasDraft } = useSiteContent();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const stored = get(id, fallbackSrc);
  const src = stored === fallbackSrc || isSiteImageUrl(stored) ? stored : fallbackSrc;
  const changed = src !== fallbackSrc;

  const upload = async (file: File) => {
    if (!supabase) return;
    const ext = TYPES[file.type];
    if (!ext) {
      toast({ title: 'Unsupported file', description: 'Use a JPG, PNG or WebP photo.', variant: 'destructive' });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast({ title: 'Photo too large', description: 'Use a photo under 10 MB.', variant: 'destructive' });
      return;
    }
    setUploading(true);
    const path = `${id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (error) {
      setUploading(false);
      toast({ title: 'Upload failed', description: error.message, variant: 'destructive' });
      return;
    }
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    const ok = await saveDraft(id, data.publicUrl);
    setUploading(false);
    if (!ok) toast({ title: 'Could not save', variant: 'destructive' });
  };

  return (
    <>
      {src ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          className={cn(className, mode === 'edit' && hasDraft(id) && 'ring-4 ring-inset ring-amber-500')}
        />
      ) : (
        placeholder
      )}
      {mode === 'edit' && (
        <div className={cn('absolute z-30 flex gap-2', buttonClassName)}>
          <button
            type="button"
            disabled={uploading}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md ring-1 ring-border hover:bg-background"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            {uploading ? 'Uploading…' : src ? 'Replace photo' : 'Add photo'}
          </button>
          {changed && !uploading && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void saveDraft(id, null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md ring-1 ring-border hover:bg-background"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Original
            </button>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void upload(file);
            }}
          />
        </div>
      )}
    </>
  );
}
