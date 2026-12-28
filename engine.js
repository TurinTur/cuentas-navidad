/*
 * Motor de cálculo de Cuentas de Navidad.
 * Trabaja con céntimos enteros para evitar errores de coma flotante.
 *
 * Reglas de reparto (documentadas también en la pestaña "Cómo funciona"):
 *  - Cada bolsa (persona o grupo) recibe un presupuesto formado por cuotas y por
 *    aportaciones directas (regalos comprados por otra persona o transferencias).
 *  - Si una persona tiene cuota explícita para una bolsa, esa cuota es su parte
 *    asignada. Lo que haya pagado de más se le reconoce como adelanto.
 *  - Si no hay cuota explícita, su parte asignada es lo que compró/transfirió
 *    para esa bolsa.
 *  - El resto del coste de los regalos de una bolsa es la "parte propia" de su
 *    beneficiario.
 *  - Si a una bolsa le sobra presupuesto, el sobrante se le reconoce al
 *    beneficiario. Además, si la bolsa tiene aportadores marcados con
 *    prioridad, estos le pagan al beneficiario, en proporción a su
 *    aportación, el importe no gastado (lo que falta para llegar al
 *    presupuesto máximo).
 *  - Las transferencias impagas de bolsas sin regalos todavía son deudas
 *    directas entre aportador y acreedor. Las de bolsas con regalos ya entran
 *    en la liquidación de costes.
 */
(function (global) {
  'use strict';

  var VERSION = 1;

  function normalizeName(value) {
    return String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
  }

  function nameKey(value) {
    return normalizeName(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function parseAmount(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    var s = String(raw == null ? '' : raw).trim().replace(/\s|€|eur/gi, '');
    if (!s) return NaN;
    var lastComma = s.lastIndexOf(',');
    var lastDot = s.lastIndexOf('.');
    if (lastComma !== -1 && lastDot !== -1) {
      if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastComma !== -1) {
      s = s.replace(',', '.');
    }
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  function toCents(value) {
    var n = parseAmount(value);
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  }

  function fromCents(cents) {
    return Math.round(Number(cents) || 0) / 100;
  }

  function addTo(map, key, amount) {
    map.set(key, (map.get(key) || 0) + amount);
  }

  // Reparte `amount` céntimos en proporción a `weights` con el método del
  // mayor resto; el resultado siempre suma exactamente `amount`.
  function allocateProportional(amount, weights) {
    var total = weights.reduce(function (acc, weight) { return acc + weight; }, 0);
    if (!amount || total <= 0 || !weights.length) {
      return weights.map(function () { return 0; });
    }
    var entries = weights.map(function (weight, index) {
      var numerator = amount * weight;
      var base = Math.floor(numerator / total);
      return { index: index, cents: base, remainder: numerator - base * total };
    });
    var used = entries.reduce(function (acc, entry) { return acc + entry.cents; }, 0);
    var pending = amount - used;
    var ranked = entries.slice().sort(function (a, b) {
      return b.remainder - a.remainder || a.index - b.index;
    });
    for (var i = 0; i < ranked.length && pending > 0; i += 1) {
      ranked[i].cents += 1;
      pending -= 1;
    }
    var out = new Array(weights.length);
    entries.forEach(function (entry) { out[entry.index] = entry.cents; });
    return out;
  }

  function compute(state) {
    var src = state || {};
    var order = [];
    var displayByKey = new Map();

    function resolve(raw) {
      var display = normalizeName(raw);
      var key = nameKey(display);
      if (!key) return '';
      if (displayByKey.has(key)) return displayByKey.get(key);
      displayByKey.set(key, display);
      order.push(display);
      return display;
    }

    var priorityKeys = new Set();
    function markPriority(raw) {
      var display = resolve(raw);
      if (display) priorityKeys.add(nameKey(display));
    }
    (Array.isArray(src.entities) ? src.entities : []).forEach(function (entity) {
      if (typeof entity === 'string') resolve(entity);
      else if (entity && typeof entity.name === 'string') {
        var display = resolve(entity.name);
        if (display && entity.priority) priorityKeys.add(nameKey(display));
      }
    });
    function loadPriorities(list) {
      (Array.isArray(list) ? list : []).forEach(function (entry) {
        if (typeof entry === 'string') markPriority(entry);
        else if (entry && typeof entry.name === 'string' && entry.priority !== false) markPriority(entry.name);
      });
    }
    loadPriorities(src.priorities);
    loadPriorities(src.priority);
    function isPriority(name) {
      return priorityKeys.has(nameKey(name));
    }

    // 1. Normalizar registros y nombres.
    var quotas = [];
    (Array.isArray(src.quotas) ? src.quotas : []).forEach(function (q) {
      if (!q) return;
      var bag = resolve(q.bag);
      var giver = resolve(q.giver);
      var cents = toCents(q.amount);
      if (!bag || !giver) return;
      quotas.push({ id: q.id, bag: bag, giver: giver, cents: cents, note: q.note || '' });
    });

    var gifts = [];
    (Array.isArray(src.gifts) ? src.gifts : []).forEach(function (g) {
      if (!g) return;
      var bag = resolve(g.bag);
      var buyer = resolve(g.buyer);
      if (!bag || !buyer) return;
      var returned = Boolean(g.returned);
      var rawCents = toCents(g.amount);
      gifts.push({
        id: g.id,
        bag: bag,
        buyer: buyer,
        item: String(g.item || ''),
        returned: returned,
        amountCents: returned ? 0 : Math.max(0, rawCents),
        rawAmountCents: Math.max(0, rawCents),
        note: g.note || ''
      });
    });

    var transfers = [];
    (Array.isArray(src.transfers) ? src.transfers : []).forEach(function (t) {
      if (!t) return;
      var bag = resolve(t.bag);
      var giver = resolve(t.giver);
      var payee = resolve(t.payee);
      if (!bag || !giver || !payee) return;
      transfers.push({
        id: t.id,
        bag: bag,
        giver: giver,
        payee: payee,
        cents: Math.max(0, toCents(t.amount)),
        paid: Boolean(t.paid),
        note: t.note || ''
      });
    });

    function emptyStats() {
      return {
        purchasesCents: 0,
        paidOutAllCents: 0,
        paidInAllCents: 0,
        pendingOutAllCents: 0,
        pendingInAllCents: 0,
        costTransfersNetCents: 0,
        assignedCents: 0,
        directAdjustmentCents: 0,
        balanceCents: 0,
        giftsCount: 0
      };
    }

    var stats = new Map();
    order.forEach(function (name) { stats.set(name, emptyStats()); });

    function ensureStats(name) {
      if (!stats.has(name)) {
        stats.set(name, emptyStats());
        if (order.indexOf(name) === -1) order.push(name);
      }
      return stats.get(name);
    }

    // 2. Gastos por bolsa y por comprador (los regalos devueltos no cuentan).
    var bagSpent = new Map();
    var bagValidGiftCount = new Map();
    var returnedCount = 0;
    gifts.forEach(function (g) {
      if (g.returned) returnedCount += 1;
      if (g.returned) return;
      addTo(bagSpent, g.bag, g.amountCents);
      bagValidGiftCount.set(g.bag, (bagValidGiftCount.get(g.bag) || 0) + 1);
      var st = ensureStats(g.buyer);
      st.purchasesCents += g.amountCents;
      st.giftsCount += 1;
    });
    order.forEach(function (name) { ensureStats(name); });

    // 3. Aportaciones asignadas por bolsa.
    //    - Pares con cuota explícita: manda la cuota.
    //    - Pares sin cuota: regalos cruzados (comprador != bolsa) + transferencias.
    var quotaByPair = new Map(); // bagKey||giverKey -> cents
    quotas.forEach(function (q) {
      var k = nameKey(q.bag) + '||' + nameKey(q.giver);
      addTo(quotaByPair, k, q.cents);
    });

    var directByPair = new Map(); // bagKey||personKey -> aportación directa sin cuota explícita
    function directEntry(bag, person) {
      var k = nameKey(bag) + '||' + nameKey(person);
      if (!directByPair.has(k)) {
        directByPair.set(k, {
          bag: bag,
          person: person,
          giftsCents: 0,
          transfersOutCents: 0,
          transfersInCents: 0
        });
      }
      return directByPair.get(k);
    }

    gifts.forEach(function (g) {
      if (g.returned || g.amountCents === 0) return;
      if (nameKey(g.buyer) === nameKey(g.bag)) return; // compra propia: no es aportación a otra bolsa
      directEntry(g.bag, g.buyer).giftsCents += g.amountCents;
    });
    transfers.forEach(function (t) {
      // Quien transfiere aporta; quien cobra la transferencia para esa bolsa
      // deja de haber adelantado ese importe (neteo en bolsas con regalos).
      if (nameKey(t.giver) !== nameKey(t.bag)) {
        directEntry(t.bag, t.giver).transfersOutCents += t.cents;
      }
      if (nameKey(t.payee) !== nameKey(t.bag)) {
        directEntry(t.bag, t.payee).transfersInCents += t.cents;
      }
    });

    var bagInfo = new Map();
    order.forEach(function (name) {
      bagInfo.set(name, {
        name: name,
        budgetCents: 0,
        externalBudgetCents: 0,
        selfBudgetCents: 0,
        spentCents: bagSpent.get(name) || 0,
        remainingCents: 0,
        residualCents: 0,
        priorityChargeCents: 0,
        contributors: [],
        currency: 'EUR'
      });
    });

    // Cuotas explícitas (incluye posibles cuotas de una persona a su propia bolsa).
    quotaByPair.forEach(function (cents, k) {
      var parts = k.split('||');
      var bagKey = parts[0];
      var giverKey = parts[1];
      var bag = displayByKey.get(bagKey);
      var giver = displayByKey.get(giverKey);
      if (!bag || !giver) return;
      var info = bagInfo.get(bag);
      info.budgetCents += cents;
      if (bagKey === giverKey) info.selfBudgetCents += cents;
      else info.externalBudgetCents += cents;
      info.contributors.push({ name: giver, cents: cents, origin: 'quota', priorityChargeCents: 0 });
    });

    // Aportaciones directas sin cuota explícita para ese par bolsa-aportador.
    // En bolsas con regalos, si alguien compró regalos y además cobró
    // transferencias por esa bolsa, su aportación neta es regalos + transferencias
    // enviadas - transferencias cobradas (lo cobrado ya lo puso otra persona).
    // En bolsas aún sin regalos se usa el importe bruto comprometido.
    directByPair.forEach(function (entry, k) {
      if (quotaByPair.has(k)) return; // ya hay cuota explícita: no duplicar
      var bagHasSpend = (bagSpent.get(entry.bag) || 0) > 0;
      var gross = entry.giftsCents + entry.transfersOutCents;
      var cents = bagHasSpend ? Math.max(0, gross - entry.transfersInCents) : gross;
      if (cents === 0) return;
      var info = bagInfo.get(entry.bag);
      info.budgetCents += cents;
      info.externalBudgetCents += cents;
      info.contributors.push({
        name: entry.person,
        cents: cents,
        origin: entry.giftsCents && entry.transfersOutCents ? 'mixed' : (entry.giftsCents ? 'gifts' : 'transfers'),
        priorityChargeCents: 0
      });
    });

    bagInfo.forEach(function (info) {
      info.remainingCents = info.budgetCents - info.spentCents;
      info.residualCents = info.spentCents - info.budgetCents;
      info.contributors.sort(function (a, b) { return b.cents - a.cents || a.name.localeCompare(b.name, 'es'); });
    });

    var priorityCharges = [];

    // 4. Reparto de costes de las bolsas que ya tienen regalos.
    bagInfo.forEach(function (info) {
      if (info.spentCents <= 0) return;
      // Si sobra presupuesto, el sobrante se le reconoce al beneficiario.
      // Además, los aportadores con prioridad le pagan al beneficiario, en
      // proporción a su aportación, el importe no gastado hasta completar el
      // presupuesto máximo. El propio beneficiario no se paga a sí mismo.
      var remaining = Math.max(0, info.remainingCents);
      var eligible = remaining > 0 ? info.contributors.filter(function (c) {
        return c.cents > 0 && isPriority(c.name) && nameKey(c.name) !== nameKey(info.name);
      }) : [];
      var totalCharge = 0;
      if (eligible.length) {
        var charges = allocateProportional(remaining, eligible.map(function (c) { return c.cents; }));
        eligible.forEach(function (c, index) {
          var charge = charges[index] || 0;
          c.priorityChargeCents = charge;
          totalCharge += charge;
          if (charge > 0) {
            priorityCharges.push({
              from: c.name,
              to: info.name,
              bag: info.name,
              cents: charge
            });
          }
        });
      }
      info.priorityChargeCents = totalCharge;
      // Cada aportante asume su aportación más el cargo por prioridad.
      info.contributors.forEach(function (c) {
        ensureStats(c.name).assignedCents += c.cents + c.priorityChargeCents;
      });
      // El beneficiario asume el resto del gasto, recibe el sobrante y los
      // cargos por prioridad de sus aportadores.
      ensureStats(info.name).assignedCents += info.residualCents - totalCharge;
    });

    // 5. Transferencias: las pagadas mueven caja; las impagas de bolsas con
    //    regalos ya están reflejadas en las aportaciones asignadas.
    var directDebts = [];
    var transfersPaidTotalCents = 0;
    var transfersPendingTotalCents = 0;

    transfers.forEach(function (t) {
      var giverStats = ensureStats(t.giver);
      var payeeStats = ensureStats(t.payee);
      if (t.paid) {
        transfersPaidTotalCents += t.cents;
        giverStats.paidOutAllCents += t.cents;
        payeeStats.paidInAllCents += t.cents;
        if ((bagSpent.get(t.bag) || 0) > 0) {
          giverStats.costTransfersNetCents += t.cents;
          payeeStats.costTransfersNetCents -= t.cents;
        }
      } else {
        transfersPendingTotalCents += t.cents;
        giverStats.pendingOutAllCents += t.cents;
        payeeStats.pendingInAllCents += t.cents;
        if ((bagSpent.get(t.bag) || 0) === 0) {
          // Bolsa aún sin regalos: la transferencia impaga es una deuda directa.
          giverStats.directAdjustmentCents -= t.cents;
          payeeStats.directAdjustmentCents += t.cents;
          directDebts.push({
            from: t.giver,
            to: t.payee,
            bag: t.bag,
            cents: t.cents,
            note: t.note,
            transferId: t.id
          });
        }
      }
    });

    // 5b. Desgloses por persona para explicar cada columna de la liquidación.
    // Cada lista suma exactamente la cifra correspondiente (regalos, transferencias,
    // parte asignada y pendientes directas).
    var giftBreakdown = new Map();
    gifts.forEach(function (g) {
      var key = nameKey(g.buyer);
      if (!giftBreakdown.has(key)) giftBreakdown.set(key, []);
      giftBreakdown.get(key).push({
        id: g.id,
        item: g.item,
        bag: g.bag,
        cents: g.amountCents,
        rawCents: g.rawAmountCents,
        returned: g.returned,
        note: g.note
      });
    });

    var transferBreakdown = new Map();
    function transferBucket(name) {
      var key = nameKey(name);
      if (!transferBreakdown.has(key)) {
        transferBreakdown.set(key, { entries: [], excluded: [] });
      }
      return transferBreakdown.get(key);
    }
    transfers.forEach(function (t) {
      var bagHasSpend = (bagSpent.get(t.bag) || 0) > 0;
      var giverKey = nameKey(t.giver);
      var payeeKey = nameKey(t.payee);
      if (t.paid && bagHasSpend) {
        if (giverKey === payeeKey) {
          transferBucket(t.giver).entries.push({
            id: t.id, type: 'self', bag: t.bag, other: t.giver,
            cents: t.cents, signedCents: 0, paid: true, note: t.note
          });
        } else {
          transferBucket(t.giver).entries.push({
            id: t.id, type: 'out', bag: t.bag, other: t.payee,
            cents: t.cents, signedCents: t.cents, paid: true, note: t.note
          });
          transferBucket(t.payee).entries.push({
            id: t.id, type: 'in', bag: t.bag, other: t.giver,
            cents: t.cents, signedCents: -t.cents, paid: true, note: t.note
          });
        }
        return;
      }
      var reason = t.paid
        ? 'paid-without-gifts'
        : (bagHasSpend ? 'pending-with-gifts' : 'pending-without-gifts');
      var excluded = {
        id: t.id, bag: t.bag, cents: t.cents, paid: t.paid,
        reason: reason, note: t.note
      };
      if (giverKey === payeeKey) {
        transferBucket(t.giver).excluded.push(Object.assign({ type: 'self', other: t.giver }, excluded));
      } else {
        transferBucket(t.giver).excluded.push(Object.assign({ type: 'out', other: t.payee }, excluded));
        transferBucket(t.payee).excluded.push(Object.assign({ type: 'in', other: t.giver }, excluded));
      }
    });

    var assignedBreakdown = new Map();
    function addAssignedPart(name, part) {
      var key = nameKey(name);
      if (!assignedBreakdown.has(key)) assignedBreakdown.set(key, []);
      assignedBreakdown.get(key).push(part);
    }
    bagInfo.forEach(function (info) {
      if (info.spentCents <= 0) return;
      info.contributors.forEach(function (c) {
        if (c.cents !== 0) {
          var part = {
            type: c.origin === 'quota' ? 'quota' : 'direct',
            bag: info.name,
            cents: c.cents,
            origin: c.origin
          };
          if (c.origin === 'quota') {
            part.quotas = quotas.filter(function (q) {
              return nameKey(q.giver) === nameKey(c.name) && nameKey(q.bag) === nameKey(info.name);
            }).map(function (q) {
              return { id: q.id, cents: q.cents, note: q.note };
            });
          } else {
            var entry = directByPair.get(nameKey(info.name) + '||' + nameKey(c.name));
            part.direct = {
              gifts: gifts.filter(function (g) {
                return !g.returned && g.amountCents > 0 &&
                  nameKey(g.buyer) === nameKey(c.name) && nameKey(g.bag) === nameKey(info.name) &&
                  nameKey(g.buyer) !== nameKey(g.bag);
              }).map(function (g) {
                return { id: g.id, item: g.item, cents: g.amountCents, note: g.note };
              }),
              transfersOut: transfers.filter(function (t) {
                return nameKey(t.bag) === nameKey(info.name) && nameKey(t.giver) === nameKey(c.name) &&
                  nameKey(t.giver) !== nameKey(t.bag);
              }).map(function (t) {
                return { id: t.id, other: t.payee, cents: t.cents, paid: t.paid, note: t.note };
              }),
              transfersIn: transfers.filter(function (t) {
                return nameKey(t.bag) === nameKey(info.name) && nameKey(t.payee) === nameKey(c.name) &&
                  nameKey(t.payee) !== nameKey(t.bag);
              }).map(function (t) {
                return { id: t.id, other: t.giver, cents: t.cents, paid: t.paid, note: t.note };
              }),
              giftsCents: entry ? entry.giftsCents : 0,
              transfersOutCents: entry ? entry.transfersOutCents : 0,
              transfersInCents: entry ? entry.transfersInCents : 0
            };
          }
          addAssignedPart(c.name, part);
        }
        if (c.priorityChargeCents > 0) {
          addAssignedPart(c.name, {
            type: 'priorityCharge',
            bag: info.name,
            cents: c.priorityChargeCents
          });
        }
      });
      if (info.residualCents !== 0) {
        addAssignedPart(info.name, {
          type: 'ownBag',
          bag: info.name,
          cents: info.residualCents,
          spentCents: info.spentCents,
          budgetCents: info.budgetCents,
          remainingCents: info.remainingCents
        });
      }
      if (info.priorityChargeCents > 0) {
        addAssignedPart(info.name, {
          type: 'priorityBenefit',
          bag: info.name,
          cents: -info.priorityChargeCents,
          chargeCents: info.priorityChargeCents,
          payers: info.contributors.filter(function (c) { return c.priorityChargeCents > 0; })
            .map(function (c) { return { name: c.name, cents: c.priorityChargeCents }; })
        });
      }
    });

    var directBreakdown = new Map();
    function addDirectPart(name, part) {
      var key = nameKey(name);
      if (!directBreakdown.has(key)) directBreakdown.set(key, []);
      directBreakdown.get(key).push(part);
    }
    directDebts.forEach(function (d) {
      if (nameKey(d.from) === nameKey(d.to)) return; // se compensa consigo mismo
      var base = { bag: d.bag, note: d.note, transferId: d.transferId };
      addDirectPart(d.from, Object.assign({ type: 'owes', cents: -d.cents, other: d.to }, base));
      addDirectPart(d.to, Object.assign({ type: 'owed', cents: d.cents, other: d.from }, base));
    });

    // 6. Saldos finales por persona/bolsa.
    order.forEach(function (name) {
      var st = stats.get(name);
      st.netOutlayCents = st.purchasesCents + st.costTransfersNetCents;
      st.balanceCents = st.netOutlayCents - st.assignedCents + st.directAdjustmentCents;
    });

    var people = order.map(function (name) {
      var st = stats.get(name);
      var key = nameKey(name);
      return {
        name: name,
        purchasesCents: st.purchasesCents,
        giftsCount: st.giftsCount,
        netOutlayCents: st.netOutlayCents,
        assignedCents: st.assignedCents,
        directAdjustmentCents: st.directAdjustmentCents,
        balanceCents: st.balanceCents,
        priority: isPriority(name),
        paidOutAllCents: st.paidOutAllCents,
        paidInAllCents: st.paidInAllCents,
        pendingOutAllCents: st.pendingOutAllCents,
        pendingInAllCents: st.pendingInAllCents,
        active: st.purchasesCents !== 0 || st.netOutlayCents !== 0 || st.assignedCents !== 0 ||
          st.directAdjustmentCents !== 0 || st.balanceCents !== 0 ||
          st.pendingOutAllCents !== 0 || st.pendingInAllCents !== 0,
        receivesCents: Math.max(0, st.balanceCents),
        paysCents: Math.max(0, -st.balanceCents),
        breakdown: {
          gifts: giftBreakdown.get(key) || [],
          transfers: transferBreakdown.get(key) || { entries: [], excluded: [] },
          assigned: assignedBreakdown.get(key) || [],
          direct: directBreakdown.get(key) || []
        }
      };
    });

    // 7. Compensación de deudas: emparejar deudores y acreedores.
    var debtors = people.filter(function (p) { return p.balanceCents < 0; })
      .map(function (p) { return { name: p.name, remaining: -p.balanceCents }; })
      .sort(function (a, b) { return b.remaining - a.remaining || a.name.localeCompare(b.name, 'es'); });
    var creditors = people.filter(function (p) { return p.balanceCents > 0; })
      .map(function (p) { return { name: p.name, remaining: p.balanceCents }; })
      .sort(function (a, b) { return b.remaining - a.remaining || a.name.localeCompare(b.name, 'es'); });

    var payments = [];
    var di = 0;
    var ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      var amount = Math.min(debtors[di].remaining, creditors[ci].remaining);
      if (amount > 0) {
        payments.push({ from: debtors[di].name, to: creditors[ci].name, cents: amount });
        debtors[di].remaining -= amount;
        creditors[ci].remaining -= amount;
      }
      if (debtors[di].remaining === 0) di += 1;
      if (creditors[ci].remaining === 0) ci += 1;
    }

    function sum(list, fn) {
      return list.reduce(function (acc, item) { return acc + fn(item); }, 0);
    }

    var bagRows = order.map(function (name) {
      var info = bagInfo.get(name);
      return {
        name: info.name,
        budgetCents: info.budgetCents,
        externalBudgetCents: info.externalBudgetCents,
        selfBudgetCents: info.selfBudgetCents,
        spentCents: info.spentCents,
        remainingCents: info.remainingCents,
        residualCents: info.residualCents,
        priorityChargeCents: info.priorityChargeCents,
        contributors: info.contributors,
        giftCount: bagValidGiftCount.get(name) || 0,
        active: info.budgetCents !== 0 || info.spentCents !== 0
      };
    });

    var buyers = people.filter(function (p) { return p.purchasesCents !== 0 || p.giftsCount > 0; })
      .map(function (p) { return { name: p.name, purchasesCents: p.purchasesCents, giftsCount: p.giftsCount }; })
      .sort(function (a, b) { return b.purchasesCents - a.purchasesCents || a.name.localeCompare(b.name, 'es'); });

    var totalBudgetCents = sum(bagRows, function (b) { return b.budgetCents; });
    var totalSpentCents = sum(bagRows, function (b) { return b.spentCents; });
    var totalQuotasCents = sum(quotas, function (q) { return q.cents; });

    var transferRowsComputed = transfers.map(function (t) {
      return {
        id: t.id,
        bag: t.bag,
        giver: t.giver,
        payee: t.payee,
        cents: t.cents,
        paid: t.paid,
        note: t.note,
        bagHasGifts: (bagSpent.get(t.bag) || 0) > 0
      };
    });

    return {
      version: VERSION,
      order: order,
      priorities: order.filter(isPriority),
      bagRows: bagRows,
      buyers: buyers,
      people: people,
      settlement: {
        balances: people.filter(function (p) { return p.balanceCents !== 0; }),
        payments: payments,
        totalToSettleCents: sum(payments, function (p) { return p.cents; })
      },
      priorityCharges: priorityCharges,
      directDebts: directDebts,
      totals: {
        budgetCents: totalBudgetCents,
        spentCents: totalSpentCents,
        remainingCents: totalBudgetCents - totalSpentCents,
        quotasCents: totalQuotasCents,
        transfersPaidCents: transfersPaidTotalCents,
        transfersPendingCents: transfersPendingTotalCents,
        priorityChargesCents: sum(priorityCharges, function (p) { return p.cents; }),
        toSettleCents: sum(payments, function (p) { return p.cents; }),
        returnedGifts: returnedCount,
        giftsCount: gifts.filter(function (g) { return !g.returned; }).length,
        quotasCount: quotas.length,
        transfersCount: transfers.length
      },
      transferRows: transferRowsComputed,
      normalized: { quotas: quotas, gifts: gifts, transfers: transfers }
    };
  }

  var api = {
    VERSION: VERSION,
    compute: compute,
    parseAmount: parseAmount,
    toCents: toCents,
    fromCents: fromCents,
    normalizeName: normalizeName,
    nameKey: nameKey
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CuentasEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
