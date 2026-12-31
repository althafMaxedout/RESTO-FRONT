import { defineConfig } from "vite";
import { reactApp } from "../shared/vite-config.js";

export default defineConfig(reactApp(5173, { base: "./" }));
