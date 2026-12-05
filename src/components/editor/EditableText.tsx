import { Fragment, ReactNode, createElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { createPortal } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import { useSiteContent } from '@/contexts/useSiteContent';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type TextTag = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div' | 'li';

interface EditableTextProps {
  /** Unique key, e.g. "home.hero.title". Changing it loses saved edits. */
  id: string;
  /** The text in the code, shown until an admin changes it. */
  fallback: string;
  as?: TextTag;
  className?: string;
  /** Allow line breaks (paragraphs). Headings and labels stay on one line. */
  multiline?: boolean;
  /**
   * Placeholders filled in for visitors, e.g. { year: "2026" } turns
   * "{year}" in the text into 2026. Admins see and edit the placeholder.
   */
  tokens?: Record<string, string>;
  /** Show this phrase as a link wherever it appears in the text. */
  link?: { phrase: string; to: string };
}

/** Fill in {placeholders} and turn the link phrase into a link. */
function renderDisplay(value: string, tokens?: Record<string, string>, link?: { phrase: string; to: string }): ReactNode {
  let text = value;
  for (const [name, replacement] of Object.entries(tokens ?? {})) {
    text = text.split(`{${name}}`).join(replacement);
  }
  if (!link || !text.includes(link.phrase)) return text;
  const parts = text.split(link.phrase);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < parts.length - 1 && (
        <Link to={link.to} className="text-primary hover:underline">
          {link.phrase}
        </Link>
      )}
    </Fragment>
  ));
}

const MAX_LENGTH = 5000;

/**
 * Text admins can change by clicking it while editing the site. Visitors see
 * plain text. Edits are stored as plain text, never HTML.
 */
export function EditableText({ id, fallback, as = 'span', className, multiline = false, tokens, link }: EditableTextProps) {
  const { get, mode, saveDraft, hasDraft } = useSiteContent();
  const value = get(id, fallback);
  const classes = cn(multiline && 'whitespace-pre-line', className);

  if (mode !== 'edit') {
    return createElement(as, { className: classes }, renderDisplay(value, tokens, link));
  }
  return (
    <EditingText
      value={value}
      original={fallback}
      changed={hasDraft(id)}
      onSave={(text) => saveDraft(id, text === fallback ? null : text)}
      onReset={() => saveDraft(id, null)}
      as={as}
      className={classes}
      multiline={multiline}
    />
  );
}

interface EditableFieldProps {
  value: string;
  /** Save the new text. Return false if it failed. */
  onSave: (text: string) => Promise<boolean>;
  /** Marks the field as having an unpublished change. */
  changed?: boolean;
  as?: TextTag;
  className?: string;
  multiline?: boolean;
  /** Allow saving an empty value. */
  allowEmpty?: boolean;
}

/**
 * Like EditableText, but for a value stored somewhere else, such as a
 * park's name in the parks data.
 */
export function EditableField({ value, onSave, changed = false, as = 'span', className, multiline = false, allowEmpty = false }: EditableFieldProps) {
  const { mode } = useSiteContent();
  const classes = cn(multiline && 'whitespace-pre-line', className);
  if (mode !== 'edit') {
    return createElement(as, { className: classes }, value);
  }
  return (
    <EditingText
      value={value}
      changed={changed}
      onSave={onSave}
      as={as}
      className={classes}
      multiline={multiline}
      allowEmpty={allowEmpty}
    />
  );
}

interface EditingTextProps {
  value: string;
  /** The text in the code; enables "Reset to original". */
  original?: string;
  changed: boolean;
  onSave: (text: string) => Promise<boolean>;
  onReset?: () => Promise<boolean>;
  as: TextTag;
  className?: string;
  multiline: boolean;
  allowEmpty?: boolean;
}

function EditingText({ value, original, changed: hasChange, onSave, onReset, as, className, multiline, allowEmpty = false }: EditingTextProps) {
  const { toast } = useToast();
  const ref = useRef<HTMLElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [toolbarPos, setToolbarPos] = useState<{ top: number; left: number } | null>(null);

  // The element's text is managed directly so React doesn't fight the cursor.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el) el.textContent = value;
  }, [value]);

  useEffect(() => {
    if (!focused) return;
    const place = () => {
      const rect = ref.current?.getBoundingClientRect();
      if (rect) setToolbarPos({ top: rect.bottom + 8, left: Math.max(8, rect.left) });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [focused]);

  const commit = async () => {
    const el = ref.current;
    if (!el) return;
    const raw = el.innerText.replace(/\u00a0/g, ' ');
    const text = (multiline ? raw.replace(/\n{3,}/g, '\n\n') : raw.replace(/\s*\n\s*/g, ' ')).trim();

    if (!text && !allowEmpty) {
      el.textContent = value;
      toast({ title: "Text can't be empty", description: 'To remove a whole section, hide it instead.', variant: 'destructive' });
      return;
    }
    if (text.length > MAX_LENGTH) {
      el.textContent = value;
      toast({ title: 'Too long', description: `Keep this under ${MAX_LENGTH} characters.`, variant: 'destructive' });
      return;
    }
    if (text === value) return;

    const ok = await onSave(text);
    if (!ok) {
      el.textContent = value;
      toast({ title: 'Could not save', description: 'Check your connection and try again.', variant: 'destructive' });
    }
  };

  const resetToOriginal = async () => {
    if (!onReset || original === undefined) return;
    if (ref.current) ref.current.textContent = original;
    ref.current?.blur();
    const ok = await onReset();
    if (!ok) toast({ title: 'Could not save', variant: 'destructive' });
  };

  const changed = original !== undefined && value !== original;

  return (
    <>
      {createElement(as, {
        ref,
        className: cn(
          className,
          'cursor-text rounded-sm outline-dashed outline-1 outline-offset-4 transition-[outline-color]',
          hasChange ? 'outline-amber-500' : 'outline-sky-500/70',
          'hover:outline-2 focus:outline-solid focus:outline-2 focus:outline-sky-500',
        ),
        contentEditable: 'plaintext-only',
        suppressContentEditableWarning: true,
        spellCheck: true,
        role: 'textbox',
        'aria-multiline': multiline,
        'aria-label': 'Editable text',
        // Text inside links and buttons: edit instead of navigating.
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        },
        onFocus: () => setFocused(true),
        onBlur: () => {
          setFocused(false);
          void commit();
        },
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.currentTarget.textContent = value;
            e.currentTarget.blur();
          } else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        },
        onPaste: (e: React.ClipboardEvent) => {
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, multiline ? text : text.replace(/\s*\n\s*/g, ' '));
        },
      })}
      {focused && toolbarPos &&
        createPortal(
          <div
            className="fixed z-70 flex items-center gap-2 rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
            style={{ top: toolbarPos.top, left: toolbarPos.left }}
            // Keep focus in the text while using the toolbar.
            onMouseDown={(e) => e.preventDefault()}
          >
            <span className="text-muted-foreground">
              {multiline ? 'Enter for a new line · ⌘/Ctrl+Enter to finish' : 'Enter to finish'} · Esc to cancel
            </span>
            {changed && (
              <button
                type="button"
                onClick={resetToOriginal}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-primary hover:bg-muted"
              >
                <RotateCcw className="h-3 w-3" />
                Reset to original
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
