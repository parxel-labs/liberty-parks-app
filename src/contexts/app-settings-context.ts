import { createContext } from 'react';

export interface AppSettingsContextType {
  maintenanceMode: boolean;
  loading: boolean;
  setMaintenanceMode: (enabled: boolean) => Promise<{ error: Error | null }>;
}

export const AppSettingsContext = createContext<AppSettingsContextType | undefined>(undefined);
