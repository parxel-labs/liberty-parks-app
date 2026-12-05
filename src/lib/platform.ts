// The Android and iOS apps (Capacitor) load this same web code. Capacitor's
// native runtime defines window.Capacitor before the page scripts run, so this
// works without adding @capacitor/core to the website.
type CapacitorGlobal = { isNativePlatform?: () => boolean };

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const capacitor = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return Boolean(capacitor?.isNativePlatform?.());
}
