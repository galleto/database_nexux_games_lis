/**
 * Genera docs/manual/MANUAL_NEXUS_GAMES.pdf a partir de docs/manual/MANUAL.md.
 * Requiere: npm i marked mermaid playwright  (en cualquier carpeta; usar NODE_PATH)
 * Uso: NODE_PATH=/ruta/node_modules node scripts/build-manual.js
 */
const fs = require('fs');
const path = require('path');
const { marked } = require('marked');
const { chromium } = require('playwright');

const DIR = path.resolve(__dirname, '../docs/manual');
const md = fs.readFileSync(path.join(DIR, 'MANUAL.md'), 'utf8');
const mermaidJs = require.resolve('mermaid/dist/mermaid.min.js');

const css = `
@page { size: Letter; margin: 22mm 20mm 20mm 20mm; }
html, body { margin: 0; padding: 0; }
body > :last-child { margin-bottom: 0; }
body { font-family: "IBM Plex Sans", "Segoe UI", Arial, sans-serif; font-size: 10.5pt; line-height: 1.5; color: #1b2230; }
h1 { font-size: 20pt; color: #0d121b; border-bottom: 3px solid #14b8a6; padding-bottom: 4px; margin-top: 0; }
h2 { font-size: 14pt; color: #0d121b; margin-top: 22px; border-bottom: 1px solid #d5dbe5; padding-bottom: 3px; }
h3 { font-size: 11.5pt; color: #134e4a; margin-top: 16px; }
table { border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 9pt; page-break-inside: avoid; }
th, td { border: 1px solid #ccd3de; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #eef2f6; }
code { font-family: "IBM Plex Mono", "DejaVu Sans Mono", monospace; font-size: 8.5pt; background: #f1f4f8; padding: 1px 3px; border-radius: 3px; }
pre { background: #0d121b; color: #e6ebf3; padding: 10px 12px; border-radius: 6px; overflow: hidden; white-space: pre-wrap; word-break: break-word; page-break-inside: avoid; }
pre code { background: none; color: inherit; padding: 0; }
pre.mermaid { background: #fff; color: #000; text-align: center; }
blockquote { border-left: 4px solid #f5b84b; background: #fff8eb; margin: 10px 0; padding: 6px 12px; }
h1, h2, h3 { break-after: avoid; page-break-after: avoid; }
p:has(> img) { break-inside: avoid; page-break-inside: avoid; }
img { display: block; max-width: 100%; max-height: 210mm; border: 1px solid #ccd3de; border-radius: 4px; margin: 4px 0 14px; page-break-inside: avoid; }
.salto { page-break-after: always; }
.portada { text-align: center; padding-top: 20mm; }
.portada p { margin: 4px 0; }
.portada .inst { font-size: 15pt; font-weight: 600; }
.portada .carrera { font-size: 12pt; color: #475066; margin-bottom: 26mm; }
.portada .materia { font-size: 14pt; font-weight: 600; }
.portada .unidad { font-size: 12pt; color: #475066; margin-bottom: 22mm; }
.portada .titulo { font-size: 38pt; letter-spacing: 6px; border: none; color: #0d121b; margin: 0; }
.portada .subtitulo { font-size: 12pt; color: #0f766e; letter-spacing: 1px; }
.portada .tipo { font-size: 11pt; margin-top: 10mm; margin-bottom: 24mm; font-style: italic; }
.portada table.datos { width: 75%; margin: 0 auto; font-size: 11pt; }
.portada table.datos td:first-child { font-weight: 600; width: 35%; background: #eef2f6; }
`;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Manual NEXUS GAMES</title>
<style>${css}</style></head><body>${marked.parse(md)}
<script src="file://${mermaidJs}"></script>
<script>mermaid.initialize({ startOnLoad: false, theme: 'neutral' });
mermaid.run().then(() => {
  document.querySelectorAll('script, .mermaidTooltip').forEach((el) => el.remove());
  document.body.dataset.ready = '1';
});</script></body></html>`;

(async () => {
  const htmlPath = path.join(DIR, '.manual-build.html');
  fs.writeFileSync(htmlPath, html);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + htmlPath);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  // Diagnostico: elementos al final del body (ayuda a detectar paginas en blanco)
  if (process.env.DEBUG_MANUAL) console.log(await page.evaluate(() =>
    [...document.body.children].slice(-4).map((e) => `${e.tagName}.${e.className} h=${e.getBoundingClientRect().height}`)));
  await page.pdf({
    path: path.join(DIR, 'MANUAL_NEXUS_GAMES.pdf'),
    format: 'Letter',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="font-size:8pt;color:#777;width:100%;text-align:center;">NEXUS GAMES · Manual técnico · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '20mm', bottom: '18mm', left: '18mm', right: '18mm' },
  });
  await browser.close();
  fs.unlinkSync(htmlPath);
  console.log('PDF generado: docs/manual/MANUAL_NEXUS_GAMES.pdf');
})().catch((e) => { console.error(e); process.exit(1); });
