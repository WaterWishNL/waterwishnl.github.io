/* Ontwerppagina: bootnaam-voorbeeld van de HatchMate in de browser.
   Met de hand geschreven (net als css/style.css). De vorm en letters komen uit
   hatchmate-vorm.js (gemaakt door maak_ontwerper_data.py). De maatkeuze volgt
   kies_maat() in hatchmate_naam.py: grootste letter (18 → 6 mm, stappen 0,5),
   tekst tussen Z_MIN en Z_MAX op het pad, minstens 5 mm tot de rand.
   Geen cookies, geen opslag, geen verzoeken naar buiten. */
(function () {
  "use strict";
  var V = window.HATCHMATE_VORM, T = window.ONTWERP_TEKST;
  if (!V || !T) return;
  var R = V.regels, PX = V.pad.x, PZ = V.pad.z, PS = V.pad.s;
  var SVGNS = "http://www.w3.org/2000/svg";

  // ---------- rekenen ----------
  function interp(x, xs, ys) {           // zoals np.interp (xs oplopend)
    var n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    var t = (x - xs[lo]) / (xs[hi] - xs[lo]);
    return ys[lo] + t * (ys[hi] - ys[lo]);
  }
  function puntOpPad(s) {
    var u = interp(s, PS, PX), v = interp(s, PS, PZ);
    var du = interp(s + .5, PS, PX) - interp(s - .5, PS, PX);
    var dv = interp(s + .5, PS, PZ) - interp(s - .5, PS, PZ);
    return [u, v, Math.atan2(dv, du)];
  }

  // afstandsraster (0,1 mm per eenheid, 0 = buiten de HatchMate)
  var RA = V.raster, rd = atob(RA.d), RAS = new Uint8Array(rd.length);
  for (var i = 0; i < rd.length; i++) RAS[i] = rd.charCodeAt(i);
  function afstand(x, z) {
    var fx = (x - RA.x0) / RA.stap, fz = (z - RA.z0) / RA.stap;
    var ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix < 0 || iz < 0 || ix >= RA.nx - 1 || iz >= RA.nz - 1) return 0;
    var tx = fx - ix, tz = fz - iz, k = iz * RA.nx + ix;
    var a = RAS[k], b = RAS[k + 1], c = RAS[k + RA.nx], d = RAS[k + RA.nx + 1];
    if (!a || !b || !c || !d) return 0;  // (deels) buiten
    return ((a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz) / 10;
  }

  // letters voorbereiden: ringen uit de padtekst, meetpunten elke 0,02 em
  var GLYPH = {};
  Object.keys(V.letters).forEach(function (ch) {
    var g = V.letters[ch], delen = [];
    g.d.forEach(function (d) {
      var ringen = d.p.split("Z").filter(Boolean).map(function (r) {
        var n = r.replace("M", "").trim().split(" ").map(Number), pts = [];
        for (var j = 0; j < n.length; j += 2) pts.push([n[j], n[j + 1]]);
        return pts;
      });
      var xmin = Infinity, xmax = -Infinity, meet = [];
      ringen.forEach(function (ring) {
        for (var j = 0; j < ring.length; j++) {
          var p = ring[j], q = ring[(j + 1) % ring.length];
          xmin = Math.min(xmin, p[0]); xmax = Math.max(xmax, p[0]);
          var l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / .02));
          for (var k = 0; k < n; k++) meet.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
        }
      });
      delen.push({ cx: d.cx, p: d.p, xmin: xmin, xmax: xmax, meet: meet });
    });
    GLYPH[ch] = { a: g.a, y: g.y, delen: delen };
  });

  function woord(naam) {
    var pen = 0, onderdelen = [], xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (var ch of naam) {
      var g = GLYPH[ch];
      g.delen.forEach(function (d) {
        onderdelen.push({ x: pen + d.cx, d: d });
        xmin = Math.min(xmin, pen + d.cx + d.xmin); xmax = Math.max(xmax, pen + d.cx + d.xmax);
      });
      if (g.y) { ymin = Math.min(ymin, g.y[0]); ymax = Math.max(ymax, g.y[1]); }
      pen += g.a;
    }
    onderdelen.forEach(function (o) { o.x -= xmin; });
    return { delen: onderdelen, lengte: xmax - xmin, ymid: (ymin + ymax) / 2 };
  }

  function plaats(w, F, sMid) {         // per letterdeel: positie en hoek
    var s0 = sMid - w.lengte * F / 2;
    return w.delen.map(function (o) { return puntOpPad(s0 + o.x * F); });
  }

  function marge(w, F, plek) {
    var min = Infinity;
    for (var i = 0; i < w.delen.length; i++) {
      var p = plek[i], ca = Math.cos(p[2]), sa = Math.sin(p[2]), m = w.delen[i].d.meet;
      for (var j = 0; j < m.length; j++) {
        var x = m[j][0] * F, y = (m[j][1] - w.ymid) * F;
        var a = afstand(x * ca - y * sa + p[0], x * sa + y * ca + p[1]);
        if (a <= 0) return -1;
        if (a < min) min = a;
      }
    }
    return min;
  }

  function kiesMaat(w) {
    for (var F = R.maxf; F > R.minf - .1; F -= .5) {
      var beste = null;
      for (var zc = -5; zc <= 30; zc += 1) {
        var sMid = interp(zc, PZ, PS);
        var zb = interp(sMid - w.lengte * F / 2, PS, PZ), ze = interp(sMid + w.lengte * F / 2, PS, PZ);
        if (zb < R.zmin || ze > R.zmax) continue;
        var m = marge(w, F, plaats(w, F, sMid));
        if (m >= 0 && (!beste || m > beste.marge)) beste = { marge: m, sMid: sMid };
      }
      if (beste && beste.marge >= R.marge) return { F: F, sMid: beste.sMid, marge: beste.marge };
    }
    return null;
  }

  // ---------- tekenen ----------
  var svg = document.getElementById("ontwerp-svg");
  var body = document.getElementById("ontwerp-body");
  var tekst = document.getElementById("ontwerp-tekst");
  body.setAttribute("d", "M" + V.omtrek + "Z");

  function teken(naam, F, sMid, kleur) {
    while (tekst.firstChild) tekst.removeChild(tekst.firstChild);
    if (!naam) return;
    var w = woord(naam), plek = plaats(w, F, sMid);
    w.delen.forEach(function (o, i) {
      var p = plek[i], el = document.createElementNS(SVGNS, "path");
      el.setAttribute("d", o.d.p);
      el.setAttribute("transform", "translate(" + p[0].toFixed(3) + " " + p[1].toFixed(3) + ") rotate(" +
        (p[2] * 180 / Math.PI).toFixed(3) + ") scale(" + F + ") translate(0 " + (-w.ymid).toFixed(4) + ")");
      el.setAttribute("fill", kleur);
      tekst.appendChild(el);
    });
  }

  // ---------- formulier ----------
  var invoer = document.getElementById("ontwerp-naam");
  var melding = document.getElementById("ontwerp-melding");
  var samenvatting = document.getElementById("ontwerp-samenvatting");
  var kopieer = document.getElementById("ontwerp-kopieer");
  var kleurBody = "wit", kleurNaam = "blauw";

  function kleurKnoppen(id, waarde, kies) {
    var vak = document.getElementById(id);
    T.kleuren.forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "staal"; b.dataset.kleur = k.id;
      b.style.background = k.hex; b.title = k.naam;
      b.setAttribute("aria-label", k.naam);
      b.innerHTML = "<span>" + k.naam + "</span>";
      b.addEventListener("click", function () { kies(k.id); werkBij(); });
      vak.appendChild(b);
    });
  }
  function markeer(id, waarde) {
    document.querySelectorAll("#" + id + " .staal").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.kleur === waarde ? "true" : "false");
    });
  }
  function kleur(id) { return T.kleuren.filter(function (k) { return k.id === id; })[0]; }

  kleurKnoppen("ontwerp-kleur-body", kleurBody, function (k) { kleurBody = k; });
  kleurKnoppen("ontwerp-kleur-naam", kleurNaam, function (k) { kleurNaam = k; });

  // ontwerp in het adres (#...), zodat herladen en delen werkt; er wordt niets opgeslagen
  (function leesAdres() {
    var h = new URLSearchParams(location.hash.slice(1));
    if (h.get("naam") !== null) invoer.value = h.get("naam").slice(0, R.tekens);
    if (kleur(h.get("kleur"))) kleurBody = h.get("kleur");
    if (kleur(h.get("letters"))) kleurNaam = h.get("letters");
  })();

  var laatste = "";
  function werkBij() {
    var naam = invoer.value.replace(/\s+/g, " ").replace(/^ /, "");
    var schoon = naam.trim();
    markeer("ontwerp-kleur-body", kleurBody); markeer("ontwerp-kleur-naam", kleurNaam);
    body.setAttribute("fill", kleur(kleurBody).hex);
    var meldingen = [];
    var vreemd = Array.from(new Set(Array.from(schoon).filter(function (c) { return !GLYPH[c]; })));
    var keuze = null;
    if (vreemd.length) {
      meldingen.push(T.vreemd.replace("{tekens}", vreemd.join(" ")));
    } else if (schoon) {
      keuze = kiesMaat(woord(schoon));
      if (!keuze) meldingen.push(T.past_niet);
      else if (keuze.F < R.klein) meldingen.push(T.klein.replace("{mm}", String(keuze.F).replace(".", T.komma)));
    }
    if (kleurBody === kleurNaam) meldingen.push(T.zelfde_kleur);
    teken(keuze ? schoon : "", keuze ? keuze.F : 0, keuze ? keuze.sMid : 0, kleur(kleurNaam).hex);
    document.getElementById("ontwerp-leeg").style.display = schoon ? "none" : "";
    melding.innerHTML = meldingen.map(function (m) { return "<p>" + m + "</p>"; }).join("");
    melding.hidden = !meldingen.length;
    var kb = kleur(kleurBody), kn = kleur(kleurNaam);
    if (schoon && keuze) {
      laatste = T.etsy_regel.replace("{naam}", schoon).replace("{kleur}", kn.naam.toLowerCase());
      samenvatting.innerHTML = T.samenvatting.replace("{naam}", escapeHtml(schoon))
        .replace("{body}", kb.naam).replace("{kleur}", kn.naam) +
        "<br><code>" + escapeHtml(laatste) + "</code>";
      kopieer.disabled = false;
    } else {
      laatste = "";
      samenvatting.textContent = T.samenvatting_leeg;
      kopieer.disabled = true;
    }
    var h = new URLSearchParams({ naam: schoon, kleur: kleurBody, letters: kleurNaam });
    history.replaceState(null, "", "#" + h.toString());
  }
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }

  kopieer.addEventListener("click", function () {
    if (!laatste) return;
    var klaar = function () { kopieer.textContent = T.gekopieerd; setTimeout(function () { kopieer.textContent = T.kopieer; }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(laatste).then(klaar, function () {});
  });
  invoer.addEventListener("input", werkBij);
  werkBij();

  // voor controle vanuit de console of een test
  window.HATCHMATE_ONTWERP = { kiesMaat: function (n) { return kiesMaat(woord(n)); } };
})();
