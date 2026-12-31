import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { apiOrigin } from "./api-origin.js";

const envDir = fileURLToPath(new URL("../", import.meta.url));

export function reactApp(port, extra = {}) {
  return ({ mode }) => {
    const { DJANGO_API_ORIGIN } = loadEnv(mode, envDir, "DJANGO_API_ORIGIN");
    const proxy = {
      "/api/": { target: apiOrigin(DJANGO_API_ORIGIN), changeOrigin: true, followRedirects: false },
    };
    const local = { host: "127.0.0.1", port, strictPort: true, proxy };
    return {
      ...extra,
      envDir,
      envPrefix: "VITE_PUBLIC_",
      plugins: [react()],
      resolve: { dedupe: ["react", "react-dom"] },
      server: local,
      preview: local,
    };
  };
}
