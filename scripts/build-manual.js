/**
 * Genera docs/manual/MANUAL_NEXUS_GAMES.pdf a partir de docs/manual/MANUAL.md (unica fuente).
 *
 * Requiere (en cualquier carpeta; usar NODE_PATH):
 *   npm i marked mermaid playwright pdf-lib
 *   npm i @fontsource/ibm-plex-sans @fontsource/ibm-plex-sans-condensed @fontsource/ibm-plex-mono   (opcional)
 * Uso: NODE_PATH=/ruta/node_modules node scripts/build-manual.js
 * Si existe `pdftotext` (poppler), el indice incluye numeros de pagina (pasadas hasta que coinciden).
 *
 * Convenciones del Markdown:
 *   <section class="portada">...</section>   portada (pagina sin encabezado ni numero)
 *   <!-- indice -->                           indice general, de figuras y de tablas
 *   # N. Titulo                               capitulo (inicia pagina)      ## N.M Titulo  seccion (en el indice)
 *   <p class="fig" id="f-x">Texto</p>         pie de figura numerado (despues de la imagen o diagrama)
 *   <p class="tab" id="t-x">Texto</p>         titulo de tabla numerado (antes de la tabla)
 *   [[f-x]] / [[t-x]]                          referencia: "figura N" / "tabla N"
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { marked } = require('marked');
const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');

const DIR = path.resolve(__dirname, '../docs/manual');
const OUT = path.join(DIR, 'MANUAL_NEXUS_GAMES.pdf');
const md = fs.readFileSync(path.join(DIR, 'MANUAL.md'), 'utf8');
const mermaidJs = require.resolve('mermaid/dist/mermaid.min.js');

// ---------- Paleta (identidad inspirada en Oracle) ----------
const C = { red: '#C74634', redDark: '#8F1D14', ink: '#161616', gray: '#303030', light: '#F2F2F2', white: '#FFFFFF', mute: '#6b6b6b', rule: '#d9d9d9' };

// ---------- Tipografias (IBM Plex, licencia OFL). Si no estan instaladas se usa la fuente del sistema ----------
function fontFaces() {
  const faces = [];
  const add = (pkg, family, weight, style = 'normal') => {
    try {
      const dir = path.dirname(require.resolve(`${pkg}/package.json`));
      const slug = pkg.split('/')[1];
      const file = path.join(dir, 'files', `${slug}-latin-${weight}-${style}.woff2`);
      if (fs.existsSync(file)) faces.push(`@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url("file://${file}") format("woff2");}`);
    } catch { /* paquete no instalado */ }
  };
  for (const w of [400, 500, 600, 700]) { add('@fontsource/ibm-plex-sans', 'Plex Sans', w); }
  add('@fontsource/ibm-plex-sans', 'Plex Sans', 400, 'italic');
  for (const w of [500, 600, 700]) add('@fontsource/ibm-plex-sans-condensed', 'Plex Condensed', w);
  for (const w of [400, 500]) add('@fontsource/ibm-plex-mono', 'Plex Mono', w);
  return faces.join('\n');
}

const SANS = '"Plex Sans", "DejaVu Sans", Arial, sans-serif';
const COND = '"Plex Condensed", "Plex Sans", "DejaVu Sans Condensed", Arial, sans-serif';
const MONO = '"Plex Mono", "DejaVu Sans Mono", monospace';

const baseCss = `
${fontFaces()}
html, body { margin: 0; padding: 0; }
body { font-family: ${SANS}; font-size: 10.5pt; line-height: 1.55; color: ${C.gray}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

const bodyCss = `
@page { size: Letter; margin: 24mm 20mm 21mm 20mm; }
p { margin: 0 0 8px; orphans: 3; widows: 3; }
a { color: ${C.redDark}; text-decoration: none; word-break: break-word; }
strong { color: ${C.ink}; font-weight: 600; }
ul, ol { margin: 0 0 9px; padding-left: 20px; } li { margin: 2px 0; }

/* Capitulos */
.capitulo { break-before: page; margin: 0 0 18px; padding-top: 6mm; }
.capitulo .num { font-family: ${COND}; font-weight: 700; font-size: 44pt; line-height: 1; color: ${C.red}; letter-spacing: -1px; }
.capitulo h1 { font-family: ${COND}; font-weight: 600; font-size: 25pt; line-height: 1.15; color: ${C.red}; margin: 4px 0 10px; }
.capitulo .regla { width: 34mm; height: 2.2pt; background: ${C.red}; }
h2 { font-family: ${COND}; font-weight: 600; font-size: 15pt; color: ${C.ink}; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 0.75pt solid ${C.rule}; }
h2 .sec { color: ${C.red}; margin-right: 6px; }
h3 { font-size: 11.5pt; font-weight: 600; color: ${C.gray}; margin: 16px 0 6px; }
h2, h3, .capitulo { break-after: avoid; }
h2 + *, h3 + * { break-before: avoid; }

/* Tablas */
table { border-collapse: collapse; width: 100%; margin: 4px 0 14px; font-size: 9.3pt; line-height: 1.4; }
thead { display: table-header-group; }
th { background: ${C.ink}; color: ${C.white}; font-weight: 600; text-align: left; padding: 6px 8px; border-bottom: 2pt solid ${C.red}; }
td { padding: 5px 8px; border-bottom: 0.6pt solid ${C.rule}; vertical-align: top; }
tbody tr:nth-child(even) td { background: #f7f7f7; }
tr { break-inside: avoid; }
td code, th code { font-size: 8.4pt; }
td a { white-space: nowrap; }

/* Titulos de tabla y pies de figura */
p.tab { font-size: 9pt; color: ${C.gray}; margin: 12px 0 4px; break-after: avoid; }
p.fig { font-size: 9pt; color: ${C.mute}; margin: 6px 0 16px; text-align: left; break-before: avoid; }
p.tab .lbl, p.fig .lbl { font-weight: 700; color: ${C.red}; margin-right: 4px; }

/* Codigo */
code { font-family: ${MONO}; font-size: 8.8pt; background: ${C.light}; color: ${C.ink}; padding: 0.5px 3px; border-radius: 2px; }
pre { background: ${C.ink}; color: #e8e8e8; padding: 10px 13px; border-left: 3pt solid ${C.red}; border-radius: 0 3px 3px 0; margin: 6px 0 14px; white-space: pre-wrap; word-break: break-word; break-inside: avoid; line-height: 1.45; }
pre code { background: none; color: inherit; padding: 0; font-size: 8.5pt; }
.k { color: #ff9e8f; font-weight: 500; } .s { color: #b9d989; } .c { color: #9a9a9a; font-style: italic; } .n { color: #8fc7ff; }

/* Notas */
blockquote { margin: 10px 0 14px; padding: 8px 12px; background: ${C.light}; border-left: 3pt solid ${C.red}; break-inside: avoid; }
blockquote p:last-child { margin-bottom: 0; }

/* Imagenes */
p:has(> img) { margin: 8px 0 0; text-align: center; break-inside: avoid; break-after: avoid; }
img { display: block; margin: 0 auto; max-width: 100%; max-height: 96mm; width: auto; height: auto; border: 0.75pt solid #c8c8c8; }
img[alt*="movil" i] { max-height: 190mm; }

/* Diagramas Mermaid */
pre.mermaid { background: ${C.white}; border: 0.75pt solid ${C.rule}; border-left: 0.75pt solid ${C.rule}; border-radius: 3px; padding: 12px; text-align: center; color: ${C.ink}; margin: 8px 0 0; }
pre.mermaid svg { max-width: 100%; max-height: 112mm; height: auto; }
pre.mermaid.er { break-inside: avoid; padding: 6px; }
.salto { break-before: page; height: 0; margin: 0; }
pre.mermaid.er svg { max-height: 205mm; }
p.formula { text-align: center; font-size: 12pt; margin: 8px 0 12px; font-variant-numeric: tabular-nums; }

/* Diagrama de arquitectura (HTML) */
.arq { border: 0.75pt solid ${C.rule}; border-radius: 3px; padding: 12px 12px 10px; margin: 8px 0 0; break-inside: avoid; }
.arq .usuario { text-align: center; font-size: 9pt; color: ${C.gray}; margin-bottom: 6px; }
.arq .usuario b { display: inline-block; background: ${C.light}; border: 0.75pt solid ${C.rule}; padding: 3px 12px; border-radius: 12px; color: ${C.ink}; }
.arq .bajada { text-align: center; color: ${C.red}; font-size: 8.5pt; margin: 2px 0 6px; }
.arq .fila { display: grid; grid-template-columns: 1fr 9mm 1fr 9mm 1fr; align-items: stretch; }
.arq .flecha { display: flex; align-items: center; justify-content: center; color: ${C.red}; font-size: 15pt; }
.arq .srv { border: 0.75pt solid #bdbdbd; border-top: 3pt solid ${C.ink}; padding: 8px 9px; font-size: 8.6pt; line-height: 1.4; background: ${C.white}; }
.arq .srv.db { border-top-color: ${C.red}; background: #fdf6f5; }
.arq .srv h4 { margin: 0; font-family: ${COND}; font-size: 11.5pt; color: ${C.ink}; }
.arq .srv .tec { color: ${C.red}; font-weight: 600; font-size: 8.2pt; margin: 1px 0 5px; }
.arq .srv .ent { font-size: 7.9pt; color: ${C.mute}; border-top: 0.6pt dashed ${C.rule}; margin-top: 6px; padding-top: 4px; }
.arq .srv ul { padding-left: 13px; margin: 0; } .arq .srv li { margin: 1px 0; }

/* Capas de seguridad (HTML) */
.capas { margin: 8px 0 0; break-inside: avoid; }
.capas div { display: grid; grid-template-columns: 44mm 1fr; border-left: 3pt solid ${C.red}; margin: 0 0 3px; background: ${C.light}; font-size: 9pt; }
.capas div b { background: ${C.ink}; color: ${C.white}; padding: 6px 9px; font-weight: 600; }
.capas div span { padding: 6px 9px; }

/* Indice */
.indice h1.titulo-indice { font-family: ${COND}; font-weight: 600; font-size: 25pt; color: ${C.red}; margin: 6mm 0 4px; }
.indice .regla { width: 34mm; height: 2.2pt; background: ${C.red}; margin-bottom: 16px; }
.toc { list-style: none; padding: 0; margin: 0 0 18px; }
.toc li { display: flex; align-items: baseline; gap: 6px; margin: 0; }
.toc li.l1 { font-weight: 600; color: ${C.ink}; margin-top: 7px; font-size: 10.5pt; }
.toc li.l2 { padding-left: 22px; color: ${C.gray}; font-size: 9.5pt; }
.toc .n { color: ${C.red}; min-width: 16px; font-family: ${SANS}; font-weight: 700; }
.toc li.l2 .n { color: ${C.mute}; font-weight: 500; min-width: 26px; }
.toc .t { flex: 0 1 auto; }
.toc .dots { flex: 1 1 auto; border-bottom: 0.8pt dotted #a8a8a8; transform: translateY(-3px); min-width: 10mm; }
.toc .p { min-width: 18px; text-align: right; font-variant-numeric: tabular-nums; }
.indice h2 { border: none; margin-top: 16px; }
.pg-mark { display: inline-block; width: 0; height: 0; overflow: visible; vertical-align: top; font-size: 1px; color: #fff; line-height: 0; white-space: nowrap; }
`;

const coverCss = `
@page { size: Letter; margin: 0; }
.portada { position: relative; width: 215.9mm; height: 279.4mm; overflow: hidden; background: ${C.white}; }
.portada .barra { position: absolute; left: 0; top: 0; bottom: 0; width: 7mm; background: ${C.red}; }
.portada .p-top { position: absolute; left: 24mm; right: 22mm; top: 22mm; color: ${C.gray}; font-size: 11pt; line-height: 1.45; }
.portada .p-top .inst { font-family: ${COND}; font-size: 15pt; font-weight: 600; color: ${C.ink}; }
.portada .p-top .carrera { margin-top: 2px; color: ${C.gray}; }
.portada .p-main { position: absolute; left: 24mm; right: 22mm; top: 72mm; }
.portada .materia { font-size: 11.5pt; color: ${C.gray}; margin: 0 0 10mm; }
.portada .materia b { color: ${C.ink}; font-weight: 600; }
.portada .etiqueta { font-size: 10pt; color: ${C.red}; font-weight: 600; margin: 0 0 3mm; }
.portada h1 { font-family: ${COND}; font-weight: 700; font-size: 58pt; line-height: 0.95; color: ${C.ink}; margin: 0; letter-spacing: -0.5px; }
.portada .regla { width: 40mm; height: 3pt; background: ${C.red}; margin: 7mm 0 6mm; }
.portada .sub { font-family: ${COND}; font-size: 17pt; font-weight: 500; color: ${C.gray}; margin: 0 0 3mm; line-height: 1.25; max-width: 150mm; }
.portada .desc { font-size: 10.5pt; color: ${C.mute}; margin: 0; max-width: 140mm; }
.portada .p-band { position: absolute; left: 7mm; right: 0; bottom: 0; height: 92mm; background: ${C.ink}; color: ${C.white}; border-top: 2.5pt solid ${C.red}; }
.portada .p-band svg { position: absolute; left: 17mm; top: 11mm; width: 176mm; height: 34mm; }
.portada .datos { position: absolute; left: 17mm; right: 15mm; bottom: 14mm; display: grid; grid-template-columns: 1.3fr 1fr; gap: 10mm; font-size: 10.5pt; line-height: 1.5; }
.portada .datos .lbl { display: block; color: #ff9e8f; font-size: 8.5pt; font-weight: 600; margin-bottom: 2px; }
`;

// ---------- Utilidades ----------
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SQL_KW = 'SELECT|FROM|WHERE|JOIN|LEFT|ON|AND|OR|NOT|NULL|IS|AS|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|SEQUENCE|TRIGGER|OR REPLACE|BEFORE|AFTER|FOR|EACH|ROW|WHEN|BEGIN|END|CONSTRAINT|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|CHECK|DEFAULT|NUMBER|VARCHAR2|DATE|RETURNING|GROUP|BY|ORDER|COUNT|SUM|NVL|CASE|THEN|ELSE|LIKE|UPPER|START|WITH|INCREMENT|NOCACHE|DUAL|EXISTS|HAVING|GRANT|USER|IDENTIFIED|QUOTA|ALTER|SESSION|COMMIT|ROLLBACK|FETCH|FIRST|ROWS|ONLY|SYSDATE|SYSTIMESTAMP|REGEXP_LIKE|SYS_CONTEXT';
const kwRe = new RegExp(`\\b(${SQL_KW})\\b`, 'g');
function hlSql(code) {
  return code.split('\n').map((line) => {
    let cmt = '';
    const i = line.indexOf('--');
    if (i >= 0) { cmt = `<span class="c">${line.slice(i)}</span>`; line = line.slice(0, i); }
    const strs = [];
    line = line.replace(/&#39;.*?&#39;/g, (m) => { strs.push(m); return `\u0000${strs.length - 1}\u0000`; });
    line = line.replace(kwRe, '<span class="k">$1</span>').replace(/(:[a-zA-Z_]+)/g, '<span class="n">$1</span>');
    line = line.replace(/\u0000(\d+)\u0000/g, (_, n) => `<span class="s">${strs[n]}</span>`);
    return line + cmt;
  }).join('\n');
}
function hlTs(code) {
  return code.split('\n').map((line) => {
    const i = line.search(/(^|\s)\/\//);
    return i >= 0 ? `${line.slice(0, i)}<span class="c">${line.slice(i)}</span>` : line;
  }).join('\n');
}

// ---------- Transformacion del Markdown ----------
function build(pages) {
  const coverMatch = md.match(/<section class="portada">[\s\S]*?<\/section>/);
  const cover = coverMatch ? coverMatch[0] : '';
  let body = marked.parse(md.replace(cover, ''));

  // Numeracion de figuras y tablas, en orden de aparicion
  const nums = {}; const figs = []; const tabs = [];
  body = body.replace(/<p class="(fig|tab)" id="([^"]+)">([\s\S]*?)<\/p>/g, (_, kind, id, text) => {
    const list = kind === 'fig' ? figs : tabs;
    list.push({ id, text: strip(text) });
    nums[id] = list.length;
    return `<p class="${kind}" id="${id}"><span class="lbl">${kind === 'fig' ? 'Figura' : 'Tabla'} ${list.length}.</span>${text}</p>`;
  });
  body = body.replace(/\[\[([ft]-[\w-]+)\]\]/g, (m, id) => {
    if (!nums[id]) throw new Error(`Referencia sin destino: ${m}`);
    return `${id.startsWith('f-') ? 'figura' : 'tabla'} ${nums[id]}`;
  });

  // Capitulos (h1) y secciones (h2), con marcas invisibles para localizar su pagina
  const toc = []; let k = 0;
  // Un solo recorrido en orden del documento: el indice conserva el orden capitulo -> secciones
  body = body.replace(/<h([12])>([\s\S]*?)<\/h\1>/g, (whole, lvl, inner) => {
    const mark = () => `<span class="pg-mark">@@P${k}@@</span>`;
    let m;
    if (lvl === '1' && (m = inner.match(/^(\d+)\.\s*([\s\S]*)$/))) {
      const html = `<div class="capitulo">${mark()}<div class="num">${m[1].padStart(2, '0')}</div><h1>${m[2]}</h1><div class="regla"></div></div>`;
      toc.push({ lvl: 1, n: m[1], t: strip(m[2]), k: k++ }); return html;
    }
    if (lvl === '1' && /^Anexos?/.test(inner)) {
      const html = `<div class="capitulo">${mark()}<h1>${inner}</h1><div class="regla"></div></div>`;
      toc.push({ lvl: 1, n: '', t: strip(inner), k: k++ }); return html;
    }
    if (lvl === '2' && (m = inner.match(/^(\d+\.\d+)\s+([\s\S]*)$/))) {
      const html = `<h2>${mark()}<span class="sec">${m[1]}</span>${m[2]}</h2>`;
      toc.push({ lvl: 2, n: m[1], t: strip(m[2]), k: k++ }); return html;
    }
    if (lvl === '2' && /^Anexo [A-Z]/.test(inner)) {
      const html = `<h2>${mark()}${inner}</h2>`;
      toc.push({ lvl: 2, n: '', t: strip(inner), k: k++ }); return html;
    }
    return whole;
  });
  toc.sort((a, b) => a.k - b.k);

  // Resaltado de codigo
  body = body.replace(/<pre><code class="language-sql">([\s\S]*?)<\/code><\/pre>/g, (_, c) => `<pre><code class="language-sql">${hlSql(c)}</code></pre>`);
  body = body.replace(/<pre><code class="language-(ts|js|bash|dotenv)">([\s\S]*?)<\/code><\/pre>/g, (_, l, c) => `<pre><code class="language-${l}">${l === 'bash' || l === 'dotenv' ? c.replace(/(^|\s)(#.*)$/gm, '$1<span class="c">$2</span>') : hlTs(c)}</code></pre>`);

  // Indice
  // Chromium puede pintar la marca en la pagina anterior cuando empuja el titulo a la siguiente
  // (break-after: avoid). Si el texto visible no esta en la pagina de la marca y si en la siguiente, se usa esa.
  const settle = (p, key) => {
    if (!p || !pages.texts || !key) return p;
    const norm = key.replace(/\s+/g, '');
    return !pages.texts[p - 1]?.includes(norm) && pages.texts[p]?.includes(norm) ? p + 1 : p;
  };
  const pg = (e) => (pages && pages[e.k] ? String(settle(pages[e.k], e.lvl === 2 && e.n ? `${e.n} ${e.t}` : e.t)) : '');
  const li = (e) => `<li class="l${e.lvl}"><span class="n">${e.n}</span><span class="t">${esc(e.t)}</span><span class="dots"></span><span class="p">${pg(e)}</span></li>`;
  const figPage = (id) => {
    if (!pages) return '';
    const list = id.startsWith('f-') ? figs : tabs; const i = list.findIndex((x) => x.id === id);
    const key = `${id.startsWith('f-') ? 'Figura' : 'Tabla'} ${i + 1}.${list[i].text.slice(0, 40)}`;
    const p = settle(pages[`fig:${id}`], key); return p ? String(p) : '';
  };
  const indice = `<div class="indice"><span class="pg-mark">@@PINDICE@@</span><h1 class="titulo-indice">Índice</h1><div class="regla"></div>
<ul class="toc">${toc.map(li).join('')}</ul>
<h2>Índice de figuras</h2><ul class="toc">${figs.map((f, i) => `<li class="l2"><span class="n">${i + 1}</span><span class="t">${esc(f.text)}</span><span class="dots"></span><span class="p">${figPage(f.id)}</span></li>`).join('')}</ul>
<h2>Índice de tablas</h2><ul class="toc">${tabs.map((t, i) => `<li class="l2"><span class="n">${i + 1}</span><span class="t">${esc(t.text)}</span><span class="dots"></span><span class="p">${figPage(t.id)}</span></li>`).join('')}</ul></div>`;
  body = body.replace(/<!--\s*indice\s*-->/, indice);

  // Marcas de pagina para figuras y tablas
  body = body.replace(/<p class="(fig|tab)" id="([^"]+)">/g, (m, _k, id) => `${m}<span class="pg-mark">@@F${id}@@</span>`);

  // En la pasada final se quitan las marcas: son absolutas y de tamano cero, asi que no mueven nada
  // Las marcas se conservan en todas las pasadas (invisibles): asi la maquetacion medida es la misma que la final

  const mermaidInit = {
    startOnLoad: false, theme: 'base', securityLevel: 'loose',
    fontFamily: 'Plex Sans, DejaVu Sans, Arial, sans-serif',
    themeVariables: {
      fontFamily: 'Plex Sans, DejaVu Sans, Arial, sans-serif', fontSize: '16px',
      primaryColor: C.light, primaryTextColor: C.ink, primaryBorderColor: C.gray, lineColor: C.gray,
      secondaryColor: '#fdf6f5', tertiaryColor: C.white,
      actorBkg: C.ink, actorBorder: C.ink, actorTextColor: C.white, actorLineColor: '#9a9a9a',
      signalColor: C.gray, signalTextColor: C.ink, labelBoxBkgColor: C.light, labelBoxBorderColor: C.gray,
      noteBkgColor: '#fdf0ee', noteBorderColor: C.red, noteTextColor: C.ink,
      sequenceNumberColor: C.white, activationBkgColor: '#fdf0ee', activationBorderColor: C.red,
      attributeBackgroundColorOdd: C.white, attributeBackgroundColorEven: C.light,
      edgeLabelBackground: C.white, clusterBkg: '#fafafa', clusterBorder: C.rule,
    },
    sequence: { useMaxWidth: true, mirrorActors: false, boxMargin: 8, messageMargin: 34, noteMargin: 8, actorMargin: 40, width: 120, diagramMarginX: 8, messageFontSize: 17, noteFontSize: 16, actorFontSize: 17, wrap: false },
    flowchart: { useMaxWidth: true, htmlLabels: true, padding: 12, nodeSpacing: 40, rankSpacing: 46 },
    er: { useMaxWidth: true },
  };

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>NEXUS GAMES · Manual técnico</title>
<style>${baseCss}${bodyCss}</style></head><body>${body}
<script src="file://${mermaidJs}"></script>
<script>
mermaid.initialize(${JSON.stringify(mermaidInit)});
// Las fuentes deben estar cargadas antes de medir el texto de los diagramas (evita texto encimado)
document.fonts.ready.then(() => mermaid.run()).then(() => {
  document.querySelectorAll('script, .mermaidTooltip').forEach((el) => el.remove());
  document.querySelectorAll('pre.mermaid svg[style*="max-width"]').forEach((s) => { s.style.maxWidth = '100%'; });
  document.body.dataset.ready = '1';
}).catch((e) => { document.body.dataset.error = String(e); });
</script></body></html>`;

  const coverHtml = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Portada</title>
<style>${baseCss}${coverCss}</style></head><body>${cover}<script>document.fonts.ready.then(()=>{document.body.dataset.ready='1'});</script></body></html>`;
  return { html, coverHtml, toc, figs, tabs };
}

const headerTemplate = `<div style="width:100%;margin:0 20mm;padding-bottom:3px;border-bottom:0.5pt solid ${C.red};display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-size:7.5pt;color:#555;">
<span><b style="color:${C.ink}">NEXUS GAMES</b> · Manual técnico de implementación</span><span>Oracle Autonomous Database · Oracle Cloud Infrastructure</span></div>`;
const footerTemplate = `<div style="width:100%;margin:0 20mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-size:7.5pt;color:#777;">
<span>Taller de Base de Datos · Unidad 6 · Instituto Tecnológico de Saltillo</span><span><b style="color:${C.red}"><span class="pageNumber"></span></b> / <span class="totalPages"></span></span></div>`;

async function renderPdf(browser, html, file, withHeader) {
  const htmlPath = path.join(DIR, `.manual-build-${withHeader ? 'cuerpo' : 'portada'}.html`);
  fs.writeFileSync(htmlPath, html);
  const page = await browser.newPage();
  try {
    await page.goto('file://' + htmlPath);
    await page.waitForFunction(() => document.body.dataset.ready === '1' || document.body.dataset.error, null, { timeout: 60000 });
    const err = await page.evaluate(() => document.body.dataset.error);
    if (err) throw new Error('Mermaid: ' + err);
    const opts = withHeader
      ? { displayHeaderFooter: true, headerTemplate, footerTemplate, margin: { top: '24mm', bottom: '21mm', left: '20mm', right: '20mm' } }
      : { displayHeaderFooter: false, margin: { top: 0, bottom: 0, left: 0, right: 0 } };
    await page.pdf({ path: file, format: 'Letter', printBackground: true, preferCSSPageSize: false, ...opts });
  } finally {
    await page.close();
    fs.unlinkSync(htmlPath);
  }
}

function findPages(pdfFile) {
  try {
    const text = execFileSync('pdftotext', ['-raw', pdfFile, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const pages = {};
    const texts = [];
    text.split('\f').forEach((raw, i) => {
      texts[i] = raw.replace(/\s+/g, '');
      // Con letra de 1 px, pdftotext separa los caracteres de la marca con espacios
      const t = raw.replace(/@@([^@]{0,200})@@/g, (_, x) => `@@${x.replace(/\s+/g, '')}@@`);
      for (const m of t.matchAll(/@@P(\d+)@@/g)) pages[m[1]] ??= i + 1;
      for (const m of t.matchAll(/@@F([\w-]+)@@/g)) pages[`fig:${m[1]}`] ??= i + 1;
    });
    Object.defineProperty(pages, 'texts', { value: texts, enumerable: false });
    return pages;
  } catch {
    console.warn('Aviso: pdftotext no disponible; el indice se genera sin numeros de pagina.');
    return null;
  }
}

(async () => {
  const browser = await chromium.launch();
  const tmpCover = path.join(DIR, '.portada.pdf');
  const tmpBody = path.join(DIR, '.cuerpo.pdf');
  try {
    // Pasada 1: localizar paginas. Pasada 2: indice con numeros (el formato del indice no cambia el flujo).
    // Se repite hasta que los numeros del indice coinciden con las paginas reales (maximo 4 pasadas)
    let built = build(null);
    await renderPdf(browser, built.html, tmpBody, true);
    let pages = findPages(tmpBody);
    for (let pass = 2; pages && pass <= 4; pass++) {
      built = build(pages);
      await renderPdf(browser, built.html, tmpBody, true);
      const now = findPages(tmpBody);
      const same = JSON.stringify(now) === JSON.stringify(pages);
      pages = now;
      if (same) break;
      if (pass === 4) console.warn('Aviso: el indice no se estabilizo tras 4 pasadas.');
    }
    if (pages) {
      const missing = built.toc.filter((e) => !pages[e.k]).length;
      if (missing) console.warn(`Aviso: ${missing} entradas del indice sin pagina localizada.`);
    }
    await renderPdf(browser, built.coverHtml, tmpCover, false);

    // Portada (sin encabezado ni numero) + cuerpo
    const out = await PDFDocument.create();
    for (const f of [tmpCover, tmpBody]) {
      const src = await PDFDocument.load(fs.readFileSync(f));
      (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
    }
    out.setTitle('NEXUS GAMES · Manual técnico de implementación');
    out.setAuthor('Gael Adrián Godina Guerrero; Ximena Abigail Martínez Zapata');
    out.setSubject('Taller de Base de Datos · Unidad 6 · Oracle Autonomous Database');
    out.setKeywords(['Oracle', 'Autonomous Database', 'OCI', 'node-oracledb', 'Next.js', 'Express']);
    out.setCreator('scripts/build-manual.js');
    out.setProducer('Playwright + pdf-lib');
    fs.writeFileSync(OUT, await out.save());
    console.log(`PDF generado: docs/manual/MANUAL_NEXUS_GAMES.pdf (${out.getPageCount()} páginas; ${built.figs.length} figuras, ${built.tabs.length} tablas)`);
  } finally {
    await browser.close();
    if (!process.env.KEEP_TMP) for (const f of [tmpCover, tmpBody]) if (fs.existsSync(f)) fs.unlinkSync(f);
  }
})().catch((e) => { console.error(e); process.exit(1); });
