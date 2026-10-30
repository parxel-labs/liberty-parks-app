import { LogIn, LogOut, TreePine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

export function MaintenanceScreen() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary">
        <TreePine className="h-7 w-7 text-primary-foreground" />
      </div>
      <h1 className="mb-3 text-3xl font-bold text-foreground">Temporarily unavailable</h1>
      <p className="mb-8 max-w-md text-muted-foreground">
        Liberty Township Parks is temporarily unavailable. Please check back soon.
      </p>
      {user ? (
        <Button variant="outline" className="gap-2" onClick={() => signOut()}>
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      ) : (
        <Button variant="outline" className="gap-2" onClick={() => navigate('/signin')}>
          <LogIn className="h-4 w-4" />
          Staff sign in
        </Button>
      )}
    </div>
  );
}
