import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    strictPort: true,
  },

  plugins: [
    react(),

    // Lovable component tagging (dev only)
    mode === "development" && componentTagger(),

    // PWA / Offline support
    VitePWA({
      // Offline copy is off for now. This ships a sw.js that deletes the saved
      // copy on every device that has one, so everyone loads the newest version
      // from the server. To bring offline back, remove this line and restore
      // registerSW() in src/main.tsx.
      selfDestroying: true,
      registerType: "autoUpdate",
      // Registered from src/main.tsx so the native apps can skip it.
      injectRegister: false,

      devOptions: {
        enabled: true,
      },

      includeAssets: ["favicon.svg", "robots.txt", "apple-touch-icon.png"],

      workbox: {
        globPatterns: [
          "**/*.{js,css,html,svg,png,jpg,jpeg,webp,ico,json}",
        ],
        navigateFallback: "/index.html",
        // Keep static crawler files from being replaced by the app shell.
        navigateFallbackDenylist: [
          /^\/robots\.txt$/,
          /^\/sitemap\.xml$/,
          /^\/\.well-known\//,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === "image",
            handler: "CacheFirst",
            options: {
              cacheName: "images-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith(".json"),
            handler: "CacheFirst",
            options: {
              cacheName: "json-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
            },
          },
        ],
      },

      manifest: {
        name: "Liberty Township Parks",
        short_name: "Liberty Parks",
        description: "Park maps, events, polls and reports for Liberty Township parks.",
        id: "/",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#faf8f5",
        theme_color: "#faf8f5",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            // The tree sits well inside the safe area, so Android can crop
            // it to a circle or rounded square.
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ].filter(Boolean),

  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
}));
