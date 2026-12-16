/* Santa.Invite v2 — shared scene: background, gift paper, sounds, haptics. No network. */
(function (root) {
  "use strict";
  var reduce = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function mul(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  var DOODLES = {
    star: '<svg width="22" height="22" viewBox="0 0 20 20"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill="#F2CF6B"/></svg>',
    cane: '<svg width="20" height="38" viewBox="0 0 20 38"><path d="M5 36V12a6 6 0 0 1 12 0" stroke="#FFF9F1" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M5 36V12a6 6 0 0 1 12 0" stroke="#D63C33" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-dasharray="4 4"/></svg>',
    gift: '<svg width="28" height="28" viewBox="0 0 28 28"><rect x="3" y="10" width="22" height="16" rx="2" fill="#D63C33"/><rect x="1" y="7" width="26" height="6" rx="2" fill="#B92F27"/><rect x="12" y="7" width="4" height="19" fill="#F2CF6B"/><path d="M14 7c-3-6-9-4-6 0M14 7c3-6 9-4 6 0" stroke="#F2CF6B" stroke-width="2" fill="none"/></svg>',
    ball: '<svg width="24" height="30" viewBox="0 0 24 30"><rect x="9" y="1" width="6" height="5" rx="1" fill="#D9A93F"/><circle cx="12" cy="18" r="11" fill="#2E7D5B"/><path d="M2 16q10 5 20 0" stroke="#F2CF6B" stroke-width="2" fill="none"/><circle cx="8" cy="13" r="2" fill="#fff" opacity=".5"/></svg>',
    flake: '<svg width="22" height="22" viewBox="0 0 22 22" stroke="#3B1D1A" stroke-width="1.4" stroke-linecap="round" opacity=".35" fill="none"><path d="M11 1v20M2.3 6l17.4 10M2.3 16L19.7 6"/><path d="M8 3l3 3 3-3M8 19l3-3 3 3"/></svg>',
    chit: '<svg width="26" height="18" viewBox="0 0 26 18"><rect x="1" y="1" width="24" height="16" rx="1" fill="#FFF9F1" stroke="#3B1D1A" stroke-opacity=".15"/><path d="M1 9h24" stroke="#3B1D1A" stroke-opacity=".18"/><rect x="16" y="0" width="5" height="18" fill="#D63C33"/></svg>'
  };

  var PAT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44"><path d="M11 6 l2 5.6 5.6 2 -5.6 2 -2 5.6 -2 -5.6 -5.6 -2 5.6 -2z" fill="#FBE3D6"/><circle cx="33" cy="31" r="3" fill="#F2CF6B"/><path d="M28 6 q4 4 0 8" stroke="#FBE3D6" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="8" cy="36" r="1.6" fill="#FBE3D6"/></svg>';
  var PAT_URL = "data:image/svg+xml," + encodeURIComponent(PAT_SVG);

  /* background: sunburst, drifting outlined words, floating doodles, grain */
  function mountBackground(host, opts) {
    opts = opts || {};
    var words = opts.words || ["SHAKE · SHAKE · SHAKE · ", "HO HO HO · SECRET SANTA · ", "NO PEEKING · TELL NO ONE · "];
    var rows = opts.rows || [{ top: "13%", size: 86, dur: 46 }, { top: "70%", size: 120, dur: 60, rev: true }, { top: "86%", size: 70, dur: 40 }];
    var html = '<div class="sun"></div>';
    rows.forEach(function (r, i) {
      html += '<div class="marquee' + (r.rev ? " rev" : "") + '" style="top:' + r.top + ';font-size:' + r.size + 'px;--dur:' + r.dur + 's"><span>' + new Array(9).join(words[i % words.length]) + '</span></div>';
    });
    var rnd = mul(opts.seed || 21), kinds = Object.keys(DOODLES), y0 = opts.y0 == null ? 20 : opts.y0, y1 = opts.y1 == null ? 74 : opts.y1, keep = opts.keepOut;
    html += '<div class="doodles">';
    for (var i = 0; i < (opts.count || 16); i++) {
      var x = rnd() * 92 + 2, y = y0 + rnd() * (y1 - y0), k = kinds[i % kinds.length];
      if (keep && y > keep[1] && y < keep[3] && x > keep[0] && x < keep[2]) x = x < 50 ? 2 + x * .15 : 88 + (x - 86) * .1 + rnd() * 4;
      html += '<div class="doodle" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;--d:' + (4 + rnd() * 4).toFixed(1) + 's;--dl:-' + (rnd() * 4).toFixed(1) + 's;--r:' + ((rnd() - .5) * 24).toFixed(0) + 'deg;transform:rotate(' + ((rnd() - .5) * 40).toFixed(0) + 'deg)">' + DOODLES[k] + '</div>';
    }
    html += '</div><div class="grain"></div>';
    host.className = "scene"; host.setAttribute("aria-hidden", "true"); host.innerHTML = html;
    return {
      kick: function () {
        if (reduce) return;
        Array.prototype.forEach.call(host.querySelectorAll(".marquee"), function (m) { m.classList.remove("kick"); void m.offsetWidth; m.classList.add("kick"); });
        Array.prototype.forEach.call(host.querySelectorAll(".doodle"), function (d) { if (Math.random() < .6) { d.classList.remove("hop"); void d.offsetWidth; d.classList.add("hop"); setTimeout(function () { d.classList.remove("hop"); }, 520); } });
      }
    };
  }

  /* sound: tiny synthesised effects, no files */
  var AC = null, on = true;
  function ac() { if (!on) return null; try { if (!AC) { var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; AC = new C(); } if (AC.state === "suspended") AC.resume(); return AC; } catch (e) { return null; } }
  function noise(len, type, f, q, vol, att) { var c = ac(); if (!c) return; var n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) { var t = i / n, e = att ? Math.min(1, t / att) * (1 - t) : Math.pow(1 - t, 2); d[i] = (Math.random() * 2 - 1) * e; } var s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || .7; g.gain.value = vol; s.buffer = b; s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(); }
  function tone(f, dur, vol, type, slide, delay) { var c = ac(); if (!c) return; var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + .03); }
  var SFX = {
    unlock: function () { ac(); },
    clink: function (v) { tone(2300 + Math.random() * 1200, .07, .025 * (v || 1), "triangle"); },
    rattle: function () { for (var i = 0; i < 7; i++) setTimeout(function () { SFX.clink(.8 + Math.random() * .6); noise(.04, "highpass", 4000, .5, .03); }, i * 32 + Math.random() * 20); },
    lidHop: function () { tone(900, .06, .06, "square", 600); setTimeout(function () { tone(800, .05, .05, "square", 500); }, 70); },
    pop: function () { tone(420, .12, .25, "sine", 1200); noise(.08, "bandpass", 1800, 1.2, .22); },
    paper: function () { noise(.2, "bandpass", 3200, .8, .14, .3); },
    chime: function () { [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { tone(f, 1.1, .05, "triangle", 0, i * .08); }); },
    thunk: function () { tone(160, .16, .3, "sine", 70); noise(.06, "lowpass", 700, .7, .2); },
    whoosh: function () { noise(.32, "bandpass", 900, .6, .12, .5); },
    tick: function () { tone(1800, .03, .03, "square"); }
  };
  function buzz(p) { try { if (root.navigator && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  var ICON = {
    soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    shake: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 8c-1 2-1 6 0 8M21 8c1 2 1 6 0 8"/></svg>',
    wa: '<svg viewBox="0 0 24 24"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.3 2.4 2.1 4.3 4.6 4.8l1-1.2 2 .9-.4 1.6c-4 .5-8.3-3.7-7.7-7.7L10 7.5l.9 2-1.1 1"/></svg>'
  };

  root.Scene = {
    reduce: reduce, mul: mul, DOODLES: DOODLES, PAT_SVG: PAT_SVG, PAT_URL: PAT_URL,
    mountBackground: mountBackground, SFX: SFX, buzz: buzz, ICON: ICON,
    setSound: function (v) { on = !!v; }, get soundOn() { return on; }
  };
})(window);
