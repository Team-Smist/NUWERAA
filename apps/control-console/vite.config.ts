import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Vite treats linked workspace packages as source. This package is CommonJS,
  // so pre-bundle it during dev to provide reliable ESM named-export interop.
  optimizeDeps: {
    include: ["@nuweraa/shared"],
  },
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET ?? "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
  build: {
    // The shared workspace package is a local CommonJS package outside node_modules.
    // Include it explicitly so Rollup converts its named exports for the browser bundles.
    commonjsOptions: {
      include: [/node_modules/, /packages\/shared\/dist/],
    },
  },
});
