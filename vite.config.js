import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Клієнт збирається з папки client у client/dist; у режимі розробки запити /api йдуть на Node.js-сервер.
export default defineConfig({
  root: "client",
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3001" } },
  build: { outDir: "dist", emptyOutDir: true },
});
