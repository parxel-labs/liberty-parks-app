import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/supabase-client';

interface AppSettingsContextType {
  maintenanceMode: boolean;
  loading: boolean;
  setMaintenanceMode: (enabled: boolean) => Promise<{ error: Error | null }>;
}

const AppSettingsContext = createContext<AppSettingsContextType | undefined>(undefined);
const SETTINGS_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [maintenanceMode, setMaintenanceModeState] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function readSettings() {
      if (!supabase) return null;
      try {
        // A hung request must not leave the Loading screen up. One attempt
        // waits five seconds, then the caller retries once and fails closed.
        const { data, error } = await withTimeout(
          supabase
            .from('app_settings')
            .select('maintenance_mode')
            .eq('id', 1)
            .maybeSingle(),
          SETTINGS_TIMEOUT_MS,
        );
        if (error || !data) return null;
        return Boolean(data.maintenance_mode);
      } catch {
        return null;
      }
    }

    async function load() {
      // Fail closed. A kill switch that stays off when the settings row
      // cannot be read leaves the public site up. One retry covers a
      // transient error or a timed-out request. A production build with no
      // Supabase client also fails closed. Vite dev keeps that path open
      // for the local mock.
      if (!supabase) {
        if (!cancelled) {
          if (import.meta.env.PROD) setMaintenanceModeState(true);
          setLoading(false);
        }
        return;
      }

      let mode = await readSettings();
      if (mode === null) mode = await readSettings();

      if (cancelled) return;
      setMaintenanceModeState(mode ?? true);
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const setMaintenanceMode = async (enabled: boolean) => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured') };
    }

    const { data, error } = await supabase
      .from('app_settings')
      .update({
        maintenance_mode: enabled,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select('maintenance_mode')
      .maybeSingle();

    if (error) return { error: new Error(error.message) };
    if (!data) return { error: new Error('Only staff can change this setting.') };

    setMaintenanceModeState(Boolean(data.maintenance_mode));
    return { error: null };
  };

  return (
    <AppSettingsContext.Provider value={{ maintenanceMode, loading, setMaintenanceMode }}>
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (!context) {
    throw new Error('useAppSettings must be used within an AppSettingsProvider');
  }
  return context;
}
