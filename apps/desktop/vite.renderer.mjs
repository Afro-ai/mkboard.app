// research-only: serve the Electron renderer in a plain browser so the UI can be screenshotted
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
export default defineConfig({
  root: resolve(process.cwd(), "src/renderer"),
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(process.cwd(), "src/renderer/src") } },
  server: { port: 5178, strictPort: true, host: "127.0.0.1",
    proxy: { "/api": { target: "http://127.0.0.1:3780", changeOrigin: true } } },
});
