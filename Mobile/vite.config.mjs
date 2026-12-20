import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  base: "./",
  server: {fs: {allow: [".", "../Web/Phone/controls.mjs", "../Web/Phone/motion.mjs", "../Web/Phone/controls.css", "../Web/Phone/saves.mjs"]}},
  plugins: [viteSingleFile()],
  build: { target: ['es2020','safari15','chrome95'], assetsInlineLimit: 6000000, reportCompressedSize: true }
});
