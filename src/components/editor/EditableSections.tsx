import { Fragment, ReactNode } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import { useSiteContent } from '@/contexts/useSiteContent';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export interface PageSection {
  id: string;
  /** Shown to admins on the section's controls. */
  label: string;
  element: ReactNode;
}

interface Layout {
  order: string[];
  hidden: string[];
}

function parseLayout(raw: string): Layout {
  try {
    const parsed = JSON.parse(raw) as Partial<Layout>;
    return {
      order: Array.isArray(parsed.order) ? parsed.order.filter((x) => typeof x === 'string') : [],
      hidden: Array.isArray(parsed.hidden) ? parsed.hidden.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return { order: [], hidden: [] };
  }
}

/**
 * A page's sections, which admins can reorder and hide while editing the
 * site. Sections added to the code later appear at the end.
 */
export function EditableSections({ page, sections }: { page: string; sections: PageSection[] }) {
  const { get, mode, saveDraft, hasDraft } = useSiteContent();
  const { toast } = useToast();
  const key = `layout.${page}`;
  const layout = parseLayout(get(key, ''));

  const byId = new Map(sections.map((s) => [s.id, s]));
  const orderedIds = [
    ...layout.order.filter((id) => byId.has(id)),
    ...sections.map((s) => s.id).filter((id) => !layout.order.includes(id)),
  ];
  const hidden = new Set(layout.hidden.filter((id) => byId.has(id)));

  if (mode !== 'edit') {
    return (
      <>
        {orderedIds
          .filter((id) => !hidden.has(id))
          .map((id) => (
            <Fragment key={id}>{byId.get(id)!.element}</Fragment>
          ))}
      </>
    );
  }

  const save = async (order: string[], hiddenIds: Set<string>) => {
    const isDefault = hiddenIds.size === 0 && order.every((id, i) => id === sections[i]?.id);
    const ok = await saveDraft(key, isDefault ? null : JSON.stringify({ order, hidden: [...hiddenIds] }));
    if (!ok) toast({ title: 'Could not save', variant: 'destructive' });
  };

  const move = (index: number, delta: number) => {
    const order = [...orderedIds];
    const [item] = order.splice(index, 1);
    order.splice(index + delta, 0, item);
    void save(order, hidden);
  };

  const toggleHidden = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    void save(orderedIds, next);
  };

  const changed = hasDraft(key);

  return (
    <>
      {orderedIds.map((id, index) => {
        const section = byId.get(id)!;
        const isHidden = hidden.has(id);
        return (
          <div
            key={id}
            className={cn('relative outline-2 -outline-offset-2 outline-dashed', changed ? 'outline-amber-500/60' : 'outline-sky-500/40')}
          >
            <div className="absolute left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-background/95 px-2 py-1 text-xs shadow-md">
              <span className="px-1 font-medium text-foreground">{section.label}</span>
              {isHidden && <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">Hidden</span>}
              <button
                type="button"
                aria-label={`Move ${section.label} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className="rounded-full p-1 hover:bg-muted disabled:opacity-30"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${section.label} down`}
                disabled={index === orderedIds.length - 1}
                onClick={() => move(index, 1)}
                className="rounded-full p-1 hover:bg-muted disabled:opacity-30"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleHidden(id)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-muted"
              >
                {isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {isHidden ? 'Show' : 'Hide'}
              </button>
            </div>
            <div className={cn(isHidden && 'pointer-events-none opacity-35 grayscale')}>{section.element}</div>
          </div>
        );
      })}
    </>
  );
}
