import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSiteContent } from '@/contexts/useSiteContent';
import { isNativeApp } from '@/lib/platform';

const DISMISSED_KEY = 'install-prompt-dismissed-at';
const DISMISS_DAYS = 30;
const SHOW_AFTER_MS = 4000;
const HIDDEN_ON = ['/accept-terms', '/signin', '/signup', '/forgot-password'];

/** Chrome's install event (not in TypeScript's DOM types yet). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone or iPad (iPads report themselves as a Mac with a touch screen). */
function isIOS() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Apps like Instagram or Facebook open links in a browser that can't add to the home screen. */
function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|LinkedInApp/.test(navigator.userAgent);
}

type IOSBrowser = 'Safari' | 'Chrome' | 'Edge' | 'Firefox';

function iosBrowser(): IOSBrowser {
  const ua = navigator.userAgent;
  if (/CriOS/.test(ua)) return 'Chrome';
  if (/EdgiOS/.test(ua)) return 'Edge';
  if (/FxiOS/.test(ua)) return 'Firefox';
  return 'Safari';
}

/** Safari's page menu button: two equal lines over a shorter one. */
function SafariMenuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline h-4 w-4 -translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 6h16M4 12h16M4 18h9" />
    </svg>
  );
}

const icon = 'inline h-4 w-4 -translate-y-0.5';
const b = (text: string) => <span className="font-medium text-foreground">{text}</span>;
const viewMore = <>Tap {b('View More')} if you don't see the next option.</>;
const addToHome = (
  <>
    Tap <SquarePlus className={icon} aria-hidden /> {b('Add to Home Screen')}.
  </>
);

/** Step-by-step instructions for each iPhone browser. */
function iosSteps(browser: IOSBrowser) {
  switch (browser) {
    case 'Chrome':
      return [
        <>
          Tap <Share className={icon} aria-hidden /> {b('Share')} on the right side of the address bar.
        </>,
        viewMore,
        addToHome,
      ];
    case 'Edge':
      return [<>Tap {b('⋯')} at the bottom, then <Share className={icon} aria-hidden /> {b('Share')}.</>, viewMore, addToHome];
    case 'Firefox':
      return [<>Tap {b('☰')} at the bottom, then <Share className={icon} aria-hidden /> {b('Share')}.</>, viewMore, addToHome];
    default:
      return [
        <>
          Tap the <SafariMenuIcon /> {b('menu')} button.
        </>,
        <>
          Tap <Share className={icon} aria-hidden /> {b('Share')}.
        </>,
        viewMore,
        addToHome,
      ];
  }
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return Boolean(at) && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * Suggests adding the website to the phone's home screen, where it opens
 * like an app. Android browsers can install it with one tap; on iPhone and
 * iPad it shows the Share → Add to Home Screen steps, since Apple doesn't
 * let websites do it for people.
 */
export function InstallPrompt() {
  const { pathname } = useLocation();
  const { mode } = useSiteContent();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSSteps, setShowIOSSteps] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isNativeApp() || isStandalone() || recentlyDismissed()) return;

    const onInstallAvailable = (e: Event) => {
      e.preventDefault();
      // Only phones and tablets; desktop browsers have their own install button.
      if (window.matchMedia('(pointer: coarse)').matches) {
        setInstallEvent(e as BeforeInstallPromptEvent);
      }
    };
    const onInstalled = () => setDismissed(true);
    window.addEventListener('beforeinstallprompt', onInstallAvailable);
    window.addEventListener('appinstalled', onInstalled);

    const timer = isIOS() && !isInAppBrowser() ? window.setTimeout(() => setShowIOSSteps(true), SHOW_AFTER_MS) : undefined;

    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallAvailable);
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  const visible = (installEvent || showIOSSteps) && !dismissed && mode === 'off' && !HIDDEN_ON.includes(pathname);
  if (!visible) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Private browsing: it just shows again next visit.
    }
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === 'dismissed') dismiss();
  };

  return (
    <div
      role="dialog"
      aria-label="Add Liberty Parks to your home screen"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border bg-card p-4 shadow-lg animate-in slide-in-from-bottom-4 fade-in duration-300"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <button
        type="button"
        onClick={dismiss}
        className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="Not now"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <img src="/apple-touch-icon.png" alt="" className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="space-y-1">
          <p className="font-semibold leading-tight">Get the Liberty Parks app</p>
          {installEvent ? (
            <p className="text-sm text-muted-foreground">
              Add it to your home screen for one-tap access to park maps, events and reports. It's free and uses almost no storage.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Add it to your home screen in {iosBrowser()}:</p>
              <ol className="list-decimal space-y-0.5 pl-5 text-sm text-muted-foreground">
                {iosSteps(iosBrowser()).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>

      {installEvent && (
        <div className="mt-3 flex gap-2">
          <Button className="flex-1" onClick={install}>
            <Download className="mr-2 h-4 w-4" />
            Install
          </Button>
          <Button variant="ghost" onClick={dismiss}>
            Not now
          </Button>
        </div>
      )}
    </div>
  );
}
