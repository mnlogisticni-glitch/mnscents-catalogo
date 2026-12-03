// Pruebas de los cálculos del punto de venta (pos/js/logica.js). Uso: node scripts/test-pos-logica.mjs
import assert from 'node:assert/strict';
import { calcularVenta, vuelto, billetesSugeridos, stockVisible, armarVenta, telWa, recibo, leerVinculo, coincide, nivelStock, titulo, fmtCS, rebaja, ATAJOS_DESCUENTO } from '../pos/js/logica.js';

let ok = 0, fallos = 0;
const prueba = (n, fn) => { try { fn(); ok++; console.log('  ✓ ' + n); } catch (e) { fallos++; console.log('  ✗ ' + n + '\n    ' + e.message); } };
const P = [
  { ref: 'A', sku: '1', marca: 'ARMAF', nombre: 'MANDARIN SKY', pres: '100ML', familia: 'Cítrica', genero: 'Hombre', precio: 1460, mayor: 985, stock: 10 },
  { ref: 'B', sku: '2', marca: 'AFNAN', nombre: '9PM', pres: '100ML', familia: 'Dulce', genero: 'Hombre', precio: 1490, mayor: 975, stock: 2 },
  { ref: 'C', sku: '3', marca: 'LATTAFA', nombre: 'YARA', pres: '100ML', familia: 'Dulce', genero: 'Mujer', precio: 1390, mayor: 0, stock: 0 },
];
const M = new Map(P.map(p => [p.ref, p]));

console.log('\nPrecios y mayoreo');
prueba('Menos de 6: precio al detalle', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 2 }, { ref: 'B', cantidad: 3 }], M);
  assert.equal(c.total, 2 * 1460 + 3 * 1490); assert.equal(c.porMayor, false); assert.equal(c.faltanMayor, 1);
});
prueba('Desde 6 unidades: cada perfume a su precio mayorista', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 4 }, { ref: 'B', cantidad: 2 }], M);
  assert.equal(c.porMayor, true); assert.equal(c.total, 4 * 985 + 2 * 975); assert.equal(c.ahorro, 4 * 475 + 2 * 515);
});
prueba('Perfume sin precio mayorista se queda al detalle aunque sea mayoreo', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 5 }, { ref: 'C', cantidad: 1 }], M);
  assert.equal(c.lineas[1].precio, 1390); assert.equal(c.lineas[1].mayorista, false);
});
prueba('Racha: se puede aplicar mayorista a mano con menos de 6', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 1 }], M, { forzarMayor: true });
  assert.equal(c.total, 985);
});
prueba('El mínimo sale de la configuración de la hoja', () => {
  assert.equal(calcularVenta([{ ref: 'A', cantidad: 4 }], M, { minimoMayor: 4 }).porMayor, true);
});
prueba('Precio escrito a mano y descuento se respetan', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 2, precio: 1400, descuento: 100 }], M);
  assert.equal(c.lineas[0].precio, 1400); assert.equal(c.total, 2700); assert.equal(c.descuentos, 100);
});
prueba('El descuento nunca deja la línea negativa', () => {
  assert.equal(calcularVenta([{ ref: 'A', cantidad: 1, descuento: 99999 }], M).total, 0);
});
prueba('Perfumes que ya no existen no cuentan', () => {
  assert.equal(calcularVenta([{ ref: 'X', cantidad: 3 }, { ref: 'A', cantidad: 1 }], M).unidades, 1);
});

console.log('\nCobro');
prueba('Vuelto exacto, con cambio y cuando falta', () => {
  assert.equal(vuelto(1460, ''), 0); assert.equal(vuelto(1460, 2000), 540); assert.equal(vuelto(1460, 1000), null); assert.equal(vuelto(1460, 1460), 0);
});
prueba('Billetes sugeridos: siguientes redondeos útiles', () => {
  assert.deepEqual(billetesSugeridos(7620), [7700, 8000]); assert.deepEqual(billetesSugeridos(1460), [1500, 2000]); assert.deepEqual(billetesSugeridos(1000), [1100, 1500, 2000]);
});
prueba('La venta para la hoja lleva método y banco correctos', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 1 }], M);
  const v1 = armarVenta(c, { id: 'x', metodo: 'Efectivo', recibido: 2000 });
  assert.deepEqual(v1.pago, { metodo: 'Efectivo', banco: '', recibido: 2000 });
  const v2 = armarVenta(c, { id: 'y', metodo: 'Transferencia', banco: 'Lafise', cliente: { nombre: 'Ana', nuevo: true } });
  assert.deepEqual(v2.pago, { metodo: 'Transferencia bancaria', banco: 'Lafise', recibido: 0 });
  assert.equal(v2.cliente.nuevo, true); assert.deepEqual(v2.lineas, [{ ref: 'A', cantidad: 1, precio: 1460, descuento: 0, tipo: 'Detalle' }]);
});
prueba('Precio especial: la venta lo sabe y puede mandarse "sin sello"', () => {
  assert.equal(calcularVenta([{ ref: 'A', cantidad: 1 }], M).especial, false);
  const c = calcularVenta([{ ref: 'A', cantidad: 1, descuento: 50 }, { ref: 'B', cantidad: 1 }], M);
  assert.equal(c.especial, true); assert.equal(calcularVenta([{ ref: 'A', cantidad: 1, precio: 1300 }], M).especial, true);
  const v = armarVenta(c, { id: 'q', metodo: 'Efectivo', sinSello: true });
  assert.deepEqual(v.lineas.map(l => l.tipo), ['Detalle sin sello', 'Detalle sin sello']);
  assert.equal(armarVenta(calcularVenta([{ ref: 'A', cantidad: 6 }], M), { id: 'r', metodo: 'Efectivo', sinSello: true }).lineas[0].tipo, 'Mayorista');
});
prueba('Premio de la tarjeta: va a C$0, no cuenta para mayoreo y se manda como canje', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 5 }, { ref: 'B', cantidad: 1, canje: true }], M);
  assert.equal(c.unidades, 5); assert.equal(c.regalos, 1); assert.equal(c.porMayor, false); assert.equal(c.total, 5 * 1460);
  const v = armarVenta(c, { id: 'z', metodo: 'Efectivo' });
  assert.deepEqual(v.lineas[1], { ref: 'B', cantidad: 1, precio: 0, descuento: 0, canje: true, tipo: 'Canje' });
  assert.equal(calcularVenta([{ ref: 'A', cantidad: 6 }], M).lineas[0].tipo, 'Mayorista');
  assert.match(recibo({ numero: 3, fecha: 'x', calc: c, metodo: 'Efectivo' }), /premio de tu tarjeta/);
});
prueba('Recibo para WhatsApp', () => {
  const c = calcularVenta([{ ref: 'A', cantidad: 2 }], M);
  const t = recibo({ numero: 71, fecha: '29/10/2026', calc: c, metodo: 'Efectivo', recibido: 3000, cliente: { nombre: 'Ana' } });
  assert.ok(t.includes('venta #71') && t.includes('2 × Mandarin Sky — C$2,920') && t.includes('Vuelto: C$80') && t.includes('Cliente: Ana'));
});
prueba('Teléfono de Nicaragua para WhatsApp', () => {
  assert.equal(telWa('8888-1234'), '50588881234'); assert.equal(telWa('+505 8888 1234'), '50588881234'); assert.equal(telWa('123'), '');
});

console.log('\nStock y búsqueda');
prueba('Lo vendido sin señal ya se descuenta del stock que se ve', () => {
  const pend = [{ accion: 'venta', venta: { lineas: [{ ref: 'A', cantidad: 3 }] } }, { accion: 'ajuste', ajuste: { ref: 'A', cantidad: -1 } }];
  assert.equal(stockVisible(P[0], pend), 6);
});
prueba('Semáforo de existencias', () => {
  assert.deepEqual([nivelStock(0), nivelStock(2), nivelStock(3), nivelStock(4)], ['agotado', 'bajo', 'bajo', 'ok']);
});
prueba('Búsqueda por partes del nombre, marca, código o sin tildes', () => {
  assert.ok(coincide(P[0], 'mandarin')); assert.ok(coincide(P[0], 'armaf sky')); assert.ok(coincide(P[1], '2')); assert.ok(coincide(P[0], 'citrica'));
  assert.ok(!coincide(P[0], 'yara'));
});
prueba('Nombres en formato bonito y montos', () => {
  assert.equal(titulo('MANDARIN SKY'), 'Mandarin Sky'); assert.equal(titulo('9PM ELIXIR'), '9PM Elixir'); assert.equal(fmtCS(1234.5), 'C$1,234.5'); assert.equal(fmtCS(-20), '-C$20');
});

console.log('\nVincular');
prueba('El enlace de la hoja se lee; uno alterado o de otro sitio no', () => {
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const bueno = b({ u: 'https://script.google.com/macros/s/AKfy_123-abc/exec', t: 'x'.repeat(40) });
  assert.deepEqual(leerVinculo('#vincular=' + bueno), { url: 'https://script.google.com/macros/s/AKfy_123-abc/exec', clave: 'x'.repeat(40) });
  assert.equal(leerVinculo('#vincular=' + b({ u: 'https://malo.com/exec', t: 'x'.repeat(40) })), null);
  assert.equal(leerVinculo('#vincular=' + b({ u: 'https://script.google.com/macros/s/a/exec', t: 'corta' })), null);
  assert.equal(leerVinculo('#vincular=%%%'), null); assert.equal(leerVinculo(''), null);
});

console.log('\nVendido en (descuento por perfume)');
prueba('Vendido en 1350 un perfume de 1490: precio 1490, descuento 140, total 1350, sin sello por defecto', () => {
  const c = calcularVenta([{ ref: 'B', cantidad: 1, vendido: 1350 }], M);
  const l = c.lineas[0];
  assert.deepEqual([l.precio, l.descuento, l.total, l.vendido, l.rebajado], [1490, 140, 1350, 1350, true]);
  assert.deepEqual([c.subtotal, c.descuentos, c.total], [1490, 140, 1350]);
  assert.equal(c.especial, true);
  const v = armarVenta(c, { id: 'v1', metodo: 'Efectivo', cliente: null, recibido: 1350 });
  assert.deepEqual([v.lineas[0].precio, v.lineas[0].descuento], [1490, 140]);
});
prueba('Con 2 unidades el descuento es por cada una', () => {
  const l = calcularVenta([{ ref: 'B', cantidad: 2, vendido: 1350 }], M).lineas[0];
  assert.deepEqual([l.descuento, l.total], [280, 2700]);
});
prueba('Si el vendido es mayor que el precio que toca, es un precio a mano sin descuento', () => {
  const l = calcularVenta([{ ref: 'A', cantidad: 6, vendido: 1100 }], M).lineas[0];   // mayoreo: tocaba 985
  assert.deepEqual([l.precio, l.descuento, l.manual, l.total], [1100, 0, true, 6600]);
});
prueba('rebaja(): descuento, %, ganancia y avisos', () => {
  const r = rebaja({ normal: 1490, vendido: 1350, costo: 1047, mayor: 975 });
  assert.deepEqual([r.descuento, Math.round(r.porcentaje * 1000) / 10, r.ganancia, r.avisos.length], [140, 9.4, 303, 0]);
  assert.match(rebaja({ normal: 1490, vendido: 1000, costo: 1047, mayor: 975 }).avisos[0].texto, /Pierdes C\$47/);
  assert.match(rebaja({ normal: 1490, vendido: 950, costo: 800, mayor: 975 }).avisos[0].texto, /mayorista \(C\$975\)/);
  assert.equal(rebaja({ normal: 985, vendido: 950, costo: 800, mayor: 975, porMayor: true }).avisos.length, 0);
  assert.equal(rebaja({ normal: 1490, vendido: 0 }).valido, false);
});
prueba('Atajos de descuento', () => {
  assert.deepEqual(ATAJOS_DESCUENTO.map(a => a.aplicar(1490)), [1440, 1390, 1340, 1420, 1340]);
});

console.log(`\n${ok} pruebas correctas, ${fallos} fallidas.`);
process.exit(fallos ? 1 : 0);
