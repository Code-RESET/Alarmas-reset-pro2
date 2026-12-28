// Prueba la validación de forma/tipo añadida a firestore.rules (ordenes,
// clientes, gastos, ordenes_archivadas, checklist_services,
// checklist_custom_items, finanzas/datos, fcm_tokens). Cada caso usa la
// forma real que escribe la app (ver js/data-ordenes.js, js/data-clientes.js,
// js/data-gastos.js, checklist.html) para confirmar que lo legítimo sigue
// pasando y lo mal formado se rechaza. Ejecutar con: npm run test:emuladores
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, setDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'alarmas-reset-e3484',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 }
});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async c => {
  await setDoc(doc(c.firestore(), 'permitidos/dueno'), { nombre: 'Dueño' });
});
const ok = env.authenticatedContext('dueno', { email: 'd@x.com' }).firestore();

const r = [];
const t = async (n, p) => { try { await p; r.push('PASS ' + n); } catch (e) { r.push('FAIL ' + n + ' ' + e.message.slice(0, 80)); } };

const ordenValida = {
  vehiculo: 'Mazda CX-5', cliente: 'Laura Treviño', telefono: '8712318050', cliente_id: 'c1',
  fecha_instalacion: '2026-12-20', fecha_pago: '', total: 1000, a_cuenta_total: 500,
  estado: 'PENDIENTE', recordatorios: '', productos: [{ nombre: 'Instalación', costo: 1000, inversion: 300, garantia: '1 año' }],
  fecha_creacion: Date.now()
};

// ── ordenes: formas válidas ──
await t('orden válida se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/ordenes/o1'), ordenValida)));
await t('orden con cliente_id null se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/ordenes/o2'), { ...ordenValida, cliente_id: null })));
await t('orden sin cliente_id (ausente) se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/ordenes/o3'), (() => { const d = { ...ordenValida }; delete d.cliente_id; return d; })())));
await t('actualización parcial de solo estado (cambiarEstado)', assertSucceeds(updateDoc(doc(ok, 'usuarios/u1/ordenes/o1'), { estado: 'PAGADO' })));
await t('actualización parcial de abono (a_cuenta_total + abonos)', assertSucceeds(updateDoc(doc(ok, 'usuarios/u1/ordenes/o1'), { a_cuenta_total: 1000, abonos: [{ monto: 500, fecha: Date.now(), id: 'ab_1' }] })));
await t('actualización con ajuste (abono con tipo)', assertSucceeds(updateDoc(doc(ok, 'usuarios/u1/ordenes/o1'), { abonos: [{ monto: -50, fecha: Date.now(), id: 'aj_1', tipo: 'ajuste' }] })));

// ── ordenes: formas inválidas ──
await t('orden sin vehiculo se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad1'), (() => { const d = { ...ordenValida }; delete d.vehiculo; return d; })())));
await t('orden con total como texto se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad2'), { ...ordenValida, total: '1000' })));
await t('orden con estado inválido se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad3'), { ...ordenValida, estado: 'BORRADO' })));
await t('orden con total negativo se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad4'), { ...ordenValida, total: -100 })));
await t('orden con productos vacío se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad5'), { ...ordenValida, productos: [] })));
await t('orden con a_cuenta_total negativo se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes/bad6'), { ...ordenValida, a_cuenta_total: -1 })));

// ── clientes ──
const clienteValido = { nombre: 'Roberto Salazar', telefono: '8711234567', email: '', notas: '', fecha_creacion: Date.now(), nombre_lower: 'roberto salazar' };
await t('cliente válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/clientes/c1'), clienteValido)));
await t('cliente sin nombre_lower se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/clientes/bad1'), (() => { const d = { ...clienteValido }; delete d.nombre_lower; return d; })())));
await t('cliente con nombre vacío se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/clientes/bad2'), { ...clienteValido, nombre: '' })));

// ── gastos ──
const gastoValido = { concepto: 'Cable rojo', monto: 850, fecha: Date.now() };
await t('gasto válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/gastos/g1'), gastoValido)));
await t('gasto con monto 0 se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/gastos/bad1'), { ...gastoValido, monto: 0 })));
await t('gasto con monto negativo se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/gastos/bad2'), { ...gastoValido, monto: -10 })));
await t('gasto sin concepto se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/gastos/bad3'), (() => { const d = { ...gastoValido }; delete d.concepto; return d; })())));

// ── ordenes_archivadas ──
const archivadoValido = { mes: '2026-11', ordenes: [ordenValida], archivadasEn: new Date().toISOString(), total: 1000 };
await t('mes archivado válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/ordenes_archivadas/a1'), archivadoValido)));
await t('mes archivado con ordenes vacío se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/ordenes_archivadas/bad1'), { ...archivadoValido, ordenes: [] })));

// ── checklist_services ──
const servicioValido = { id: 123, name: 'Instalación de alarma', icon: '🔧', options: ['Sirena', 'Sensor'], createdAt: 123 };
await t('servicio válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/checklist_services/123'), servicioValido)));
await t('servicio con id como texto se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/checklist_services/bad1'), { ...servicioValido, id: '123' })));
await t('servicio con nombre vacío se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/checklist_services/bad2'), { ...servicioValido, name: '' })));

// ── checklist_custom_items ──
const itemValido = { panel: 'pantallas', id: 456, label: 'Pantalla 2DIN', createdAt: 456 };
await t('item personalizado válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/checklist_custom_items/pantallas_456'), itemValido)));
await t('item personalizado con label vacío se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/checklist_custom_items/bad1'), { ...itemValido, label: '' })));

// ── finanzas/datos ──
const finanzasValidas = { current: { mes: '2026-12', ganancia: 1000, inversion: 300, movimientos: [{ id: 1, tipo: 'ganancia', monto: 1000, desc: 'x', fecha: 'hoy' }] }, historial: [] };
await t('finanzas válidas se crean', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/finanzas/datos'), finanzasValidas)));
await t('finanzas sin movimientos se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/finanzas/datos'), { current: { mes: '2026-12', ganancia: 1000, inversion: 300 }, historial: [] })));
await t('finanzas con current como texto se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/finanzas/datos'), { current: 'nada', historial: [] })));

// ── fcm_tokens ──
const tokenValido = { token: 'abc123', ua: 'Mozilla/5.0', fecha: Date.now() };
await t('token fcm válido se crea', assertSucceeds(setDoc(doc(ok, 'usuarios/u1/fcm_tokens/abc123'), tokenValido)));
await t('token fcm sin fecha se rechaza', assertFails(setDoc(doc(ok, 'usuarios/u1/fcm_tokens/bad1'), (() => { const d = { ...tokenValido }; delete d.fecha; return d; })())));

// ── colección no listada (citas, dead code) queda cerrada incluso para cuenta autorizada ──
await t('colección no listada (citas) queda cerrada', assertFails(setDoc(doc(ok, 'usuarios/u1/citas/x1'), { nombre: 'x' })));

console.log(r.join('\n'));
console.log(`\n${r.filter(x => x.startsWith('PASS')).length}/${r.length} OK`);
await env.cleanup();
process.exit(r.some(x => x.startsWith('FAIL')) ? 1 : 0);
