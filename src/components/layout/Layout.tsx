import { Header } from './Header';
import { Footer } from './Footer';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSettings } from '@/contexts/AppSettingsContext';

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { isAdmin } = useAuth();
  const { maintenanceMode } = useAppSettings();

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      {isAdmin && maintenanceMode && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
          Residents currently see a temporarily unavailable page.
        </div>
      )}
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
