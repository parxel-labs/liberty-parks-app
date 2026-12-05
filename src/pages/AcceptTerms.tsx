import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/useAuth';
import { useToast } from '@/hooks/use-toast';

/** Only follow same-site paths after accepting. */
function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/accept-terms') ? next : '/';
}

/**
 * Shown after signing up (and to existing users once) until they accept
 * the current Terms of Service and Privacy Policy.
 */
export default function AcceptTerms() {
  const { user, needsTermsAcceptance, acceptTerms, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!user) return <Navigate to="/signin" replace />;
  if (!needsTermsAcceptance && !saving) return <Navigate to={next} replace />;

  const handleAccept = async () => {
    setSaving(true);
    const { error } = await acceptTerms();
    if (error) {
      setSaving(false);
      toast({ title: 'Could not save', description: 'Please try again.', variant: 'destructive' });
      return;
    }
    toast({ title: 'Welcome to Liberty Parks!' });
    navigate(next, { replace: true });
  };

  const handleDecline = async () => {
    await signOut();
    toast({
      title: 'Signed out',
      description: 'You need to accept the terms to use a Liberty Parks account.',
    });
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-primary/10 via-background to-accent/10 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto mb-2 rounded-full bg-primary/10 p-3 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold">Before you continue</CardTitle>
          <CardDescription>
            Please read and accept our Terms of Service and Privacy Policy to use your Liberty Parks account.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="space-y-2 rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">In short:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Use the app lawfully and submit honest reports and votes.</li>
              <li>We store your name, email, reports and votes to run the app, and never sell your data.</li>
              <li>Your location is only used on your device to center the map.</li>
            </ul>
            <p className="pt-1">The full documents are what you're agreeing to:</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Link
                to="/terms-of-service"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Terms of Service
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Privacy Policy
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Checkbox
              id="agree"
              checked={agreed}
              onCheckedChange={(v) => setAgreed(v === true)}
              disabled={saving}
              className="mt-0.5"
            />
            <Label htmlFor="agree" className="text-sm font-normal leading-snug">
              I have read and agree to the Terms of Service and Privacy Policy.
            </Label>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-2">
          <Button className="w-full" disabled={!agreed || saving} onClick={handleAccept}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Accept and continue
          </Button>
          <Button variant="ghost" className="w-full text-muted-foreground" disabled={saving} onClick={handleDecline}>
            Decline and sign out
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
