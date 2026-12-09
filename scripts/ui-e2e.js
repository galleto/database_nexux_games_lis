const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
const OUT = ROOT + '/docs/screenshots/';
const PW = fs.readFileSync(ROOT + '/backend/.env', 'utf8').match(/^DB_PASSWORD=(.*)$/m)[1];
const oracle = (sql) => execSync(
  `docker exec -i -e PW nexus-oracle bash -c 'sqlplus -s "NEXUS_APP/$PW@localhost:1521/XEPDB1"'`,
  { input: `SET PAGESIZE 0 FEEDBACK OFF HEADING OFF\n${sql}\nEXIT\n`, env: { ...process.env, PW } }
).toString().trim().replace(/\s+/g, ' ');
const SKU = 'NX-PS5-0099';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));

  await page.goto('http://localhost:3000/');
  await page.getByText('Oracle conectado').waitFor();
  await page.getByText('Requieren reabastecimiento').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '01-dashboard.png' });
  console.log('[OK] Dashboard cargado con datos de Oracle');

  await page.goto('http://localhost:3000/productos');
  await page.getByText('NX-PS5-0001').waitFor();
  await page.screenshot({ path: OUT + '02-select-listado.png' });
  console.log('[OK] SELECT: listado mostrado');

  // INSERT
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const dlg = page.locator('dialog[open]');
  await dlg.getByRole('button', { name: 'Registrar producto' }).click();
  await dlg.getByText('Escribe el nombre del videojuego.').waitFor();
  await page.screenshot({ path: OUT + '03-validacion-formulario.png' });
  console.log('[OK] Validacion de formulario visible');
  await dlg.getByLabel('SKU').fill(SKU);
  await dlg.getByLabel('Precio (MXN)').fill('1599.90');
  await dlg.getByLabel('Nombre del videojuego').fill('Neon Frontier');
  await dlg.getByLabel('Categoria').selectOption({ label: 'Accion' });
  await dlg.getByLabel('Plataforma').selectOption({ label: 'PlayStation 5' });
  await dlg.getByLabel('Existencias').fill('15');
  await dlg.getByLabel('Stock minimo').fill('5');
  await page.screenshot({ path: OUT + '04-insert-formulario.png' });
  await dlg.getByRole('button', { name: 'Registrar producto' }).click();
  await page.getByText(/registrado con ID/).waitFor();
  await page.getByRole('cell', { name: SKU }).waitFor();
  await page.screenshot({ path: OUT + '05-insert-exito.png' });
  console.log('[OK] INSERT por UI. Oracle:', oracle(`SELECT ID_PRODUCTO||' | '||SKU||' | '||NOMBRE||' | '||PRECIO||' | '||STOCK FROM PRODUCTOS WHERE SKU='${SKU}';`));

  // Error de Oracle (UNIQUE) mostrado en la UI
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  await dlg.getByLabel('SKU').fill(SKU);
  await dlg.getByLabel('Precio (MXN)').fill('10');
  await dlg.getByLabel('Nombre del videojuego').fill('Duplicado');
  await dlg.getByLabel('Categoria').selectOption({ label: 'RPG' });
  await dlg.getByLabel('Plataforma').selectOption({ label: 'PC' });
  await dlg.getByRole('button', { name: 'Registrar producto' }).click();
  await dlg.getByText(/Ya existe un registro/).waitFor();
  await page.screenshot({ path: OUT + '06-error-sku-duplicado.png' });
  console.log('[OK] Error ORA-00001 traducido y mostrado en UI');
  await dlg.getByRole('button', { name: 'Cancelar' }).click();

  // UPDATE
  await page.getByRole('button', { name: 'Editar Neon Frontier' }).click();
  await dlg.getByLabel('Nombre del videojuego').fill('Neon Frontier: Deluxe Edition');
  await dlg.getByLabel('Precio (MXN)').fill('1899');
  await dlg.getByLabel('Existencias').fill('40');
  await page.screenshot({ path: OUT + '07-update-formulario.png' });
  await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByText(/actualizado/).waitFor();
  await page.getByRole('cell', { name: 'Neon Frontier: Deluxe Edition', exact: true }).waitFor();
  await page.screenshot({ path: OUT + '08-update-exito.png' });
  console.log('[OK] UPDATE por UI. Oracle:', oracle(`SELECT NOMBRE||' | '||PRECIO||' | '||STOCK FROM PRODUCTOS WHERE SKU='${SKU}';`));

  // Busqueda
  await page.getByPlaceholder('Buscar por nombre o SKU').fill('veyra');
  await page.getByText('2 registros').waitFor();
  await page.screenshot({ path: OUT + '09-busqueda.png' });
  console.log('[OK] Busqueda filtrada en Oracle');
  await page.getByPlaceholder('Buscar por nombre o SKU').fill('');
  await page.getByRole('cell', { name: SKU }).waitFor();

  // DELETE
  await page.getByRole('button', { name: 'Eliminar Neon Frontier: Deluxe Edition' }).click();
  await dlg.getByText('DELETE FROM PRODUCTOS').waitFor();
  await page.screenshot({ path: OUT + '10-delete-confirmacion.png' });
  await dlg.getByRole('button', { name: 'Eliminar' }).click();
  await page.getByText(/eliminado/).waitFor();
  await page.getByRole('cell', { name: SKU }).waitFor({ state: 'detached' });
  await page.screenshot({ path: OUT + '11-delete-exito.png' });
  console.log('[OK] DELETE por UI. Filas en Oracle con ese SKU:', oracle(`SELECT COUNT(*) FROM PRODUCTOS WHERE SKU='${SKU}';`));

  // Responsive
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:3000/');
  await page.getByText('Requieren reabastecimiento').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '12-responsive-movil.png', fullPage: true });
  console.log('[OK] Vista movil');
  await browser.close();
  console.log('UI E2E: TODAS LAS PRUEBAS PASARON');
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
