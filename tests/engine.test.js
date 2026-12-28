'use strict';

const assert = require('node:assert/strict');
const engine = require('../engine.js');
const seedPayload = require('../seed.json');
const seed = seedPayload.data || seedPayload;

let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log('OK  ' + name);
}

function near(actual, expected, message) {
  assert.equal(actual, expected, message);
}

function bag(result, name) {
  const found = result.bagRows.find((b) => b.name === name);
  assert.ok(found, 'No existe la bolsa ' + name);
  return found;
}

function person(result, name) {
  const found = result.people.find((p) => p.name === name);
  assert.ok(found, 'No existe la persona ' + name);
  return found;
}

function paymentPairs(result) {
  return result.settlement.payments.map((p) => [p.from, p.to, engine.fromCents(p.cents)]);
}

test('seed.json usa el formato de exportación', () => {
  assert.equal(seedPayload.app, 'cuentas-navidad');
  assert.equal(seedPayload.version, 1);
  assert.equal(seedPayload.data, seed);
  ['entities', 'quotas', 'gifts', 'transfers'].forEach((key) => {
    assert.ok(Array.isArray(seed[key]), key);
  });
});

test('Datos de ejemplo: totales generales', () => {
  const r = engine.compute(seed);
  near(engine.fromCents(r.totals.budgetCents), 1434.8);
  near(engine.fromCents(r.totals.spentCents), 1172.84);
  near(engine.fromCents(r.totals.remainingCents), 261.96);
  near(engine.fromCents(r.totals.quotasCents), 1434.8);
  near(r.totals.quotasCount, 20);
  near(engine.fromCents(r.totals.transfersPaidCents), 975);
  near(engine.fromCents(r.totals.transfersPendingCents), 75);
  near(engine.fromCents(r.totals.priorityChargesCents), 5);
  near(engine.fromCents(r.totals.toSettleCents), 11.54);
  near(r.totals.returnedGifts, 1);
  near(r.totals.giftsCount, 17);
  near(r.totals.transfersCount, 11);
});

test('Datos de ejemplo: cuotas de todas las bolsas', () => {
  function expectedQuota(giver, bag, amount) {
    const found = seed.quotas.filter((q) => q.giver === giver && q.bag === bag);
    near(found.length, 1, giver + ' → ' + bag);
    near(found[0].amount, amount, giver + ' → ' + bag);
  }
  const siblings = ['Nene', 'Tata', 'Vero'];
  siblings.forEach((giver) => {
    siblings.filter((bag) => bag !== giver).forEach((bag) => expectedQuota(giver, bag, 37.5));
    expectedQuota('Mamá', giver, 60);
  });
  // Erik/Elia: 25 Tata, 25 Nene, 50 Mamá.
  expectedQuota('Tata', 'Erik/Elia', 25);
  expectedQuota('Nene', 'Erik/Elia', 25);
  expectedQuota('Mamá', 'Erik/Elia', 50);
  // Vera/Paula (misma entidad que «Niños de tata»): 20 Nene, 20 Vero, 80 Mamá.
  expectedQuota('Nene', 'Vera/Paula', 20);
  expectedQuota('Vero', 'Vera/Paula', 20);
  expectedQuota('Mamá', 'Vera/Paula', 80);
  // Angel y Francis.
  expectedQuota('Mamá', 'Angel', 40);
  expectedQuota('Vero', 'Francis', 660);
  // Mamá: 36,60 de cada hermano.
  expectedQuota('Tata', 'Mamá', 36.6);
  expectedQuota('Nene', 'Mamá', 36.6);
  expectedQuota('Vero', 'Mamá', 36.6);
  // 3 de Mamá a los hermanos + 6 entre hermanos + 3 Erik/Elia + 3 Vera/Paula + 1 Angel + 1 Francis + 3 a Mamá.
  near(seed.quotas.length, 20);
  near(seed.quotas.reduce((acc, q) => acc + engine.toCents(q.amount), 0), 143480);
  assert.equal(seed.entities.some((e) => engine.nameKey(e) === 'ninos de tata'), false);
  assert.equal(seed.quotas.some((q) => engine.nameKey(q.bag) === 'ninos de tata'), false);
  assert.deepEqual(seed.priorities, ['Tata', 'Nene', 'Vero']);
  near(seed.gifts.find((g) => g.id === 'g12').amount, 17);
});

test('Datos de ejemplo: presupuesto, gasto y restante por bolsa', () => {
  const r = engine.compute(seed);
  const expected = {
    Mamá: [109.8, 110.24, -0.44],
    Nene: [135, 137.6, -2.6],
    Tata: [135, 130, 5],
    Vero: [135, 135, 0],
    Francis: [660, 660, 0],
    'Erik/Elia': [100, 0, 100],
    'Vera/Paula': [120, 0, 120],
    Angel: [40, 0, 40]
  };
  Object.entries(expected).forEach(([name, values]) => {
    const b = bag(r, name);
    near(engine.fromCents(b.budgetCents), values[0], name + ' presupuesto');
    near(engine.fromCents(b.spentCents), values[1], name + ' gasto');
    near(engine.fromCents(b.remainingCents), values[2], name + ' restante');
  });
  assert.equal(r.bagRows.some((b) => b.name === 'Niños de tata'), false);
  near(r.bagRows.filter((b) => b.active).length, 8);
  const erik = bag(r, 'Erik/Elia');
  assert.deepEqual(Object.fromEntries(erik.contributors.map((c) => [c.name, engine.fromCents(c.cents)])),
    { Mamá: 50, Nene: 25, Tata: 25 });
  const vera = bag(r, 'Vera/Paula');
  assert.deepEqual(Object.fromEntries(vera.contributors.map((c) => [c.name, engine.fromCents(c.cents)])),
    { Mamá: 80, Nene: 20, Vero: 20 });
  const mama = bag(r, 'Mamá');
  near(mama.active, true);
  assert.deepEqual(Object.fromEntries(mama.contributors.map((c) => [c.name, engine.fromCents(c.cents)])),
    { Nene: 36.6, Tata: 36.6, Vero: 36.6 });
});

test('Datos de ejemplo: gasto por comprador', () => {
  const r = engine.compute(seed);
  const buyers = Object.fromEntries(r.buyers.map((b) => [b.name, engine.fromCents(b.purchasesCents)]));
  assert.deepEqual(buyers, { Nene: 882.6, Vero: 149, Tata: 81.24, 'Mamá': 60 });
});

test('Datos de ejemplo: saldos y liquidación neta', () => {
  const r = engine.compute(seed);
  const balances = Object.fromEntries(r.people.filter((p) => p.balanceCents !== 0)
    .map((p) => [p.name, engine.fromCents(p.balanceCents)]));
  assert.deepEqual(balances, { 'Mamá': -0.44, Tata: 4.64, Nene: -11.1, Vero: 6.9 });
  near(engine.fromCents(r.totals.toSettleCents), 11.54);
  assert.deepEqual(paymentPairs(r), [['Nene', 'Vero', 6.9], ['Nene', 'Tata', 4.2], ['Mamá', 'Tata', 0.44]]);
});

test('Datos de ejemplo: prioridad de Nene, Tata y Vero sobre el sobrante de Tata', () => {
  const r = engine.compute(seed);
  assert.deepEqual(r.priorityCharges.map((c) => [c.from, c.to, c.bag, engine.fromCents(c.cents)]), [
    ['Nene', 'Tata', 'Tata', 2.5],
    ['Vero', 'Tata', 'Tata', 2.5]
  ]);
  const tata = bag(r, 'Tata');
  near(engine.fromCents(tata.priorityChargeCents), 5);
  assert.deepEqual(Object.fromEntries(tata.contributors.map((c) => [c.name, engine.fromCents(c.priorityChargeCents)])),
    { 'Mamá': 0, Nene: 2.5, Vero: 2.5 });
  ['Nene', 'Tata', 'Vero'].forEach((name) => {
    assert.equal(person(r, name).priority, true, name + ' tiene prioridad');
    assert.ok(r.priorities.includes(name), name + ' está en r.priorities');
  });
  assert.equal(person(r, 'Mamá').priority, false);
  assert.equal(r.priorities.includes('Mamá'), false);
  // Las bolsas sin regalos no generan cargos por prioridad.
  assert.equal(r.priorityCharges.every((c) => c.bag === 'Tata'), true);
});

test('Sobrante sin aportadores con prioridad: el beneficiario asume el sobrante', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Beto'],
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 40 },
      { id: 'q2', giver: 'Luis', bag: 'Beto', amount: 20 }
    ],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Luis', item: 'Regalo', amount: 50, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  assert.deepEqual(r.priorityCharges, []);
  near(r.totals.priorityChargesCents, 0);
  near(engine.fromCents(bag(r, 'Beto').priorityChargeCents), 0);
  near(engine.fromCents(person(r, 'Ana').assignedCents), 40);
  near(engine.fromCents(person(r, 'Luis').assignedCents), 20);
  near(engine.fromCents(person(r, 'Beto').assignedCents), -10);
  assert.deepEqual(paymentPairs(r), [['Ana', 'Luis', 30], ['Ana', 'Beto', 10]]);
});

test('Prioridad: cargos proporcionales a la aportación y exclusión de no prioritarios', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Marta', 'Beto'],
    priorities: ['Ana', 'Luis'],
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 50 },
      { id: 'q2', giver: 'Luis', bag: 'Beto', amount: 30 },
      { id: 'q3', giver: 'Marta', bag: 'Beto', amount: 20 }
    ],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Beto', item: 'Regalo', amount: 90, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  assert.deepEqual(r.priorityCharges.map((c) => [c.from, c.to, c.bag, engine.fromCents(c.cents)]), [
    ['Ana', 'Beto', 'Beto', 6.25],
    ['Luis', 'Beto', 'Beto', 3.75]
  ]);
  const beto = bag(r, 'Beto');
  near(engine.fromCents(beto.priorityChargeCents), 10);
  assert.deepEqual(Object.fromEntries(beto.contributors.map((c) => [c.name, engine.fromCents(c.priorityChargeCents)])),
    { Ana: 6.25, Luis: 3.75, Marta: 0 });
  near(engine.fromCents(person(r, 'Ana').assignedCents), 56.25);
  near(engine.fromCents(person(r, 'Luis').assignedCents), 33.75);
  near(engine.fromCents(person(r, 'Marta').assignedCents), 20);
  near(engine.fromCents(person(r, 'Beto').assignedCents), -20);
  const totalAssigned = r.people.reduce((acc, p) => acc + p.assignedCents, 0);
  near(engine.fromCents(totalAssigned), 90);
});

test('Prioridad: reparto exacto en céntimos con tres aportadores', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Marta', 'Beto'],
    priorities: ['Ana', 'Luis', 'Marta'],
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 20 },
      { id: 'q2', giver: 'Luis', bag: 'Beto', amount: 20 },
      { id: 'q3', giver: 'Marta', bag: 'Beto', amount: 20 }
    ],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Beto', item: 'Regalo', amount: 50, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  const charges = r.priorityCharges.map((c) => c.cents);
  near(charges.length, 3);
  near(charges.reduce((acc, cents) => acc + cents, 0), 1000);
  assert.deepEqual(charges.slice().sort((a, b) => a - b), [333, 333, 334]);
  near(engine.fromCents(r.totals.priorityChargesCents), 10);
  const totalAssigned = r.people.reduce((acc, p) => acc + p.assignedCents, 0);
  near(totalAssigned, 5000);
});

test('Prioridad: el beneficiario no se paga a sí mismo aunque tenga prioridad y cuota propia', () => {
  const state = {
    entities: ['Ana', 'Beto'],
    priorities: ['Ana', 'Beto'],
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 60 },
      { id: 'q2', giver: 'Beto', bag: 'Beto', amount: 40 }
    ],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Beto', item: 'Regalo', amount: 80, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  assert.deepEqual(r.priorityCharges.map((c) => [c.from, c.to, engine.fromCents(c.cents)]), [
    ['Ana', 'Beto', 20]
  ]);
  near(engine.fromCents(person(r, 'Ana').assignedCents), 80);
  near(engine.fromCents(person(r, 'Beto').assignedCents), 0);
  const totalAssigned = r.people.reduce((acc, p) => acc + p.assignedCents, 0);
  near(totalAssigned, 8000);
});

test('Prioridad: las bolsas sin regalos no generan cargos', () => {
  const state = {
    entities: ['Ana', 'Beto'],
    priorities: ['Ana'],
    quotas: [{ id: 'q1', giver: 'Ana', bag: 'Beto', amount: 100 }],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Ana', item: 'Devuelto', amount: 30, returned: true }],
    transfers: []
  };
  const r = engine.compute(state);
  assert.deepEqual(r.priorityCharges, []);
  near(r.totals.priorityChargesCents, 0);
  near(engine.fromCents(person(r, 'Ana').assignedCents), 0);
  near(engine.fromCents(person(r, 'Beto').assignedCents), 0);
  assert.deepEqual(paymentPairs(r), []);
});

test('Prioridad: formato en entities o en priorities y cambio dinámico', () => {
  const movements = {
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 50 },
      { id: 'q2', giver: 'Luis', bag: 'Beto', amount: 30 },
      { id: 'q3', giver: 'Marta', bag: 'Beto', amount: 20 }
    ],
    gifts: [{ id: 'g1', bag: 'Beto', buyer: 'Beto', item: 'Regalo', amount: 90, returned: false }],
    transfers: []
  };
  const fromObjects = engine.compute(Object.assign({
    entities: [{ name: 'Ana', priority: true }, { name: 'Luis' }, { name: 'Marta' }, { name: 'Beto' }]
  }, movements));
  assert.deepEqual(fromObjects.priorities, ['Ana']);
  assert.deepEqual(fromObjects.priorityCharges.map((c) => [c.from, c.to, engine.fromCents(c.cents)]), [
    ['Ana', 'Beto', 10]
  ]);
  const fromList = engine.compute(Object.assign({
    entities: ['Ana', 'Luis', 'Marta', 'Beto'],
    priorities: ['Ana', 'Luis']
  }, movements));
  assert.deepEqual(fromList.priorityCharges.map((c) => [c.from, c.to, engine.fromCents(c.cents)]), [
    ['Ana', 'Beto', 6.25],
    ['Luis', 'Beto', 3.75]
  ]);
  assert.equal(person(fromList, 'Luis').priority, true);
  assert.equal(person(fromList, 'Marta').priority, false);
  const withoutPriority = engine.compute(Object.assign({
    entities: ['Ana', 'Luis', 'Marta', 'Beto'],
    priorities: []
  }, movements));
  assert.deepEqual(withoutPriority.priorityCharges, []);
  near(engine.fromCents(person(withoutPriority, 'Ana').assignedCents), 50);
  near(engine.fromCents(person(withoutPriority, 'Beto').assignedCents), -10);
});

test('Datos de ejemplo: deudas directas pendientes', () => {
  const r = engine.compute(seed);
  const debts = r.directDebts.map((d) => [d.from, d.to, d.bag, engine.fromCents(d.cents)]);
  assert.deepEqual(debts, [
    ['Tata', 'Vero', 'Erik/Elia', 25],
    ['Nene', 'Tata', 'Vera/Paula', 25],
    ['Vero', 'Tata', 'Vera/Paula', 25]
  ]);
});

test('Datos de ejemplo: cuotas, desembolsos y saldos de los hermanos', () => {
  const r = engine.compute(seed);
  const nene = person(r, 'Nene');
  near(engine.fromCents(nene.netOutlayCents), 130.6);
  near(engine.fromCents(nene.assignedCents), 116.7);
  near(engine.fromCents(nene.directAdjustmentCents), -25);
  near(engine.fromCents(nene.balanceCents), -11.1);
  const tata = person(r, 'Tata');
  near(engine.fromCents(tata.netOutlayCents), 81.24);
  near(engine.fromCents(tata.assignedCents), 101.6);
  near(engine.fromCents(tata.directAdjustmentCents), 25);
  near(engine.fromCents(tata.balanceCents), 4.64);
  const vero = person(r, 'Vero');
  near(engine.fromCents(vero.netOutlayCents), 781);
  near(engine.fromCents(vero.assignedCents), 774.1);
  near(engine.fromCents(vero.directAdjustmentCents), 0);
  near(engine.fromCents(vero.balanceCents), 6.9);
  const mama = person(r, 'Mamá');
  near(engine.fromCents(mama.netOutlayCents), 180);
  near(engine.fromCents(mama.assignedCents), 180.44);
  near(engine.fromCents(mama.balanceCents), -0.44);
});

test('Regalo devuelto no cuenta en totales ni presupuesto', () => {
  const state = {
    entities: ['A', 'B'],
    quotas: [],
    gifts: [
      { id: '1', bag: 'B', buyer: 'A', item: 'Bien', amount: 100, returned: false },
      { id: '2', bag: 'B', buyer: 'A', item: 'Mal', amount: 50, returned: true }
    ],
    transfers: []
  };
  const r = engine.compute(state);
  near(engine.fromCents(r.totals.spentCents), 100);
  near(engine.fromCents(bag(r, 'B').budgetCents), 100);
  assert.deepEqual(paymentPairs(r), []);
});

test('Comprador adelanta y recibe transferencia parcial: solo debe el neto', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Beto'],
    quotas: [],
    gifts: [{ id: '1', bag: 'Beto', buyer: 'Ana', item: 'Regalo', amount: 100, returned: false }],
    transfers: [{ id: 't1', bag: 'Beto', amount: 60, giver: 'Luis', payee: 'Ana', paid: true }]
  };
  const r = engine.compute(state);
  const b = bag(r, 'Beto');
  near(engine.fromCents(b.budgetCents), 100);
  near(engine.fromCents(b.remainingCents), 0);
  assert.deepEqual(paymentPairs(r), []);
});

test('Transferencia impaga al comprador genera deuda por el importe pendiente', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Beto'],
    quotas: [],
    gifts: [{ id: '1', bag: 'Beto', buyer: 'Ana', item: 'Regalo', amount: 100, returned: false }],
    transfers: [{ id: 't1', bag: 'Beto', amount: 60, giver: 'Luis', payee: 'Ana', paid: false }]
  };
  const r = engine.compute(state);
  assert.deepEqual(paymentPairs(r), [['Luis', 'Ana', 60]]);
});

test('Cuota explícita: si el aportador paga de más, se le reconoce el adelanto', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Beto'],
    quotas: [{ id: 'q1', giver: 'Luis', bag: 'Beto', amount: 30 }],
    gifts: [{ id: '1', bag: 'Beto', buyer: 'Ana', item: 'Regalo', amount: 100, returned: false }],
    transfers: [{ id: 't1', bag: 'Beto', amount: 50, giver: 'Luis', payee: 'Ana', paid: true }]
  };
  const r = engine.compute(state);
  // Luis asume 30 pero paga 50; Ana aporta neto 50; Beto (beneficiario) cubre 20.
  // Ese exceso de Luis le vuelve como saldo a favor: Beto le paga 20.
  assert.deepEqual(paymentPairs(r), [['Beto', 'Luis', 20]]);
  const luis = person(r, 'Luis');
  near(engine.fromCents(luis.assignedCents), 30);
  near(engine.fromCents(luis.balanceCents), 20);
  near(engine.fromCents(person(r, 'Beto').assignedCents), 20);
});

test('Cuota explícita impaga se debe al beneficiario que compró su regalo', () => {
  const state = {
    entities: ['Luis', 'Beto'],
    quotas: [{ id: 'q1', giver: 'Luis', bag: 'Beto', amount: 30 }],
    gifts: [{ id: '1', bag: 'Beto', buyer: 'Beto', item: 'Regalo', amount: 100, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  // Luis debe su cuota de 30; Beto (beneficiario y comprador) asume los 70 restantes.
  assert.deepEqual(paymentPairs(r), [['Luis', 'Beto', 30]]);
  near(engine.fromCents(person(r, 'Beto').assignedCents), 70);
  near(engine.fromCents(person(r, 'Beto').balanceCents), 30);
});

test('Si el propio beneficiario compra y recibe dinero, se descuenta de su parte', () => {
  const state = {
    entities: ['Ana', 'Luis'],
    quotas: [{ id: 'q1', giver: 'Luis', bag: 'Ana', amount: 60 }],
    gifts: [
      { id: '1', bag: 'Ana', buyer: 'Ana', item: 'A', amount: 50, returned: false },
      { id: '2', bag: 'Ana', buyer: 'Luis', item: 'B', amount: 20, returned: false }
    ],
    transfers: [{ id: 't1', bag: 'Ana', amount: 20, giver: 'Luis', payee: 'Ana', paid: true }]
  };
  const r = engine.compute(state);
  // Gasto 70; Luis asume cuota 60 (20 en regalo + 40 restantes); Ana asume 10.
  near(engine.fromCents(person(r, 'Luis').assignedCents), 60);
  near(engine.fromCents(person(r, 'Ana').assignedCents), 10);
  // Luis pagó 20 regalo + 20 transferencia = 40; debe 20 a Ana.
  assert.deepEqual(paymentPairs(r), [['Luis', 'Ana', 20]]);
});

test('Bolsa sin regalos: transferencias pagadas no generan deudas; impagas sí', () => {
  const state = {
    entities: ['Ana', 'Luis', 'Beto'],
    quotas: [],
    gifts: [],
    transfers: [
      { id: 't1', bag: 'Beto', amount: 40, giver: 'Ana', payee: 'Luis', paid: true },
      { id: 't2', bag: 'Beto', amount: 25, giver: 'Luis', payee: 'Luis', paid: false },
      { id: 't3', bag: 'Beto', amount: 10, giver: 'Luis', payee: 'Ana', paid: false }
    ]
  };
  const r = engine.compute(state);
  near(engine.fromCents(bag(r, 'Beto').budgetCents), 75);
  near(engine.fromCents(bag(r, 'Beto').remainingCents), 75);
  // Luis debe 10 a Ana; su transferencia a sí mismo no cuenta.
  assert.deepEqual(paymentPairs(r), [['Luis', 'Ana', 10]]);
});

test('Compensación con varios deudores y acreedores', () => {
  const state = {
    entities: ['A', 'B', 'C', 'D', 'E'],
    quotas: [],
    gifts: [],
    transfers: [
      { id: 't1', bag: 'E', amount: 30, giver: 'A', payee: 'D', paid: false },
      { id: 't2', bag: 'E', amount: 10, giver: 'B', payee: 'C', paid: false },
      { id: 't3', bag: 'E', amount: 20, giver: 'C', payee: 'D', paid: false },
      { id: 't4', bag: 'E', amount: 5, giver: 'B', payee: 'E', paid: false }
    ]
  };
  const r = engine.compute(state);
  const balances = Object.fromEntries(r.people.filter((p) => p.balanceCents !== 0)
    .map((p) => [p.name, engine.fromCents(p.balanceCents)]));
  // C cobra 10 de B y debe 20 a D => deudor neto de 10.
  assert.deepEqual(balances, { A: -30, B: -15, C: -10, D: 50, E: 5 });
  near(engine.fromCents(r.totals.toSettleCents), 55);
});

test('Nombres con distinta tilde/mayúsculas se unifican', () => {
  const state = {
    entities: ['Mamá', 'Nene'],
    quotas: [{ id: 'q1', giver: 'mama', bag: 'NENE', amount: 10 }],
    gifts: [{ id: 'g1', bag: 'Nene', buyer: 'Mama', item: 'X', amount: 10, returned: false }],
    transfers: []
  };
  const r = engine.compute(state);
  near(r.order.length, 2);
  near(r.order[0], 'Mamá');
  near(engine.fromCents(r.totals.spentCents), 10);
  assert.deepEqual(paymentPairs(r), []);
});

test('parseAmount acepta formatos españoles y punto decimal', () => {
  near(engine.parseAmount('37,5'), 37.5);
  near(engine.parseAmount('1.234,56'), 1234.56);
  near(engine.parseAmount('1,234.56'), 1234.56);
  near(engine.parseAmount(' 60 € '), 60);
  near(engine.parseAmount('14.6'), 14.6);
  assert.ok(Number.isNaN(engine.parseAmount('abc')));
  assert.ok(Number.isNaN(engine.parseAmount('')));
});

test('La liquidación siempre suma cero y salda todos los saldos', () => {
  const state = {
    entities: ['A', 'B', 'C', 'D', 'E', 'F'],
    quotas: [
      { id: 'q1', giver: 'A', bag: 'F', amount: 80 },
      { id: 'q2', giver: 'B', bag: 'F', amount: 20 },
      { id: 'q3', giver: 'C', bag: 'D', amount: 35.5 }
    ],
    gifts: [
      { id: 'g1', bag: 'F', buyer: 'C', item: 'X', amount: 120, returned: false },
      { id: 'g2', bag: 'D', buyer: 'D', item: 'Y', amount: 50, returned: false },
      { id: 'g3', bag: 'D', buyer: 'E', item: 'Z', amount: 25, returned: false }
    ],
    transfers: [
      { id: 't1', bag: 'D', amount: 15, giver: 'A', payee: 'E', paid: false },
      { id: 't2', bag: 'B', amount: 12, giver: 'D', payee: 'B', paid: true },
      { id: 't3', bag: 'B', amount: 8, giver: 'B', payee: 'E', paid: false }
    ]
  };
  const r = engine.compute(state);
  const sumBalances = r.people.reduce((acc, p) => acc + p.balanceCents, 0);
  near(sumBalances, 0, 'La suma de saldos debe ser 0');
  const net = new Map(r.people.map((p) => [p.name, p.balanceCents]));
  r.settlement.payments.forEach((p) => {
    net.set(p.from, net.get(p.from) + p.cents);
    net.set(p.to, net.get(p.to) - p.cents);
  });
  net.forEach((value, key) => near(value, 0, 'Saldo sin liquidar de ' + key));
  assert.equal(r.settlement.payments.length <= r.people.length - 1, true);
});

test('Estado vacío no falla', () => {
  const r = engine.compute({});
  near(r.totals.spentCents, 0);
  near(r.totals.budgetCents, 0);
  assert.deepEqual(r.settlement.payments, []);
});

test('Desglose de liquidación: cada columna suma exactamente sus componentes', () => {
  const custom = {
    entities: ['Ana', 'Luis', 'Beto', 'Carla'],
    priorities: ['Ana', 'Luis'],
    quotas: [
      { id: 'q1', giver: 'Ana', bag: 'Beto', amount: 50 },
      { id: 'q2', giver: 'Luis', bag: 'Beto', amount: 30 },
      { id: 'q3', giver: 'Carla', bag: 'Beto', amount: 20 }
    ],
    gifts: [
      { id: 'g1', bag: 'Beto', buyer: 'Ana', item: 'Regalo A', amount: 20, returned: false },
      { id: 'g2', bag: 'Beto', buyer: 'Beto', item: 'Regalo B', amount: 70, returned: false },
      { id: 'g3', bag: 'Beto', buyer: 'Ana', item: 'Devuelto', amount: 99, returned: true },
      { id: 'g4', bag: 'Carla', buyer: 'Luis', item: 'Regalo C', amount: 40, returned: false }
    ],
    transfers: [
      { id: 't1', bag: 'Carla', amount: 15, giver: 'Ana', payee: 'Luis', paid: false },
      { id: 't2', bag: 'Carla', amount: 10, giver: 'Carla', payee: 'Ana', paid: true },
      { id: 't3', bag: 'Beto', amount: 25, giver: 'Luis', payee: 'Ana', paid: true },
      { id: 't4', bag: 'Beto', amount: 12, giver: 'Carla', payee: 'Ana', paid: false }
    ]
  };
  [seed, custom].forEach((state) => {
    const r = engine.compute(state);
    r.people.forEach((p) => {
      const giftsSum = p.breakdown.gifts.filter((g) => !g.returned)
        .reduce((acc, g) => acc + g.cents, 0);
      near(giftsSum, p.purchasesCents, p.name + ': regalos');
      const transfersSum = p.breakdown.transfers.entries
        .reduce((acc, entry) => acc + entry.signedCents, 0);
      near(transfersSum, p.netOutlayCents - p.purchasesCents, p.name + ': transferencias netas');
      const assignedSum = p.breakdown.assigned.reduce((acc, part) => acc + part.cents, 0);
      near(assignedSum, p.assignedCents, p.name + ': parte asignada');
      const directSum = p.breakdown.direct.reduce((acc, part) => acc + part.cents, 0);
      near(directSum, p.directAdjustmentCents, p.name + ': pendientes directas');
    });
  });
});

test('Datos de ejemplo: desglose de regalos, transferencias y parte asignada', () => {
  const r = engine.compute(seed);
  const nene = person(r, 'Nene');
  const neneGifts = nene.breakdown.gifts.filter((g) => !g.returned);
  near(neneGifts.length, 8);
  near(engine.fromCents(neneGifts.reduce((acc, g) => acc + g.cents, 0)), 882.6);
  assert.equal(nene.breakdown.gifts.some((g) => g.returned && g.item === 'Tenis'), true);
  assert.deepEqual(
    Object.fromEntries(nene.breakdown.assigned.map((part) => [
      part.type === 'priorityCharge' ? part.type + ':' + part.bag : part.type + ':' + part.bag,
      engine.fromCents(part.cents)
    ])),
    {
      'quota:Mamá': 36.6,
      'quota:Tata': 37.5,
      'priorityCharge:Tata': 2.5,
      'quota:Vero': 37.5,
      'ownBag:Nene': 2.6
    }
  );
  const tata = person(r, 'Tata');
  const tataDirect = tata.breakdown.direct.map((part) => [part.type, part.other, part.bag, engine.fromCents(part.cents)]);
  assert.deepEqual(tataDirect, [
    ['owes', 'Vero', 'Erik/Elia', -25],
    ['owed', 'Nene', 'Vera/Paula', 25],
    ['owed', 'Vero', 'Vera/Paula', 25]
  ]);
  const mama = person(r, 'Mamá');
  near(mama.breakdown.transfers.entries.reduce((acc, entry) => acc + entry.signedCents, 0), 12000);
  near(mama.breakdown.transfers.excluded.length, 3);
});

console.log('\n' + passed + ' pruebas superadas.');
