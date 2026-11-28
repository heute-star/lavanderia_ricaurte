// Prueba de punta a punta con la base local falsa. Uso: node e2e.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright/index.js');
import { crearBase, instalar } from './falso.mjs';
import fs from 'fs';

const BASE = 'https://ifhfzyqdxmxisjoyqarw.supabase.co';
const URL = 'file://' + new globalThis.URL('../../sistema/index.html', import.meta.url).pathname;
const SS = process.env.SS || '/tmp/ricaurte_capturas';
fs.mkdirSync(SS, { recursive: true });
const db = await crearBase();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push('PAGEERR ' + e.message));
await instalar(page, db, BASE);
const textos = {};
const espera = (ms) => page.waitForTimeout(ms);
async function texto(k) { textos[k] = await page.evaluate(() => document.body.innerText); return textos[k]; }
async function foto(k, full = true) { await page.screenshot({ path: `${SS}/${k}.png`, fullPage: full }); }
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALLA ') + m); if (!c) process.exitCode = 1; };
async function entrar(u, c) { await page.fill('#lg_usuario', u); await page.fill('#lg_clave', c); await page.click('button:has-text("Entrar")'); await espera(800); }
async function salir() { await page.click('.cab button:has-text("Salir")'); await espera(500); }
async function sinModal() { await page.waitForSelector('.modal-fondo', { state: 'detached', timeout: 6000 }); }
function ced(b) { let s = 0; for (let i = 0; i < 9; i++) { let v = +b[i] * (i % 2 === 0 ? 2 : 1); if (v > 9) v -= 9; s += v; } return b + ((10 - s % 10) % 10); }
const C1 = ced('010203040');

await db.query("insert into auth.users (email, encrypted_password) values ('belen@lavanderiaricaurte.ec', 'h:clave123')");
await page.goto(URL); await espera(800);
await entrar('belen', 'clave123');
ok(await page.isVisible('h1:has-text("Tablero")'), 'Belén entra');
await page.click('.nav-sec-op:has-text("Ajustes")'); await espera(500);
for (const [u, nom, rol] of [['ana', 'Ana Pérez', 'empleada'], ['fernando', 'Fernando', 'admin']]) {
  await page.click('button:has-text("Agregar usuario")'); await espera(150);
  await page.fill('#us_usuario', u); await page.fill('#us_nombre', nom); await page.selectOption('#us_rol', rol); await page.fill('#us_clave', 'clave123');
  await page.click('button:has-text("Crear usuario")'); await sinModal(); await espera(400);
}
await salir();

// ---------- empleada ----------
await entrar('ana', 'clave123');
await page.click('.nav-sec-op:has-text("Nueva orden")'); await espera(600);
const ids = await page.$$eval('.input--cant', (e) => e.map((x) => x.id));
await page.fill('#n_ced', C1); await espera(400);
await page.fill('#n_nombre', 'María José Calle'); await page.fill('#n_tel', '0991234567');
await page.fill('#' + ids[2], '3'); await page.dispatchEvent('#' + ids[2], 'input');
await page.click('button:has-text("Crear orden")'); await espera(1200);
ok((await texto('exito1')).includes('26 0001'), 'orden 26 0001 creada');
await page.click('.modal button:has-text("Nueva orden")'); await espera(300);
// orden de la libreta
await page.fill('#n_ced', '0'); await page.dispatchEvent('#n_ced', 'input');
await page.fill('#' + ids[0], '4'); await page.dispatchEvent('#' + ids[0], 'input');
await page.click('summary:has-text("Orden anotada en la libreta")');
const hace = new Date(Date.now() - 2 * 3600e3 - 5 * 3600e3).toISOString().slice(0, 16);
await page.fill('#n_hora_libreta', hace);
await page.click('button:has-text("Crear orden")'); await espera(500);
ok((await page.innerText('#toast-root')).includes('número de la libreta'), 'libreta pide número');
await page.fill('#n_folio', '0457');
await foto('01_libreta');
await page.click('button:has-text("Crear orden")'); await espera(1200);
await page.click('.modal button:has-text("Ir a órdenes")'); await espera(800);
await page.click('.pedido:has-text("26 0002") >> button:has-text("Detalle")'); await espera(800);
ok((await texto('det2')).includes('Anotada en la libreta'), 'detalle muestra que vino de la libreta');
await page.click('.modal-cab .btn-icono'); await espera(300);
// corregir orden 1: de 3 prendas en seco a 1 (pagado 7.00 -> total 3.50, devuelve 3.50)
await page.click('.pedido:has-text("26 0001") >> button:has-text("Detalle")'); await espera(800);
await page.click('.modal button:has-text("Corregir servicios")'); await espera(700);
const ed = await page.$$eval('.modal .input--cant', (e) => e.map((x) => x.id));
await page.fill('#' + ed[2], '1'); await page.dispatchEvent('#' + ed[2], 'input');
await foto('02_corregir', false);
await page.click('.modal button:has-text("Guardar corrección")'); await espera(900);
ok((await page.innerText('#toast-root')).includes('Devuelve $3.50'), 'corregir devuelve la diferencia');
// lista y entrega con confirmacion
await page.click('.pedido:has-text("26 0001") >> button:has-text("Marcar lista")'); await espera(800);
await page.click('.pill:has-text("Listas")'); await espera(600);
await page.click('.pedido:has-text("26 0001") >> button:has-text("Entregar")'); await espera(300);
ok((await texto('entregar')).includes('celular terminado en 4567'), 'entrega pide confirmar identidad');
await foto('03_entregar', false);
await page.click('.modal button:has-text("Entregar")'); await espera(800);
// cierre de turno: sale sola
await page.click('.nav-sec-op:has-text("Caja")'); await espera(800);
const esperado = (await texto('caja')).match(/Debe haber en la caja\s*\$([\d.,]+)/)[1];
await page.fill('#ca_contado', esperado.replace(',', '')); await page.click('button:has-text("Cerrar turno")'); await espera(900);
await page.click('.modal button:has-text("Salir del sistema")'); await espera(900);
ok(await page.isVisible('#lg_usuario'), 'al cerrar el turno se sale del sistema');
// privacidad: la empleada no puede leer cierres ni gastos ajenos
await entrar('ana', 'clave123');
const priv = await page.evaluate(async () => { const t = await API._sb.from('turnos').select('id'); const g = await API._sb.from('gastos').select('id'); return [t.data && t.data.length, g.data && g.data.length]; });
ok(priv[0] === 0, 'empleada no ve los cierres de caja (' + priv + ')');
await salir();

// ---------- Fernando ----------
await db.exec(`insert into gastos (fecha, categoria, descripcion, monto, metodo) values (hoy_ec(), 'Sueldos', 'Sueldo', 470, 'Transferencia')`);
await entrar('fernando', 'clave123');
const t1 = await texto('tablero');
ok(t1.includes('Órdenes recibidas') && t1.includes('Sin cédula') && !t1.includes('Utilidad'), 'Día: sin utilidad, con órdenes y sin cédula');
ok(t1.includes('Por persona') && t1.includes('Ana Pérez'), 'tabla por persona');
await foto('04_tablero_dia');
await page.click('.seg-op:has-text("Mes")'); await espera(900);
ok((await texto('mes')).includes('Utilidad') || textos.mes.includes('Pérdida'), 'Mes: con utilidad');
ok(/más que el mes anterior|menos que el mes anterior|Sin datos del mes anterior|Igual que/.test(textos.mes), 'comparación con el período anterior');
await foto('05_tablero_mes');
await salir();

// ---------- Belén: respaldo ----------
await entrar('belen', 'clave123');
await page.click('.nav-sec-op:has-text("Ajustes")'); await espera(400);
await page.click('.seg-op:has-text("Respaldo")'); await espera(300);
const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Descargar respaldo")')]);
const ruta = SS + '/respaldo.json'; await descarga.saveAs(ruta);
const resp = JSON.parse(fs.readFileSync(ruta, 'utf8'));
ok(resp.ordenes.length === 2 && resp.pagos.length >= 3 && resp.turnos.length === 1, 'respaldo descargado con ' + resp.ordenes.length + ' órdenes');

// celular
await salir();
await page.setViewportSize({ width: 390, height: 844 });
await entrar('fernando', 'clave123'); await espera(400);
await foto('06_cel_tablero');
ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'sin scroll horizontal en celular');

for (const [k, v] of Object.entries(textos)) { const m = v.match(/.{0,20}[-–—−].{0,20}/g); if (m) console.log('GUION', k, m.slice(0, 4)); }
console.log('ERRORES', errores);
await browser.close();
