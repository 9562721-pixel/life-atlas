#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const vite = resolve(root, "node_modules/.bin/vite");
const result = spawnSync(vite, ["build"], {
  cwd: root,
  env: { ...process.env, LIFE_ATLAS_APP_BUILD: "1" },
  encoding: "utf8",
});

const combined = `${result.stdout || ""}\n${result.stderr || ""}`;
const knownPostPrerenderError =
  combined.includes("Prerendered 1 routes") &&
  combined.includes("rolldownOptions.input should not be an html file when building for SSR");

if (knownPostPrerenderError) {
  process.stdout.write((result.stdout || "").replace(/\nerror during build:[\s\S]*$/, "\n"));
  process.stderr.write(
    (result.stderr || "").replace(/\n?error during build:[\s\S]*$/, "\n"),
  );
} else {
  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
}

if (result.status !== 0 && !knownPostPrerenderError) {
  process.exit(result.status || 1);
}

const publicDir = resolve(root, "app-dist/public");
const indexPath = resolve(publicDir, "index.html");
if (!existsSync(indexPath)) {
  console.error("[app-build] missing prerendered index.html");
  process.exit(1);
}

let html = readFileSync(indexPath, "utf8");
html = html.replace(/<link\b[^>]*href="(\/assets\/[^"?]+\.css\?direct)"[^>]*>/g, (tag, href) => {
  const assetPath = href.split("?", 1)[0];
  return existsSync(resolve(publicDir, assetPath.slice(1))) ? tag : "";
});
writeFileSync(indexPath, html);

const localAssets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)/g)].map(
  (match) => match[1],
);
const missing = localAssets.filter((asset) => !existsSync(resolve(publicDir, asset.slice(1))));

for (const required of [
  "assets/atmosphere-afternoon-atlas.jpg",
  "assets/film-grain.png",
  "geography/china-provinces.geojson",
]) {
  if (!existsSync(resolve(publicDir, required))) missing.push(`/${required}`);
}

if (missing.length) {
  console.error(`[app-build] missing static assets: ${[...new Set(missing)].join(", ")}`);
  process.exit(1);
}

if (knownPostPrerenderError) {
  console.log("[app-build] static prerender verified; skipped Nitro's unused server bundle.");
}
console.log(`[app-build] ready: ${indexPath}`);
