// Life OS widgets + closed-app reminders, loaded by sw.js with importScripts().
//  • Windows 11 widgets board (Edge/PWA): shows "your day" as an Adaptive Card from the snapshot the app stores.
//  • Periodic Background Sync (where the browser allows it): rings the reminders the app planned for the next days.
// Everything reads the user's own IndexedDB on this device. Nothing is fetched from, or sent to, any server.
(function (root) {
  'use strict';
  var DB = 'lifeos', SNAP_KEY = 'widgetSnapshot', PLAN_KEY = 'reminderPlan', SHOWN_KEY = 'reminderShown';
  var STALE_MIN = 12 * 60, LOOKBACK_MS = 6 * 3600 * 1000;

  // ---------------------------------------------------------------- storage
  function openDb() {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') return resolve(null);
      var req;
      try { req = indexedDB.open(DB); } catch (e) { return resolve(null); }
      // never create the database from here: if the app has not run yet there is nothing to show
      req.onupgradeneeded = function () { try { req.transaction.abort(); } catch (e) { /* ignore */ } };
      req.onsuccess = function () { var db = req.result; db.onversionchange = function () { db.close(); }; resolve(db); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }
  function getMeta(key) {
    return openDb().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var r = db.transaction('meta', 'readonly').objectStore('meta').get(key);
          r.onsuccess = function () { db.close(); resolve(r.result ? r.result.value : null); };
          r.onerror = function () { db.close(); resolve(null); };
        } catch (e) { db.close(); resolve(null); }
      });
    });
  }
  function putMeta(key, value) {
    return openDb().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('meta', 'readwrite');
          tx.objectStore('meta').put({ key: key, value: value });
          tx.oncomplete = function () { db.close(); resolve(true); };
          tx.onerror = tx.onabort = function () { db.close(); resolve(false); };
        } catch (e) { db.close(); resolve(false); }
      });
    });
  }

  // ---------------------------------------------------------------- the card
  function isStale(snap, now) {
    var t = snap ? new Date(snap.updatedAt).getTime() : NaN;
    return isNaN(t) || (now - t) / 60000 > STALE_MIN;
  }
  function summary(c) {
    var parts = [c.open ? c.open + ' to do' : 'All clear'];
    if (c.done) parts.push(c.done + ' done');
    if (c.overdue) parts.push(c.overdue + ' overdue');
    return parts.join(' · ');
  }
  /** The data the card template binds to. Plain strings only, so the template needs no logic. */
  function cardData(snap, now) {
    if (!snap) {
      return { empty: true, eyebrow: '', headline: 'Open Life OS once to set this up', sub: 'Your day shows here after that.', summary: '', tasks: [], hasTasks: false, events: [], hasEvents: false, extras: '', stale: false, staleNote: '' };
    }
    var stale = isStale(snap, now == null ? Date.now() : now);
    var extras = [];
    if (snap.habits) extras.push('Habits ' + snap.habits.done + '/' + snap.habits.total);
    if (snap.focus && snap.focus.minutes) extras.push('Focus ' + snap.focus.minutes + 'm');
    if (snap.safe) extras.push(snap.safe);
    return {
      empty: false,
      eyebrow: snap.next.eyebrow,
      headline: snap.next.title,
      sub: snap.next.sub,
      summary: summary(snap.counts),
      tasks: snap.tasks.map(function (t) { return { text: (t.late ? '⚠ ' : '• ') + (t.when ? t.when + '  ' : '') + t.title }; }),
      hasTasks: snap.tasks.length > 0,
      events: snap.events.map(function (e) { return { text: e.at + '  ' + e.title }; }),
      hasEvents: snap.events.length > 0,
      extras: extras.join('  ·  '),
      stale: stale,
      staleNote: stale ? 'Open Life OS to refresh' : ''
    };
  }

  // ---------------------------------------------------------------- widgets board
  function api() { return root.widgets || null; }
  var templateCache = null;
  function loadTemplate() {
    if (templateCache) return Promise.resolve(templateCache);
    var url = new URL('widgets/today.template.json', root.registration ? root.registration.scope : root.location.href).href;
    return caches.match(url).then(function (hit) { return hit || fetch(url); }).then(function (r) { return r.text(); }).then(function (t) { templateCache = t; return t; });
  }
  function pushTo(widget, snap) {
    var w = api();
    if (!w || !widget) return Promise.resolve(false);
    return loadTemplate().then(function (template) {
      var payload = { template: template, data: JSON.stringify(cardData(snap, Date.now())) };
      return widget.instanceId && w.updateByInstanceId ? w.updateByInstanceId(widget.instanceId, payload) : w.updateByTag(widget.definition.tag, payload);
    }).then(function () { return true; }).catch(function () { return false; });
  }
  function refreshAll() {
    var w = api();
    if (!w || !w.getByTag) return Promise.resolve(0);
    return Promise.all([getMeta(SNAP_KEY), w.getByTag('lifeos-today').catch(function () { return null; })]).then(function (r) {
      var snap = r[0], found = r[1];
      var list = !found ? [] : (Array.isArray(found) ? found : [found]);
      return Promise.all(list.map(function (x) { return pushTo(x, snap); })).then(function () { return list.length; });
    });
  }

  // ---------------------------------------------------------------- closed-app reminders
  function dueReminders(plan, shown, now) {
    if (!plan || !Array.isArray(plan.items)) return [];
    var seen = shown || {};
    return plan.items.filter(function (p) { return p && p.at <= now && p.at >= now - LOOKBACK_MS && !seen[p.key]; }).slice(0, 5);
  }
  function ringDue(now) {
    return Promise.all([getMeta(PLAN_KEY), getMeta(SHOWN_KEY)]).then(function (r) {
      var due = dueReminders(r[0], r[1], now == null ? Date.now() : now);
      if (!due.length || !root.registration) return 0;
      var shown = {}, cutoff = Date.now() - 3 * 86400000, old = r[1] || {};
      Object.keys(old).forEach(function (k) { if (old[k] > cutoff) shown[k] = old[k]; });
      return Promise.all(due.map(function (p) {
        shown[p.key] = Date.now();
        return root.registration.showNotification(p.title, { body: p.body, tag: p.key, icon: 'icon-192.png', badge: 'icon-192.png', data: { route: p.route || '' } });
      })).then(function () { return putMeta(SHOWN_KEY, shown); }).then(function () { return due.length; });
    });
  }

  // ---------------------------------------------------------------- opening the app from a widget
  function openRoute(route) {
    var base = root.registration.scope;
    return root.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (wins) {
      for (var i = 0; i < wins.length; i++) {
        var c = wins[i];
        if ('focus' in c) return c.focus().then(function () { return 'navigate' in c ? c.navigate(base + route) : null; });
      }
      return root.clients.openWindow ? root.clients.openWindow(base + route) : null;
    });
  }
  var ACTIONS = { open: '#/dashboard', add: '#/do/add-task', plan: '#/do/plan', focus: '#/do/focus' };
  function routeFor(verb) { return Object.prototype.hasOwnProperty.call(ACTIONS, verb) ? ACTIONS[verb] : ACTIONS.open; }

  root.LifeOSWidgets = { cardData: cardData, isStale: isStale, summary: summary, dueReminders: dueReminders, routeFor: routeFor, ringDue: ringDue, refreshAll: refreshAll, getMeta: getMeta };

  // ---------------------------------------------------------------- events
  if (typeof root.addEventListener === 'function') {
    root.addEventListener('widgetinstall', function (e) { e.waitUntil(getMeta(SNAP_KEY).then(function (snap) { return pushTo(e.widget, snap); })); });
    root.addEventListener('widgetresume', function (e) { e.waitUntil(getMeta(SNAP_KEY).then(function (snap) { return pushTo(e.widget, snap); })); });
    root.addEventListener('widgetclick', function (e) {
      var verb = e.action || (e.data && e.data.verb) || 'open';
      e.waitUntil(openRoute(routeFor(verb)));
    });
    root.addEventListener('widgetuninstall', function () { /* nothing is kept per widget */ });
    root.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'widgets:refresh') e.waitUntil(refreshAll());
    });
    root.addEventListener('periodicsync', function (e) {
      if (e.tag === 'lifeos-reminders') e.waitUntil(ringDue().then(function () { return refreshAll(); }));
      else if (e.tag === 'lifeos-widgets') e.waitUntil(refreshAll());
    });
  }
})(typeof self !== 'undefined' ? self : this);
