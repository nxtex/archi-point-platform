import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import tsConfigPaths from "vite-tsconfig-paths";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ command, mode }) => ({
  plugins: [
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
  ],
  resolve: {
    alias: {
      "@": __dirname + "/src",
    },
  },
  dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-start"],
}));
