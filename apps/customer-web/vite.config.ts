import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  build: {
    // The shared workspace package is a local CommonJS package outside node_modules.
    // Include it explicitly so Rollup converts its named exports for the browser bundles.
    commonjsOptions: {
      include: [/node_modules/, /packages\/shared\/dist/],
    },
  },
});
