import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openingTraces } from "@/components/brand/opening-traces";
import { launchScript } from "@/components/pwa/opening-handoff";

export const dynamic = "force-static";

export function GET() {
  const openingCss = readFileSync(join(process.cwd(), "src/app/opening.css"), "utf8");

  const traces = openingTraces.map(({ stroke, path }) =>
    `<path pathLength="1" stroke="${stroke}" d="${path}" />`,
  ).join("");

  return new Response(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#171717">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <title>Racha Fortalaka</title>
  <style>body{margin:0;background:#171717}${openingCss}</style>
</head>
<body>
  <main class="fk-opening-screen" aria-label="Racha Fortalaka">
    <svg aria-hidden="true" class="fk-opening-crest" data-draw="true" viewBox="0 0 192 192" width="136" height="136">
      <g class="fk-opening-trace" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${traces}</g>
      <image class="fk-opening-crest-image" href="/pwa/icon-192.png" width="192" height="192" />
    </svg>
    <div class="fk-opening-action"><a href="/">Abrir Fortalaka</a></div>
  </main>
  <script>${launchScript}</script>
</body>
</html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
