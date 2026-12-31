import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { reactApp } from "../shared/vite-config.js";

const config = reactApp(5175);
export default defineConfig(env => {
  const options = config(env);
  options.plugins.push({
    name: "cashier-shell",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const template = readFileSync(new URL("./sw-template.js",import.meta.url),"utf8");
      const files = ["index.html","app.webmanifest","register-192.png","register-512.png",
        ...Object.keys(bundle).filter(name => name.startsWith("assets/") && !name.endsWith(".map"))];
      const assets = JSON.stringify(files.map(name => "/" + name));
      const hash = createHash("sha256").update(assets).update(template);
      for (const file of files) if (!file.startsWith("assets/")) {
        hash.update(readFileSync(new URL((file === "index.html" ? "./" : "./public/") + file,import.meta.url)));
      }
      this.emitFile({ type:"asset", fileName:"sw.js",
        source:"const ASSETS=" + assets + ", VERSION='" + hash.digest("hex").slice(0,16) + "';\n" + template });
    },
  });
  return options;
});
