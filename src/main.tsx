import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from '@react-oauth/google';
import App from "./App.tsx";
import "./index.css";
import { isNativeApp } from "@/lib/platform";

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// The offline copy is off (selfDestroying in vite.config.ts), so nothing is
// registered here. Devices that saved a copy before get the self-destroying
// sw.js on their next visit, which deletes it and reloads the page.

createRoot(document.getElementById("root")!).render(
  isNativeApp() ? (
    <App />
  ) : (
    <GoogleOAuthProvider clientId={clientId}>
      <App />
    </GoogleOAuthProvider>
  )
);
