import { createContext } from 'react';
import { User, Session, AuthError } from '@supabase/supabase-js';

export interface AuthContextType {
    user: User | null;
    session: Session | null;
    isAdmin: boolean;
    loading: boolean;
    /** Signed in but hasn't accepted the current terms version yet. */
    needsTermsAcceptance: boolean;
    acceptTerms: () => Promise<{ error: Error | null }>;
    signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
    signUp: (email: string, password: string, firstName: string, lastName: string) => Promise<{ session: Session | null; error: AuthError | null }>;
    signInWithGoogleMock: () => Promise<{ error: AuthError | null }>;
    signOut: () => Promise<void>;
    verifyOtp: (email: string, token: string) => Promise<{ session: Session | null; error: AuthError | null }>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
