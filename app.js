/* Cuentas de Navidad · interfaz, estado local y eventos */
(function () {
  'use strict';

  var Engine = window.CuentasEngine;
  var SEED = null;
  var STORAGE_KEY = 'cuentas-navidad:v1';
  // Cuotas de ejemplos anteriores para actualizarlos sin perder datos guardados.
  var LEGACY_EXAMPLE_QUOTAS = [
    // Ejemplo original (4 cuotas).
    [
      { giver: 'Mamá', bag: 'Nene', amount: 60 },
      { giver: 'Nene', bag: 'Tata', amount: 37.5 },
      { giver: 'Tata', bag: 'Nene', amount: 37.5 },
      { giver: 'Nene', bag: 'Niños de tata', amount: 20 }
    ],
    // Ejemplo publicado antes de unificar «Niños de tata» con Vera/Paula (10 cuotas).
    [
      { giver: 'Mamá', bag: 'Nene', amount: 60 },
      { giver: 'Mamá', bag: 'Tata', amount: 60 },
      { giver: 'Mamá', bag: 'Vero', amount: 60 },
      { giver: 'Nene', bag: 'Tata', amount: 37.5 },
      { giver: 'Nene', bag: 'Vero', amount: 37.5 },
      { giver: 'Tata', bag: 'Nene', amount: 37.5 },
      { giver: 'Tata', bag: 'Vero', amount: 37.5 },
      { giver: 'Vero', bag: 'Nene', amount: 37.5 },
      { giver: 'Vero', bag: 'Tata', amount: 37.5 },
      { giver: 'Nene', bag: 'Niños de tata', amount: 20 }
    ]
  ];
  // «Niños de tata» y «Vera/Paula» son la misma entidad.
  var LEGACY_ALIAS = 'Niños de tata';
  var CANONICAL_ALIAS = 'Vera/Paula';
  var VIEWS = ['resumen', 'cuotas', 'regalos', 'transferencias', 'liquidacion', 'datos'];
  var NAV = [
    { id: 'resumen', label: 'Resumen', icon: 'sparkle' },
    { id: 'cuotas', label: 'Cuotas', icon: 'wallet' },
    { id: 'regalos', label: 'Regalos', icon: 'gift' },
    { id: 'transferencias', label: 'Transferencias', icon: 'arrows' },
    { id: 'liquidacion', label: 'Liquidación', icon: 'scale' },
    { id: 'datos', label: 'Datos', icon: 'database' }
  ];
  var TITLES = {
    resumen: 'Resumen',
    cuotas: 'Cuotas',
    regalos: 'Regalos',
    transferencias: 'Transferencias',
    liquidacion: 'Liquidación',
    datos: 'Datos'
  };

  var app = document.getElementById('app');
  var tabsEl = document.getElementById('tabs');
  var modal = document.getElementById('modal');
  var breakdownPopover = document.getElementById('breakdown-popover');
  var saveChip = document.getElementById('save-chip');
  var saveText = document.getElementById('save-text');
  var toastRegion = document.getElementById('toast-region');
  var importInput = document.getElementById('import-file');

  var moneyFmt = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  var ui = {
    view: 'resumen',
    giftSearch: '',
    giftBuyer: 'all',
    sort: {
      cuotas: { key: '', dir: 'asc' },
      regalos: { key: '', dir: 'asc' },
      transferencias: { key: '', dir: 'asc' }
    }
  };

  var state = null;
  var result = null;
  var modalSubmit = null;
  var saveTimer = null;
  var lastRenderedView = null;
  var breakdownState = {
    trigger: null,
    pinned: false,
    hideTimer: null
  };

  /* ======================================================================
     Utilidades
     ====================================================================== */

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function money(cents) {
    return moneyFmt.format((Math.round(Number(cents) || 0)) / 100);
  }

  function moneyAbs(cents) {
    return money(Math.abs(cents));
  }

  function signedMoney(cents) {
    if (!cents) return '0,00 €';
    return (cents > 0 ? '+' : '−') + money(Math.abs(cents));
  }

  function amountInput(value) {
    var n = Engine.toCents(value) / 100;
    if (!n) return '';
    return String(n).replace('.', ',');
  }

  function icon(name, extraClass) {
    return '<svg class="icon ' + (extraClass || '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function hashText(value) {
    var hash = 0;
    var text = String(value || '');
    for (var i = 0; i < text.length; i += 1) {
      hash = ((hash << 5) - hash) + text.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  function initials(name) {
    var words = String(name || '').trim().split(/[\s/]+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }

  function looksLikeGroup(name) {
    var key = Engine.nameKey(name);
    return key.indexOf('/') !== -1 || key.indexOf('ninos') === 0 || key.indexOf('familia') === 0;
  }

  function avatar(name, size) {
    var cls = 'avatar av-' + (hashText(Engine.nameKey(name)) % 8);
    if (size) cls += ' avatar-' + size;
    if (looksLikeGroup(name)) cls += ' is-group';
    return '<span class="' + cls + '" aria-hidden="true">' + esc(initials(name)) + '</span>';
  }

  function plural(n, singular, pluralWord) {
    return n + ' ' + (n === 1 ? singular : (pluralWord || singular + 's'));
  }

  function toBool(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    var key = String(value == null ? '' : value).trim().toLowerCase();
    return key === 'true' || key === '1' || key === 'si' || key === 'sí' || key === 'yes';
  }

  function sectionHead(eyebrow, title, desc, actionsHtml) {
    return '<div class="section-head">' +
      '<div class="section-head-copy">' +
        '<p class="eyebrow">' + eyebrow + '</p>' +
        '<h2 class="section-title">' + title + '</h2>' +
        '<p class="section-desc">' + desc + '</p>' +
      '</div>' +
      (actionsHtml ? '<div class="section-actions">' + actionsHtml + '</div>' : '') +
    '</div>';
  }

  function emptyState(iconName, title, text, actionHtml) {
    return '<div class="empty">' +
      '<div class="empty-icon">' + icon(iconName) + '</div>' +
      '<h3>' + title + '</h3>' +
      '<p>' + text + '</p>' +
      (actionHtml || '') +
    '</div>';
  }

  function addButton(kind, label) {
    return '<button type="button" class="btn btn-primary" data-action="open-add" data-kind="' + kind + '">' +
      icon('plus') + '<span>' + label + '</span></button>';
  }

  /* ======================================================================
     Estado y persistencia
     ====================================================================== */

  function normalizeState(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var entities = [];
    var byKey = new Map();
    var priorityKeys = Object.create(null);

    function addEntity(value) {
      var display = Engine.normalizeName(value);
      var key = Engine.nameKey(display);
      if (!key) return '';
      if (byKey.has(key)) return byKey.get(key);
      byKey.set(key, display);
      entities.push(display);
      return display;
    }

    function markPriority(value) {
      var display = addEntity(value);
      var key = Engine.nameKey(display);
      if (key) priorityKeys[key] = true;
      return display;
    }

    (Array.isArray(src.entities) ? src.entities : []).forEach(function (entity) {
      if (typeof entity === 'string') addEntity(entity);
      else if (entity && typeof entity.name === 'string') {
        addEntity(entity.name);
        if (toBool(entity.priority)) markPriority(entity.name);
      }
    });

    function loadPriorityList(list) {
      (Array.isArray(list) ? list : []).forEach(function (entry) {
        if (typeof entry === 'string') markPriority(entry);
        else if (entry && typeof entry.name === 'string' && entry.priority !== false) markPriority(entry.name);
      });
    }
    loadPriorityList(src.priorities);
    loadPriorityList(src.priority);

    function canon(value) {
      return addEntity(value);
    }

    function amountOf(value) {
      var n = Engine.parseAmount(value);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    }

    var quotas = [];
    (Array.isArray(src.quotas) ? src.quotas : []).forEach(function (q) {
      if (!q || typeof q !== 'object') return;
      var giver = canon(q.giver);
      var bag = canon(q.bag);
      if (!giver || !bag) return;
      quotas.push({
        id: q.id ? String(q.id) : uid('q'),
        giver: giver,
        bag: bag,
        amount: amountOf(q.amount),
        note: String(q.note == null ? '' : q.note)
      });
    });

    var gifts = [];
    (Array.isArray(src.gifts) ? src.gifts : []).forEach(function (g) {
      if (!g || typeof g !== 'object') return;
      var bag = canon(g.bag);
      var buyer = canon(g.buyer);
      if (!bag || !buyer) return;
      var returned = toBool(g.returned);
      gifts.push({
        id: g.id ? String(g.id) : uid('g'),
        bag: bag,
        buyer: buyer,
        item: String(g.item == null ? '' : g.item),
        amount: returned ? 0 : amountOf(g.amount),
        returned: returned,
        note: String(g.note == null ? '' : g.note)
      });
    });

    var transfers = [];
    (Array.isArray(src.transfers) ? src.transfers : []).forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      var bag = canon(t.bag);
      var giver = canon(t.giver);
      var payee = canon(t.payee);
      if (!bag || !giver || !payee) return;
      transfers.push({
        id: t.id ? String(t.id) : uid('t'),
        bag: bag,
        amount: amountOf(t.amount),
        giver: giver,
        payee: payee,
        paid: toBool(t.paid),
        note: String(t.note == null ? '' : t.note)
      });
    });

    var priorities = entities.filter(function (name) {
      return Boolean(priorityKeys[Engine.nameKey(name)]);
    });
    return { version: 1, entities: entities, priorities: priorities, quotas: quotas, gifts: gifts, transfers: transfers };
  }

  function sameQuotaSet(quotas, expected) {
    if (!Array.isArray(quotas) || quotas.length !== expected.length) return false;
    var pending = quotas.slice();
    return expected.every(function (legacy) {
      var index = pending.findIndex(function (q) {
        return q && typeof q === 'object' &&
          Engine.nameKey(q.giver) === Engine.nameKey(legacy.giver) &&
          Engine.nameKey(q.bag) === Engine.nameKey(legacy.bag) &&
          Engine.toCents(q.amount) === Engine.toCents(legacy.amount);
      });
      if (index === -1) return false;
      pending.splice(index, 1);
      return true;
    });
  }

  function isLegacyExampleQuotas(quotas) {
    return LEGACY_EXAMPLE_QUOTAS.some(function (expected) {
      return sameQuotaSet(quotas, expected);
    });
  }

  // Unifica el nombre antiguo «Niños de tata» con «Vera/Paula» en todas las listas.
  function mergeLegacyAlias(source) {
    if (Engine.nameKey(LEGACY_ALIAS) === Engine.nameKey(CANONICAL_ALIAS)) return source;
    function fix(value) {
      return Engine.nameKey(value) === Engine.nameKey(LEGACY_ALIAS) ? CANONICAL_ALIAS : value;
    }
    function mapList(list, fields) {
      if (!Array.isArray(list)) return list;
      return list.map(function (item) {
        if (!item || typeof item !== 'object') return item;
        var copy = Object.assign({}, item);
        fields.forEach(function (field) {
          if (copy[field] != null) copy[field] = fix(copy[field]);
        });
        return copy;
      });
    }
    var next = Object.assign({}, source);
    next.entities = Array.isArray(source.entities) ? source.entities.map(function (entity) {
      if (typeof entity === 'string') return fix(entity);
      if (entity && typeof entity === 'object') {
        var copy = Object.assign({}, entity);
        if (copy.name != null) copy.name = fix(copy.name);
        return copy;
      }
      return entity;
    }) : source.entities;
    next.priorities = Array.isArray(source.priorities) ? source.priorities.map(fix) : source.priorities;
    next.priority = Array.isArray(source.priority) ? source.priority.map(fix) : source.priority;
    next.quotas = mapList(source.quotas, ['giver', 'bag']);
    next.gifts = mapList(source.gifts, ['bag', 'buyer']);
    next.transfers = mapList(source.transfers, ['bag', 'giver', 'payee']);
    return next;
  }

  function rawEntityNames(raw) {
    var names = [];
    (Array.isArray(raw && raw.entities) ? raw.entities : []).forEach(function (entity) {
      if (typeof entity === 'string') names.push(entity);
      else if (entity && typeof entity.name === 'string') names.push(entity.name);
    });
    return names;
  }

  function withDefaultPriorities(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    if (Array.isArray(raw.priorities) || Array.isArray(raw.priority)) return raw;
    var keys = {};
    rawEntityNames(raw).forEach(function (name) { keys[Engine.nameKey(name)] = true; });
    var defaults = (SEED && Array.isArray(SEED.priorities) ? SEED.priorities : []).filter(function (name) {
      return keys[Engine.nameKey(name)];
    });
    return Object.assign({}, raw, { priorities: defaults });
  }

  function migrateStoredState(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    var hadPriorities = Array.isArray(raw.priorities) || Array.isArray(raw.priority);
    var next = raw;
    // Si el navegador tenía guardado un ejemplo anterior sin cambios en las cuotas,
    // se actualiza al ejemplo nuevo (incluida la unificación de «Niños de tata»).
    // Cualquier estado con cuotas propias se respeta tal cual.
    if (isLegacyExampleQuotas(next.quotas)) {
      next = mergeLegacyAlias(next);
      next = Object.assign({}, next, { quotas: clone(SEED.quotas) });
    }
    // El ejemplo de la versión anterior tenía el Rizador a 30 €; la hoja real lo
    // dejó en 17 €. Solo se ajusta si el estado aún no tenía prioridades guardadas.
    if (!hadPriorities && Array.isArray(next.gifts) && sameQuotaSet(next.quotas, SEED.quotas)) {
      var updatedGift = false;
      var gifts = next.gifts.map(function (g) {
        if (!updatedGift && g && g.id === 'g12' && Engine.nameKey(g.item) === 'rizador' &&
            Engine.nameKey(g.bag) === 'tata' && Engine.nameKey(g.buyer) === 'tata' &&
            Engine.toCents(g.amount) === 3000) {
          updatedGift = true;
          return Object.assign({}, g, { amount: 17 });
        }
        return g;
      });
      if (updatedGift) next = Object.assign({}, next, { gifts: gifts });
    }
    return withDefaultPriorities(next);
  }

  function extractStateData(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    var data = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
      ? parsed.data
      : parsed;
    var looksValid = ['entities', 'quotas', 'gifts', 'transfers'].some(function (key) {
      return Array.isArray(data[key]);
    });
    return looksValid ? data : null;
  }

  function loadSeed() {
    if (typeof window.fetch !== 'function') {
      return Promise.reject(new Error('Este navegador no admite fetch para cargar seed.json'));
    }
    return window.fetch('seed.json', { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('No se pudo cargar seed.json (HTTP ' + response.status + ')');
      return response.json();
    }).then(function (parsed) {
      var data = extractStateData(parsed);
      if (!data) throw new Error('seed.json no tiene el formato de una copia de Cuentas de Navidad');
      return normalizeState(data);
    });
  }

  function loadState() {
    try {
      var stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        var parsed = JSON.parse(stored);
        var raw = parsed && parsed.data ? parsed.data : parsed;
        return normalizeState(migrateStoredState(raw));
      }
    } catch (error) {
      window.console && console.warn('No se pudo leer el estado guardado:', error);
    }
    return normalizeState(clone(SEED));
  }

  function setSaveStatus(mode) {
    if (!saveChip) return;
    saveChip.classList.toggle('is-saving', mode === 'saving');
    saveChip.classList.toggle('is-error', mode === 'error');
    if (saveText) {
      saveText.textContent = mode === 'error'
        ? 'No se pudo guardar en el navegador'
        : (mode === 'saving' ? 'Guardando…' : 'Guardado en este navegador');
    }
  }

  function saveState(silent) {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveStatus('saving');
      saveTimer = window.setTimeout(function () {
        setSaveStatus('saved');
        saveTimer = null;
      }, 420);
      return true;
    } catch (error) {
      setSaveStatus('error');
      if (!silent) {
        toast('No se pudo guardar en este navegador. Exporta una copia desde Datos para no perder los cambios.', 'error');
      }
      return false;
    }
  }

  function recompute() {
    result = Engine.compute(state);
  }

  function commit(message, iconName) {
    saveState();
    recompute();
    render();
    if (message) toast(message, 'ok', iconName || 'check');
  }

  function ensureEntity(raw) {
    var display = Engine.normalizeName(raw);
    var key = Engine.nameKey(display);
    if (!key) return '';
    for (var i = 0; i < state.entities.length; i += 1) {
      if (Engine.nameKey(state.entities[i]) === key) return state.entities[i];
    }
    state.entities.push(display);
    return display;
  }

  function entityUsage(name) {
    var key = Engine.nameKey(name);
    var count = 0;
    state.quotas.forEach(function (q) {
      if (Engine.nameKey(q.giver) === key) count += 1;
      if (Engine.nameKey(q.bag) === key) count += 1;
    });
    state.gifts.forEach(function (g) {
      if (Engine.nameKey(g.bag) === key) count += 1;
      if (Engine.nameKey(g.buyer) === key) count += 1;
    });
    state.transfers.forEach(function (t) {
      if (Engine.nameKey(t.bag) === key) count += 1;
      if (Engine.nameKey(t.giver) === key) count += 1;
      if (Engine.nameKey(t.payee) === key) count += 1;
    });
    return count;
  }

  function isPriority(name) {
    var key = Engine.nameKey(name);
    return (state.priorities || []).some(function (item) {
      return Engine.nameKey(item) === key;
    });
  }

  function focusPriorityInput(name) {
    if (!app) return;
    var key = Engine.nameKey(name);
    var inputs = app.querySelectorAll('input[data-priority]');
    for (var i = 0; i < inputs.length; i += 1) {
      if (Engine.nameKey(inputs[i].dataset.priority) === key) {
        try { inputs[i].focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
        break;
      }
    }
  }

  function setEntityPriority(name, enabled) {
    var key = Engine.nameKey(name);
    var exists = state.entities.some(function (entity) { return Engine.nameKey(entity) === key; });
    if (!exists) return;
    var wanted = Object.create(null);
    (state.priorities || []).forEach(function (item) {
      if (Engine.nameKey(item) !== key) wanted[Engine.nameKey(item)] = true;
    });
    if (enabled) wanted[key] = true;
    state.priorities = state.entities.filter(function (entity) {
      return Boolean(wanted[Engine.nameKey(entity)]);
    });
    commit((enabled ? 'Prioridad activada para «' : 'Prioridad desactivada para «') + name + '»', enabled ? 'sparkle' : 'check');
    focusPriorityInput(name);
  }

  function sortConfig(table) {
    if (!ui.sort) ui.sort = {};
    if (!ui.sort[table]) ui.sort[table] = { key: '', dir: 'asc' };
    return ui.sort[table];
  }

  function sortRows(table, rows, columns) {
    var config = sortConfig(table);
    if (!config.key || !columns[config.key]) return rows.slice();
    var def = columns[config.key];
    var factor = config.dir === 'desc' ? -1 : 1;
    return rows.map(function (row, index) { return { row: row, index: index }; })
      .sort(function (a, b) {
        var av = def.value(a.row);
        var bv = def.value(b.row);
        var cmp;
        if (def.type === 'number') {
          cmp = (Number(av) || 0) - (Number(bv) || 0);
        } else {
          cmp = String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'es', { sensitivity: 'base', numeric: true });
        }
        // Los empates conservan siempre el orden original, tanto en asc como en desc.
        if (cmp === 0) return a.index - b.index;
        return cmp * factor;
      })
      .map(function (entry) { return entry.row; });
  }

  function sortableTh(table, key, label, numeric) {
    var config = sortConfig(table);
    var active = config.key === key;
    var dir = active ? config.dir : '';
    var arrow = active ? (dir === 'desc' ? '↓' : '↑') : '↕';
    var ariaSort = active ? (dir === 'desc' ? 'descending' : 'ascending') : 'none';
    var nextDir = active && dir === 'asc' ? 'descendente' : 'ascendente';
    return '<th scope="col"' + (numeric ? ' class="num"' : '') + ' aria-sort="' + ariaSort + '">' +
      '<button type="button" class="th-sort' + (active ? ' is-active' : '') + '" data-action="sort" data-table="' + table + '" data-key="' + key + '" title="Ordenar por ' + esc(label) + ' (' + nextDir + ')">' +
        '<span>' + esc(label) + '</span><span class="sort-arrow" aria-hidden="true">' + arrow + '</span>' +
      '</button></th>';
  }

  function focusSortButton(table, key) {
    if (!app) return;
    var buttons = app.querySelectorAll('button[data-action="sort"]');
    for (var i = 0; i < buttons.length; i += 1) {
      if (buttons[i].dataset.table === table && buttons[i].dataset.key === key) {
        try { buttons[i].focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
        break;
      }
    }
  }

  /* ======================================================================
     Toasts
     ====================================================================== */

  function toast(message, tone, iconName) {
    if (!toastRegion) return;
    var node = document.createElement('div');
    node.className = 'toast' + (tone === 'error' ? ' is-error' : '');
    node.innerHTML = icon(iconName || (tone === 'error' ? 'info' : 'check')) + '<span>' + esc(message) + '</span>';
    toastRegion.appendChild(node);
    window.setTimeout(function () {
      node.classList.add('is-leaving');
      window.setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 240);
    }, 3600);
  }

  /* ======================================================================
     Navegación y render principal
     ====================================================================== */

  function tabCount(view) {
    if (view === 'cuotas') return { value: state.quotas.length };
    if (view === 'regalos') return { value: state.gifts.length };
    if (view === 'transferencias') return { value: state.transfers.length };
    if (view === 'liquidacion' && result.settlement.payments.length > 0) {
      return { value: result.settlement.payments.length, alert: true };
    }
    return null;
  }

  function renderTabs() {
    tabsEl.innerHTML = NAV.map(function (item) {
      var active = ui.view === item.id;
      var count = tabCount(item.id);
      var countHtml = '';
      if (count) {
        countHtml = '<span class="tab-count' + (count.alert ? ' is-alert' : '') + '">' + count.value + '</span>';
      }
      return '<button type="button" class="tab' + (active ? ' is-active' : '') + '" data-action="nav" data-view="' + item.id + '"' +
        (active ? ' aria-current="page"' : '') + '>' + icon(item.icon) + '<span>' + item.label + '</span>' + countHtml + '</button>';
    }).join('');
    // En pantallas estrechas la barra se desplaza en horizontal: deja visible la pestaña activa.
    var activeTab = tabsEl.querySelector('.tab.is-active');
    if (activeTab && tabsEl.scrollWidth > tabsEl.clientWidth + 1) {
      var barRect = tabsEl.getBoundingClientRect();
      var tabRect = activeTab.getBoundingClientRect();
      if (tabRect.left < barRect.left || tabRect.right > barRect.right) {
        tabsEl.scrollLeft += (tabRect.left - barRect.left) - (barRect.width - tabRect.width) / 2;
      }
    }
  }

  function setView(view) {
    if (VIEWS.indexOf(view) === -1) view = 'resumen';
    ui.view = view;
    try {
      window.history.replaceState(null, '', '#' + view);
    } catch (error) { /* file:// u otros entornos sin history */ }
    render();
    if (app) app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function render() {
    closeBreakdown();
    recompute();
    renderTabs();
    var html = '';
    if (ui.view === 'cuotas') html = renderCuotas();
    else if (ui.view === 'regalos') html = renderRegalos();
    else if (ui.view === 'transferencias') html = renderTransferencias();
    else if (ui.view === 'liquidacion') html = renderLiquidacion();
    else if (ui.view === 'datos') html = renderDatos();
    else html = renderResumen();
    var entering = lastRenderedView !== ui.view;
    lastRenderedView = ui.view;
    app.innerHTML = '<div class="view' + (entering ? ' view-enter' : '') + '">' + html + '</div>';
    document.title = TITLES[ui.view] + ' · Cuentas de Navidad';
  }

  /* ======================================================================
     Vista: Resumen
     ====================================================================== */

  function paymentChip(payment) {
    return '<span class="pay-chip">' +
      '<span class="pay-from">' + esc(payment.from) + '</span>' +
      icon('arrow-right') +
      '<span class="pay-to">' + esc(payment.to) + '</span>' +
      '<strong>' + money(payment.cents) + '</strong>' +
    '</span>';
  }

  function renderResumen() {
    var totals = result.totals;
    var activeBags = result.bagRows.filter(function (b) { return b.active; });
    var buyers = result.buyers;
    var payments = result.settlement.payments;
    var spentPct = totals.budgetCents > 0
      ? (totals.spentCents / totals.budgetCents) * 100
      : (totals.spentCents > 0 ? 100 : 0);
    var donutPct = Math.max(0, Math.min(100, spentPct));
    var returnedText = totals.returnedGifts > 0
      ? ' · ' + plural(totals.returnedGifts, 'devuelto', 'devueltos')
      : '';

    var html = '';

    html += '<section class="hero">' +
      '<div class="hero-copy">' +
        '<p class="eyebrow">Fondo familiar de regalos</p>' +
        '<h1>Cuentas claras, <em>Navidad tranquila.</em></h1>' +
        '<p class="hero-lead">Quién aporta a cada bolsa, quién compra los regalos y cómo cerrar las deudas sin hacer cuentas en servilletas. Todo se recalcula solo.</p>' +
        '<div class="hero-actions">' +
          addButton('gift', 'Apuntar un regalo') +
          '<button type="button" class="btn btn-ghost btn-lg" data-action="nav" data-view="liquidacion">' + icon('scale') + '<span>Ver liquidación</span></button>' +
        '</div>' +
      '</div>' +
      '<aside class="hero-panel" aria-label="Estado del fondo familiar">' +
        '<p class="eyebrow">Estado del fondo</p>' +
        '<div class="donut" style="--pct:' + donutPct.toFixed(1) + '%" role="img" aria-label="' + Math.round(spentPct) + '% del presupuesto gastado">' +
          '<div class="donut-center"><strong>' + Math.round(spentPct) + '%</strong><span>gastado</span></div>' +
        '</div>' +
        '<p class="hero-panel-title">' + money(totals.spentCents) + ' ya en regalos</p>' +
        '<div class="hero-panel-stats">' +
          '<div class="hero-stat"><small><span class="dot"></span>Presupuesto</small><strong>' + money(totals.budgetCents) + '</strong></div>' +
          '<div class="hero-stat"><small><span class="dot dot-light"></span>Disponible</small><strong>' + money(totals.remainingCents) + '</strong></div>' +
        '</div>' +
      '</aside>' +
    '</section>';

    html += '<section class="kpi-grid" aria-label="Indicadores principales">' +
      '<article class="kpi" data-tone="green">' +
        '<div class="kpi-head"><span class="kpi-icon">' + icon('wallet') + '</span><span class="kpi-label">Presupuesto total</span></div>' +
        '<div class="kpi-value">' + money(totals.budgetCents) + '</div>' +
        '<p class="kpi-sub">' + plural(activeBags.length, 'bolsa activa', 'bolsas activas') + ' · cuotas, regalos y transferencias</p>' +
      '</article>' +
      '<article class="kpi" data-tone="red">' +
        '<div class="kpi-head"><span class="kpi-icon">' + icon('gift') + '</span><span class="kpi-label">Gastado en regalos</span></div>' +
        '<div class="kpi-value">' + money(totals.spentCents) + '</div>' +
        '<p class="kpi-sub">' + plural(totals.giftsCount, 'regalo', 'regalos') + returnedText + '</p>' +
      '</article>' +
      '<article class="kpi" data-tone="gold">' +
        '<div class="kpi-head"><span class="kpi-icon">' + icon('bag') + '</span><span class="kpi-label">Queda por gastar</span></div>' +
        '<div class="kpi-value' + (totals.remainingCents < 0 ? ' is-negative' : '') + '">' + money(totals.remainingCents) + '</div>' +
        '<p class="kpi-sub">Presupuesto asignado menos regalos apuntados</p>' +
      '</article>' +
      '<article class="kpi" data-tone="blue">' +
        '<div class="kpi-head"><span class="kpi-icon">' + icon('scale') + '</span><span class="kpi-label">Liquidación pendiente</span></div>' +
        '<div class="kpi-value">' + money(totals.toSettleCents) + '</div>' +
        '<p class="kpi-sub">' + (payments.length ? plural(payments.length, 'pago', 'pagos') + ' para dejar las cuentas a cero' : 'Todo cuadrado, sin deudas pendientes') + '</p>' +
      '</article>' +
    '</section>';

    if (payments.length) {
      var visible = payments.slice(0, 4);
      var extra = payments.length - visible.length;
      html += '<section class="settle-preview" aria-label="Resumen de liquidación">' +
        '<div class="settle-preview-copy">' +
          '<p class="eyebrow">Siguiente paso</p>' +
          '<h2 class="settle-preview-title">Para dejarlo cuadrado</h2>' +
          '<p class="settle-preview-text">Compensando todas las deudas, bastan ' + plural(payments.length, 'pago', 'pagos') + '.</p>' +
        '</div>' +
        '<div class="settle-preview-payments">' +
          visible.map(paymentChip).join('') +
          (extra > 0 ? '<span class="pay-chip"><strong>+' + extra + ' pagos más</strong></span>' : '') +
        '</div>' +
        '<button type="button" class="btn btn-primary" data-action="nav" data-view="liquidacion">' + icon('arrow-right') + '<span>Ver liquidación</span></button>' +
      '</section>';
    } else {
      html += '<section class="settle-preview is-clear" aria-label="Estado de liquidación">' +
        '<div class="settle-preview-copy">' +
          '<p class="eyebrow">Todo en orden</p>' +
          '<h2 class="settle-preview-title">Cuentas en paz</h2>' +
          '<p class="settle-preview-text">Ahora mismo no hay deudas pendientes entre vosotros.</p>' +
        '</div>' +
        '<button type="button" class="btn btn-ghost" data-action="nav" data-view="liquidacion">' + icon('scale') + '<span>Ver detalle</span></button>' +
      '</section>';
    }

    // Tabla de bolsas
    var bagsHtml = '';
    if (!activeBags.length) {
      bagsHtml = emptyState('bag', 'Aún no hay bolsas con movimiento',
        'Apunta una cuota, un regalo o una transferencia y aquí verás el presupuesto y lo que queda por gastar.',
        addButton('gift', 'Apunta el primer regalo'));
    } else {
      bagsHtml = '<div class="table-wrap"><table class="table table-stack">' +
        '<thead><tr><th scope="col">Bolsa</th><th scope="col" class="num">Presupuesto</th><th scope="col" class="num">Regalos</th><th scope="col" class="num">Restante</th><th scope="col">Consumo</th></tr></thead>' +
        '<tbody>' + activeBags.map(function (b) {
          var pct = b.budgetCents > 0 ? Math.round((b.spentCents / b.budgetCents) * 100) : (b.spentCents > 0 ? 100 : 0);
          var width = Math.max(0, Math.min(100, pct));
          var remClass = b.remainingCents > 0 ? 'is-pos' : (b.remainingCents < 0 ? 'is-neg' : 'is-zero');
          var progClass = b.remainingCents < 0 ? 'is-over' : (b.spentCents === 0 ? 'is-empty' : '');
          var contributors = b.contributors.length
            ? 'Aportan: ' + b.contributors.map(function (c) { return c.name; }).join(', ')
            : (b.selfBudgetCents > 0 ? 'Aportación propia' : 'Sin aportes asignados');
          return '<tr>' +
            '<td class="cell-main"><div class="cell-person">' + avatar(b.name) +
              '<div class="cell-text"><span class="cell-name">' + esc(b.name) + '</span><span class="cell-note">' + esc(contributors) + '</span></div>' +
            '</div></td>' +
            '<td class="num" data-label="Presupuesto"><span class="td-stack"><strong>' + money(b.budgetCents) + '</strong></span></td>' +
            '<td class="num" data-label="Regalos"><span class="td-stack"><strong>' + money(b.spentCents) + '</strong><small class="cell-sub">' + plural(b.giftCount, 'regalo', 'regalos') + '</small></span></td>' +
            '<td class="num" data-label="Restante"><span class="remaining-pill ' + remClass + '">' + money(b.remainingCents) + '</span></td>' +
            '<td data-label="Consumo"><div class="bag-progress"><div class="progress ' + progClass + '" role="progressbar" aria-label="Consumo de la bolsa ' + esc(b.name) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + width + '"><span style="width:' + width + '%"></span></div><small>' + (b.budgetCents > 0 ? pct + '%' : '—') + '</small></div></td>' +
          '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="table-footer">' +
          '<span>' + plural(activeBags.length, 'bolsa con movimiento', 'bolsas con movimiento') + '</span>' +
          '<span>Presupuesto <strong>' + money(totals.budgetCents) + '</strong> · Restante <strong>' + money(totals.remainingCents) + '</strong></span>' +
        '</div>';
    }

    // Lista de compradores
    var buyersHtml = '';
    if (!buyers.length) {
      buyersHtml = emptyState('bag', 'Todavía no hay compras', 'Cuando apuntes regalos verás aquí cuánto ha adelantado cada persona.');
    } else {
      var maxPurchase = buyers.reduce(function (max, b) { return Math.max(max, b.purchasesCents); }, 0) || 1;
      buyersHtml = '<ul class="buyer-list">' + buyers.map(function (b) {
        var width = Math.max(4, Math.round((b.purchasesCents / maxPurchase) * 100));
        return '<li class="buyer-item">' + avatar(b.name) +
          '<div class="buyer-main">' +
            '<div class="buyer-top"><span class="buyer-name">' + esc(b.name) + '</span><span class="buyer-count">' + plural(b.giftsCount, 'regalo', 'regalos') + '</span></div>' +
            '<div class="buyer-bar" aria-hidden="true"><span style="width:' + width + '%"></span></div>' +
          '</div>' +
          '<span class="buyer-amount">' + money(b.purchasesCents) + '</span>' +
        '</li>';
      }).join('') + '</ul>' +
        '<div class="buyer-total"><span>Total desembolsado en regalos</span><strong>' + money(totals.spentCents) + '</strong></div>';
    }

    html += '<div class="grid-two">' +
      '<section class="card" aria-labelledby="bags-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="bags-title">Bolsas de regalo</h2><p class="card-sub">Presupuesto asignado frente a regalos ya apuntados.</p></div></div>' +
        (activeBags.length ? '<div class="card-body card-flush">' + bagsHtml + '</div>' : bagsHtml) +
      '</section>' +
      '<section class="card" aria-labelledby="buyers-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="buyers-title">Gasto por comprador</h2><p class="card-sub">Quién ha puesto el dinero de los regalos.</p></div></div>' +
        '<div class="card-body">' + buyersHtml + '</div>' +
      '</section>' +
    '</div>';

    return html;
  }

  /* ======================================================================
     Vista: Cuotas
     ====================================================================== */

  function renderCuotas() {
    var columns = {
      giver: { type: 'text', value: function (q) { return q.giver; } },
      bag: { type: 'text', value: function (q) { return q.bag; } },
      amount: { type: 'number', value: function (q) { return Engine.toCents(q.amount); } },
      note: { type: 'text', value: function (q) { return q.note || ''; } }
    };
    var rows = sortRows('cuotas', state.quotas, columns);
    var totalCents = rows.reduce(function (acc, q) { return acc + Engine.toCents(q.amount); }, 0);
    var bagKeys = {};
    var giverKeys = {};
    rows.forEach(function (q) {
      bagKeys[Engine.nameKey(q.bag)] = true;
      giverKeys[Engine.nameKey(q.giver)] = true;
    });

    var html = sectionHead(
      'Aportes previstos',
      'Cuotas por bolsa',
      'Lo que cada persona se compromete a poner en la bolsa de regalos de otra. Una cuota puede pagarse con transferencias, comprando regalos o compensarse en la liquidación.',
      addButton('quota', 'Nueva cuota')
    );

    html += '<div class="toolbar">' +
      '<div class="summary-pills">' +
        '<span class="summary-pill">' + icon('wallet') + '<strong>' + plural(rows.length, 'cuota', 'cuotas') + '</strong></span>' +
        '<span class="summary-pill">' + icon('sparkle') + 'Total en cuotas <strong>' + money(totalCents) + '</strong></span>' +
        '<span class="summary-pill">' + icon('bag') + '<strong>' + plural(Object.keys(bagKeys).length, 'bolsa', 'bolsas') + '</strong> destino</span>' +
        '<span class="summary-pill">' + icon('users') + '<strong>' + plural(Object.keys(giverKeys).length, 'aportador', 'aportadores') + '</strong></span>' +
      '</div>' +
    '</div>';

    html += '<div class="callout" style="margin-bottom:14px">' + icon('info') +
      '<div><strong>Las cuotas son la parte asignada de cada aportador.</strong> Si además compra un regalo o hace una transferencia para esa misma bolsa, no se suma dos veces: cuenta como pago de su cuota. Lo que pague de más se le reconoce como adelanto.</div>' +
    '</div>';

    if (!rows.length) {
      html += '<section class="card">' + emptyState('wallet', 'Sin cuotas todavía',
        'Empieza apuntando quién va a aportar dinero a la bolsa de quién. Por ejemplo: Mamá aporta 60 € a la bolsa de Nene.',
        addButton('quota', 'Añadir la primera cuota')) + '</section>';
      return html;
    }

    html += '<section class="card">' +
      '<div class="card-body card-flush"><div class="table-wrap"><table class="table table-stack">' +
        '<thead><tr>' +
          sortableTh('cuotas', 'giver', 'Aportador') +
          sortableTh('cuotas', 'bag', 'Bolsa destino') +
          sortableTh('cuotas', 'amount', 'Importe', true) +
          sortableTh('cuotas', 'note', 'Notas') +
          '<th scope="col" class="cell-actions">Acciones</th>' +
        '</tr></thead>' +
        '<tbody>' + rows.map(function (q) {
          return '<tr>' +
            '<td class="cell-main"><div class="cell-person">' + avatar(q.giver) +
              '<div class="cell-text"><span class="cell-name">' + esc(q.giver) + '</span><span class="cell-note">Aporta a la bolsa</span></div>' +
            '</div></td>' +
            '<td data-label="Bolsa destino"><div class="cell-person">' + avatar(q.bag, 'avatar-sm') + '<span class="cell-name">' + esc(q.bag) + '</span></div></td>' +
            '<td class="num" data-label="Importe"><strong>' + money(Engine.toCents(q.amount)) + '</strong></td>' +
            '<td data-label="Notas"><span class="' + (q.note ? '' : 'muted') + '">' + (q.note ? esc(q.note) : '—') + '</span></td>' +
            '<td class="cell-actions" data-label="Acciones">' +
              '<button type="button" class="btn-icon" data-action="edit" data-kind="quota" data-id="' + esc(q.id) + '" aria-label="Editar cuota de ' + esc(q.giver) + '" title="Editar">' + icon('pencil') + '</button>' +
              '<button type="button" class="btn-icon is-danger" data-action="delete" data-kind="quota" data-id="' + esc(q.id) + '" aria-label="Eliminar cuota de ' + esc(q.giver) + '" title="Eliminar">' + icon('trash') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('') + '</tbody>' +
      '</table></div></div>' +
      '<div class="table-footer"><span>' + plural(rows.length, 'cuota registrada', 'cuotas registradas') + '</span><span>Total comprometido <strong>' + money(totalCents) + '</strong></span></div>' +
    '</section>';

    return html;
  }

  /* ======================================================================
     Vista: Regalos
     ====================================================================== */

  function giftBuyerNames() {
    var names = [];
    var seen = {};
    state.gifts.forEach(function (g) {
      var key = Engine.nameKey(g.buyer);
      if (!seen[key]) { seen[key] = true; names.push(g.buyer); }
    });
    return names.sort(function (a, b) { return a.localeCompare(b, 'es'); });
  }

  function filteredGifts() {
    var buyerNames = giftBuyerNames();
    var validBuyer = ui.giftBuyer === 'all' || buyerNames.some(function (n) { return n === ui.giftBuyer; });
    if (!validBuyer) ui.giftBuyer = 'all';
    var needle = Engine.nameKey(ui.giftSearch);
    return state.gifts.filter(function (g) {
      if (ui.giftBuyer !== 'all' && g.buyer !== ui.giftBuyer) return false;
      if (!needle) return true;
      var haystack = Engine.nameKey([g.bag, g.buyer, g.item, g.note].join(' '));
      return haystack.indexOf(needle) !== -1;
    });
  }

  function renderRegalos() {
    var all = state.gifts;
    var columns = {
      bag: { type: 'text', value: function (g) { return g.bag; } },
      buyer: { type: 'text', value: function (g) { return g.buyer; } },
      item: { type: 'text', value: function (g) { return g.item || ''; } },
      amount: { type: 'number', value: function (g) { return g.returned ? 0 : Engine.toCents(g.amount); } }
    };
    var rows = sortRows('regalos', filteredGifts(), columns);
    var buyerNames = giftBuyerNames();
    var totalAll = result.totals.spentCents;
    var filteredTotal = rows.reduce(function (acc, g) { return acc + (g.returned ? 0 : Engine.toCents(g.amount)); }, 0);
    var hasFilters = ui.giftBuyer !== 'all' || ui.giftSearch.trim() !== '';

    var html = sectionHead(
      'Compras y devoluciones',
      'Regalos comprados',
      'Apunta quién recibe cada regalo, quién lo compra y cuánto cuesta. Si algo se devuelve, márcalo: queda como historial pero no suma ni resta.',
      addButton('gift', 'Nuevo regalo')
    );

    html += '<div class="toolbar">' +
      '<div class="search-box">' + icon('search') +
        '<input type="search" id="gift-search" class="search-input" placeholder="Buscar regalo, persona o nota…" value="' + esc(ui.giftSearch) + '" aria-label="Buscar regalos" autocomplete="off">' +
      '</div>' +
      '<select id="gift-buyer-filter" class="select-input" aria-label="Filtrar por comprador">' +
        '<option value="all"' + (ui.giftBuyer === 'all' ? ' selected' : '') + '>Todos los compradores</option>' +
        buyerNames.map(function (name) {
          return '<option value="' + esc(name) + '"' + (ui.giftBuyer === name ? ' selected' : '') + '>' + esc(name) + '</option>';
        }).join('') +
      '</select>' +
      (hasFilters ? '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-gift-filters">' + icon('x') + '<span>Limpiar filtros</span></button>' : '') +
      '<div class="toolbar-spacer"></div>' +
      '<div class="summary-pills">' +
        '<span class="summary-pill">' + icon('gift') + '<strong>' + plural(result.totals.giftsCount, 'regalo activo', 'regalos activos') + '</strong>' +
          (result.totals.returnedGifts ? ' · ' + result.totals.returnedGifts + ' devuelto' + (result.totals.returnedGifts === 1 ? '' : 's') : '') +
        '</span>' +
        '<span class="summary-pill">' + icon('wallet') + 'Total <strong>' + money(totalAll) + '</strong></span>' +
      '</div>' +
    '</div>';

    if (!all.length) {
      html += '<section class="card">' + emptyState('gift', 'La lista de regalos está vacía',
        'Apunta el primer regalo con su destinatario, comprador e importe. Los regalos devueltos también tienen su sitio.',
        addButton('gift', 'Añadir el primer regalo')) + '</section>';
      return html;
    }

    if (!rows.length) {
      html += '<section class="card">' + emptyState('search', 'Sin resultados',
        'No hay regalos que coincidan con esos filtros. Prueba con otro texto o quita el filtro de comprador.',
        '<button type="button" class="btn btn-ghost" data-action="clear-gift-filters">' + icon('x') + '<span>Limpiar filtros</span></button>') + '</section>';
      return html;
    }

    html += '<section class="card">' +
      '<div class="card-body card-flush"><div class="table-wrap"><table class="table table-stack">' +
        '<thead><tr>' +
          sortableTh('regalos', 'bag', 'Persona') +
          sortableTh('regalos', 'buyer', 'Comprador') +
          sortableTh('regalos', 'item', 'Regalo') +
          sortableTh('regalos', 'amount', 'Importe', true) +
          '<th scope="col" class="cell-actions">Acciones</th>' +
        '</tr></thead>' +
        '<tbody>' + rows.map(function (g) {
          var amountHtml;
          if (g.returned) {
            amountHtml = '<span class="badge badge-muted">Devuelto</span>';
          } else {
            amountHtml = '<strong>' + money(Engine.toCents(g.amount)) + '</strong>';
          }
          return '<tr' + (g.returned ? ' class="is-returned"' : '') + '>' +
            '<td class="cell-main"><div class="cell-person">' + avatar(g.bag) +
              '<div class="cell-text"><span class="cell-name">' + esc(g.bag) + '</span><span class="cell-note">Recibe el regalo</span></div>' +
            '</div></td>' +
            '<td data-label="Comprador"><div class="cell-person">' + avatar(g.buyer, 'avatar-sm') + '<span class="cell-name">' + esc(g.buyer) + '</span></div></td>' +
            '<td data-label="Regalo"><div class="cell-stack"><span class="gift-name cell-strong">' + esc(g.item || 'Regalo sin nombre') + '</span>' +
              (g.returned ? ' <span class="badge badge-red">Devuelto</span>' : '') +
              (g.note ? '<span class="cell-sub">' + esc(g.note) + '</span>' : '') +
            '</div></td>' +
            '<td class="num" data-label="Importe">' + amountHtml + '</td>' +
            '<td class="cell-actions" data-label="Acciones">' +
              '<button type="button" class="btn-icon" data-action="edit" data-kind="gift" data-id="' + esc(g.id) + '" aria-label="Editar regalo ' + esc(g.item) + '" title="Editar">' + icon('pencil') + '</button>' +
              '<button type="button" class="btn-icon is-danger" data-action="delete" data-kind="gift" data-id="' + esc(g.id) + '" aria-label="Eliminar regalo ' + esc(g.item) + '" title="Eliminar">' + icon('trash') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('') + '</tbody>' +
      '</table></div></div>' +
      '<div class="table-footer">' +
        '<span>' + (hasFilters ? 'Mostrando ' + rows.length + ' de ' + all.length + ' regalos' : plural(all.length, 'regalo apuntado', 'regalos apuntados')) + '</span>' +
        '<span>' + (hasFilters ? 'Total filtrado' : 'Total en regalos') + ' <strong>' + money(filteredTotal) + '</strong></span>' +
      '</div>' +
    '</section>';

    return html;
  }

  /* ======================================================================
     Vista: Transferencias
     ====================================================================== */

  function renderTransferencias() {
    var columns = {
      bag: { type: 'text', value: function (t) { return t.bag; } },
      amount: { type: 'number', value: function (t) { return Engine.toCents(t.amount); } },
      giver: { type: 'text', value: function (t) { return t.giver; } },
      payee: { type: 'text', value: function (t) { return t.payee; } },
      paid: { type: 'number', value: function (t) { return t.paid ? 1 : 0; } },
      note: { type: 'text', value: function (t) { return t.note || ''; } }
    };
    var rows = sortRows('transferencias', state.transfers, columns);
    var paid = rows.filter(function (t) { return t.paid; });
    var pending = rows.filter(function (t) { return !t.paid; });
    var paidTotal = paid.reduce(function (acc, t) { return acc + Engine.toCents(t.amount); }, 0);
    var pendingTotal = pending.reduce(function (acc, t) { return acc + Engine.toCents(t.amount); }, 0);
    var bagSpent = {};
    result.bagRows.forEach(function (b) { bagSpent[Engine.nameKey(b.name)] = b.spentCents; });

    var html = sectionHead(
      'Dinero entre personas',
      'Transferencias y deudas',
      'Movimientos de dinero para pagar regalos entre vosotros. Marca una transferencia como pagada cuando el dinero ya haya llegado; las pendientes se compensan en la liquidación final.',
      addButton('transfer', 'Nueva transferencia')
    );

    html += '<div class="toolbar">' +
      '<div class="summary-pills">' +
        '<span class="summary-pill">' + icon('check') + '<strong>' + plural(paid.length, 'pagada', 'pagadas') + '</strong> · ' + money(paidTotal) + '</span>' +
        '<span class="summary-pill">' + icon('arrows') + '<strong>' + plural(pending.length, 'pendiente', 'pendientes') + '</strong> · ' + money(pendingTotal) + '</span>' +
      '</div>' +
    '</div>';

    html += '<div class="callout" style="margin-bottom:14px">' + icon('info') +
      '<div><strong>Aportador</strong> es quien pone el dinero; <strong>Debe a</strong> es quien lo recibe (normalmente quien compró el regalo). La columna <strong>Persona-regalo</strong> indica a qué bolsa corresponde.</div>' +
    '</div>';

    if (!rows.length) {
      html += '<section class="card">' + emptyState('arrows', 'Sin transferencias apuntadas',
        'Registra quién debe dinero a quién y para qué bolsa. Si ya está pagado, márcalo y dejará de contar como deuda.',
        addButton('transfer', 'Añadir la primera transferencia')) + '</section>';
      return html;
    }

    html += '<section class="card">' +
      '<div class="card-body card-flush"><div class="table-wrap"><table class="table table-stack">' +
        '<thead><tr>' +
          sortableTh('transferencias', 'bag', 'Persona-regalo') +
          sortableTh('transferencias', 'amount', 'Importe', true) +
          sortableTh('transferencias', 'giver', 'Aportador') +
          sortableTh('transferencias', 'payee', 'Debe a') +
          sortableTh('transferencias', 'paid', 'Pagado') +
          sortableTh('transferencias', 'note', 'Notas') +
          '<th scope="col" class="cell-actions">Acciones</th>' +
        '</tr></thead>' +
        '<tbody>' + rows.map(function (t) {
          var hasGifts = (bagSpent[Engine.nameKey(t.bag)] || 0) > 0;
          var sub;
          if (t.paid) sub = 'Transferencia pagada';
          else if (hasGifts) sub = 'Pendiente · se compensa en la liquidación';
          else sub = 'Pendiente · deuda directa';
          return '<tr>' +
            '<td class="cell-main"><div class="cell-person">' + avatar(t.bag) +
              '<div class="cell-text"><span class="cell-name">' + esc(t.bag) + '</span><span class="cell-note">' + esc(sub) + '</span></div>' +
            '</div></td>' +
            '<td class="num" data-label="Importe"><strong>' + money(Engine.toCents(t.amount)) + '</strong></td>' +
            '<td data-label="Aportador"><div class="cell-person">' + avatar(t.giver, 'avatar-sm') + '<span class="cell-name">' + esc(t.giver) + '</span></div></td>' +
            '<td data-label="Debe a"><div class="cell-person">' + avatar(t.payee, 'avatar-sm') + '<span class="cell-name">' + esc(t.payee) + '</span></div></td>' +
            '<td data-label="Pagado"><button type="button" class="status-pill ' + (t.paid ? 'is-paid' : 'is-pending') + '" data-action="toggle-paid" data-id="' + esc(t.id) + '" title="' + (t.paid ? 'Marcar como pendiente' : 'Marcar como pagada') + '" aria-label="' + (t.paid ? 'Pagado. Pulsa para marcar como pendiente' : 'Pendiente. Pulsa para marcar como pagado') + '">' +
              '<span class="status-dot" aria-hidden="true"></span>' + (t.paid ? 'Pagado' : 'Pendiente') + '</button></td>' +
            '<td data-label="Notas"><span class="' + (t.note ? '' : 'muted') + '">' + (t.note ? esc(t.note) : '—') + '</span></td>' +
            '<td class="cell-actions" data-label="Acciones">' +
              '<button type="button" class="btn-icon" data-action="edit" data-kind="transfer" data-id="' + esc(t.id) + '" aria-label="Editar transferencia de ' + esc(t.giver) + ' a ' + esc(t.payee) + '" title="Editar">' + icon('pencil') + '</button>' +
              '<button type="button" class="btn-icon is-danger" data-action="delete" data-kind="transfer" data-id="' + esc(t.id) + '" aria-label="Eliminar transferencia de ' + esc(t.giver) + ' a ' + esc(t.payee) + '" title="Eliminar">' + icon('trash') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('') + '</tbody>' +
      '</table></div></div>' +
      '<div class="table-footer"><span>' + plural(rows.length, 'transferencia registrada', 'transferencias registradas') + '</span><span>Pagado <strong>' + money(paidTotal) + '</strong> · Pendiente <strong>' + money(pendingTotal) + '</strong></span></div>' +
    '</section>';

    return html;
  }

  /* ======================================================================
     Vista: Liquidación
     ====================================================================== */

  var BREAKDOWN_KIND_LABELS = {
    gifts: 'Regalos pagados',
    transfers: 'Transferencias netas',
    assigned: 'Parte asignada',
    direct: 'Pendientes directas',
    balance: 'Saldo final'
  };

  function signedOrDash(cents) {
    if (!cents) return '<span class="muted">—</span>';
    return '<span class="' + (cents > 0 ? 'amount-positive' : 'amount-negative') + '">' + signedMoney(cents) + '</span>';
  }

  function bdSignedClass(cents) {
    return cents > 0 ? 'is-pos' : (cents < 0 ? 'is-neg' : 'is-zero');
  }

  function bdAmount(cents, signed) {
    var text = signed === false ? money(cents) : signedMoney(cents);
    return '<strong class="bd-amount ' + bdSignedClass(cents) + '">' + text + '</strong>';
  }

  function bdSubAmount(cents, signed) {
    var useSign = signed !== false;
    var text = useSign ? signedMoney(cents) : money(cents);
    return '<span class="bd-subamount ' + (useSign ? bdSignedClass(cents) : '') + '">' + text + '</span>';
  }

  function bdEntryRow(title, meta, amountHtml) {
    return '<div class="bd-item">' +
      '<div class="bd-item-main">' +
        '<span class="bd-item-title">' + title + '</span>' +
        (meta ? '<span class="bd-item-meta">' + meta + '</span>' : '') +
      '</div>' +
      amountHtml +
    '</div>';
  }

  function bdEntry(mainHtml, subHtml) {
    return '<li class="bd-entry">' + mainHtml + (subHtml || '') + '</li>';
  }

  function bdSubList(rows) {
    if (!rows.length) return '';
    return '<ul class="bd-subitems">' + rows.map(function (row) {
      return '<li class="bd-subitem"><span>' + row[0] + '</span>' + row[1] + '</li>';
    }).join('') + '</ul>';
  }

  function bdNote(html) {
    return '<div class="bd-note">' + icon('info') + '<div>' + html + '</div></div>';
  }

  function bdShell(person, title, sub, body, totalLabel, totalHtml) {
    return '<div class="bd-head">' +
      '<div class="bd-head-copy">' +
        '<p class="bd-eyebrow">' + esc(person.name) + '</p>' +
        '<h3 class="bd-title" id="breakdown-title">' + esc(title) + '</h3>' +
        (sub ? '<p class="bd-sub">' + sub + '</p>' : '') +
      '</div>' +
      '<button type="button" class="bd-close" data-action="close-breakdown" aria-label="Cerrar desglose">' + icon('x') + '</button>' +
    '</div>' +
    '<div class="bd-body">' + body + '</div>' +
    '<div class="bd-total"><span>' + esc(totalLabel) + '</span>' + totalHtml + '</div>';
  }

  function breakdownTrigger(kind, personName, innerHtml, label) {
    return '<button type="button" class="breakdown-trigger" data-action="breakdown" data-person="' + esc(personName) + '" data-kind="' + kind + '" aria-haspopup="dialog" aria-expanded="false" title="Ver desglose de ' + esc(label) + '">' +
      '<span class="bd-value">' + innerHtml + '</span>' +
      '<span class="sr-only"> · Ver desglose de ' + esc(label) + '</span>' +
      icon('info', 'bd-icon') +
    '</button>';
  }

  function balanceTrigger(person) {
    var cents = person.balanceCents;
    var tone = cents > 0 ? 'is-pos' : (cents < 0 ? 'is-neg' : 'is-zero');
    var label = cents > 0 ? 'Recibe ' + money(cents) : (cents < 0 ? 'Debe ' + money(-cents) : 'En paz');
    return '<button type="button" class="balance-tag breakdown-trigger breakdown-trigger-tag ' + tone + '" data-action="breakdown" data-person="' + esc(person.name) + '" data-kind="balance" aria-haspopup="dialog" aria-expanded="false" title="Ver desglose del saldo final">' +
      '<span>' + label + '</span>' +
      '<span class="sr-only"> · Ver desglose del saldo final</span>' +
      icon('info', 'bd-icon') +
    '</button>';
  }

  function breakdownGifts(person) {
    var gifts = (person.breakdown && person.breakdown.gifts) || [];
    var active = gifts.filter(function (g) { return !g.returned; });
    var returned = gifts.filter(function (g) { return g.returned; });
    var body = '';
    if (active.length) {
      body += '<p class="bd-section-title">' + plural(active.length, 'regalo', 'regalos') + ' que suman esta cifra</p>' +
        '<ul class="bd-list">' + active.map(function (g) {
          var meta = 'Para ' + esc(g.bag) + (g.note ? ' · ' + esc(g.note) : '');
          return bdEntry(bdEntryRow(
            esc(g.item || 'Regalo sin nombre'),
            meta,
            '<strong class="bd-amount">' + money(g.cents) + '</strong>'
          ), '');
        }).join('') + '</ul>';
    } else {
      body += '<div class="bd-empty">No hay regalos activos comprados por ' + esc(person.name) + '.</div>';
    }
    if (returned.length) {
      body += bdNote('<strong>No suman ' + plural(returned.length, 'regalo devuelto', 'regalos devueltos') + ':</strong> ' +
        returned.map(function (g) { return esc(g.item || 'Regalo sin nombre'); }).join(', ') + '.');
    }
    return bdShell(
      person,
      'Regalos pagados',
      'Regalos no devueltos comprados por ' + esc(person.name) + '.',
      body,
      'Total regalos pagados',
      '<strong class="bd-amount">' + money(person.purchasesCents) + '</strong>'
    );
  }

  function breakdownTransfers(person) {
    var data = (person.breakdown && person.breakdown.transfers) || { entries: [], excluded: [] };
    var entries = data.entries || [];
    var excluded = data.excluded || [];
    var net = person.netOutlayCents - person.purchasesCents;
    var body = '';
    if (entries.length) {
      body += '<p class="bd-section-title">Transferencias pagadas de bolsas con regalos</p>' +
        '<ul class="bd-list">' + entries.map(function (t) {
          if (t.type === 'self') {
            return bdEntry(bdEntryRow(
              'Transferencia a ti mismo',
              'Bolsa ' + esc(t.bag) + ' · no afecta',
              '<strong class="bd-amount is-zero">' + money(0) + '</strong>'
            ), '');
          }
          var isOut = t.type === 'out';
          var meta = 'Bolsa ' + esc(t.bag) + (t.note ? ' · ' + esc(t.note) : '');
          return bdEntry(bdEntryRow(
            (isOut ? 'Enviada a ' : 'Cobrada de ') + esc(t.other),
            meta,
            bdAmount(t.signedCents)
          ), '');
        }).join('') + '</ul>';
    } else {
      body += '<div class="bd-empty">No hay transferencias pagadas de bolsas con regalos que afecten a ' + esc(person.name) + '.</div>';
    }
    var counts = { 'pending-with-gifts': 0, 'paid-without-gifts': 0, 'pending-without-gifts': 0 };
    excluded.forEach(function (t) {
      if (counts[t.reason] != null) counts[t.reason] += 1;
    });
    var notes = [];
    if (counts['pending-with-gifts']) {
      var pendingGifts = counts['pending-with-gifts'];
      notes.push(plural(pendingGifts, 'pendiente', 'pendientes') + ' de bolsa' + (pendingGifts === 1 ? '' : 's') +
        ' con regalos: ya se compensa' + (pendingGifts === 1 ? '' : 'n') + ' en la parte asignada.');
    }
    if (counts['paid-without-gifts']) {
      var paidNoGifts = counts['paid-without-gifts'];
      notes.push(plural(paidNoGifts, 'pagada', 'pagadas') + ' de bolsa' + (paidNoGifts === 1 ? '' : 's') +
        ' sin regalos: no mueve' + (paidNoGifts === 1 ? '' : 'n') + ' el desembolso neto.');
    }
    if (counts['pending-without-gifts']) {
      var pendingNoGifts = counts['pending-without-gifts'];
      notes.push(plural(pendingNoGifts, 'pendiente', 'pendientes') + ' de bolsa' + (pendingNoGifts === 1 ? '' : 's') +
        ' sin regalos: aparece' + (pendingNoGifts === 1 ? '' : 'n') + ' en pendientes directas.');
    }
    if (notes.length) body += bdNote('<strong>No cuentan aquí:</strong> ' + notes.join(' '));
    return bdShell(
      person,
      'Transferencias netas',
      'Transferencias pagadas de bolsas con regalos: las enviadas suman y las cobradas restan.',
      body,
      'Total transferencias netas',
      bdAmount(net)
    );
  }

  function breakdownAssigned(person) {
    var parts = (person.breakdown && person.breakdown.assigned) || [];
    var body = '';
    if (!parts.length) {
      body += '<div class="bd-empty">No tienes parte asignada: ninguna bolsa con regalos te asigna coste.</div>';
    } else {
      body += '<p class="bd-section-title">' + plural(parts.length, 'componente', 'componentes') + ' de tu parte</p>' +
        '<ul class="bd-list">' + parts.map(function (part) {
          if (part.type === 'quota') {
            var quotaMeta = 'Bolsa de ' + esc(part.bag) + ' · cuota acordada';
            var quotas = part.quotas || [];
            var quotaRows = [];
            if (quotas.length > 1 || (quotas.length === 1 && quotas[0].cents !== part.cents)) {
              quotas.forEach(function (q, index) {
                quotaRows.push([
                  'Cuota ' + (index + 1) + (q.note ? ' · ' + esc(q.note) : ''),
                  bdSubAmount(q.cents, true)
                ]);
              });
            } else if (quotas.length === 1 && quotas[0].note) {
              quotaMeta += ' · ' + esc(quotas[0].note);
            }
            return bdEntry(bdEntryRow(
              'Cuota a la bolsa de ' + esc(part.bag),
              quotaMeta,
              bdAmount(part.cents)
            ), bdSubList(quotaRows));
          }
          if (part.type === 'direct') {
            var detail = part.direct || {};
            var bits = [];
            if (detail.giftsCents) bits.push('regalos');
            if (detail.transfersOutCents) bits.push('transferencias enviadas');
            if (detail.transfersInCents) bits.push('transferencias cobradas');
            var directMeta = 'Bolsa de ' + esc(part.bag) + (bits.length ? ' · ' + bits.join(' + ') : '');
            var directRows = [];
            (detail.gifts || []).forEach(function (g) {
              directRows.push(['Regalo: ' + esc(g.item || 'Sin nombre'), bdSubAmount(g.cents, true)]);
            });
            (detail.transfersOut || []).forEach(function (t) {
              directRows.push([
                'Enviada a ' + esc(t.other) + ' · ' + (t.paid ? 'pagada' : 'pendiente'),
                bdSubAmount(t.cents, true)
              ]);
            });
            (detail.transfersIn || []).forEach(function (t) {
              directRows.push([
                'Cobrada de ' + esc(t.other) + ' · ' + (t.paid ? 'pagada' : 'pendiente'),
                bdSubAmount(-t.cents, true)
              ]);
            });
            var rawNet = (detail.giftsCents || 0) + (detail.transfersOutCents || 0) - (detail.transfersInCents || 0);
            if (rawNet < 0) {
              directRows.push(['Ajuste a 0 (no se resta más de lo aportado)', bdSubAmount(-rawNet, true)]);
            }
            return bdEntry(bdEntryRow(
              'Aportación directa a la bolsa de ' + esc(part.bag),
              directMeta,
              bdAmount(part.cents)
            ), bdSubList(directRows));
          }
          if (part.type === 'priorityCharge') {
            return bdEntry(bdEntryRow(
              'Cargo por prioridad · bolsa de ' + esc(part.bag),
              'Pagas parte del sobrante de esa bolsa por tener prioridad, en proporción a tu aportación.',
              bdAmount(part.cents)
            ), '');
          }
          if (part.type === 'ownBag') {
            var ownMeta = part.cents < 0
              ? 'Sobrante a tu favor: gasto ' + money(part.spentCents) + ' − presupuesto ' + money(part.budgetCents) + '.'
              : (part.cents > 0
                ? 'Exceso a tu cargo: gasto ' + money(part.spentCents) + ' − presupuesto ' + money(part.budgetCents) + '.'
                : 'Gasto y presupuesto coinciden.');
            var ownRows = [
              ['Gasto en regalos de la bolsa', bdSubAmount(part.spentCents, true)],
              ['Presupuesto aportado para la bolsa', bdSubAmount(-part.budgetCents, true)]
            ];
            return bdEntry(bdEntryRow(
              'Tu propia bolsa (' + esc(part.bag) + ')',
              ownMeta,
              bdAmount(part.cents)
            ), bdSubList(ownRows));
          }
          if (part.type === 'priorityBenefit') {
            var payers = part.payers || [];
            var payerText = payers.map(function (payer) {
              return esc(payer.name) + ' ' + money(payer.cents);
            }).join(' · ');
            var benefitMeta = 'Te favorece: los aportadores con prioridad cubren el sobrante de la bolsa' +
              (payerText ? ' (' + payerText + ').' : '.');
            var benefitRows = payers.map(function (payer) {
              return [esc(payer.name) + ' cubre sobrante a tu favor', bdSubAmount(-payer.cents, true)];
            });
            return bdEntry(bdEntryRow(
              'Cargos por prioridad a tu favor · bolsa de ' + esc(part.bag),
              benefitMeta,
              bdAmount(part.cents)
            ), bdSubList(benefitRows));
          }
          return '';
        }).join('') + '</ul>';
    }
    body += bdNote('Solo las bolsas que ya tienen regalos generan parte asignada. Las cuotas de bolsas sin regalos aún no reparten coste.');
    return bdShell(
      person,
      'Parte asignada',
      'Lo que te corresponde cubrir del coste de los regalos.',
      body,
      'Total parte asignada',
      '<strong class="bd-amount">' + money(person.assignedCents) + '</strong>'
    );
  }

  function breakdownDirect(person) {
    var parts = (person.breakdown && person.breakdown.direct) || [];
    var body = '';
    if (parts.length) {
      body += '<p class="bd-section-title">Transferencias pendientes de bolsas sin regalos</p>' +
        '<ul class="bd-list">' + parts.map(function (part) {
          var isDebt = part.type === 'owes';
          var meta = 'Transferencia pendiente · bolsa ' + esc(part.bag) +
            (part.note ? ' · ' + esc(part.note) : '');
          return bdEntry(bdEntryRow(
            isDebt ? 'Debes a ' + esc(part.other) : esc(part.other) + ' te debe',
            meta,
            bdAmount(part.cents)
          ), '');
        }).join('') + '</ul>';
    } else {
      body += '<div class="bd-empty">No hay deudas directas pendientes que te afecten.</div>';
    }
    body += bdNote('Las transferencias pendientes de bolsas con regalos no aparecen aquí: ya se compensan dentro de la parte asignada.');
    return bdShell(
      person,
      'Pendientes directas',
      'Transferencias impagas de bolsas sin regalos: restan si las debes y suman si te las deben.',
      body,
      'Total pendientes directas',
      bdAmount(person.directAdjustmentCents)
    );
  }

  function breakdownBalance(person) {
    var rows = [
      ['Desembolso neto', 'Regalos pagados + transferencias netas', person.netOutlayCents],
      ['Parte asignada (se resta)', 'Lo que te corresponde de los regalos', -person.assignedCents],
      ['Pendientes directas', 'Deudas directas pendientes a tu favor o en tu contra', person.directAdjustmentCents]
    ];
    var body = '<p class="bd-section-title">De dónde sale tu saldo</p>' +
      '<ul class="bd-list">' + rows.map(function (row) {
        return bdEntry(bdEntryRow(esc(row[0]), esc(row[1]), bdAmount(row[2])), '');
      }).join('') + '</ul>';
    var summary;
    if (person.balanceCents > 0) summary = 'Saldo positivo: te deben ' + money(person.balanceCents) + '.';
    else if (person.balanceCents < 0) summary = 'Saldo negativo: debes pagar ' + money(-person.balanceCents) + '.';
    else summary = 'Saldo a cero: estás en paz.';
    body += bdNote(summary + ' Fórmula: desembolso neto − parte asignada + pendientes directas.');
    var totalText = person.balanceCents === 0 ? money(0) : signedMoney(person.balanceCents);
    return bdShell(
      person,
      'Saldo final',
      'Desembolso neto − parte asignada + pendientes directas.',
      body,
      'Saldo final',
      '<strong class="bd-amount ' + bdSignedClass(person.balanceCents) + '">' + totalText + '</strong>'
    );
  }

  function breakdownContents(person, kind) {
    if (kind === 'gifts') return breakdownGifts(person);
    if (kind === 'transfers') return breakdownTransfers(person);
    if (kind === 'assigned') return breakdownAssigned(person);
    if (kind === 'direct') return breakdownDirect(person);
    return breakdownBalance(person);
  }

  function directDebtItem(debt) {
    return '<li class="direct-item">' +
      '<div>' +
        '<div class="direct-people">' + avatar(debt.from, 'avatar-sm') + '<strong>' + esc(debt.from) + '</strong>' +
          '<span class="arrow-mini" aria-hidden="true">' + icon('arrow-right') + '</span>' +
          avatar(debt.to, 'avatar-sm') + '<strong>' + esc(debt.to) + '</strong>' +
        '</div>' +
        '<span class="direct-bag">' + esc(debt.bag) + (debt.note ? ' · ' + esc(debt.note) : '') + '</span>' +
      '</div>' +
      '<span class="direct-amount">' + money(debt.cents) + '</span>' +
    '</li>';
  }

  function renderLiquidacion() {
    var payments = result.settlement.payments;
    var totals = result.totals;
    var ledgerPeople = result.people.filter(function (p) { return p.active; }).slice().sort(function (a, b) {
      var aZero = a.balanceCents === 0 ? 1 : 0;
      var bZero = b.balanceCents === 0 ? 1 : 0;
      if (aZero !== bZero) return aZero - bZero;
      return Math.abs(b.balanceCents) - Math.abs(a.balanceCents) || a.name.localeCompare(b.name, 'es');
    });

    var html = sectionHead(
      'Cierre de cuentas',
      'Liquidación final',
      'Quién paga a quién y cuánto para que todos los saldos queden a cero. La app compensa las deudas en cadena para que hagas el menor número de pagos posible.'
    );

    if (!ledgerPeople.length) {
      html += '<section class="settlement-hero is-clear">' +
        '<div class="settlement-hero-top"><div><p class="eyebrow">Sin movimientos</p><h2>Aún no hay cuentas que liquidar</h2><p>Apunta cuotas, regalos o transferencias y aquí aparecerá exactamente quién debe pagar a quién.</p></div></div>' +
        '<div class="settlement-hero-actions">' +
          addButton('gift', 'Apunta un regalo') +
          '<button type="button" class="btn btn-ghost" data-action="nav" data-view="cuotas">' + icon('wallet') + '<span>Añadir cuota</span></button>' +
        '</div>' +
      '</section>';
      return html + '<div class="callout">' + icon('info') +
        '<div>Cuando haya movimientos, aquí verás la lista de pagos propuestos y el desglose del saldo de cada persona.</div></div>';
    }

    if (payments.length) {
      html += '<section class="settlement-hero" aria-label="Pagos propuestos">' +
        '<div class="settlement-hero-top">' +
          '<div>' +
            '<p class="eyebrow">Liquidación propuesta</p>' +
            '<h2>Para finiquitar las deudas</h2>' +
            '<p>Con ' + plural(payments.length, 'pago', 'pagos') + ' todos los saldos quedan a cero. Hazlos por Bizum o transferencia cuando os venga bien: la app solo calcula.</p>' +
          '</div>' +
          '<div class="settlement-total"><small>Total a mover</small><strong>' + money(totals.toSettleCents) + '</strong></div>' +
        '</div>' +
        '<div class="payment-list">' + payments.map(function (payment) {
          return '<div class="payment-row">' +
            '<div class="payment-person">' + avatar(payment.from, 'avatar-lg') +
              '<div><strong>' + esc(payment.from) + '</strong><small>Paga a</small></div>' +
            '</div>' +
            '<span class="payment-arrow" aria-hidden="true">' + icon('arrow-right') + '</span>' +
            '<div class="payment-person is-to">' +
              '<div><strong>' + esc(payment.to) + '</strong><small>Recibe</small></div>' + avatar(payment.to, 'avatar-lg') +
            '</div>' +
            '<span class="payment-amount">' + money(payment.cents) + '</span>' +
          '</div>';
        }).join('') + '</div>' +
        '<div class="settlement-hero-actions">' +
          '<button type="button" class="btn btn-accent" data-action="copy-settlement">' + icon('copy') + '<span>Copiar resumen</span></button>' +
          '<span class="mini-note" style="color:#b9cec3;align-self:center">' + icon('info') + '<span>Puedes pegarlo en el grupo de la familia.</span></span>' +
        '</div>' +
      '</section>';
    } else {
      html += '<section class="settlement-hero is-clear" aria-label="Cuentas en paz">' +
        '<div class="settlement-hero-top">' +
          '<div><p class="eyebrow">Todo en orden</p><h2>No hay deudas pendientes</h2><p>Todos los saldos están a cero. Si añades o cambias algo, la liquidación se recalcula sola.</p></div>' +
          '<div class="settlement-total"><small>Pendiente</small><strong>' + money(0) + '</strong></div>' +
        '</div>' +
        '<div class="settlement-clear">' +
          '<div class="settlement-clear-icon">' + icon('check', 'icon-lg') + '</div>' +
          '<div><strong>Cuentas en paz</strong><span>Cada persona ha cubierto exactamente su parte.</span></div>' +
        '</div>' +
      '</section>';
    }

    // Desglose del saldo por persona
    html += '<section class="card" style="margin-bottom:18px" aria-labelledby="ledger-title">' +
      '<div class="card-head">' +
        '<div><h2 class="card-title" id="ledger-title">De dónde sale cada saldo</h2>' +
        '<p class="card-sub">Desembolso neto (regalos + transferencias de bolsas con regalos) menos parte asignada, más el ajuste de deudas directas. Pasa el cursor o pulsa sobre cualquier cifra con <span class="bd-inline-hint">' + icon('info', 'icon-sm') + '</span> para ver su desglose.</p></div>' +
      '</div>' +
      '<div class="card-body card-flush"><div class="table-wrap"><table class="table table-stack ledger-table">' +
        '<thead><tr>' +
          '<th scope="col">Persona</th>' +
          '<th scope="col" class="num">Regalos pagados</th>' +
          '<th scope="col" class="num">Transferencias netas</th>' +
          '<th scope="col" class="num">Desembolso neto</th>' +
          '<th scope="col" class="num">Parte asignada</th>' +
          '<th scope="col" class="num">Pendientes directas</th>' +
          '<th scope="col" class="num">Saldo final</th>' +
        '</tr></thead>' +
        '<tbody>' + ledgerPeople.map(function (p) {
          var transfersNet = p.netOutlayCents - p.purchasesCents;
          return '<tr>' +
            '<td class="cell-main"><div class="cell-person">' + avatar(p.name) +
              '<div class="cell-text"><span class="cell-name">' + esc(p.name) + '</span><span class="cell-note">' +
                (p.balanceCents > 0 ? 'Le deben dinero' : (p.balanceCents < 0 ? 'Debe dinero' : 'Sin deudas')) +
              '</span></div>' +
            '</div></td>' +
            '<td class="num" data-label="Regalos pagados">' + breakdownTrigger('gifts', p.name, money(p.purchasesCents), 'regalos pagados') + '</td>' +
            '<td class="num" data-label="Transferencias netas">' + breakdownTrigger('transfers', p.name, signedOrDash(transfersNet), 'transferencias netas') + '</td>' +
            '<td class="num" data-label="Desembolso neto"><strong>' + money(p.netOutlayCents) + '</strong></td>' +
            '<td class="num" data-label="Parte asignada">' + breakdownTrigger('assigned', p.name, money(p.assignedCents), 'parte asignada') + '</td>' +
            '<td class="num" data-label="Pendientes directas">' + breakdownTrigger('direct', p.name, signedOrDash(p.directAdjustmentCents), 'pendientes directas') + '</td>' +
            '<td class="num" data-label="Saldo final">' + balanceTrigger(p) + '</td>' +
          '</tr>';
        }).join('') + '</tbody>' +
      '</table></div></div>' +
      '<div class="table-footer"><span>Saldo positivo: le deben · Saldo negativo: debe pagar · Pulsa o pasa el cursor por una cifra para ver su desglose</span><span>Total a compensar <strong>' + money(totals.toSettleCents) + '</strong></span></div>' +
    '</section>';

    if (result.priorityCharges.length) {
      var priorityTotal = result.priorityCharges.reduce(function (acc, charge) { return acc + charge.cents; }, 0);
      html += '<div class="callout priority-callout" style="margin-bottom:18px">' + icon('sparkle') +
        '<div><strong>Ajustes por prioridad.</strong> Como estas bolsas gastaron menos que su presupuesto, sus aportadores con prioridad pagan la diferencia al beneficiario en proporción a lo aportado:' +
          '<div class="priority-charge-list">' + result.priorityCharges.map(function (charge) {
            return '<span class="priority-charge"><span>' + esc(charge.from) + ' → ' + esc(charge.to) + '</span><strong>' + money(charge.cents) + '</strong></span>';
          }).join('') +
            '<span class="priority-charge is-total"><span>Total</span><strong>' + money(priorityTotal) + '</strong></span>' +
          '</div>' +
          '<span class="priority-callout-note">Ya están incluidos en la parte asignada y en la liquidación.</span>' +
        '</div>' +
      '</div>';
    }

    var direct = result.directDebts;
    var directHtml = '';
    if (direct.length) {
      var directTotal = direct.reduce(function (acc, d) { return acc + d.cents; }, 0);
      directHtml = '<ul class="direct-list">' + direct.map(directDebtItem).join('') + '</ul>' +
        '<div class="buyer-total"><span>Transferencias impagas de bolsas sin regalos</span><strong>' + money(directTotal) + '</strong></div>' +
        '<p class="mini-note" style="margin-top:12px">' + icon('info') + '<span>Ya están incluidas en el saldo final y en la liquidación propuesta.</span></p>';
    } else {
      directHtml = '<div class="callout is-green">' + icon('check') +
        '<div>No hay transferencias impagas de bolsas sin regalos. Las transferencias pendientes de bolsas que ya tienen regalos se compensan dentro del reparto de costes.</div></div>';
    }

    html += '<div class="grid-two">' +
      '<section class="card" aria-labelledby="direct-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="direct-title">Deudas directas pendientes</h2><p class="card-sub">Transferencias sin pagar de bolsas que aún no tienen regalos.</p></div></div>' +
        '<div class="card-body">' + directHtml + '</div>' +
      '</section>' +
      '<section class="card" aria-labelledby="how-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="how-title">Cómo se forma la liquidación</h2><p class="card-sub">Cuatro pasos, sin bolas de nieve.</p></div></div>' +
        '<div class="card-body">' +
          '<ol class="steps-list">' +
            '<li><div><strong>Cada bolsa recibe su presupuesto.</strong> Cuotas explícitas o, si no las hay, regalos y transferencias de cada aportante.</div></li>' +
            '<li><div><strong>Los regalos se reparten entre quienes los financian.</strong> Cada aportante asume su parte y el beneficiario cubre el resto. Si una bolsa gasta menos que su presupuesto, el beneficiario recibe el sobrante y los aportadores con prioridad le pagan la diferencia en proporción a lo aportado.</div></li>' +
            '<li><div><strong>Se comparan pagos y partes.</strong> Quien pagó de más recibe; quien pagó de menos, paga. Las transferencias pagadas mueven caja; las impagas de bolsas sin regalos son deudas directas.</div></li>' +
            '<li><div><strong>Se compensan las deudas.</strong> En lugar de pagos cruzados, se propone el mínimo de transferencias posible.</div></li>' +
          '</ol>' +
          (totals.returnedGifts > 0 ? '<p class="mini-note" style="margin-top:14px">' + icon('info') + '<span>Se excluyó ' + plural(totals.returnedGifts, 'regalo devuelto', 'regalos devueltos') + ' de los cálculos.</span></p>' : '') +
          '<div style="margin-top:14px"><button type="button" class="link-btn" data-action="nav" data-view="datos">Ver reglas completas y ejemplo</button></div>' +
        '</div>' +
      '</section>' +
    '</div>';

    return html;
  }

  /* ======================================================================
     Vista: Datos
     ====================================================================== */

  function renderDatos() {
    var html = sectionHead(
      'Ajustes y copia de seguridad',
      'Tus datos, bajo control',
      'Esta web no tiene servidor ni cuentas: todo se guarda en este navegador. Exporta un archivo JSON para llevar una copia, cambiar de dispositivo o compartir las cuentas con la familia.'
    );

    html += '<div class="data-grid">' +
      '<section class="card" aria-labelledby="backup-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="backup-title">Copia de seguridad</h2><p class="card-sub">Exporta, importa o reinicia el fondo familiar.</p></div></div>' +
        '<div class="card-body">' +
          '<div class="data-actions">' +
            '<button type="button" class="btn btn-primary" data-action="export-data">' + icon('download') + '<span>Exportar JSON</span></button>' +
            '<button type="button" class="btn btn-ghost" data-action="import-data">' + icon('upload') + '<span>Importar JSON</span></button>' +
            '<button type="button" class="btn btn-soft" data-action="reset-demo">' + icon('refresh') + '<span>Restaurar ejemplo</span></button>' +
            '<button type="button" class="btn btn-danger" data-action="clear-data">' + icon('trash') + '<span>Vaciar movimientos</span></button>' +
          '</div>' +
          '<div class="callout" style="margin-top:15px">' + icon('info') +
            '<div><strong>¿Cómo compartir con otra persona?</strong> Exporta el JSON, envíaselo y la otra persona lo importa desde esta misma pantalla. Los cambios no se sincronizan solos entre dispositivos.</div>' +
          '</div>' +
          '<p class="mini-note" style="margin-top:12px">' + icon('info') +
            '<span>Si borras los datos del navegador o usas otro dispositivo, necesitarás tu archivo exportado. En modo incógnito los cambios se pierden al cerrar la ventana.</span>' +
          '</p>' +
        '</div>' +
      '</section>' +

      '<section class="card" aria-labelledby="entities-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="entities-title">Personas y bolsas</h2><p class="card-sub">Nombres disponibles para cuotas, regalos y transferencias. Marca quién tiene prioridad.</p></div></div>' +
        '<div class="card-body">' +
          '<form id="add-entity-form" class="entity-form" autocomplete="off" novalidate>' +
            '<input class="input" id="entity-new-name" name="name" type="text" maxlength="60" placeholder="Añadir persona o bolsa…" aria-label="Nueva persona o bolsa">' +
            '<button type="submit" class="btn btn-primary">' + icon('plus') + '<span>Añadir</span></button>' +
          '</form>' +
          (state.entities.length
            ? '<ul class="entity-list">' + state.entities.map(function (name) {
                var uses = entityUsage(name);
                var priority = isPriority(name);
                return '<li class="entity-item' + (priority ? ' is-priority' : '') + '">' + avatar(name) +
                  '<span class="entity-name">' + esc(name) + '</span>' +
                  '<span class="entity-meta">' + (uses ? plural(uses, 'uso', 'usos') : 'Sin usar') + '</span>' +
                  '<label class="priority-toggle" title="' + (priority ? 'Quitar prioridad a ' : 'Dar prioridad a ') + esc(name) + '">' +
                    '<input type="checkbox" data-priority="' + esc(name) + '"' + (priority ? ' checked' : '') + ' aria-label="Prioridad de ' + esc(name) + '">' +
                    '<span>Prioridad</span>' +
                  '</label>' +
                  '<span class="entity-actions">' +
                    '<button type="button" class="btn-icon" data-action="edit-entity" data-name="' + esc(name) + '" aria-label="Renombrar ' + esc(name) + '" title="Renombrar">' + icon('pencil') + '</button>' +
                    '<button type="button" class="btn-icon is-danger" data-action="delete-entity" data-name="' + esc(name) + '" aria-label="Eliminar ' + esc(name) + '" title="' + (uses ? 'Solo se puede eliminar si no tiene movimientos' : 'Eliminar') + '"' + (uses ? ' disabled' : '') + '>' + icon('trash') + '</button>' +
                  '</span>' +
                '</li>';
              }).join('') + '</ul>'
            : '<p class="mini-note">' + icon('info') + '<span>Aún no hay nombres. Añade el primero o empieza apuntando una cuota o un regalo.</span></p>') +
          '<p class="mini-note" style="margin-top:12px">' + icon('sparkle') +
            '<span><strong>Prioridad.</strong> Si una bolsa con regalos gasta menos que su presupuesto, sus aportadores con prioridad pagan al beneficiario la diferencia hasta completar el presupuesto, en proporción a su aportación. Marca o desmarca a cualquier persona: la liquidación se recalcula al momento.</span>' +
          '</p>' +
          '<p class="mini-note" style="margin-top:10px">' + icon('info') +
            '<span>Al renombrar un nombre se actualiza en todas las cuotas, regalos, transferencias y en la prioridad. Solo se pueden eliminar los que no tengan movimientos.</span>' +
          '</p>' +
        '</div>' +
      '</section>' +

      '<section class="card card-span" aria-labelledby="rules-title">' +
        '<div class="card-head"><div><h2 class="card-title" id="rules-title">Cómo se calculan los resultados</h2><p class="card-sub">Reglas transparentes para que puedas comprobar cualquier cifra.</p></div></div>' +
        '<div class="card-body">' +
          '<ul class="rules-list">' +
            '<li><span class="rule-icon">' + icon('wallet') + '</span><div><strong>Presupuesto de una bolsa.</strong> Es la suma de las cuotas explícitas de sus aportadores. Si alguien aporta sin cuota, cuenta lo que compró para esa bolsa más lo que transfirió, descontando lo que cobró por esa bolsa. Las transferencias de bolsas aún sin regalos usan su importe bruto.</div></li>' +
            '<li><span class="rule-icon">' + icon('gift') + '</span><div><strong>Coste de los regalos.</strong> Solo cuentan los regalos no devueltos. En las bolsas con regalos, si un aportante tiene cuota explícita, esa es su parte asignada; si no, su parte es su aportación directa. El resto lo asume el propio beneficiario. Si el presupuesto supera el gasto, el beneficiario recibe el sobrante y, además, los aportadores con prioridad le pagan la diferencia hasta completar el presupuesto, en proporción a lo aportado (sin contar al propio beneficiario).</div></li>' +
            '<li><span class="rule-icon">' + icon('arrows') + '</span><div><strong>Transferencias.</strong> Las pagadas de bolsas con regalos mueven caja: quien paga suma desembolso y quien cobra lo resta. Las impagas de bolsas sin regalos son deudas directas entre aportador y acreedor. Las pagadas de bolsas sin regalos quedan como presupuesto disponible.</div></li>' +
            '<li><span class="rule-icon">' + icon('scale') + '</span><div><strong>Saldo y liquidación.</strong> <span class="formula">Saldo = Desembolso neto − Parte asignada + Deudas directas netas</span>. Un saldo positivo significa que te deben; uno negativo, que debes pagar. Después se emparejan deudores y acreedores para proponer los mínimos pagos posibles.</div></li>' +
          '</ul>' +
          '<details class="more-rules">' +
            '<summary>Ver reglas finas y el ejemplo de estas cuentas</summary>' +
            '<div class="details-body">' +
              '<ul>' +
                '<li>Un regalo comprado por la propia persona beneficiaria no es una aportación a otra bolsa: forma parte de su parte propia.</li>' +
                '<li>Si una persona compró regalos para una bolsa y además cobró transferencias por esa bolsa, su aportación directa neta es <em>regalos + transferencias enviadas − transferencias cobradas</em> (sin bajar de cero). Así no se cuenta dos veces el mismo dinero.</li>' +
                '<li>Una cuota explícita no se duplica con regalos o transferencias del mismo aportante para esa bolsa: la cuota marca su parte y lo pagado de más se le reconoce como adelanto.</li>' +
                '<li>Los regalos marcados como devueltos siguen en la lista como historial, pero no suman al gasto ni al presupuesto.</li>' +
                '<li>Las cuotas de una persona a su propia bolsa cuentan como presupuesto propio y no como aportación externa.</li>' +
                '<li>La prioridad se marca por persona en <strong>Personas y bolsas</strong>. Si una bolsa con regalos gasta menos que su presupuesto, el sobrante queda del lado del beneficiario y sus aportadores con prioridad le pagan la diferencia en proporción a su aportación; los aportadores sin prioridad y el propio beneficiario no participan en ese reparto.</li>' +
                '<li>Las cuotas de bolsas que aún no tienen regalos (Erik/Elia, Vera/Paula y Angel en el ejemplo) solo suman presupuesto disponible; no generan parte asignada mientras no haya gasto. Las transferencias impagas de esas bolsas sí son deudas directas.</li>' +
              '</ul>' +
              '<p style="margin-top:12px"><strong>Ejemplo con los datos cargados:</strong> las bolsas de Nene, Tata y Vero reciben 135 € cada una: 60 € de Mamá y 37,50 € de cada uno de los otros dos hermanos. Nene gastó 137,60 € (2,60 € más que su presupuesto), Tata 130 € (5 € menos) y Vero 135 € justos. Nene y Vero tienen prioridad y Mamá no. Como a Tata le sobran 5 €, el sobrante queda de su lado y, además, Nene y Vero le pagan 2,50 € cada uno (en proporción a sus 37,50 €); Mamá no paga nada por no tener prioridad. Las partes asignadas quedan en Nene 80,10 € (37,50 a Tata + 2,50 de prioridad + 37,50 a Vero + 2,60 de exceso en su bolsa), Tata 65,00 € (37,50 a Nene + 37,50 a Vero; su propia bolsa le resta 10,00 €: 5,00 € de sobrante que recibe y 5,00 € de los cargos de prioridad), Vero 737,50 € (37,50 a Nene + 2,50 de prioridad + 37,50 a Tata + 660 del regalo de Francis) y Mamá 180 € (60 a cada hermano). Sus desembolsos netos son 130,60 €, 51 €, 701 € y 180 €, respectivamente. Tras sumar las deudas directas pendientes (Nene −20 €; Tata +15 €; Vero +5 €), los saldos quedan en Nene +30,50 €, Tata +1,00 € y Vero −31,50 €; Mamá queda a cero. La liquidación compensada propone Vero → Nene 30,50 € y Vero → Tata 1,00 €.</p>' +
            '</div>' +
          '</details>' +
        '</div>' +
      '</section>' +
    '</div>';

    return html;
  }

  /* ======================================================================
     Modales y formularios
     ====================================================================== */

  function modalHead(eyebrow, title) {
    return '<div class="modal-head">' +
      '<div><p class="eyebrow">' + eyebrow + '</p><h2 class="modal-title" id="modal-title">' + title + '</h2></div>' +
      '<button type="button" class="modal-close" data-action="close-modal" aria-label="Cerrar ventana">' + icon('x') + '</button>' +
    '</div>';
  }

  function entityDatalist() {
    return '<datalist id="entity-options">' + state.entities.map(function (name) {
      return '<option value="' + esc(name) + '"></option>';
    }).join('') + '</datalist>';
  }

  function openModal(html, onSubmit) {
    modal.innerHTML = html;
    modalSubmit = onSubmit || null;
    if (typeof modal.showModal === 'function') {
      if (!modal.open) modal.showModal();
    } else {
      modal.setAttribute('open', '');
    }
    var focusTarget = modal.querySelector('[data-autofocus]') ||
      modal.querySelector('input:not([type="hidden"]):not([disabled]), select, textarea');
    if (focusTarget) {
      window.setTimeout(function () {
        try {
          focusTarget.focus();
          if (focusTarget.tagName === 'INPUT' && focusTarget.type === 'text' && focusTarget.dataset.autofocus === 'select') focusTarget.select();
        } catch (error) { /* sin foco */ }
      }, 30);
    }
  }

  function closeModal() {
    modalSubmit = null;
    if (modal.open) modal.close();
    else modal.removeAttribute('open');
  }

  function showFormError(message, fieldName) {
    var box = modal.querySelector('#form-error');
    if (box) {
      box.textContent = message;
      box.classList.add('is-visible');
    }
    if (fieldName) {
      var field = modal.querySelector('[name="' + fieldName + '"]');
      if (field && !field.disabled) {
        try {
          field.focus();
          if (field.tagName === 'INPUT' && field.type === 'text') field.select();
        } catch (error) { /* sin foco */ }
      }
    }
  }

  function clearFormError() {
    var box = modal.querySelector('#form-error');
    if (box) {
      box.textContent = '';
      box.classList.remove('is-visible');
    }
  }

  function fieldValue(form, name) {
    var field = form.elements.namedItem(name);
    return field ? String(field.value == null ? '' : field.value) : '';
  }

  function fieldChecked(form, name) {
    var field = form.elements.namedItem(name);
    return Boolean(field && field.checked);
  }

  function modalActions(cancelLabel, submitLabel, danger) {
    return '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" data-action="close-modal">' + (cancelLabel || 'Cancelar') + '</button>' +
      '<button type="submit" class="btn ' + (danger ? 'btn-danger-solid' : 'btn-primary') + '">' + submitLabel + '</button>' +
    '</div>';
  }

  function openQuotaModal(id) {
    var existing = id ? state.quotas.find(function (q) { return q.id === id; }) : null;
    var editing = Boolean(existing);
    var q = existing || { giver: '', bag: '', amount: 0, note: '' };

    openModal(
      '<div class="modal-inner">' +
        modalHead('Cuota de regalo', editing ? 'Editar cuota' : 'Nueva cuota') +
        '<p class="modal-desc">Una cuota es lo que una persona se compromete a aportar a la bolsa de regalos de otra. Si compra regalos o transfiere dinero para esa bolsa, cuenta como pago de la cuota.</p>' +
        '<form id="modal-form" novalidate autocomplete="off">' +
          '<div id="form-error" class="form-error" role="alert"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="quota-giver">Aportador</label>' +
              '<input class="input" id="quota-giver" name="giver" type="text" list="entity-options" maxlength="60" value="' + esc(q.giver) + '" placeholder="Ej. Mamá" data-autofocus="select">' +
            '</div>' +
            '<div class="field"><label for="quota-bag">Bolsa destino</label>' +
              '<input class="input" id="quota-bag" name="bag" type="text" list="entity-options" maxlength="60" value="' + esc(q.bag) + '" placeholder="Ej. Nene">' +
            '</div>' +
          '</div>' +
          '<div class="field"><label for="quota-amount">Importe</label>' +
            '<div class="input-money"><span class="currency">€</span><input class="input" id="quota-amount" name="amount" type="text" inputmode="decimal" value="' + esc(amountInput(q.amount)) + '" placeholder="0,00"></div>' +
            '<p class="field-hint">Puedes usar coma o punto decimal: 60, 37,5 o 37.50.</p>' +
          '</div>' +
          '<div class="field"><label for="quota-note">Notas <span class="muted">(opcional)</span></label>' +
            '<textarea class="textarea" id="quota-note" name="note" maxlength="180" placeholder="Ej. Para el regalo grande">' + esc(q.note) + '</textarea>' +
          '</div>' +
          entityDatalist() +
          modalActions('Cancelar', editing ? 'Guardar cambios' : 'Añadir cuota') +
        '</form>' +
      '</div>',
      function (form) {
        clearFormError();
        var giverRaw = fieldValue(form, 'giver').trim();
        var bagRaw = fieldValue(form, 'bag').trim();
        var amount = Engine.parseAmount(fieldValue(form, 'amount'));
        var note = fieldValue(form, 'note').trim();
        if (!giverRaw) { showFormError('Indica quién aporta la cuota.', 'giver'); return; }
        if (!bagRaw) { showFormError('Indica la bolsa que recibe la aportación.', 'bag'); return; }
        if (!Number.isFinite(amount) || amount <= 0) {
          showFormError('El importe debe ser un número mayor que 0. Puedes usar coma o punto decimal.', 'amount');
          return;
        }
        var giver = ensureEntity(giverRaw);
        var bag = ensureEntity(bagRaw);
        var rounded = Math.round(amount * 100) / 100;
        if (editing) {
          existing.giver = giver;
          existing.bag = bag;
          existing.amount = rounded;
          existing.note = note;
        } else {
          state.quotas.push({ id: uid('q'), giver: giver, bag: bag, amount: rounded, note: note });
        }
        closeModal();
        commit(editing ? 'Cuota actualizada' : 'Cuota añadida');
      }
    );
  }

  function updateGiftReturnedState() {
    var checkbox = modal.querySelector('#gift-returned');
    var amount = modal.querySelector('#gift-amount');
    if (!checkbox || !amount) return;
    if (checkbox.checked) {
      if (amount.value) amount.dataset.prev = amount.value;
      amount.value = '';
      amount.disabled = true;
    } else {
      amount.disabled = false;
      if (!amount.value && amount.dataset.prev) amount.value = amount.dataset.prev;
    }
    var field = amount.closest('.field');
    if (field) field.classList.toggle('is-disabled', checkbox.checked);
  }

  function openGiftModal(id) {
    var existing = id ? state.gifts.find(function (g) { return g.id === id; }) : null;
    var editing = Boolean(existing);
    var g = existing || { bag: '', buyer: '', item: '', amount: 0, returned: false, note: '' };
    var returned = Boolean(g.returned);

    openModal(
      '<div class="modal-inner">' +
        modalHead('Regalo de Navidad', editing ? 'Editar regalo' : 'Nuevo regalo') +
        '<p class="modal-desc">Apunta quién recibe el regalo, quién lo compra y cuánto cuesta. El comprador adelanta el dinero; la liquidación calcula quién debe cubrirlo.</p>' +
        '<form id="modal-form" novalidate autocomplete="off">' +
          '<div id="form-error" class="form-error" role="alert"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="gift-bag">Persona (quien lo recibe)</label>' +
              '<input class="input" id="gift-bag" name="bag" type="text" list="entity-options" maxlength="60" value="' + esc(g.bag) + '" placeholder="Ej. Nene" data-autofocus="select">' +
            '</div>' +
            '<div class="field"><label for="gift-buyer">Comprador</label>' +
              '<input class="input" id="gift-buyer" name="buyer" type="text" list="entity-options" maxlength="60" value="' + esc(g.buyer) + '" placeholder="Ej. Mamá">' +
            '</div>' +
          '</div>' +
          '<div class="field"><label for="gift-item">Regalo</label>' +
            '<input class="input" id="gift-item" name="item" type="text" maxlength="90" value="' + esc(g.item) + '" placeholder="Ej. Insta360 X6">' +
          '</div>' +
          '<div class="field' + (returned ? ' is-disabled' : '') + '"><label for="gift-amount">Importe</label>' +
            '<div class="input-money"><span class="currency">€</span><input class="input" id="gift-amount" name="amount" type="text" inputmode="decimal" value="' + esc(returned ? '' : amountInput(g.amount)) + '" placeholder="0,00"' + (returned ? ' disabled' : '') + '></div>' +
          '</div>' +
          '<div class="field">' +
            '<label class="check" for="gift-returned">' +
              '<input type="checkbox" id="gift-returned" name="returned"' + (returned ? ' checked' : '') + '>' +
              '<span class="check-text"><strong>Regalo devuelto</strong><small>Sigue en la lista como historial, pero no suma ni resta en las cuentas.</small></span>' +
            '</label>' +
          '</div>' +
          '<div class="field"><label for="gift-note">Notas <span class="muted">(opcional)</span></label>' +
            '<textarea class="textarea" id="gift-note" name="note" maxlength="180" placeholder="Ej. Cumple!, talla, tienda…">' + esc(g.note) + '</textarea>' +
          '</div>' +
          entityDatalist() +
          modalActions('Cancelar', editing ? 'Guardar cambios' : 'Añadir regalo') +
        '</form>' +
      '</div>',
      function (form) {
        clearFormError();
        var bagRaw = fieldValue(form, 'bag').trim();
        var buyerRaw = fieldValue(form, 'buyer').trim();
        var item = fieldValue(form, 'item').trim();
        var isReturned = fieldChecked(form, 'returned');
        var amountText = fieldValue(form, 'amount').trim();
        var amount = 0;
        if (!bagRaw) { showFormError('Indica quién recibe el regalo.', 'bag'); return; }
        if (!buyerRaw) { showFormError('Indica quién compra el regalo.', 'buyer'); return; }
        if (!item) { showFormError('Escribe el nombre del regalo.', 'item'); return; }
        if (!isReturned) {
          amount = Engine.parseAmount(amountText);
          if (!Number.isFinite(amount) || amount <= 0) {
            showFormError('El importe debe ser un número mayor que 0. Si el regalo se devolvió, marca la casilla «Regalo devuelto».', 'amount');
            return;
          }
        }
        var bag = ensureEntity(bagRaw);
        var buyer = ensureEntity(buyerRaw);
        var note = fieldValue(form, 'note').trim();
        var rounded = isReturned ? 0 : Math.round(amount * 100) / 100;
        if (editing) {
          existing.bag = bag;
          existing.buyer = buyer;
          existing.item = item;
          existing.amount = rounded;
          existing.returned = isReturned;
          existing.note = note;
        } else {
          state.gifts.push({ id: uid('g'), bag: bag, buyer: buyer, item: item, amount: rounded, returned: isReturned, note: note });
        }
        closeModal();
        commit(editing ? 'Regalo actualizado' : 'Regalo añadido');
      }
    );
  }

  function openTransferModal(id) {
    var existing = id ? state.transfers.find(function (t) { return t.id === id; }) : null;
    var editing = Boolean(existing);
    var t = existing || { bag: '', amount: 0, giver: '', payee: '', paid: true, note: '' };

    openModal(
      '<div class="modal-inner">' +
        modalHead('Movimiento entre personas', editing ? 'Editar transferencia' : 'Nueva transferencia') +
        '<p class="modal-desc">Registra dinero que pasa de una persona a otra para una bolsa de regalos. Si ya está pagada, quedará saldada; si no, se compensará en la liquidación.</p>' +
        '<form id="modal-form" novalidate autocomplete="off">' +
          '<div id="form-error" class="form-error" role="alert"></div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="transfer-bag">Persona-regalo (bolsa)</label>' +
              '<input class="input" id="transfer-bag" name="bag" type="text" list="entity-options" maxlength="60" value="' + esc(t.bag) + '" placeholder="Ej. Francis" data-autofocus="select">' +
            '</div>' +
            '<div class="field"><label for="transfer-amount">Importe</label>' +
              '<div class="input-money"><span class="currency">€</span><input class="input" id="transfer-amount" name="amount" type="text" inputmode="decimal" value="' + esc(amountInput(t.amount)) + '" placeholder="0,00"></div>' +
            '</div>' +
          '</div>' +
          '<div class="field-row">' +
            '<div class="field"><label for="transfer-giver">Aportador (quien paga)</label>' +
              '<input class="input" id="transfer-giver" name="giver" type="text" list="entity-options" maxlength="60" value="' + esc(t.giver) + '" placeholder="Ej. Vero">' +
            '</div>' +
            '<div class="field"><label for="transfer-payee">Debe a (quien recibe)</label>' +
              '<input class="input" id="transfer-payee" name="payee" type="text" list="entity-options" maxlength="60" value="' + esc(t.payee) + '" placeholder="Ej. Nene">' +
            '</div>' +
          '</div>' +
          '<div class="field">' +
            '<label class="check" for="transfer-paid">' +
              '<input type="checkbox" id="transfer-paid" name="paid"' + (t.paid ? ' checked' : '') + '>' +
              '<span class="check-text"><strong>Ya está pagada</strong><small>Desmárcalo si el dinero aún no ha llegado. Las pendientes se compensan en la liquidación.</small></span>' +
            '</label>' +
          '</div>' +
          '<div class="field"><label for="transfer-note">Notas <span class="muted">(opcional)</span></label>' +
            '<textarea class="textarea" id="transfer-note" name="note" maxlength="180" placeholder="Ej. (60-20-8=32)">' + esc(t.note) + '</textarea>' +
          '</div>' +
          entityDatalist() +
          modalActions('Cancelar', editing ? 'Guardar cambios' : 'Añadir transferencia') +
        '</form>' +
      '</div>',
      function (form) {
        clearFormError();
        var bagRaw = fieldValue(form, 'bag').trim();
        var amount = Engine.parseAmount(fieldValue(form, 'amount'));
        var giverRaw = fieldValue(form, 'giver').trim();
        var payeeRaw = fieldValue(form, 'payee').trim();
        var paid = fieldChecked(form, 'paid');
        var note = fieldValue(form, 'note').trim();
        if (!bagRaw) { showFormError('Indica la persona-regalo o bolsa a la que corresponde.', 'bag'); return; }
        if (!Number.isFinite(amount) || amount <= 0) {
          showFormError('El importe debe ser un número mayor que 0. Puedes usar coma o punto decimal.', 'amount');
          return;
        }
        if (!giverRaw) { showFormError('Indica el aportador (quien paga).', 'giver'); return; }
        if (!payeeRaw) { showFormError('Indica a quién se debe o quién recibe el dinero.', 'payee'); return; }
        var bag = ensureEntity(bagRaw);
        var giver = ensureEntity(giverRaw);
        var payee = ensureEntity(payeeRaw);
        var rounded = Math.round(amount * 100) / 100;
        if (editing) {
          existing.bag = bag;
          existing.giver = giver;
          existing.payee = payee;
          existing.amount = rounded;
          existing.paid = paid;
          existing.note = note;
        } else {
          state.transfers.push({ id: uid('t'), bag: bag, amount: rounded, giver: giver, payee: payee, paid: paid, note: note });
        }
        closeModal();
        commit(editing ? 'Transferencia actualizada' : 'Transferencia añadida');
      }
    );
  }

  function openConfirm(options) {
    openModal(
      '<div class="modal-inner">' +
        modalHead(options.eyebrow || 'Confirmar', esc(options.title || '¿Seguro?')) +
        '<p class="modal-desc">' + (options.message || '') + '</p>' +
        '<form id="modal-form">' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-ghost" data-action="close-modal" data-autofocus>Cancelar</button>' +
            '<button type="submit" class="btn ' + (options.danger ? 'btn-danger-solid' : 'btn-primary') + '">' + esc(options.confirmLabel || 'Confirmar') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>',
      function () {
        closeModal();
        if (typeof options.onConfirm === 'function') options.onConfirm();
      }
    );
  }

  function findRecord(kind, id) {
    if (kind === 'quota') return state.quotas.find(function (q) { return q.id === id; });
    if (kind === 'gift') return state.gifts.find(function (g) { return g.id === id; });
    if (kind === 'transfer') return state.transfers.find(function (t) { return t.id === id; });
    return null;
  }

  function openEditModal(kind, id) {
    if (kind === 'quota') openQuotaModal(id);
    else if (kind === 'gift') openGiftModal(id);
    else if (kind === 'transfer') openTransferModal(id);
  }

  function confirmDeleteRecord(kind, id) {
    var record = findRecord(kind, id);
    if (!record) return;
    var title = '¿Eliminar este registro?';
    var message = '';
    var toastMessage = 'Registro eliminado';
    var listName = '';
    if (kind === 'quota') {
      title = '¿Eliminar esta cuota?';
      message = 'Se borrará la cuota de <strong>' + esc(record.giver) + '</strong> a la bolsa de <strong>' + esc(record.bag) +
        '</strong> por <strong>' + money(Engine.toCents(record.amount)) + '</strong>.';
      toastMessage = 'Cuota eliminada';
      listName = 'quotas';
    } else if (kind === 'gift') {
      title = '¿Eliminar este regalo?';
      message = 'Se borrará <strong>«' + esc(record.item) + '»</strong> de la lista de regalos de <strong>' + esc(record.bag) + '</strong>.' +
        (record.returned ? ' Estaba marcado como devuelto.' : ' Su importe era <strong>' + money(Engine.toCents(record.amount)) + '</strong>.');
      toastMessage = 'Regalo eliminado';
      listName = 'gifts';
    } else if (kind === 'transfer') {
      title = '¿Eliminar esta transferencia?';
      message = 'Se borrará la transferencia de <strong>' + esc(record.giver) + '</strong> a <strong>' + esc(record.payee) +
        '</strong> para la bolsa de <strong>' + esc(record.bag) + '</strong> por <strong>' + money(Engine.toCents(record.amount)) + '</strong>.';
      toastMessage = 'Transferencia eliminada';
      listName = 'transfers';
    } else {
      return;
    }
    openConfirm({
      eyebrow: 'Eliminar registro',
      title: title,
      message: message + ' Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: function () {
        state[listName] = state[listName].filter(function (item) { return item.id !== id; });
        commit(toastMessage);
      }
    });
  }

  /* ======================================================================
     Personas y bolsas: añadir, renombrar y eliminar
     ====================================================================== */

  function submitAddEntity(form) {
    var input = form.elements.namedItem('name');
    var raw = input ? String(input.value || '').trim() : '';
    if (!raw) {
      toast('Escribe un nombre para añadirlo a la lista.', 'error');
      if (input) input.focus();
      return;
    }
    var key = Engine.nameKey(raw);
    var existing = state.entities.find(function (name) { return Engine.nameKey(name) === key; });
    if (existing) {
      toast('«' + existing + '» ya existe en la lista.', 'error');
      if (input) { input.focus(); input.select(); }
      return;
    }
    var name = Engine.normalizeName(raw);
    state.entities.push(name);
    commit('«' + name + '» añadido a personas y bolsas');
    window.setTimeout(function () {
      var next = document.getElementById('entity-new-name');
      if (next) next.focus();
    }, 40);
  }

  function replaceEntityName(oldName, newName) {
    state.entities = state.entities.map(function (name) { return name === oldName ? newName : name; });
    state.priorities = (state.priorities || []).map(function (name) { return name === oldName ? newName : name; });
    state.quotas.forEach(function (q) {
      if (q.giver === oldName) q.giver = newName;
      if (q.bag === oldName) q.bag = newName;
    });
    state.gifts.forEach(function (g) {
      if (g.bag === oldName) g.bag = newName;
      if (g.buyer === oldName) g.buyer = newName;
    });
    state.transfers.forEach(function (t) {
      if (t.bag === oldName) t.bag = newName;
      if (t.giver === oldName) t.giver = newName;
      if (t.payee === oldName) t.payee = newName;
    });
    if (ui.giftBuyer === oldName) ui.giftBuyer = newName;
  }

  function openRenameEntityModal(oldName) {
    if (state.entities.indexOf(oldName) === -1) return;
    openModal(
      '<div class="modal-inner">' +
        modalHead('Persona o bolsa', 'Renombrar') +
        '<p class="modal-desc">Cambia el nombre de <strong>' + esc(oldName) + '</strong>. Se actualizará en todas las cuotas, regalos y transferencias donde aparezca.</p>' +
        '<form id="modal-form" novalidate autocomplete="off">' +
          '<div id="form-error" class="form-error" role="alert"></div>' +
          '<div class="field"><label for="entity-rename">Nuevo nombre</label>' +
            '<input class="input" id="entity-rename" name="name" type="text" maxlength="60" value="' + esc(oldName) + '" data-autofocus="select"></div>' +
          modalActions('Cancelar', 'Guardar nombre') +
        '</form>' +
      '</div>',
      function (form) {
        clearFormError();
        var raw = fieldValue(form, 'name').trim();
        if (!raw) { showFormError('Escribe un nombre.', 'name'); return; }
        var newName = Engine.normalizeName(raw);
        if (newName === oldName) { showFormError('Escribe un nombre distinto al actual.', 'name'); return; }
        var newKey = Engine.nameKey(newName);
        var collision = state.entities.find(function (name) {
          return name !== oldName && Engine.nameKey(name) === newKey;
        });
        if (collision) {
          showFormError('Ya existe «' + collision + '» en la lista. Elige otro nombre.', 'name');
          return;
        }
        replaceEntityName(oldName, newName);
        closeModal();
        commit('Nombre actualizado en todos los movimientos');
      }
    );
  }

  function confirmDeleteEntity(name) {
    if (state.entities.indexOf(name) === -1) return;
    var uses = entityUsage(name);
    if (uses > 0) {
      toast('No se puede eliminar «' + name + '»: tiene ' + plural(uses, 'uso', 'usos') + ' en los movimientos.', 'error');
      return;
    }
    openConfirm({
      eyebrow: 'Personas y bolsas',
      title: '¿Eliminar «' + name + '»?',
      message: 'No tiene cuotas, regalos ni transferencias asociadas, así que se puede quitar de la lista sin afectar a las cuentas.',
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: function () {
        state.entities = state.entities.filter(function (item) { return item !== name; });
        state.priorities = (state.priorities || []).filter(function (item) { return item !== name; });
        commit('«' + name + '» eliminado de la lista');
      }
    });
  }

  /* ======================================================================
     Copia de seguridad: exportar, importar, reiniciar
     ====================================================================== */

  function exportData() {
    var payload = {
      app: 'cuentas-navidad',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'cuentas-navidad-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    toast('Copia exportada como archivo JSON');
  }

  function handleImportFile(file) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast('El archivo es demasiado grande para ser una copia de Cuentas de Navidad.', 'error');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (error) {
        toast('No se pudo importar: el archivo no contiene JSON válido.', 'error');
        return;
      }
      var data = extractStateData(parsed);
      if (!data) {
        toast('No se pudo importar: el archivo no tiene el formato de una copia de Cuentas de Navidad.', 'error');
        return;
      }
      var incoming;
      try {
        incoming = normalizeState(withDefaultPriorities(data));
      } catch (error) {
        toast('No se pudo interpretar el archivo importado.', 'error');
        return;
      }
      openConfirm({
        eyebrow: 'Importar copia',
        title: '¿Sustituir los datos actuales?',
        message: 'Se cargarán <strong>' + plural(incoming.quotas.length, 'cuota', 'cuotas') + '</strong>, <strong>' +
          plural(incoming.gifts.length, 'regalo', 'regalos') + '</strong> y <strong>' +
          plural(incoming.transfers.length, 'transferencia', 'transferencias') +
          '</strong> del archivo. Tus datos actuales se reemplazarán por completo.',
        confirmLabel: 'Importar archivo',
        onConfirm: function () {
          state = incoming;
          ui.giftSearch = '';
          ui.giftBuyer = 'all';
          ui.view = 'resumen';
          try { window.history.replaceState(null, '', '#resumen'); } catch (error) { /* sin history */ }
          saveState();
          recompute();
          render();
          toast('Datos importados correctamente', 'ok', 'check');
        }
      });
    };
    reader.onerror = function () {
      toast('No se pudo leer el archivo.', 'error');
    };
    reader.readAsText(file);
  }

  function confirmResetDemo() {
    openConfirm({
      eyebrow: 'Restaurar ejemplo',
      title: '¿Volver a los datos de ejemplo?',
      message: 'Se sustituirán todas las cuotas, regalos y transferencias actuales por el ejemplo original de la familia. Si quieres conservar lo que tienes, exporta antes una copia.',
      confirmLabel: 'Restaurar ejemplo',
      danger: true,
      onConfirm: function () {
        state = normalizeState(clone(SEED));
        ui.giftSearch = '';
        ui.giftBuyer = 'all';
        ui.view = 'resumen';
        try { window.history.replaceState(null, '', '#resumen'); } catch (error) { /* sin history */ }
        saveState();
        recompute();
        render();
        toast('Datos de ejemplo restaurados', 'ok', 'refresh');
      }
    });
  }

  function confirmClearData() {
    openConfirm({
      eyebrow: 'Vaciar movimientos',
      title: '¿Vaciar cuotas, regalos y transferencias?',
      message: 'Se borrarán todas las cuotas, regalos y transferencias. Los nombres de personas y bolsas se conservan para que puedas empezar de cero. Esta acción no se puede deshacer.',
      confirmLabel: 'Vaciar movimientos',
      danger: true,
      onConfirm: function () {
        state.quotas = [];
        state.gifts = [];
        state.transfers = [];
        ui.giftSearch = '';
        ui.giftBuyer = 'all';
        commit('Movimientos vaciados. Los nombres se conservan.', 'trash');
      }
    });
  }

  function settlementText() {
    var lines = ['Liquidación de Navidad', ''];
    result.settlement.payments.forEach(function (payment) {
      lines.push(payment.from + ' → ' + payment.to + ': ' + money(payment.cents));
    });
    lines.push('', 'Total a mover: ' + money(result.settlement.totalToSettleCents));
    return lines.join('\n');
  }

  function copySettlement() {
    if (!result.settlement.payments.length) {
      toast('No hay pagos pendientes que copiar.');
      return;
    }
    var text = settlementText();
    function fallbackCopy() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
      area.remove();
      if (copied) toast('Resumen copiado al portapapeles', 'ok', 'copy');
      else toast('No se pudo copiar automáticamente. Inténtalo desde un navegador actualizado.', 'error');
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        toast('Resumen copiado al portapapeles', 'ok', 'copy');
      }).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  /* ======================================================================
     Popover de desglose de cifras
     ====================================================================== */

  function clearBreakdownHideTimer() {
    if (breakdownState.hideTimer) {
      window.clearTimeout(breakdownState.hideTimer);
      breakdownState.hideTimer = null;
    }
  }

  function findBreakdownPerson(name) {
    var key = Engine.nameKey(name);
    return result.people.find(function (p) { return Engine.nameKey(p.name) === key; }) || null;
  }

  function closeBreakdown() {
    clearBreakdownHideTimer();
    if (breakdownState.trigger) {
      breakdownState.trigger.classList.remove('is-open');
      breakdownState.trigger.setAttribute('aria-expanded', 'false');
    }
    breakdownState.trigger = null;
    breakdownState.pinned = false;
    if (breakdownPopover) {
      breakdownPopover.classList.remove('is-open');
      breakdownPopover.hidden = true;
      breakdownPopover.innerHTML = '';
    }
  }

  function positionBreakdown(trigger) {
    if (!breakdownPopover || !trigger) return;
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var vh = document.documentElement.clientHeight || window.innerHeight;
    breakdownPopover.style.maxHeight = '';
    if (vw <= 560) return;
    var rect = trigger.getBoundingClientRect();
    var margin = 10;
    var gap = 8;
    var naturalH = breakdownPopover.offsetHeight;
    var spaceBelow = vh - rect.bottom - gap - margin;
    var spaceAbove = rect.top - gap - margin;
    var placeAbove = spaceBelow < naturalH && spaceAbove > spaceBelow;
    var available = placeAbove ? spaceAbove : spaceBelow;
    if (available < 120) available = vh - 2 * margin;
    var popH = Math.min(naturalH, available);
    breakdownPopover.style.maxHeight = Math.max(120, Math.floor(available)) + 'px';
    var top = placeAbove ? rect.top - gap - popH : rect.bottom + gap;
    top = Math.max(margin, Math.min(vh - margin - popH, top));
    var popW = breakdownPopover.offsetWidth;
    var left = rect.left + (rect.width / 2) - (popW / 2);
    left = Math.max(margin, Math.min(vw - popW - margin, left));
    breakdownPopover.style.left = Math.round(left) + 'px';
    breakdownPopover.style.top = Math.round(top) + 'px';
  }

  function openBreakdown(trigger, pinned) {
    if (!breakdownPopover || !trigger || !result) return;
    var person = findBreakdownPerson(trigger.dataset.person);
    var kind = trigger.dataset.kind;
    if (!person || !BREAKDOWN_KIND_LABELS[kind]) return;
    clearBreakdownHideTimer();
    if (breakdownState.trigger && breakdownState.trigger !== trigger) {
      breakdownState.trigger.classList.remove('is-open');
      breakdownState.trigger.setAttribute('aria-expanded', 'false');
    }
    breakdownState.trigger = trigger;
    breakdownState.pinned = Boolean(pinned);
    breakdownPopover.innerHTML = breakdownContents(person, kind);
    breakdownPopover.hidden = false;
    breakdownPopover.style.left = '-9999px';
    breakdownPopover.style.top = '-9999px';
    breakdownPopover.style.maxHeight = '';
    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    positionBreakdown(trigger);
    breakdownPopover.classList.add('is-open');
  }

  function toggleBreakdown(trigger) {
    if (breakdownState.trigger === trigger && breakdownState.pinned) {
      closeBreakdown();
      return;
    }
    openBreakdown(trigger, true);
  }

  function scheduleBreakdownClose() {
    clearBreakdownHideTimer();
    breakdownState.hideTimer = window.setTimeout(function () {
      breakdownState.hideTimer = null;
      if (!breakdownState.pinned) closeBreakdown();
    }, 200);
  }

  function breakdownTriggerFrom(target) {
    return target && target.closest ? target.closest('.breakdown-trigger') : null;
  }

  function breakdownPopoverFrom(target) {
    return target && target.closest ? target.closest('#breakdown-popover') : null;
  }

  function handleBreakdownPointerOver(event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    if (breakdownPopoverFrom(event.target)) {
      clearBreakdownHideTimer();
      return;
    }
    var trigger = breakdownTriggerFrom(event.target);
    if (!trigger) return;
    clearBreakdownHideTimer();
    if (breakdownState.trigger !== trigger) openBreakdown(trigger, false);
  }

  function handleBreakdownPointerOut(event) {
    if (!breakdownState.trigger) return;
    if (event.pointerType && event.pointerType !== 'mouse') return;
    var related = event.relatedTarget;
    if (related && (breakdownPopoverFrom(related) || breakdownTriggerFrom(related))) return;
    scheduleBreakdownClose();
  }

  function handleBreakdownFocusIn(event) {
    var trigger = breakdownTriggerFrom(event.target);
    if (!trigger) return;
    if (breakdownState.trigger !== trigger) openBreakdown(trigger, false);
  }

  function handleBreakdownFocusOut(event) {
    if (!breakdownState.trigger) return;
    var related = event.relatedTarget;
    if (related && (breakdownPopoverFrom(related) || breakdownTriggerFrom(related))) return;
    scheduleBreakdownClose();
  }

  function handleBreakdownDocumentClick(event) {
    if (!breakdownState.trigger) return;
    if (breakdownPopoverFrom(event.target) || breakdownTriggerFrom(event.target)) return;
    closeBreakdown();
  }

  function handleBreakdownKeyDown(event) {
    if (event.key !== 'Escape' || !breakdownState.trigger) return;
    var trigger = breakdownState.trigger;
    closeBreakdown();
    if (trigger && document.body.contains(trigger)) {
      try { trigger.focus({ preventScroll: true }); } catch (error) { /* sin foco */ }
    }
  }

  function handleBreakdownViewportChange() {
    if (!breakdownState.trigger || !breakdownPopover || breakdownPopover.hidden) return;
    var vw = document.documentElement.clientWidth || window.innerWidth;
    if (vw <= 560) return;
    positionBreakdown(breakdownState.trigger);
  }

  /* ======================================================================
     Eventos
     ====================================================================== */

  function handleClick(event) {
    var target = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!target) return;
    var action = target.dataset.action;
    if (action === 'breakdown') {
      event.preventDefault();
      toggleBreakdown(target);
      return;
    }
    if (action === 'close-breakdown') {
      closeBreakdown();
      return;
    }
    if (action === 'nav') {
      event.preventDefault();
      setView(target.dataset.view);
      return;
    }
    if (action === 'close-modal') {
      closeModal();
      return;
    }
    if (action === 'open-add') {
      openEditModal(target.dataset.kind);
      return;
    }
    if (action === 'edit') {
      openEditModal(target.dataset.kind, target.dataset.id);
      return;
    }
    if (action === 'delete') {
      confirmDeleteRecord(target.dataset.kind, target.dataset.id);
      return;
    }
    if (action === 'toggle-paid') {
      var transfer = state.transfers.find(function (t) { return t.id === target.dataset.id; });
      if (!transfer) return;
      transfer.paid = !transfer.paid;
      commit(transfer.paid ? 'Transferencia marcada como pagada' : 'Transferencia marcada como pendiente', transfer.paid ? 'check' : 'arrows');
      return;
    }
    if (action === 'sort') {
      var table = target.dataset.table;
      var key = target.dataset.key;
      var config = sortConfig(table);
      if (config.key === key) config.dir = config.dir === 'asc' ? 'desc' : 'asc';
      else {
        config.key = key;
        config.dir = 'asc';
      }
      render();
      focusSortButton(table, key);
      return;
    }
    if (action === 'clear-gift-filters') {
      ui.giftSearch = '';
      ui.giftBuyer = 'all';
      render();
      var search = document.getElementById('gift-search');
      if (search) search.focus();
      return;
    }
    if (action === 'copy-settlement') { copySettlement(); return; }
    if (action === 'export-data') { exportData(); return; }
    if (action === 'import-data') { importInput.click(); return; }
    if (action === 'reset-demo') { confirmResetDemo(); return; }
    if (action === 'clear-data') { confirmClearData(); return; }
    if (action === 'edit-entity') { openRenameEntityModal(target.dataset.name); return; }
    if (action === 'delete-entity') { confirmDeleteEntity(target.dataset.name); return; }
  }

  function handleSubmit(event) {
    var form = event.target;
    if (!form || !form.id) return;
    if (form.id === 'add-entity-form') {
      event.preventDefault();
      submitAddEntity(form);
      return;
    }
    if (form.id === 'modal-form') {
      event.preventDefault();
      if (typeof modalSubmit === 'function') modalSubmit(form);
    }
  }

  function handleChange(event) {
    var target = event.target;
    if (!target) return;
    if (target.matches && target.matches('input[data-priority]')) {
      setEntityPriority(target.dataset.priority, target.checked);
      return;
    }
    if (target.id === 'gift-returned') {
      updateGiftReturnedState();
      return;
    }
    if (target.id === 'gift-buyer-filter') {
      ui.giftBuyer = target.value;
      render();
      var select = document.getElementById('gift-buyer-filter');
      if (select) select.focus();
      return;
    }
    if (target.id === 'import-file') {
      var file = target.files && target.files[0] ? target.files[0] : null;
      target.value = '';
      handleImportFile(file);
    }
  }

  var searchComposing = false;

  function rerenderGiftSearch() {
    render();
    var input = document.getElementById('gift-search');
    if (input) {
      input.focus({ preventScroll: true });
      var length = input.value.length;
      try { input.setSelectionRange(length, length); } catch (error) { /* type search */ }
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (!target || target.id !== 'gift-search') return;
    ui.giftSearch = target.value;
    if (searchComposing || event.isComposing) return;
    rerenderGiftSearch();
  }

  function handleCompositionStart(event) {
    if (event.target && event.target.id === 'gift-search') searchComposing = true;
  }

  function handleCompositionEnd(event) {
    if (!event.target || event.target.id !== 'gift-search') return;
    searchComposing = false;
    ui.giftSearch = event.target.value;
    rerenderGiftSearch();
  }

  function init() {
    if (modal) {
      modal.addEventListener('submit', function (event) {
        if (event.target && event.target.id === 'modal-form') {
          event.preventDefault();
          if (typeof modalSubmit === 'function') modalSubmit(event.target);
        }
      });
      modal.addEventListener('click', function (event) {
        if (event.target === modal) closeModal();
      });
      modal.addEventListener('close', function () {
        modal.innerHTML = '';
        modalSubmit = null;
      });
    }

    document.addEventListener('click', handleClick);
    document.addEventListener('click', handleBreakdownDocumentClick);
    document.addEventListener('pointerover', handleBreakdownPointerOver);
    document.addEventListener('pointerout', handleBreakdownPointerOut);
    document.addEventListener('focusin', handleBreakdownFocusIn);
    document.addEventListener('focusout', handleBreakdownFocusOut);
    document.addEventListener('keydown', handleBreakdownKeyDown);
    window.addEventListener('resize', handleBreakdownViewportChange);
    window.addEventListener('scroll', handleBreakdownViewportChange, true);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('change', handleChange);
    document.addEventListener('input', handleInput);
    document.addEventListener('compositionstart', handleCompositionStart);
    document.addEventListener('compositionend', handleCompositionEnd);

    var initialView = window.location.hash ? window.location.hash.replace('#', '') : 'resumen';
    if (VIEWS.indexOf(initialView) === -1) initialView = 'resumen';
    ui.view = initialView;

    recompute();
    saveState(true);
    render();
  }

  function showLoadError(error) {
    if (window.console && console.error) console.error('No se pudieron cargar los datos de ejemplo:', error);
    if (!app) return;
    app.innerHTML = emptyState(
      'info',
      'No se pudieron cargar los datos de ejemplo',
      'La aplicación necesita leer <code>seed.json</code>. Si has abierto <code>index.html</code> directamente desde el disco, inicia un servidor local (por ejemplo, <code>npm start</code>) o usa la versión publicada.',
      ''
    );
  }

  function boot() {
    loadSeed().then(function (seed) {
      SEED = seed;
      state = loadState();
      result = Engine.compute(state);
      init();
    }).catch(showLoadError);
  }

  boot();
})();
