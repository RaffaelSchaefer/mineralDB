import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: ["es2022", "safari16"], chunkSizeWarningLimit: 1600 },
});
