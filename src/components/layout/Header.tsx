import { Link, useLocation, useNavigate } from 'react-router';
import { useState } from 'react';
import { Menu, X, TreePine, LogIn, LogOut, User, ClipboardList, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/useAuth';
import { useAppSettings } from '@/contexts/useAppSettings';
import { cn } from '@/lib/utils';
import { DeleteAccountDialog } from '@/components/auth/DeleteAccountDialog';
import { CALENDAR_ENABLED, IN_APP_REPORTS, PARK_ISSUE_URL, PARK_SELECTOR_ENABLED } from '@/config/features';
import { EditableText } from '@/components/editor/EditableText';

/** Key for a nav label: "/" → "nav.home", "/ai-helper" → "nav.ai-helper". */
const navKey = (href: string) => `nav.${href === '/' ? 'home' : href.slice(1)}`;

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/parks', label: 'Our Parks' },
  { href: '/map', label: 'Map' },
  { href: '/calendar', label: 'Calendar', requiresCalendar: true },
  { href: '/voting', label: 'Voting' },
  { href: '/announcements', label: 'Announcements' },
  { href: '/ai-helper', label: 'Park Selector', requiresParkSelector: true },
  {
    href: IN_APP_REPORTS ? '/report' : PARK_ISSUE_URL,
    label: 'Share a Concern',
    external: !IN_APP_REPORTS,
  },
  { href: '/about', label: 'About' },
].filter((link) => {
  if (link.requiresCalendar && !CALENDAR_ENABLED) return false;
  if (link.requiresParkSelector && !PARK_SELECTOR_ENABLED) return false;
  return true;
});

export function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin, signOut, loading } = useAuth();
  const { maintenanceMode, setMaintenanceMode } = useAppSettings();
  const { toast } = useToast();
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleMaintenanceToggle = async (checked: boolean) => {
    setSavingMaintenance(true);
    const { error } = await setMaintenanceMode(checked);
    setSavingMaintenance(false);
    if (error) {
      toast({
        title: 'Could not update maintenance mode',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/60">
      <div className="container flex h-16 items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <TreePine className="h-5 w-5 text-primary-foreground" />
          </div>
          <EditableText id="site.name" fallback="Liberty Township Parks" className="hidden font-heading text-lg font-semibold text-foreground sm:inline-block" />
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden md:flex md:items-center md:gap-2 min-w-0 shrink">
          <nav className="flex items-center flex-wrap" style={{ fontSize: 'clamp(0.65rem, 1.1vw, 0.875rem)' }}>
            {navLinks.map((link) =>
              'external' in link && link.external ? (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1.5 font-medium transition-colors rounded-md whitespace-nowrap text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  <EditableText id="nav.report" fallback={link.label} />
                </a>
              ) : (
                <Link
                  key={link.href}
                  to={link.href}
                  className={cn(
                    'px-2 py-1.5 font-medium transition-colors rounded-md whitespace-nowrap',
                    location.pathname === link.href
                      ? 'text-primary bg-primary/10'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  )}
                >
                  <EditableText id={navKey(link.href)} fallback={link.label} />
                </Link>
              )
            )}
          </nav>

          {!loading && (
            <>
              {user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-2 text-xs max-w-[180px]">
                      <User className="h-3 w-3 shrink-0" />
                      <span className="truncate">{user.email}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>My Account</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut}>
                      <LogOut className="mr-2 h-4 w-4" />
                      Sign Out
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setDeleteOpen(true)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Delete account
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link to="/admin/reports">
                            <ClipboardList className="mr-2 h-4 w-4" />
                            Manage reports
                          </Link>
                        </DropdownMenuItem>
                        <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
                          <span>Temporarily unavailable</span>
                          <Switch
                            checked={maintenanceMode}
                            disabled={savingMaintenance}
                            onCheckedChange={handleMaintenanceToggle}
                            aria-label="Show residents a temporarily unavailable page"
                          />
                        </div>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button size="sm" className="gap-2 text-xs" onClick={() => navigate('/signin')}>
                  <LogIn className="h-3 w-3" />
                  <EditableText id="nav.sign-in" fallback="Sign In" />
                </Button>
              )}
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          aria-label="Toggle menu"
        >
          {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Mobile Navigation */}
      {isMenuOpen && (
        <nav className="border-t border-border bg-background md:hidden">
          <div className="container py-4">
            {navLinks.map((link) =>
              'external' in link && link.external ? (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsMenuOpen(false)}
                  className="block py-3 text-base font-medium transition-colors text-muted-foreground hover:text-foreground"
                >
                  <EditableText id="nav.report" fallback={link.label} />
                </a>
              ) : (
                <Link
                  key={link.href}
                  to={link.href}
                  onClick={() => setIsMenuOpen(false)}
                  className={cn(
                    'block py-3 text-base font-medium transition-colors',
                    location.pathname === link.href
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <EditableText id={navKey(link.href)} fallback={link.label} />
                </Link>
              )
            )}

            {!loading && (
              <>
                {user ? (
                  <div className="mt-4 space-y-2">
                    <div className="text-sm text-muted-foreground px-2">
                      Signed in as {user.email}
                    </div>
                    {isAdmin && (
                      <>
                        <Link
                          to="/admin/reports"
                          onClick={() => setIsMenuOpen(false)}
                          className="block py-3 text-base font-medium text-muted-foreground hover:text-foreground"
                        >
                          Manage reports
                        </Link>
                        <div className="flex items-center justify-between py-3">
                          <span className="text-base font-medium text-muted-foreground">
                            Temporarily unavailable
                          </span>
                          <Switch
                            checked={maintenanceMode}
                            disabled={savingMaintenance}
                            onCheckedChange={handleMaintenanceToggle}
                            aria-label="Show residents a temporarily unavailable page"
                          />
                        </div>
                      </>
                    )}
                    <Button
                      variant="outline"
                      className="w-full gap-2"
                      onClick={() => {
                        handleSignOut();
                        setIsMenuOpen(false);
                      }}
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </Button>
                    <Button
                      variant="ghost"
                      className="w-full gap-2 text-destructive hover:text-destructive"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setDeleteOpen(true);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete account
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    className="w-full mt-4 gap-2 text-xs"
                    onClick={() => {
                      navigate('/signin');
                      setIsMenuOpen(false);
                    }}
                  >
                    <LogIn className="h-3 w-3" />
                    <EditableText id="nav.sign-in" fallback="Sign In" />
                  </Button>
                )}
              </>
            )}
          </div>
        </nav>
      )}

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </header>
  );
}
