import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import tsConfigPaths from "vite-tsconfig-paths";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ command, mode }) => ({
  plugins: [
    ...(mode === "development" ? [devtools()] : []),
    tanstackStart({
      server: { entry: "./src/server.ts" },
      importProtection: {
        protectedPaths: ["./src"],
        allowPackages: ["@tanstack/react-start"],
      },
    }),
    viteReact(),
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    ...(command === "build" ? [nitro({ preset: "vercel" })] : []),
  ],
  resolve: {
    alias: {
      "@": __dirname + "/src",
    },
  },
  dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-start"],
}));
