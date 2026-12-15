import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/supabase-client';

const CODE_LENGTH = 6;
const MIN_PASSWORD_LENGTH = 10;
const RESEND_SECONDS = 60;

// Password reset with an emailed code rather than a link, matching sign-up.
// A code also works in the Android and iOS apps, where a link would open the
// browser instead of the app. Needs {{ .Token }} in the Supabase "Reset
// Password" email template.
export default function ForgotPassword() {
    const [step, setStep] = useState<'email' | 'reset'>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const navigate = useNavigate();
    const { toast } = useToast();

    useEffect(() => {
        if (countdown <= 0) return;
        const timer = setTimeout(() => setCountdown((s) => s - 1), 1000);
        return () => clearTimeout(timer);
    }, [countdown]);

    const fail = (description: string) =>
        toast({ title: 'Error', description, variant: 'destructive' });

    const sendCode = async () => {
        if (!supabase) {
            fail('Password reset is not available in demo mode.');
            return false;
        }
        setLoading(true);
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        setLoading(false);
        if (error) {
            fail(error.message);
            return false;
        }
        setCountdown(RESEND_SECONDS);
        return true;
    };

    const handleRequest = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim()) {
            fail('Please enter your email.');
            return;
        }
        if (await sendCode()) setStep('reset');
    };

    const handleResend = async () => {
        if (countdown > 0) return;
        if (await sendCode()) {
            toast({ title: 'Code sent', description: `A new code is on its way to ${email.trim()}.` });
        }
    };

    const handleReset = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!supabase) return;
        if (code.length !== CODE_LENGTH) {
            fail(`Enter the ${CODE_LENGTH}-digit code from the email.`);
            return;
        }
        if (password.length < MIN_PASSWORD_LENGTH) {
            fail(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
            return;
        }
        if (password !== confirmPassword) {
            fail('Passwords do not match.');
            return;
        }

        setLoading(true);
        // A valid recovery code signs the user in, which lets them set a new password.
        const { error: verifyError } = await supabase.auth.verifyOtp({
            email: email.trim(),
            token: code,
            type: 'recovery',
        });
        if (verifyError) {
            setLoading(false);
            fail('That code is incorrect or has expired. Check the email or send a new code.');
            return;
        }

        const { error: updateError } = await supabase.auth.updateUser({ password });
        setLoading(false);
        if (updateError) {
            fail(updateError.message);
            return;
        }

        toast({ title: 'Password updated', description: 'You are now signed in with your new password.' });
        navigate('/');
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-primary/10 via-background to-accent/10 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <div className="flex justify-center mb-2">
                        <div className="p-3 bg-primary/10 rounded-full text-primary">
                            <KeyRound className="h-6 w-6" />
                        </div>
                    </div>
                    <CardTitle className="text-2xl font-bold text-center">Reset Password</CardTitle>
                    <CardDescription className="text-center">
                        {step === 'email' ? (
                            "Enter your account's email and we'll send you a code to reset your password."
                        ) : (
                            <>
                                If an account exists for{' '}
                                <span className="font-semibold text-foreground">{email.trim()}</span>, we've
                                emailed it a {CODE_LENGTH}-digit code.
                            </>
                        )}
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    {step === 'email' ? (
                        <form onSubmit={handleRequest} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    autoComplete="email"
                                    placeholder="your.email@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    disabled={loading}
                                    required
                                />
                            </div>
                            <Button type="submit" className="w-full" disabled={loading}>
                                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                Send Reset Code
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleReset} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="code">Code</Label>
                                <Input
                                    id="code"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    placeholder="123456"
                                    maxLength={CODE_LENGTH}
                                    className="text-center text-lg tracking-[0.5em] font-mono"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
                                    disabled={loading}
                                    autoFocus
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="password">New Password</Label>
                                <Input
                                    id="password"
                                    type="password"
                                    autoComplete="new-password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    disabled={loading}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                <Input
                                    id="confirmPassword"
                                    type="password"
                                    autoComplete="new-password"
                                    placeholder="••••••••"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    disabled={loading}
                                    required
                                />
                            </div>
                            <Button type="submit" className="w-full" disabled={loading}>
                                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                Update Password
                            </Button>
                            <div className="flex items-center justify-between text-sm">
                                <button
                                    type="button"
                                    onClick={() => setStep('email')}
                                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    Change email
                                </button>
                                <button
                                    type="button"
                                    onClick={handleResend}
                                    disabled={countdown > 0 || loading}
                                    className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                                >
                                    {countdown > 0 ? `Resend code in ${countdown}s` : 'Resend code'}
                                </button>
                            </div>
                        </form>
                    )}
                </CardContent>

                <CardFooter className="justify-center">
                    <Link to="/signin" className="text-sm text-primary hover:underline font-medium">
                        Back to sign in
                    </Link>
                </CardFooter>
            </Card>
        </div>
    );
}
