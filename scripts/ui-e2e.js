/**
 * Prueba de la interfaz de punta a punta (Playwright): usa la aplicacion como
 * un usuario y, despues de cada operacion, consulta Oracle DIRECTAMENTE (sin
 * pasar por la API) para confirmar el cambio.
 *
 * Variables:
 *   BASE       URL del frontend              (por defecto http://localhost:3000)
 *   OUT        carpeta de capturas           (por defecto docs/screenshots/v2/)
 *   DB_TARGET  local | cloud                 (donde se verifica en Oracle; por defecto local)
 *   READONLY   1 = no escribe en la base: captura formularios y confirmaciones y los cancela
 *
 * - local: verifica con SQL*Plus en el contenedor nexus-oracle (backend/.env).
 * - cloud: verifica con backend/scripts/db-query.ts (solo SELECT, como NEXUS_APP).
 * Unico registro que crea: SKU NX-TEST-UI-hhmmss, que se elimina siempre al final.
 * Credenciales de Basic Auth: APP_USER/APP_PASSWORD de frontend/.env.local (no se imprimen).
 *
 * Requiere: npm i playwright (usar NODE_PATH si esta instalado en otra carpeta).
 */
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BASE = (process.env.BASE || 'http://localhost:3000').replace(/\/$/, '');
const OUT = path.resolve(process.env.OUT || path.join(ROOT, 'docs/screenshots/v2')) + '/';
const TARGET = process.env.DB_TARGET || 'local';
const WRITES = process.env.READONLY !== '1';
const SKU = 'NX-TEST-UI-' + new Date().toTimeString().slice(0, 8).replace(/:/g, '');

function readEnv(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs.readFileSync(file, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^'(.*)'$/, '$1')]; }),
  );
}

const fe = readEnv(path.join(ROOT, 'frontend/.env.local'));
const httpCredentials = fe.APP_USER && fe.APP_PASSWORD ? { username: fe.APP_USER, password: fe.APP_PASSWORD } : undefined;

/** SELECT directo en Oracle (sin la API). */
function oracle(sql) {
  if (TARGET === 'cloud') {
    return execSync(`./node_modules/.bin/tsx scripts/db-query.ts ${JSON.stringify(sql)}`, {
      cwd: path.join(ROOT, 'backend'), env: { ...process.env, DB_ENV: 'cloud' },
    }).toString().trim();
  }
  const PW = readEnv(path.join(ROOT, 'backend/.env')).DB_PASSWORD;
  return execSync(
    `docker exec -i -e PW nexus-oracle bash -c 'sqlplus -s "NEXUS_APP/$PW@localhost:1521/XEPDB1"'`,
    { input: `SET PAGESIZE 0 FEEDBACK OFF HEADING OFF\n${sql};\nEXIT\n`, env: { ...process.env, PW } },
  ).toString().trim().replace(/\s+/g, ' ');
}

const ok = (msg) => console.log(`[OK] ${msg}`);
const shot = (page, name) => page.screenshot({ path: OUT + name });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log(`UI E2E -> ${BASE} | verificacion en Oracle ${TARGET} | ${WRITES ? 'con escrituras (SKU ' + SKU + ')' : 'SOLO LECTURA'}`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, httpCredentials });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const dlg = page.locator('dialog[open]');
  let created = false;

  try {
    // Inicio: estado verificado e indicadores calculados en Oracle
    await page.goto(BASE + '/');
    await page.getByText('Oracle conectado').first().waitFor({ timeout: 90000 });
    await page.getByRole('heading', { name: 'Por reabastecer' }).waitFor();
    await page.waitForTimeout(600);
    await shot(page, '01-inicio.png');
    ok('Inicio cargado; estado "Oracle conectado" verificado por /api/health');

    // SELECT: catalogo; el conteo de la interfaz coincide con COUNT(*) en Oracle
    await page.goto(BASE + '/productos');
    const counter = page.getByText(/^\d+ de \d+ productos?$/);
    await counter.waitFor();
    const total = Number((await counter.innerText()).split(' de ')[1].split(' ')[0]);
    const dbTotal = Number(oracle('SELECT COUNT(*) FROM PRODUCTOS'));
    if (total !== dbTotal) throw new Error(`La interfaz muestra ${total} productos y Oracle tiene ${dbTotal}`);
    await page.waitForTimeout(400);
    await shot(page, '02-catalogo.png');
    ok(`SELECT: catalogo con ${total} productos = SELECT COUNT(*) en Oracle (${dbTotal})`);

    await page.getByRole('button', { name: 'Vista de tabla' }).click();
    await page.getByRole('columnheader', { name: 'SKU' }).waitFor();
    await shot(page, '03-catalogo-tabla.png');
    await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
    ok('Vista de tabla con ID, SKU, categoria, plataforma, precio, stock y fecha');

    // Busqueda en Oracle (LIKE con bind variable): primera palabra del primer producto
    const firstName = (await page.locator('article h3').first().innerText()).trim();
    const term = firstName.split(/\s+/)[0];
    await page.getByPlaceholder('Buscar por nombre o SKU').fill(term);
    await page.waitForTimeout(400);
    await counter.waitFor();
    const found = Number((await counter.innerText()).split(' de ')[1].split(' ')[0]);
    const dbFound = Number(oracle(`SELECT COUNT(*) FROM PRODUCTOS WHERE UPPER(NOMBRE) LIKE '%'||UPPER('${term.replace(/'/g, "''")}')||'%' OR UPPER(SKU) LIKE '%'||UPPER('${term.replace(/'/g, "''")}')||'%'`));
    if (found !== dbFound) throw new Error(`Busqueda "${term}": interfaz ${found}, Oracle ${dbFound}`);
    await shot(page, '04-busqueda.png');
    ok(`Busqueda "${term}": ${found} resultado(s) = Oracle (${dbFound})`);
    await page.getByPlaceholder('Buscar por nombre o SKU').fill('');

    // Filtro por plataforma (en el navegador, sobre la lista recibida)
    const chips = page.getByRole('group', { name: 'Filtrar por plataforma' }).getByRole('button');
    const platformName = (await chips.nth(1).innerText()).trim();
    await chips.nth(1).click();
    await page.waitForTimeout(300);
    const filtered = Number((await counter.innerText()).split(' de ')[0]);
    const dbFiltered = Number(oracle(`SELECT COUNT(*) FROM PRODUCTOS P JOIN PLATAFORMAS PL ON PL.ID_PLATAFORMA = P.ID_PLATAFORMA WHERE PL.NOMBRE = '${platformName.replace(/'/g, "''")}'`));
    if (filtered !== dbFiltered) throw new Error(`Filtro ${platformName}: interfaz ${filtered}, Oracle ${dbFiltered}`);
    await shot(page, '05-filtro-plataforma.png');
    await chips.nth(0).click();
    ok(`Filtro "${platformName}": ${filtered} producto(s) = Oracle (${dbFiltered})`);

    // Validacion del formulario (sin enviar a la API)
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    await dlg.getByRole('button', { name: 'Registrar producto' }).click();
    await dlg.getByText('Escribe el nombre del videojuego.').waitFor();
    await shot(page, '06-validacion-formulario.png');
    ok('Validacion de campos visible en el formulario');

    if (WRITES) {
      // INSERT
      await dlg.getByLabel('Nombre del videojuego').fill('Prueba de interfaz NEXUS');
      await dlg.getByLabel('SKU', { exact: true }).fill(SKU);
      await dlg.getByLabel('Precio (MXN)').fill('1599.90');
      await dlg.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
      await dlg.getByLabel('Plataforma', { exact: true }).selectOption({ index: 1 });
      await dlg.getByLabel('Existencias').fill('15');
      await dlg.getByLabel('Stock mínimo').fill('5');
      await shot(page, '07-insert-formulario.png');
      await dlg.getByRole('button', { name: 'Registrar producto' }).click();
      await page.getByText(/registrado con ID/).waitFor();
      created = true;
      await page.getByPlaceholder('Buscar por nombre o SKU').fill(SKU);
      await page.getByText('1 de 1 producto').waitFor();
      await shot(page, '08-insert-exito.png');
      ok('INSERT por la interfaz. Oracle: ' + oracle(`SELECT ID_PRODUCTO||' | '||SKU||' | '||NOMBRE||' | '||PRECIO||' | '||STOCK FROM PRODUCTOS WHERE SKU='${SKU}'`));

      // Error de Oracle (UNIQUE, ORA-00001) traducido en la interfaz
      await page.getByRole('button', { name: 'Nuevo producto' }).click();
      await dlg.getByLabel('Nombre del videojuego').fill('Duplicado');
      await dlg.getByLabel('SKU', { exact: true }).fill(SKU);
      await dlg.getByLabel('Precio (MXN)').fill('10');
      await dlg.getByLabel('Categoría', { exact: true }).selectOption({ index: 1 });
      await dlg.getByLabel('Plataforma', { exact: true }).selectOption({ index: 1 });
      await dlg.getByRole('button', { name: 'Registrar producto' }).click();
      await dlg.getByText(/Ya existe un registro/).waitFor();
      await shot(page, '09-error-sku-duplicado.png');
      await dlg.getByRole('button', { name: 'Cancelar' }).click();
      ok('Error ORA-00001 (SKU duplicado) traducido y mostrado');

      // UPDATE
      await page.getByRole('button', { name: 'Editar Prueba de interfaz NEXUS' }).last().click();
      await dlg.getByLabel('Nombre del videojuego').fill('Prueba de interfaz NEXUS Deluxe');
      await dlg.getByLabel('Precio (MXN)').fill('1899');
      await dlg.getByLabel('Existencias').fill('40');
      await shot(page, '10-update-formulario.png');
      await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.getByText(/actualizado/).waitFor();
      await page.getByRole('heading', { name: 'Prueba de interfaz NEXUS Deluxe' }).waitFor();
      await shot(page, '11-update-exito.png');
      ok('UPDATE por la interfaz. Oracle: ' + oracle(`SELECT NOMBRE||' | '||PRECIO||' | '||STOCK FROM PRODUCTOS WHERE SKU='${SKU}'`));

      // DELETE
      await page.getByRole('button', { name: 'Eliminar Prueba de interfaz NEXUS Deluxe' }).click();
      await dlg.getByText('DELETE FROM PRODUCTOS').waitFor();
      await shot(page, '12-delete-confirmacion.png');
      await dlg.getByRole('button', { name: 'Eliminar' }).click();
      await page.getByText(/eliminado/).waitFor();
      await page.getByText('Ningún producto coincide con la búsqueda').waitFor();
      await shot(page, '13-delete-exito.png');
      const left = oracle(`SELECT COUNT(*) FROM PRODUCTOS WHERE SKU='${SKU}'`);
      if (left !== '0') throw new Error('La fila sigue en Oracle');
      created = false;
      ok(`DELETE por la interfaz. Filas en Oracle con ese SKU: ${left}`);
      await page.getByPlaceholder('Buscar por nombre o SKU').fill('');
    } else {
      // Solo lectura: se muestran los formularios de edicion y borrado y se cancelan
      await dlg.getByRole('button', { name: 'Cancelar' }).click();
      await page.locator('article').first().getByRole('button', { name: /^Editar / }).click();
      await dlg.getByLabel('Nombre del videojuego').waitFor();
      await shot(page, '10-update-formulario.png');
      await dlg.getByRole('button', { name: 'Cancelar' }).click();
      await page.locator('article').first().getByRole('button', { name: /^Eliminar / }).click();
      await dlg.getByText('DELETE FROM PRODUCTOS').waitFor();
      await shot(page, '12-delete-confirmacion.png');
      await dlg.getByRole('button', { name: 'Cancelar' }).click();
      const after = Number(oracle('SELECT COUNT(*) FROM PRODUCTOS'));
      if (after !== dbTotal) throw new Error('El conteo cambio en modo solo lectura');
      ok(`Formularios de edicion y borrado mostrados y cancelados; Oracle sigue con ${after} productos`);
    }

    // Arquitectura: estado verificado en vivo
    await page.goto(BASE + '/arquitectura');
    await page.getByText('Respondió').waitFor();
    await page.getByRole('definition').filter({ hasText: /^NEXUS_APP$/ }).waitFor();
    await page.waitForTimeout(300);
    await shot(page, '14-arquitectura.png');
    ok('Arquitectura: API y Oracle verificados; sesion NEXUS_APP');

    // Responsive (telefono)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE + '/productos');
    await counter.waitFor();
    await page.waitForTimeout(400);
    await shot(page, '15-responsive-movil.png');
    ok('Vista movil (390 px)');

    console.log('UI E2E: TODAS LAS PRUEBAS PASARON');
  } catch (e) {
    console.error('FALLO:', e.message);
    process.exitCode = 1;
  } finally {
    // Limpieza: si la prueba fallo despues del INSERT, se borra el registro de prueba por la API
    if (created) {
      try {
        const id = oracle(`SELECT ID_PRODUCTO FROM PRODUCTOS WHERE SKU='${SKU}'`);
        if (id) await page.request.delete(`${BASE}/api/products/${id}`);
        console.log('Limpieza: registro de prueba eliminado; filas restantes:', oracle(`SELECT COUNT(*) FROM PRODUCTOS WHERE SKU='${SKU}'`));
      } catch (err) {
        console.error('Limpieza fallida, revisar el SKU', SKU, err.message);
      }
    }
    await browser.close();
  }
})();
