/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Backend for the `/api` proxy. Override with GUARDIAN_API_TARGET (used by scripts/screenshots.mjs). */
const apiTarget = process.env.GUARDIAN_API_TARGET ?? "http://localhost:8000";
const proxy = { "/api": { target: apiTarget, changeOrigin: true } };

export default defineConfig({
  plugins: [react()],
  // design/tokens.ts sits next to web/ and is shared with the extension.
  server: { proxy, fs: { allow: [".."] } },
  preview: { proxy },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
  },
});

