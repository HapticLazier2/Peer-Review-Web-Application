import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The browser only talks to this dev server. Requests to /api are passed on to Django,
// so the login cookie and the CSRF cookie stay on one address.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: process.env.API_URL || "http://127.0.0.1:8000", changeOrigin: false },
    },
  },
});