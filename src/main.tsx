import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from '@react-oauth/google';
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";
import { isNativeApp } from "@/lib/platform";

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// The offline service worker is for the website. The Android and iOS apps
// already ship their files inside the app, and a service worker there can keep
// serving an old copy after an app update.
if (!isNativeApp()) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById("root")!).render(
  isNativeApp() ? (
    <App />
  ) : (
    <GoogleOAuthProvider clientId={clientId}>
      <App />
    </GoogleOAuthProvider>
  )
);
