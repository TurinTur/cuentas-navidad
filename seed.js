/*
 * Datos de ejemplo basados en la hoja familiar original.
 * Todas las cifras están en euros. Los campos de texto son libres.
 *
 * Composición de las bolsas (cada aportación es una cuota):
 *  - Nene, Tata y Vero: 135 € cada una (60 € de Mamá y 37,50 € de cada uno
 *    de los otros dos hermanos).
 *  - Erik/Elia: 100 € (25 € de Tata, 25 € de Nene y 50 € de Mamá).
 *  - Vera/Paula (la antigua «Niños de tata» es la misma entidad): 120 €
 *    (20 € de Nene, 20 € de Vero y 80 € de Mamá).
 *  - Angel: 40 € de Mamá.
 *  - Francis: 660 € de Vero.
 * Las transferencias de la hoja original registran los pagos de estas bolsas.
 * Nene, Tata y Vero tienen prioridad: si una bolsa con regalos gasta menos
 * que su presupuesto, sus aportadores con prioridad pagan al beneficiario la
 * diferencia no gastada en proporción a lo aportado.
 */
(function (global) {
  'use strict';

  var SEED_DATA = {
    version: 1,
    entities: [
      'Mamá',
      'Tata',
      'Nene',
      'Vero',
      'Francis',
      'Erik/Elia',
      'Vera/Paula',
      'Angel'
    ],
    priorities: ['Nene', 'Tata', 'Vero'],
    quotas: [
      // Nene: 60 + 37,50 + 37,50 = 135
      { id: 'q1', giver: 'Mamá', bag: 'Nene', amount: 60, note: '' },
      { id: 'q2', giver: 'Tata', bag: 'Nene', amount: 37.5, note: '' },
      { id: 'q3', giver: 'Vero', bag: 'Nene', amount: 37.5, note: '' },
      // Tata: 60 + 37,50 + 37,50 = 135
      { id: 'q4', giver: 'Mamá', bag: 'Tata', amount: 60, note: '' },
      { id: 'q5', giver: 'Nene', bag: 'Tata', amount: 37.5, note: '' },
      { id: 'q6', giver: 'Vero', bag: 'Tata', amount: 37.5, note: '' },
      // Vero: 60 + 37,50 + 37,50 = 135
      { id: 'q7', giver: 'Mamá', bag: 'Vero', amount: 60, note: '' },
      { id: 'q8', giver: 'Nene', bag: 'Vero', amount: 37.5, note: '' },
      { id: 'q9', giver: 'Tata', bag: 'Vero', amount: 37.5, note: '' },
      // Erik/Elia: 25 + 25 + 50 = 100
      { id: 'q10', giver: 'Tata', bag: 'Erik/Elia', amount: 25, note: '' },
      { id: 'q11', giver: 'Nene', bag: 'Erik/Elia', amount: 25, note: '' },
      { id: 'q12', giver: 'Mamá', bag: 'Erik/Elia', amount: 50, note: '' },
      // Vera/Paula (misma entidad que «Niños de tata»): 20 + 20 + 80 = 120
      { id: 'q13', giver: 'Nene', bag: 'Vera/Paula', amount: 20, note: '' },
      { id: 'q14', giver: 'Vero', bag: 'Vera/Paula', amount: 20, note: '' },
      { id: 'q15', giver: 'Mamá', bag: 'Vera/Paula', amount: 80, note: '' },
      // Angel: 40
      { id: 'q16', giver: 'Mamá', bag: 'Angel', amount: 40, note: '' },
      // Francis: 660
      { id: 'q17', giver: 'Vero', bag: 'Francis', amount: 660, note: '' }
    ],
    gifts: [
      { id: 'g1', bag: 'Francis', buyer: 'Nene', item: 'Insta360 X6', amount: 660, returned: false, note: '' },
      { id: 'g2', bag: 'Mamá', buyer: 'Nene', item: 'Tenis', amount: 0, returned: true, note: 'Cumple!' },
      { id: 'g3', bag: 'Nene', buyer: 'Mamá', item: 'Pijama entretiempo', amount: 20, returned: false, note: '' },
      { id: 'g4', bag: 'Nene', buyer: 'Mamá', item: 'Camisetas', amount: 8, returned: false, note: '' },
      { id: 'g5', bag: 'Nene', buyer: 'Nene', item: 'Código Secreto', amount: 17.5, returned: false, note: '' },
      { id: 'g6', bag: 'Nene', buyer: 'Nene', item: 'Brazo monitor', amount: 27.5, returned: false, note: '' },
      { id: 'g7', bag: 'Nene', buyer: 'Nene', item: 'Pad escritorio', amount: 14.6, returned: false, note: '' },
      { id: 'g8', bag: 'Nene', buyer: 'Nene', item: 'Gafas sol', amount: 15, returned: false, note: '' },
      { id: 'g9', bag: 'Nene', buyer: 'Nene', item: 'Jamonero', amount: 35, returned: false, note: '' },
      { id: 'g10', bag: 'Tata', buyer: 'Nene', item: 'Máscara led', amount: 100, returned: false, note: '' },
      { id: 'g11', bag: 'Tata', buyer: 'Nene', item: 'Colgante', amount: 13, returned: false, note: '' },
      { id: 'g12', bag: 'Tata', buyer: 'Tata', item: 'Rizador', amount: 17, returned: false, note: '' },
      { id: 'g13', bag: 'Vero', buyer: 'Mamá', item: 'Zapatillas', amount: 20, returned: false, note: '' },
      { id: 'g14', bag: 'Vero', buyer: 'Mamá', item: 'Espejo led', amount: 12, returned: false, note: '' },
      { id: 'g15', bag: 'Vero', buyer: 'Tata', item: 'Polvos bronceadores', amount: 34, returned: false, note: '' },
      { id: 'g16', bag: 'Vero', buyer: 'Vero', item: 'Tratamiento cara', amount: 69, returned: false, note: '' }
    ],
    transfers: [
      { id: 't1', bag: 'Erik/Elia', amount: 25, giver: 'Tata', payee: 'Vero', paid: false, note: '' },
      { id: 't2', bag: 'Erik/Elia', amount: 25, giver: 'Nene', payee: 'Nene', paid: true, note: '' },
      { id: 't3', bag: 'Erik/Elia', amount: 50, giver: 'Mamá', payee: 'Nene', paid: true, note: '' },
      { id: 't4', bag: 'Vera/Paula', amount: 20, giver: 'Nene', payee: 'Tata', paid: false, note: '' },
      { id: 't5', bag: 'Vera/Paula', amount: 20, giver: 'Vero', payee: 'Tata', paid: false, note: '' },
      { id: 't6', bag: 'Vera/Paula', amount: 80, giver: 'Mamá', payee: 'Tata', paid: true, note: '' },
      { id: 't7', bag: 'Angel', amount: 40, giver: 'Mamá', payee: 'Tata', paid: true, note: '' },
      { id: 't8', bag: 'Francis', amount: 660, giver: 'Vero', payee: 'Nene', paid: true, note: '' },
      { id: 't9', bag: 'Nene', amount: 32, giver: 'Mamá', payee: 'Nene', paid: true, note: '(60-20-8=32)' },
      { id: 't10', bag: 'Tata', amount: 60, giver: 'Mamá', payee: 'Nene', paid: true, note: '' },
      { id: 't11', bag: 'Vero', amount: 28, giver: 'Mamá', payee: 'Vero', paid: true, note: '(60-20-12=28)' }
    ]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SEED_DATA;
  global.SEED_DATA = SEED_DATA;
})(typeof window !== 'undefined' ? window : globalThis);
