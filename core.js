/* Santa.Invite — shared engine (draw, sealed links, fixes, art).
   No network, no tracking. Works in browsers and in Node (for tests). */
(function (root) {
  "use strict";

  var VERSION = 1;
  var MAX_NAME = 24;
  var MAX_PEOPLE = 60;
  var MIN_PEOPLE = 3;

  /* ---------- random ---------- */
  function rngBytes(n) {
    var a = new Uint8Array(n);
    var c = (typeof crypto !== "undefined" && crypto.getRandomValues) ? crypto :
            (typeof require === "function" ? require("crypto").webcrypto : null);
    c.getRandomValues(a);
    return a;
  }
  // unbiased integer in [0, n)
  function randInt(n) {
    if (n <= 0) throw new Error("randInt n");
    var lim = Math.floor(4294967296 / n) * n, x;
    do {
      var b = rngBytes(4);
      x = ((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3];
    } while (x >= lim);
    return x % n;
  }

  /* ---------- names ---------- */
  function cleanName(s) {
    s = String(s == null ? "" : s);
    try { s = s.normalize("NFKC"); } catch (e) {}
    s = s.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }
  function nameKey(s) {
    return cleanName(s).toLowerCase().replace(/[.\s'’-]/g, "");
  }
  function graphemes(s) {
    try {
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)).length;
      }
    } catch (e) {}
    return Array.from(s).length;
  }
  // returns null if ok, else an error code
  function checkName(raw, existingNames) {
    var s = cleanName(raw);
    if (!s) return "empty";
    if (!/[\p{L}\p{N}]/u.test(s)) return "noletters";
    if (graphemes(s) > MAX_NAME) return "long";
    var k = nameKey(s);
    for (var i = 0; i < (existingNames || []).length; i++) {
      if (nameKey(existingNames[i]) === k) return "dupe";
    }
    return null;
  }
  function splitList(text) {
    return String(text || "").split(/[\n,;\t]+/).map(cleanName).filter(Boolean);
  }

  /* ---------- draw: one circle, nobody gets themselves, no A<->B pairs (n>=3) ---------- */
  function sattolo(n) {
    var p = [];
    for (var i = 0; i < n; i++) p.push(i);
    for (var k = n - 1; k > 0; k--) {
      var j = randInt(k); // 0..k-1  (never k itself) -> single cycle
      var t = p[k]; p[k] = p[j]; p[j] = t;
    }
    return p;
  }
  function isSingleCycle(p) {
    var n = p.length; if (n < 2) return false;
    var seen = 0, x = 0, visited = new Array(n);
    do { if (visited[x]) return false; visited[x] = true; x = p[x]; seen++; } while (x !== 0 && seen <= n);
    return seen === n && x === 0;
  }
  // targets: map id -> id
  function drawTargets(ids) {
    var p = sattolo(ids.length), t = {};
    for (var i = 0; i < ids.length; i++) t[ids[i]] = ids[p[i]];
    return t;
  }
  function checkTargets(ids, t) {
    // every id gives exactly once, receives exactly once, never self, single circle
    var n = ids.length, recv = {}, i;
    if (n < 2) return false;
    for (i = 0; i < n; i++) {
      var to = t[ids[i]];
      if (!to || to === ids[i] || ids.indexOf(to) < 0 || recv[to]) return false;
      recv[to] = true;
    }
    var x = ids[0], steps = 0;
    do { x = t[x]; steps++; } while (x !== ids[0] && steps <= n);
    return steps === n;
  }

  /* ---------- bytes / text ---------- */
  function utf8(s) { return new TextEncoder().encode(s); }
  function unutf8(b) { return new TextDecoder("utf-8", { fatal: true }).decode(b); }
  function b64u(bytes) {
    var s = "", i;
    for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    var b = (typeof btoa === "function") ? btoa(s) : Buffer.from(s, "binary").toString("base64");
    return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64u(str) {
    var s = str.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = (typeof atob === "function") ? atob(s) : Buffer.from(s, "base64").toString("binary");
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function fnv32(bytes) {
    var h = 0x811c9dc5;
    for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }
  // light scramble so a name is never plain text in a link (not real encryption)
  function keystream(seedStr, n) {
    var x = fnv32(utf8(seedStr)) || 0x9e3779b9, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
      out[i] = x & 255;
    }
    return out;
  }
  function xorWith(bytes, seed) {
    var k = keystream(seed, bytes.length), o = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) o[i] = bytes[i] ^ k[i];
    return o;
  }

  function newDrawId() { return b64u(rngBytes(6)); } // 8 chars
  function newId() { return b64u(rngBytes(4)); }      // 6 chars

  /* ---------- sealed link payload ----------
     [ver][rev][drawId 6 bytes][field count]... fields: len(1) + bytes
     fields: label, budget, when, giver, recipient(scrambled)   + 4-byte check */
  function seal(o) {
    var did = unb64u(o.drawId);
    if (did.length !== 6) throw new Error("drawId");
    var fields = [o.label || "", o.budget || "", o.when || "", o.giver];
    var parts = [VERSION, (o.rev || 1) & 255].concat(Array.from(did));
    var enc = fields.map(function (f) { return utf8(String(f)); });
    enc.push(xorWith(utf8(String(o.to)), o.drawId + "|" + o.giver));
    parts.push(enc.length);
    enc.forEach(function (b) {
      if (b.length > 250) throw new Error("field too long");
      parts.push(b.length); for (var i = 0; i < b.length; i++) parts.push(b[i]);
    });
    var body = new Uint8Array(parts);
    var h = fnv32(body);
    var full = new Uint8Array(body.length + 4);
    full.set(body); full[body.length] = h >>> 24; full[body.length + 1] = (h >>> 16) & 255;
    full[body.length + 2] = (h >>> 8) & 255; full[body.length + 3] = h & 255;
    return b64u(full);
  }

  function open(str) {
    if (str == null) return { ok: false, reason: "empty" };
    str = String(str).trim();
    // WhatsApp and friends sometimes glue punctuation onto the end of a link
    var m = str.match(/^[A-Za-z0-9_-]+/);
    if (!m || !m[0]) return { ok: false, reason: "empty" };
    str = m[0];
    var bytes;
    try { bytes = unb64u(str); } catch (e) { return { ok: false, reason: "torn" }; }
    if (bytes.length < 16) return { ok: false, reason: "torn" };
    var body = bytes.subarray(0, bytes.length - 4);
    var h = fnv32(body);
    var hb = bytes.subarray(bytes.length - 4);
    var got = ((hb[0] << 24) >>> 0) + (hb[1] << 16) + (hb[2] << 8) + hb[3];
    if (got !== h) return { ok: false, reason: "torn" };
    if (body[0] !== VERSION) return { ok: false, reason: body[0] > VERSION ? "future" : "torn" };
    try {
      var rev = body[1], drawId = b64u(body.subarray(2, 8)), count = body[8], pos = 9, f = [];
      if (count !== 5) return { ok: false, reason: "torn" };
      for (var i = 0; i < count; i++) {
        var len = body[pos]; pos++;
        if (pos + len > body.length) return { ok: false, reason: "torn" };
        f.push(body.subarray(pos, pos + len)); pos += len;
      }
      if (pos !== body.length) return { ok: false, reason: "torn" };
      var giver = unutf8(f[3]);
      var to = unutf8(xorWith(f[4], drawId + "|" + giver));
      if (!cleanName(giver) || !cleanName(to)) return { ok: false, reason: "torn" };
      return { ok: true, data: { rev: rev || 1, drawId: drawId, label: unutf8(f[0]), budget: unutf8(f[1]), when: unutf8(f[2]), giver: giver, to: to } };
    } catch (e) {
      return { ok: false, reason: "torn" };
    }
  }

  /* ---------- organiser game state ---------- */
  function newGame(opts) {
    return { v: 1, label: opts.label || "", budget: opts.budget || "", when: opts.when || "",
             drawId: null, people: [], targets: null, drawnAt: null, log: [] };
  }
  function doDraw(game) {
    var ids = game.people.map(function (p) { return p.id; });
    if (ids.length < MIN_PEOPLE) throw new Error("need3");
    var t, tries = 0;
    do { t = drawTargets(ids); tries++; } while (!checkTargets(ids, t) && tries < 20);
    if (!checkTargets(ids, t)) throw new Error("drawfail");
    game.targets = t;
    game.drawId = newDrawId();
    game.drawnAt = Date.now();
    game.people.forEach(function (p) { p.rev = 1; p.sent = false; p.updated = false; });
    game.log.push({ at: Date.now(), what: "draw", n: ids.length });
    return game;
  }
  function personById(game, id) {
    for (var i = 0; i < game.people.length; i++) if (game.people[i].id === id) return game.people[i];
    return null;
  }
  // someone drops out after the draw: their Santa now gets their recipient
  function dropOut(game, id) {
    var t = game.targets, ids = game.people.map(function (p) { return p.id; });
    if (!t || ids.indexOf(id) < 0) throw new Error("notfound");
    if (ids.length <= MIN_PEOPLE) throw new Error("toofew");
    var santa = null;
    for (var k in t) if (t[k] === id) santa = k;
    var next = t[id];
    t[santa] = next; delete t[id];
    game.people = game.people.filter(function (p) { return p.id !== id; });
    var sp = personById(game, santa);
    sp.rev = (sp.rev || 1) + 1; sp.sent = false; sp.updated = true;
    game.log.push({ at: Date.now(), what: "dropout" });
    return sp; // the one person who needs a new link
  }
  // late joiner: slot them into the circle after a random person
  function lateJoin(game, name) {
    var err = checkName(name, game.people.map(function (p) { return p.name; }));
    if (err) throw new Error(err);
    if (game.people.length >= MAX_PEOPLE) throw new Error("toomany");
    var ids = game.people.map(function (p) { return p.id; });
    var santa = ids[randInt(ids.length)], next = game.targets[santa];
    var np = { id: uniqueId(game), name: cleanName(name), rev: 1, sent: false, updated: false };
    game.people.push(np);
    game.targets[santa] = np.id; game.targets[np.id] = next;
    var sp = personById(game, santa);
    sp.rev = (sp.rev || 1) + 1; sp.sent = false; sp.updated = true;
    game.log.push({ at: Date.now(), what: "latejoin" });
    return [sp, np];
  }
  function uniqueId(game) {
    var id; do { id = newId(); } while (personById(game, id)); return id;
  }
  function addPerson(game, name) {
    var err = checkName(name, game.people.map(function (p) { return p.name; }));
    if (err) return err;
    if (game.people.length >= MAX_PEOPLE) return "toomany";
    game.people.push({ id: uniqueId(game), name: cleanName(name), rev: 1, sent: false, updated: false });
    return null;
  }
  function linkFor(game, id, base) {
    var p = personById(game, id), to = personById(game, game.targets[id]);
    var payload = seal({ drawId: game.drawId, rev: p.rev, label: game.label, budget: game.budget, when: game.when, giver: p.name, to: to.name });
    return base + "#c=" + payload;
  }

  /* storage wrapper: keeps targets out of plain sight */
  function packGame(game) {
    var json = JSON.stringify(game);
    return "si1." + b64u(xorWith(utf8(json), "santa-invite-local"));
  }
  function unpackGame(str) {
    if (typeof str !== "string" || str.indexOf("si1.") !== 0) return null;
    try {
      var g = JSON.parse(unutf8(xorWith(unb64u(str.slice(4)), "santa-invite-local")));
      return validGame(g) ? g : null;
    } catch (e) { return null; }
  }
  function validGame(g) {
    if (!g || g.v !== 1 || !Array.isArray(g.people) || g.people.length > MAX_PEOPLE) return false;
    var keys = {};
    for (var i = 0; i < g.people.length; i++) {
      var p = g.people[i];
      if (!p || typeof p.id !== "string" || typeof p.name !== "string" || checkName(p.name, []) ) return false;
      if (keys[nameKey(p.name)]) return false; keys[nameKey(p.name)] = 1;
    }
    if (g.targets) {
      if (typeof g.drawId !== "string" || unb64u(g.drawId).length !== 6) return false;
      if (!checkTargets(g.people.map(function (p) { return p.id; }), g.targets)) return false;
    }
    ["label", "budget", "when"].forEach(function (k) { if (typeof g[k] !== "string") g[k] = ""; });
    if (!Array.isArray(g.log)) g.log = [];
    return true;
  }

  /* ---------- art: the garland (shared with the PDF look) ---------- */
  function garlandSVG(opts) {
    opts = opts || {};
    var id = opts.id || "g";
    return '' +
'<svg class="garland" viewBox="0 0 540 230" preserveAspectRatio="xMidYMin meet" aria-hidden="true" focusable="false">' +
'<defs><clipPath id="' + id + 'b2"><circle r="20"/></clipPath><clipPath id="' + id + 'b4"><circle r="18"/></clipPath></defs>' +
'<g class="specks" fill="#F1E8D6"><circle cx="44" cy="150" r="1.3" opacity=".32"/><circle cx="122" cy="196" r="1" opacity=".28"/><circle cx="222" cy="150" r="1.1" opacity=".26"/><circle cx="318" cy="200" r="1.4" opacity=".28"/><circle cx="420" cy="172" r="1" opacity=".3"/><circle cx="496" cy="120" r="1.2" opacity=".3"/><circle cx="478" cy="206" r=".9" opacity=".24"/><circle cx="196" cy="112" r=".9" opacity=".28"/><circle cx="70" cy="96" r=".9" opacity=".24"/><circle cx="350" cy="128" r=".8" opacity=".26"/></g>' +
'<g fill="#C9A35E" class="stars"><path d="M222 44 l2.2 6.3 6.3 2.2 -6.3 2.2 -2.2 6.3 -2.2 -6.3 -6.3 -2.2 6.3 -2.2z"/><path d="M412 50 l1.6 4.6 4.6 1.6 -4.6 1.6 -1.6 4.6 -1.6 -4.6 -4.6 -1.6 4.6 -1.6z" opacity=".75"/><path d="M128 132 l1.4 4 4 1.4 -4 1.4 -1.4 4 -1.4 -4 -4 -1.4 4 -1.4z" opacity=".6"/></g>' +
'<path d="M18 19 Q270 151 522 19" fill="none" stroke="#C9A35E" stroke-width="1.6"/>' +
'<path d="M18 22 Q270 154 522 22" fill="none" stroke="#9C7C40" stroke-width=".8" stroke-dasharray="2 3" opacity=".6"/>' +
'<circle cx="19" cy="19" r="3" fill="#C9A35E"/><circle cx="521" cy="19" r="3" fill="#C9A35E"/>' +
'<g class="bauble" data-b="0" data-ax="87" data-ay="50"><line x1="87" y1="50" x2="87" y2="92" stroke="#C9A35E" stroke-width="1"/><rect x="81" y="91" width="12" height="8" rx="1.5" fill="#C9A35E"/><circle cx="87" cy="118" r="20" fill="#B5392F"/><path d="M75 110 a14 14 0 0 1 10 -9" stroke="#F1E8D6" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".5"/><circle cx="87" cy="112" r="30" fill="transparent"/></g>' +
'<g class="bauble" data-b="1" data-ax="173" data-ay="74.5"><line x1="173" y1="74" x2="173" y2="136" stroke="#C9A35E" stroke-width="1"/><rect x="167" y="135" width="12" height="8" rx="1.5" fill="#C9A35E"/><g transform="translate(173 162)"><circle r="20" fill="#F1E8D6"/><g clip-path="url(#' + id + 'b2)" fill="#B5392F"><rect x="-30" y="-12" width="60" height="5" transform="rotate(-18)"/><rect x="-30" y="-1" width="60" height="5" transform="rotate(-18)"/><rect x="-30" y="10" width="60" height="5" transform="rotate(-18)"/></g></g><circle cx="173" cy="156" r="30" fill="transparent"/></g>' +
'<g class="bauble" data-b="2" data-ax="270" data-ay="86"><line x1="270" y1="86" x2="270" y2="106" stroke="#C9A35E" stroke-width="1"/><rect x="263" y="105" width="14" height="9" rx="1.5" fill="#9C7C40"/><circle cx="270" cy="138" r="25" fill="#C9A35E"/><rect x="245" y="134" width="50" height="7" fill="#163329" opacity=".85"/><circle cx="258" cy="137.5" r="1.6" fill="#C9A35E"/><circle cx="270" cy="137.5" r="1.6" fill="#C9A35E"/><circle cx="282" cy="137.5" r="1.6" fill="#C9A35E"/><path d="M254 125 a17 17 0 0 1 12 -10" stroke="#F1E8D6" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".45"/><circle cx="270" cy="134" r="34" fill="transparent"/></g>' +
'<g class="bow"><path d="M270 84 c-10 -10 -22 -6 -16 2 c4 5 12 2 16 -2 z" fill="#B5392F"/><path d="M270 84 c10 -10 22 -6 16 2 c-4 5 -12 2 -16 -2 z" fill="#8E2A23"/><circle cx="270" cy="84" r="3" fill="#8E2A23"/></g>' +
'<g class="bauble" data-b="3" data-ax="367" data-ay="74.5"><line x1="367" y1="74" x2="367" y2="146" stroke="#C9A35E" stroke-width="1"/><rect x="361" y="145" width="12" height="8" rx="1.5" fill="#C9A35E"/><g transform="translate(367 171)"><circle r="18" fill="#2F5A4B"/><circle r="18" fill="none" stroke="#C9A35E" stroke-width=".8" opacity=".5"/><g fill="#F1E8D6" clip-path="url(#' + id + 'b4)" opacity=".9"><circle cx="-8" cy="-8" r="2"/><circle cx="6" cy="-10" r="2"/><circle cx="-12" cy="5" r="2"/><circle cx="2" cy="2" r="2"/><circle cx="13" cy="4" r="2"/><circle cx="-4" cy="13" r="2"/><circle cx="9" cy="15" r="2"/></g></g><circle cx="367" cy="165" r="30" fill="transparent"/></g>' +
'<g class="bauble" data-b="4" data-ax="453" data-ay="50"><line x1="453" y1="50" x2="453" y2="88" stroke="#C9A35E" stroke-width="1"/><rect x="447" y="87" width="12" height="8" rx="1.5" fill="#C9A35E"/><path d="M453 95 C 471 105, 473 125, 453 143 C 433 125, 435 105, 453 95 Z" fill="#B5392F"/><path d="M443 109 q3 -6 9 -9" stroke="#F1E8D6" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".5"/><circle cx="453" cy="115" r="30" fill="transparent"/></g>' +
'</svg>';
  }

  /* swinging baubles: tap to swing, gentle idle sway */
  function animateGarland(svg, opts) {
    opts = opts || {};
    var reduce = opts.reduce;
    var bs = Array.prototype.slice.call(svg.querySelectorAll(".bauble")).map(function (g, i) {
      return { g: g, ax: +g.getAttribute("data-ax"), ay: +g.getAttribute("data-ay"), a: 0, v: 0, ph: i * 1.7 };
    });
    var last = 0, running = true;
    function frame(ts) {
      if (!running) return;
      var dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts;
      var t = ts / 1000;
      bs.forEach(function (b) {
        var idle = reduce ? 0 : Math.sin(t * 0.9 + b.ph) * 1.4;
        var acc = -38 * (b.a - idle) - 2.2 * b.v;
        b.v += acc * dt; b.a += b.v * dt;
        b.g.setAttribute("transform", "rotate(" + b.a.toFixed(2) + " " + b.ax + " " + b.ay + ")");
      });
      requestAnimationFrame(frame);
    }
    bs.forEach(function (b, i) {
      b.g.style.cursor = "pointer";
      b.g.addEventListener("pointerdown", function (e) {
        e.stopPropagation();
        b.v += (e.offsetX && e.offsetX < b.ax ? 1 : -1) * (reduce ? 40 : 120);
        if (opts.onTap) opts.onTap(i);
      });
    });
    requestAnimationFrame(frame);
    return { stop: function () { running = false; }, kick: function (i, s) { if (bs[i]) bs[i].v += s; } };
  }

  /* ---------- sound: tiny synthesised effects, no files ---------- */
  function makeSound() {
    var ctx = null, on = true;
    function ac() {
      if (!on) return null;
      try {
        if (!ctx) { var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; ctx = new C(); }
        if (ctx.state === "suspended") ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function chime(freq, when, vol) {
      var c = ac(); if (!c) return;
      var t = c.currentTime + (when || 0);
      [1, 2.76].forEach(function (m, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = i ? "sine" : "triangle"; o.frequency.value = freq * m;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime((vol || 0.07) / (i ? 4 : 1), t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (i ? 0.5 : 1.3));
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1.4);
      });
    }
    function rustle(len, vol) {
      var c = ac(); if (!c) return;
      len = len || 0.22;
      var n = Math.floor(c.sampleRate * len), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) { var env = Math.sin(Math.PI * i / n); d[i] = (Math.random() * 2 - 1) * env * (0.6 + 0.4 * Math.random()); }
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 0.7;
      g.gain.value = vol || 0.16;
      s.buffer = buf; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
    }
    function thup() {
      var c = ac(); if (!c) return;
      var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.14);
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.2);
    }
    var notes = [1046.5, 1318.5, 1568, 1760, 2093];
    return {
      set: function (v) { on = !!v; },
      get on() { return on; },
      unlock: function () { ac(); },
      bauble: function (i) { chime(notes[i % notes.length], 0, 0.06); },
      rustle: rustle,
      thup: thup,
      reveal: function () { [0, 2, 4].forEach(function (k, i) { chime(notes[k], i * 0.09, 0.05); }); },
      shuffle: function () { for (var i = 0; i < 4; i++) setTimeout(function () { rustle(0.12, 0.1); }, i * 110); }
    };
  }
  function buzz(pattern) {
    try { if (root.navigator && navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  var api = {
    VERSION: VERSION, MAX_NAME: MAX_NAME, MAX_PEOPLE: MAX_PEOPLE, MIN_PEOPLE: MIN_PEOPLE,
    randInt: randInt, cleanName: cleanName, nameKey: nameKey, checkName: checkName, splitList: splitList,
    sattolo: sattolo, isSingleCycle: isSingleCycle, drawTargets: drawTargets, checkTargets: checkTargets,
    seal: seal, open: open, newDrawId: newDrawId,
    newGame: newGame, addPerson: addPerson, doDraw: doDraw, dropOut: dropOut, lateJoin: lateJoin,
    personById: personById, linkFor: linkFor, packGame: packGame, unpackGame: unpackGame, validGame: validGame,
    garlandSVG: garlandSVG, animateGarland: animateGarland, makeSound: makeSound, buzz: buzz,
    b64u: b64u, unb64u: unb64u
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SantaCore = api;
})(typeof window !== "undefined" ? window : globalThis);
