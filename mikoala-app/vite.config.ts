import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Se publica en https://jbmachaca.github.io/mikoala/
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { outDir: "../mikoala", emptyOutDir: true, target: "es2019" },
});
