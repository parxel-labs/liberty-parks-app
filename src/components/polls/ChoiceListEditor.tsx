import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { isPollImageUrl, newChoiceDraft, uploadPollImage, type ChoiceDraft } from './pollImages';

/** Admin editor for a poll's choices: a label and an optional picture each. */
export function ChoiceListEditor({ value, onChange }: { value: ChoiceDraft[]; onChange: (next: ChoiceDraft[]) => void }) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const targetKey = useRef<string | null>(null);

  const update = (key: string, change: Partial<ChoiceDraft>) =>
    onChange(value.map((c) => (c.key === key ? { ...c, ...change } : c)));

  const move = (index: number, delta: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };

  const pickImage = (key: string) => {
    targetKey.current = key;
    fileRef.current?.click();
  };

  const handleFile = async (file: File) => {
    const key = targetKey.current;
    if (!key) return;
    setUploadingKey(key);
    const result = await uploadPollImage(file);
    setUploadingKey(null);
    if ('error' in result) {
      toast({ title: 'Upload failed', description: result.error, variant: 'destructive' });
      return;
    }
    update(key, { image_url: result.url });
  };

  return (
    <div className="space-y-2">
      {value.map((c, i) => (
        <div key={c.key} className="flex items-center gap-2 rounded-lg border p-2">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
            {isPollImageUrl(c.image_url) ? (
              <>
                <img src={c.image_url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove picture"
                  onClick={() => update(c.key, { image_url: null })}
                  className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white hover:bg-black/80"
                >
                  <X className="h-3 w-3" />
                </button>
              </>
            ) : (
              <button
                type="button"
                aria-label="Add picture"
                disabled={uploadingKey !== null}
                onClick={() => pickImage(c.key)}
                className="flex h-full w-full items-center justify-center text-muted-foreground hover:bg-muted-foreground/10"
              >
                {uploadingKey === c.key ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              </button>
            )}
          </div>
          <Input
            aria-label={`Choice ${i + 1}`}
            placeholder={`Choice ${i + 1}`}
            value={c.choice}
            maxLength={200}
            onChange={(e) => update(c.key, { choice: e.target.value })}
          />
          <div className="flex shrink-0">
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label="Move down"
              disabled={i === value.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-destructive hover:text-destructive"
              aria-label="Remove choice"
              onClick={() => onChange(value.filter((x) => x.key !== c.key))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, newChoiceDraft()])}>
        <Plus className="h-4 w-4" />
        Add choice
      </Button>
      <p className="text-xs text-muted-foreground">
        Pictures are optional. Each choice still needs a name, which shows under its picture.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleFile(file);
        }}
      />
    </div>
  );
}
