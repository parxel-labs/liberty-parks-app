import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { CalendarDays, MapPin, Share, SquarePlus, Vote, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSiteContent } from '@/contexts/useSiteContent';
import { isNativeApp } from '@/lib/platform';

const DISMISSED_KEY = 'install-prompt-dismissed-at';
const DISMISS_DAYS = 30;
const SHOW_AFTER_MS = 1000;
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

/** Apps like the Google app or Instagram show links in their own viewer, which can't add to the home screen. */
function isInAppBrowser() {
  return /GSA\/|FBAN|FBAV|FBIOS|Instagram|Line\/|Snapchat|TikTok|musical_ly|LinkedInApp|Pinterest/.test(navigator.userAgent);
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
  // The browser's own steps, shown when its share menu can't be opened for them.
  const [showBrowserSteps, setShowBrowserSteps] = useState(false);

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

  const visible = Boolean(
    (installEvent || showIOSSteps) && !dismissed && mode === 'off' && !HIDDEN_ON.includes(pathname),
  );

  // Keep the page behind the popup from scrolling.
  useEffect(() => {
    if (!visible) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [visible]);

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

  const browser = iosBrowser();
  const canShare = typeof navigator.share === 'function';
  const useShareButton = canShare && !showBrowserSteps;

  // Opens the phone's share menu, which has Add to Home Screen under View More.
  const openShareMenu = async () => {
    try {
      await navigator.share({ title: 'Liberty Parks', url: window.location.href });
    } catch (error) {
      // Closing the menu is not an error. Anything else: fall back to the browser's steps.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShowBrowserSteps(true);
    }
  };

  const steps = useShareButton
    ? [
        <>
          Tap <Share className={icon} aria-hidden /> {b('Open Share menu')} below.
        </>,
        <>Tap {b('View More')}.</>,
        addToHome,
      ]
    : iosSteps(browser);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-prompt-title"
      className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-background animate-in fade-in slide-in-from-bottom-8 duration-300"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      onKeyDown={(e) => e.key === 'Escape' && dismiss()}
    >
      <div className="flex justify-end p-2">
        <button
          type="button"
          onClick={dismiss}
          className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <img src="/apple-touch-icon.png" alt="" className="h-20 w-20 rounded-[18px] shadow-lg [@media(min-height:760px)]:h-24 [@media(min-height:760px)]:w-24 [@media(min-height:760px)]:rounded-[22px]" />
        <h2 id="install-prompt-title" className="mt-5 text-balance font-heading text-[1.75rem] font-bold leading-tight">
          Add a shortcut to your home screen
        </h2>
        <p className="mt-2 text-balance text-muted-foreground">
          Open Liberty Parks with one tap, right from your home screen. It's a shortcut to this website, so there's
          nothing to download.
        </p>

        <ul className="mt-5 flex w-full justify-center gap-6 text-sm text-muted-foreground [@media(max-height:700px)]:hidden">
          {[
            { Icon: MapPin, label: 'Park maps' },
            { Icon: CalendarDays, label: 'Events' },
            { Icon: Vote, label: 'Polls' },
          ].map(({ Icon, label }) => (
            <li key={label} className="flex flex-col items-center gap-1.5">
              <span className="rounded-full bg-primary/10 p-2.5 text-primary">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {label}
            </li>
          ))}
        </ul>

        {!installEvent && (
          <div className="mt-6 w-full rounded-2xl border bg-card p-4 text-left">
            <p className="font-semibold">{useShareButton ? 'How to add it' : `How to add it in ${browser}`}</p>
            <ol className="mt-3 space-y-3">
              {steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-muted-foreground">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-md space-y-2 px-6 pb-4 pt-4">
        {installEvent && (
          <Button size="lg" className="w-full" onClick={install}>
            <SquarePlus className="mr-2 h-5 w-5" />
            Add to Home Screen
          </Button>
        )}
        {!installEvent && canShare && (
          <>
            {useShareButton && (
              <Button size="lg" className="w-full" onClick={openShareMenu}>
                <Share className="mr-2 h-5 w-5" />
                Open Share menu
              </Button>
            )}
            <button
              type="button"
              onClick={() => setShowBrowserSteps((shown) => !shown)}
              className="w-full py-1 text-sm text-primary hover:underline"
            >
              {showBrowserSteps ? 'Use the Share button instead' : `Use ${browser}'s menu instead`}
            </button>
          </>
        )}
        <Button size="lg" variant="ghost" className="w-full text-muted-foreground" onClick={dismiss}>
          Not now
        </Button>
      </div>
    </div>
  );
}
