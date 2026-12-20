// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// Static build. Server routes come later as Azure Static Web Apps managed Functions in api/ (spec 023).
export default defineConfig({
  site: "https://timgriffin.dev",
  integrations: [sitemap()],
  // iOS 15 (Safari 15) is the first with WebGL 2. Lowering the browser's scripts to it keeps newer
  // syntax, such as three's class static blocks (Safari 16.4+), from stopping older iPhones parsing
  // the 3D code (spec 014). Astro pins the client build to esnext, so a plugin sets it per environment.
  vite: {
    plugins: [
      {
        name: "safari15-target",
        configEnvironment(name) {
          if (name === "client") return { build: { target: "safari15" } };
        },
      },
    ],
  },
  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark" },
    },
  },
});
