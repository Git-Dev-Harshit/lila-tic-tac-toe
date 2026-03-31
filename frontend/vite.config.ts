// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  // During local dev, proxy /nakama API calls to avoid CORS issues
  server: {
    port: 5173,
    proxy: {
      // If you ever call Nakama REST directly from fetch(), this proxy forwards it
      "/v2": {
        target: "http://localhost:7349",
        changeOrigin: true,
      },
    },
  },

  build: {
    // Output goes to dist/ — this is what Vercel serves
    outDir: "dist",
    sourcemap: false,
  },
});