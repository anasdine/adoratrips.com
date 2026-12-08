/* vie.js : la vie sur la vue du large (accueil).
   - des bateaux dessinés pièce par pièce, vus du ciel (speedboat, ferry, longtail, jet ski avec son pilote, bateau de pêche, voilier),
     avec leur ombre sur l'eau, sur de vraies routes (pontons de Phuket → îles) ; des bateaux au mouillage devant les plages ;
     un groupe de jets skis en balade dans la baie, des jets skis devant Patong et Coral Island ;
   - des sillages réalistes : écume qui bouillonne derrière la coque puis s'élargit et se dissout, eau brassée plus turquoise,
     petites vagues en V qui partent de la proue (sillage de Kelvin) ;
   - le soleil qui scintille sur la mer ; de temps en temps, un petit vol de mouettes ;
   - une ligne « en ce moment à Phuket » : l'heure sur place, le prochain lever ou coucher du soleil, la saison.
   Routes, mouillages et reflets : media/vie.json (explorer/vie/routes.py). Le dessin se fait dans un canvas posé dans .world :
   il suit les zooms. Il ne tourne que sur la vue du large, hors transition, page visible, jamais si les animations sont coupées. */
(function () {
  "use strict";
  var D = document, W = window, B = D.body, EN = D.documentElement.lang === "en";
  var ROOT = B.getAttribute("data-root") || "";
  var world = D.getElementById("world");
  var reduce = W.matchMedia ? W.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function tr(fr, en) { return EN ? en : fr; }
  function pausePref() { try { return localStorage.getItem("adora-pause") === "1"; } catch (e) { return false; } }

  /* ------------------------------------------------------------ en ce moment à Phuket */
  var now = D.getElementById("now");
  function soleil(n) { // lever et coucher (minutes, heure de Phuket = UTC+7, pas d'heure d'été) — formules de la NOAA
    var R = Math.PI / 180, lat = 7.88 * R, lon = 98.39, g = 2 * Math.PI / 365 * (n - 1);
    var eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    var de = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    var ha = Math.acos(Math.cos(90.833 * R) / (Math.cos(lat) * Math.cos(de)) - Math.tan(lat) * Math.tan(de)) / R;
    return [720 - 4 * (lon + ha) - eq + 420, 720 - 4 * (lon - ha) - eq + 420];
  }
  function hm(m) { m = Math.round(m); var h = Math.floor(m / 60) % 24, mn = m % 60; return EN ? h + ":" + (mn < 10 ? "0" : "") + mn : h + " h " + (mn < 10 ? "0" : "") + mn; }
  function maj() {
    if (!now) return;
    var t = new Date(Date.now() + 7 * 3600e3); // heure de Phuket, lue en UTC
    var mois = t.getUTCMonth(), j0 = Date.UTC(t.getUTCFullYear(), 0, 1), n = Math.floor((t - j0) / 864e5) + 1;
    var m = t.getUTCHours() * 60 + t.getUTCMinutes(), s = soleil(n), sun;
    if (m < s[0]) sun = tr("lever du soleil à ", "sunrise at ") + hm(s[0]);
    else if (m < s[1]) sun = tr("coucher du soleil à ", "sunset at ") + hm(s[1]);
    else sun = tr("lever du soleil à ", "sunrise at ") + hm(soleil(n % 365 + 1)[0]);
    var sec = mois >= 10 || mois <= 3;
    now.innerHTML = '<i aria-hidden="true"></i><span>' + tr("Phuket, ", "Phuket, ") + hm(m) + '</span><span>' + sun + '</span><span class="now-s">' +
      (sec ? tr("saison sèche, mer calme", "dry season, calm sea") : tr("mousson, mer parfois agitée", "monsoon, rougher seas")) + "</span>";
    now.hidden = false;
  }
  maj(); setInterval(maj, 20000);

  /* ------------------------------------------------------------ étiquettes des îles : chacune choisit son côté pour ne rien cacher */
  // positions possibles de l'étiquette : à droite / à gauche du point (décalée en x et en y), au-dessus, en dessous
  var CANDS = [["r", 15, -17], ["l", 15, -17], ["t"], ["b"]];
  [[42, -17], [15, 9], [15, -43], [42, 9], [42, -43], [42, 24], [15, 24], [42, -56], [15, 40], [42, 40], [42, 56]].forEach(function (o) { CANDS.push(["r", o[0], o[1]], ["l", o[0], o[1]]); });
  function zones(e) { // ce qu'il ne faut pas cacher : les lignes de texte réelles (un bloc est souvent plus large que son texte), ou tout le bouton
    var cs = getComputedStyle(e), out = [];
    if (e.tagName === "BUTTON" || e.tagName === "A" || cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.borderTopWidth !== "0px") return [e.getBoundingClientRect()];
    var tw = D.createTreeWalker(e, NodeFilter.SHOW_TEXT), n, rg = D.createRange();
    while ((n = tw.nextNode())) { if (!n.nodeValue.trim()) continue; rg.selectNodeContents(n); [].forEach.call(rg.getClientRects(), function (q) { if (q.width > 1) out.push(q); }); }
    [].forEach.call(e.querySelectorAll("button, a, i, svg"), function (x) { var q = x.getBoundingClientRect(); if (q.width > 1) out.push(q); });
    return out;
  }
  function mettre(lab, c) {
    ["r", "l", "t", "b"].forEach(function (k) { lab.classList.toggle("lab-" + k, k === c[0]); });
    var st = lab.style;
    if (c[0] === "r") { st.left = c[1] + "px"; st.right = ""; st.top = c[2] + "px"; }
    else if (c[0] === "l") { st.right = c[1] + "px"; st.left = "auto"; st.top = c[2] + "px"; }
    else { st.left = st.right = st.top = ""; }
  }
  function cout(c, pref) { return (c[0] === pref ? 0 : 30) + (c.length > 1 ? (c[1] - 15) * 1.6 + Math.abs(c[2] + 17) * 1.4 : 8); }
  var DBG = null;
  function placeLabels() {
    if ((B.getAttribute("data-lvl") || "0") !== "0") return;
    var labs = [].slice.call(D.querySelectorAll(".spot .lab")); if (!labs.length) return;
    var vis = function (e) { var r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
    var ui = [];
    [].slice.call(D.querySelectorAll(".intro > *, .far button, .strip .chip, header.top > *")).filter(vis).forEach(function (e) { ui = ui.concat(zones(e)); });
    var dots = [].slice.call(D.querySelectorAll(".spot .dot")).map(function (e) { var r = e.getBoundingClientRect(); return { left: r.left - 6, top: r.top - 6, right: r.right + 6, bottom: r.bottom + 6, el: e }; });
    var wr = world.getBoundingClientRect(), vw = W.innerWidth, vh = W.innerHeight, done = [];
    function ov(a, b) { return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); }
    // deux mesures seulement (étiquette entière, puis réduite) : le reste se calcule, sans faire recalculer la page à chaque essai
    var S = labs.map(function (lab) { var o = lab.parentNode.getBoundingClientRect(); return { x: o.left, y: o.top }; });
    labs.forEach(function (lab) { lab.classList.remove("lab-c"); });
    labs.forEach(function (lab, i) { S[i].w0 = lab.offsetWidth; S[i].h0 = lab.offsetHeight; });
    labs.forEach(function (lab) { lab.classList.add("lab-c"); });
    labs.forEach(function (lab, i) { S[i].w1 = lab.offsetWidth; S[i].h1 = lab.offsetHeight; });
    function boite(c, o, w, h) {
      var l = c[0] === "r" ? o.x + c[1] : c[0] === "l" ? o.x - c[1] - w : o.x - w / 2;
      var t = c[0] === "t" ? o.y - 16 - h : c[0] === "b" ? o.y + 16 : o.y + c[2];
      return { left: l, top: t, right: l + w, bottom: t + h };
    }
    var choix = labs.map(function (lab, i) {
      var pref = lab.getAttribute("data-side") || (lab.classList.contains("lab-l") ? "l" : lab.classList.contains("lab-t") ? "t" : lab.classList.contains("lab-b") ? "b" : "r");
      lab.setAttribute("data-side", pref);
      var o = S[i], best = null, bestS = 1e12, bestR = null, myDot = lab.parentNode.querySelector(".dot");
      [0, 1].forEach(function (compact) { // si ça ne passe nulle part en entier, l'étiquette se fait discrète (nom seul, le prix reste au survol)
        CANDS.forEach(function (side) {
          var r = boite(side, o, compact ? o.w1 : o.w0, compact ? o.h1 : o.h0), rm = { left: r.left - 4, top: r.top - 4, right: r.right + 4, bottom: r.bottom + 4 };
          var sc = cout(side, pref) + compact * 260;
          ui.forEach(function (u) { sc += ov(rm, u) * 4; });
          done.forEach(function (d) { sc += ov(rm, d) * 6; });
          dots.forEach(function (d) { if (d.el !== myDot) sc += ov(r, d) * 6; });
          var out = Math.max(0, wr.left - r.left) + Math.max(0, r.right - wr.right) + Math.max(0, 70 - r.top) + Math.max(0, r.bottom - Math.min(wr.bottom, vh - 4));
          if (vw > 900) out += Math.max(0, 8 - r.left) + Math.max(0, r.right - vw + 8);
          sc += out * 400;
          if (DBG && lab.parentNode.getAttribute("data-x") === DBG.id) DBG.r.push([side.join(","), compact, Math.round(sc), [r.left, r.top, r.right, r.bottom].map(Math.round)]);
          if (sc < bestS - .5) { bestS = sc; best = [side, compact]; bestR = r; }
        });
      });
      done.push(bestR);
      return best;
    });
    labs.forEach(function (lab, i) { mettre(lab, choix[i][0]); lab.classList.toggle("lab-c", !!choix[i][1]); });
  }
  var plT = 0; function placeSoon(ms) { clearTimeout(plT); plT = setTimeout(placeLabels, ms || 150); }
  placeSoon(600); setTimeout(placeLabels, 2500); setTimeout(placeLabels, 6000); // le texte d'accueil et les polices finissent de se poser
  if (W.ResizeObserver) { var intro = D.querySelector(".intro"); if (intro) new ResizeObserver(function () { placeSoon(250); }).observe(intro); }
  W.addEventListener("resize", function () { placeSoon(200); });
  var lv0 = D.getElementById("lv0") || (world && world.parentNode);
  if (lv0) lv0.addEventListener("scroll", function () { placeSoon(220); }, { passive: true });
  if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { placeSoon(100); });
  new MutationObserver(function () { if ((B.getAttribute("data-lvl") || "0") === "0" && !B.classList.contains("busy")) placeSoon(300); }).observe(B, { attributes: true, attributeFilter: ["data-lvl", "class"] });

  /* ------------------------------------------------------------ la mer qui vit */
  if (!world || !W.fetch || !W.requestAnimationFrame || /[?&]sansvie\b/.test(location.search)) return; // ?sansvie : contrôle A/B
  var cv = D.createElement("canvas"); cv.className = "vie"; cv.setAttribute("aria-hidden", "true");
  var img = world.querySelector("picture") || world.firstChild;
  world.insertBefore(cv, img ? img.nextSibling : world.firstChild);
  var cx = cv.getContext("2d", { alpha: true });
  var AR = 3840 / 2144;              // proportions de la vue du large : y en % → unités isotropes (x de 0 à 100)
  var ww = 0, wh = 0, dpr = 0, U = 1, CPU = 14; // U = pixels canvas par unité ; CPU = pixels CSS par unité
  var SH = [-1.1, -.9];              // ombre portée : le soleil est bas, en bas à droite de la vue → l'ombre part en haut à gauche (px CSS)
  function taille() {
    var w = world.offsetWidth, h = world.offsetHeight; if (!w || !h) return;
    var nd = Math.min(W.devicePixelRatio || 1, w < 1000 ? 1.5 : 2);
    if (nd !== dpr) { dpr = nd; sprites(); }
    ww = Math.round(w * dpr); wh = Math.round(h * dpr);
    if (cv.width !== ww || cv.height !== wh) { cv.width = ww; cv.height = wh; }
    U = ww / 100; CPU = U / dpr;
  }

  /* ---- les bateaux, dessinés une fois en haute définition (proue vers la droite), puis posés tournés */
  var SPR = {}, SS = 3; // sur-échantillonnage des dessins
  function sprite(w, h, fn, ss) {
    var c = D.createElement("canvas"), k = (ss || SS) * dpr; c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    var g = c.getContext("2d"); g.scale(k, k); g.translate(w / 2, h / 2); g.lineJoin = "round"; g.lineCap = "round"; fn(g); return { c: c, w: w, h: h, k: k };
  }
  // les vrais bateaux : photos vues du ciel (générées sur Plan B, détourées par explorer/vie/sprites.py), longueur en px CSS
  var ATL = null, MV = "f2";
  var PL = { speed: 18, speed2: 18, ferry: 29, long: 19, long2: 19, long3: 19, long4: 19, fish: 21, yacht: 16, cat: 15.5, jet: 11 };
  var VAR = { speed: ["speed", "speed2"], ferry: ["ferry"], long: ["long", "long2", "long3", "long4"], fish: ["fish"], yacht: ["yacht", "cat"] };
  function variante(kind) { if (!ATL || !VAR[kind]) return kind; var v = VAR[kind]; return v[Math.floor(Math.random() * v.length)]; }
  function photo(nom) {
    var m = ATL.meta[nom]; if (!m) return null;
    var L = PL[nom] || PL[nom.replace(/[0-9]+$/, "")] || 12, h = L * m[3] / m[2];
    return sprite(L, h, function (g) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(ATL.img, m[0], m[1], m[2], m[3], -L / 2, -h / 2, L, h); }, 1.3);
  }
  function ombre(base) { // silhouette sombre et floue, pour l'ombre sur l'eau
    var c = D.createElement("canvas"); c.width = base.c.width; c.height = base.c.height;
    var g = c.getContext("2d"), off = c.width * 2;
    g.shadowColor = "rgba(2,10,26,1)"; g.shadowBlur = 1.6 * (base.k || SS * dpr); g.shadowOffsetX = off;
    g.drawImage(base.c, -off, 0);
    g.globalCompositeOperation = "source-in"; g.fillStyle = "rgba(2,10,26,1)"; g.fillRect(0, 0, c.width, c.height);
    return { c: c, w: base.w, h: base.h };
  }
  function coque(g, L, Wd, bow) { // coque : poupe carrée arrondie, proue effilée
    var x0 = -L / 2, x1 = L / 2, xb = x1 - L * bow, h = Wd / 2;
    g.beginPath(); g.moveTo(x0 + h * .3, -h); g.lineTo(xb, -h);
    g.quadraticCurveTo(x1 - L * bow * .2, -h * .8, x1, 0); g.quadraticCurveTo(x1 - L * bow * .2, h * .8, xb, h);
    g.lineTo(x0 + h * .3, h); g.quadraticCurveTo(x0, h, x0, h * .7); g.lineTo(x0, -h * .7); g.quadraticCurveTo(x0, -h, x0 + h * .3, -h); g.closePath();
  }
  function fuseau(g, L, Wd) { // coque en fuseau (longtail)
    g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(-L * .2, -Wd * .62, L * .1, -Wd / 2); g.quadraticCurveTo(L * .38, -Wd * .38, L / 2, 0);
    g.quadraticCurveTo(L * .38, Wd * .38, L * .1, Wd / 2); g.quadraticCurveTo(-L * .2, Wd * .62, -L / 2, 0); g.closePath();
  }
  function blanc(g, Wd) { var gr = g.createLinearGradient(0, -Wd / 2, 0, Wd / 2); gr.addColorStop(0, "#ffffff"); gr.addColorStop(.55, "#f1eee8"); gr.addColorStop(1, "#cfcac0"); return gr; }
  // L, Wd : taille du bateau sur la carte (px CSS) ; foam/arm/wash : espacement des particules (unités de carte) ;
  // life : durée de vie (s) ; fa/aa/wa : opacité de l'écume, des bras du V, de l'eau brassée
  var T = {
    speed: { L: 18, Wd: 5.6, v: .95, foam: .022, arm: .05, wash: .09, life: 1.7, armLife: 3, washLife: 5, fa: .2, aa: .13, wa: .06, turn: 1.2 },
    ferry: { L: 29, Wd: 8, v: .42, foam: .02, arm: .06, wash: .08, life: 2.8, armLife: 4.2, washLife: 7, fa: .18, aa: .12, wa: .07, turn: .5 },
    long: { L: 19, Wd: 3.2, v: .32, foam: .035, arm: .09, wash: .16, life: 1.2, armLife: 2.2, washLife: 3.4, fa: .16, aa: .09, wa: .05, turn: 1 },
    jet: { L: 11, Wd: 3.6, v: 1.3, foam: .02, arm: .07, wash: .12, life: 1.1, armLife: 1.5, washLife: 2.6, fa: .26, aa: .1, wa: .05, turn: 2.6 },
    fish: { L: 19, Wd: 5.6, v: .14, foam: .05, arm: .12, wash: .2, life: 1.4, armLife: 2.4, washLife: 3.5, fa: .14, aa: .08, wa: .05, turn: .5 },
    yacht: { L: 16, Wd: 4.8, v: .16, foam: .06, arm: .14, wash: .3, life: 1.2, armLife: 2.4, washLife: 3, fa: .12, aa: .08, wa: .04, turn: .4 }
  };
  var JETCOL = [["#f4c430", "#c99712"], ["#e5483c", "#a92a20"], ["#ffffff", "#1f6fd1"], ["#2fb8a6", "#17786c"]];
  var VEST = ["#ff7a2e", "#f2f2f2", "#ffcf3a", "#2a8be0"];
  function sprites() {
    SPR = {};
    var t = T.speed; // speedboat d'excursion : coque blanche, bâche bleue, pare-brise, deux moteurs hors-bord
    SPR.speed = sprite(t.L + 3, t.Wd + 2, function (g) {
      var L = t.L, Wd = t.Wd;
      g.fillStyle = "#262626"; g.fillRect(-L / 2 - 1.1, -Wd * .3, 1.3, Wd * .2); g.fillRect(-L / 2 - 1.1, Wd * .1, 1.3, Wd * .2);
      coque(g, L, Wd, .36); g.fillStyle = blanc(g, Wd); g.fill(); g.strokeStyle = "rgba(20,30,40,.45)"; g.lineWidth = .3; g.stroke();
      g.save(); g.translate(-L * .04, 0); coque(g, L * .84, Wd * .7, .38); g.fillStyle = "#e9e3d8"; g.fill(); g.restore();
      g.fillStyle = "#24466e"; g.fillRect(-L * .2, -Wd * .4, L * .3, Wd * .8);
      g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(-L * .2, -Wd * .4, L * .3, Wd * .18);
      g.fillStyle = "#1a252d"; g.beginPath(); g.moveTo(L * .13, -Wd * .32); g.quadraticCurveTo(L * .2, 0, L * .13, Wd * .32); g.lineTo(L * .1, Wd * .3); g.quadraticCurveTo(L * .16, 0, L * .1, -Wd * .3); g.fill();
      g.fillStyle = "#c9c1b3"; g.fillRect(-L * .42, -Wd * .3, L * .12, Wd * .6);
    });
    t = T.ferry; // ferry pour Phi Phi : coque blanche liseré bleu, cabine vitrée, pont supérieur, radeaux orange
    SPR.ferry = sprite(t.L + 2, t.Wd + 2, function (g) {
      var L = t.L, Wd = t.Wd;
      coque(g, L, Wd, .28); g.fillStyle = blanc(g, Wd); g.fill(); g.strokeStyle = "#2a5d8f"; g.lineWidth = .7; g.stroke();
      g.fillStyle = "#f6f3ec"; g.beginPath(); g.rect(-L * .38, -Wd * .36, L * .66, Wd * .72); g.fill();
      g.strokeStyle = "#2c3e50"; g.lineWidth = .55; g.beginPath(); g.moveTo(-L * .35, -Wd * .3); g.lineTo(L * .24, -Wd * .3); g.moveTo(-L * .35, Wd * .3); g.lineTo(L * .24, Wd * .3); g.stroke();
      g.fillStyle = "#24343f"; g.beginPath(); g.moveTo(L * .28, -Wd * .36); g.quadraticCurveTo(L * .36, 0, L * .28, Wd * .36); g.lineTo(L * .25, Wd * .34); g.quadraticCurveTo(L * .32, 0, L * .25, -Wd * .34); g.fill();
      g.fillStyle = "#e4ded3"; g.fillRect(-L * .22, -Wd * .22, L * .34, Wd * .44);
      g.fillStyle = "#e8742c"; g.fillRect(-L * .18, -Wd * .2, L * .05, Wd * .12); g.fillRect(-L * .18, Wd * .08, L * .05, Wd * .12); g.fillRect(-L * .05, -Wd * .2, L * .05, Wd * .12);
      g.fillStyle = "#3b4a55"; g.fillRect(L * .02, -Wd * .08, L * .06, Wd * .16);
    });
    t = T.long; // longtail : coque de bois en fuseau, bâche bleue, rubans à la proue, moteur au bout d'une longue tige
    SPR.long = sprite(t.L + 6, t.Wd + 3, function (g) {
      var L = t.L, Wd = t.Wd;
      g.strokeStyle = "#3a3a3a"; g.lineWidth = .45; g.beginPath(); g.moveTo(-L * .42, 0); g.lineTo(-L / 2 - 2.6, Wd * .12); g.stroke();
      g.fillStyle = "#4a4a4a"; g.fillRect(-L * .46, -Wd * .2, 1.4, Wd * .4);
      fuseau(g, L, Wd); var gr = g.createLinearGradient(0, -Wd / 2, 0, Wd / 2); gr.addColorStop(0, "#b47b48"); gr.addColorStop(1, "#6b4123"); g.fillStyle = gr; g.fill();
      g.strokeStyle = "rgba(40,22,10,.6)"; g.lineWidth = .25; g.stroke();
      g.strokeStyle = "#c99360"; g.lineWidth = .3; g.beginPath(); g.moveTo(-L * .38, 0); g.lineTo(L * .36, 0); g.stroke();
      g.fillStyle = "#2f74b5"; g.fillRect(-L * .22, -Wd * .66, L * .36, Wd * 1.32);
      g.fillStyle = "rgba(255,255,255,.28)"; g.fillRect(-L * .22, -Wd * .66, L * .36, Wd * .3);
      ["#e8473b", "#f2c230", "#3bb36b"].forEach(function (c, i) { g.fillStyle = c; g.beginPath(); g.arc(L * .44 - i * .5, (i - 1) * .45, .38, 0, 6.2832); g.fill(); });
    });
    JETCOL.forEach(function (col, k) { // jet ski : coque colorée, selle, guidon, pilote (gilet, tête)
      t = T.jet;
      SPR["jet" + k] = sprite(t.L + 2, t.Wd + 2, function (g) {
        var L = t.L, Wd = t.Wd;
        coque(g, L, Wd, .5); var gr = g.createLinearGradient(0, -Wd / 2, 0, Wd / 2); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]); g.fillStyle = gr; g.fill();
        g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = .2; g.stroke();
        g.fillStyle = "#1e1e1e"; g.beginPath(); g.ellipse(-L * .14, 0, L * .2, Wd * .2, 0, 0, 6.2832); g.fill();
        g.strokeStyle = "#2a2a2a"; g.lineWidth = .35; g.beginPath(); g.moveTo(L * .16, -Wd * .38); g.lineTo(L * .16, Wd * .38); g.stroke();
        g.fillStyle = VEST[k]; g.beginPath(); g.ellipse(-L * .04, 0, Wd * .2, Wd * .36, 0, 0, 6.2832); g.fill();
        g.fillStyle = "#2b1d14"; g.beginPath(); g.arc(L * .03, 0, Wd * .15, 0, 6.2832); g.fill();
      });
    });
    t = T.fish; // bateau de pêche au gros : coque bleu marine, cabine blanche, tangons
    SPR.fish = sprite(t.L + 3, t.Wd * 3.2, function (g) {
      var L = t.L, Wd = t.Wd;
      g.strokeStyle = "rgba(225,225,225,.9)"; g.lineWidth = .3; g.beginPath(); g.moveTo(0, -Wd * .4); g.lineTo(-L * .3, -Wd * 1.45); g.moveTo(0, Wd * .4); g.lineTo(-L * .3, Wd * 1.45); g.stroke();
      coque(g, L, Wd, .34); g.fillStyle = "#1e4f7a"; g.fill(); g.strokeStyle = "rgba(10,20,30,.5)"; g.lineWidth = .3; g.stroke();
      g.save(); g.translate(-L * .03, 0); coque(g, L * .86, Wd * .72, .36); g.fillStyle = "#f1ede6"; g.fill(); g.restore();
      g.fillStyle = "#fbfaf6"; g.fillRect(-L * .06, -Wd * .32, L * .3, Wd * .64);
      g.fillStyle = "#24343f"; g.fillRect(L * .2, -Wd * .28, L * .04, Wd * .56);
      g.fillStyle = "#dcd6cc"; g.fillRect(-L * .4, -Wd * .26, L * .2, Wd * .52);
    });
    t = T.yacht; // voilier : coque blanche, pont en teck, cockpit
    SPR.yacht = sprite(t.L + 2, t.Wd + 2, function (g) {
      var L = t.L, Wd = t.Wd;
      coque(g, L, Wd, .45); g.fillStyle = blanc(g, Wd); g.fill(); g.strokeStyle = "rgba(20,30,40,.45)"; g.lineWidth = .3; g.stroke();
      g.save(); g.translate(-L * .02, 0); coque(g, L * .86, Wd * .72, .46); g.fillStyle = "#c9a27a"; g.fill(); g.restore();
      g.fillStyle = "#f4f1ea"; g.fillRect(-L * .1, -Wd * .26, L * .3, Wd * .52);
      g.fillStyle = "#3a3a3a"; g.fillRect(-L * .4, -Wd * .2, L * .14, Wd * .4);
    });
    if (ATL) Object.keys(ATL.meta).forEach(function (nom) { var p = photo(nom); if (p) SPR[nom] = p; });
    Object.keys(SPR).forEach(function (k) { SPR[k].o = ombre(SPR[k]); });
    // écume et eau brassée : des taches douces
    SPR.foam = (function () { var c = D.createElement("canvas"); c.width = c.height = 48; var g = c.getContext("2d"), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, "rgba(255,253,248,1)"); gr.addColorStop(.3, "rgba(255,253,248,.75)"); gr.addColorStop(.65, "rgba(255,253,248,.22)"); gr.addColorStop(1, "rgba(255,253,248,0)"); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); return c; })();
    SPR.wash = (function () { var c = D.createElement("canvas"); c.width = c.height = 48; var g = c.getContext("2d"), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, "rgba(170,236,230,1)"); gr.addColorStop(.5, "rgba(150,222,220,.5)"); gr.addColorStop(1, "rgba(150,222,220,0)"); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); return c; })();
  }

  /* ---- la flotte */
  var boats = [], parts = [], glints = [], anchors = [], G = [], ok = false;
  function prep(r) {
    var p = r.p.map(function (q) { return [q[0], q[1] / AR]; }), L = [0];
    for (var i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return { p: p, L: L, len: L[L.length - 1], loop: !!r.loop };
  }
  function at(R, d) { // position et cap à la distance d le long de la route
    if (R.loop) d = ((d % R.len) + R.len) % R.len; else d = Math.max(0, Math.min(R.len, d));
    var lo = 0, hi = R.L.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (R.L[mid] <= d) lo = mid; else hi = mid; }
    var a = R.p[lo], b = R.p[hi], s = R.L[hi] - R.L[lo], f = s ? (d - R.L[lo]) / s : 0;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
  }
  function angDiff(a, b) { var d = (b - a) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; }
  var jetN = 0;
  function Boat(R, kind, k, convoy) {
    this.R = R; this.t = T[kind]; this.kind = kind; this.sp = 0;
    this.spr = kind === "jet" ? "jet" + (jetN++ % (ATL ? 9 : JETCOL.length)) : variante(kind);
    this.dir = R.loop ? 1 : (Math.random() < .5 ? 1 : -1); this.d = Math.random() * R.len; this.wait = 0;
    this.v = this.t.v * (convoy ? 1 : .85 + Math.random() * .3);
    if (R.loop) this.d = convoy ? R.len * .5 - k * 1.1 : R.len * k / 2 + Math.random() * 2;
    var q = at(R, this.d); this.x = q[0]; this.y = q[1]; this.h = q[2] + (this.dir < 0 ? Math.PI : 0);
    this.eF = 0; this.eA = 0; this.eW = 0;
  }
  Boat.prototype.step = function (dt, tm) {
    var R = this.R, t = this.t, sp = 0;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.dir = -this.dir; }
    else {
      if (R.loop) sp = this.v;
      else { // départ et arrivée en douceur, comme un bateau qui quitte le ponton
        var rest = this.dir > 0 ? R.len - this.d : this.d, done = R.len - rest;
        sp = this.v * Math.min(1, .2 + done / 2.4, .15 + rest / 2.8);
        if (rest <= .05) { this.wait = 4 + Math.random() * 8; sp = 0; }
      }
      this.d += sp * this.dir * dt;
    }
    this.sp += (sp - this.sp) * Math.min(1, dt * 2);
    var q = at(R, this.d), th = q[2] + (this.dir < 0 ? Math.PI : 0);
    this.h += angDiff(this.h, th) * Math.min(1, dt * t.turn * 2);   // le bateau pivote, il ne saute pas d'un cap à l'autre
    var mv = Math.hypot(q[0] - this.x, q[1] - this.y); this.x = q[0]; this.y = q[1];
    if (this.sp < .03) return;
    // sillage : on sème de l'écume selon la distance parcourue (régulier quelle que soit la vitesse)
    var c = Math.cos(this.h), s = Math.sin(this.h), Lu = t.L / CPU, Wu = t.Wd / CPU, v = this.sp;
    this.eF += mv; this.eA += mv; this.eW += mv;
    while (this.eF >= t.foam) { this.eF -= t.foam; var j = (Math.random() - .5) * Wu * .5;
      parts.push({ x: this.x - c * Lu * .48 - s * j, y: this.y - s * Lu * .48 + c * j, vx: -c * v * .08 + (Math.random() - .5) * .02, vy: -s * v * .08 + (Math.random() - .5) * .02, t0: tm, life: t.life * (.7 + Math.random() * .6), s0: t.Wd * .22, s1: t.Wd * (.7 + Math.random() * .4), a: t.fa, k: 0 }); }
    while (this.eA >= t.arm) { this.eA -= t.arm;
      for (var sd = -1; sd <= 1; sd += 2) parts.push({ x: this.x + c * Lu * .3 - s * sd * Wu * .45, y: this.y + s * Lu * .3 + c * sd * Wu * .45, vx: -s * sd * v * .3, vy: c * sd * v * .3, t0: tm, life: t.armLife, s0: .5, s1: 1.5, a: t.aa, k: 0 }); }
    while (this.eW >= t.wash) { this.eW -= t.wash;
      parts.push({ x: this.x - c * Lu * .6, y: this.y - s * Lu * .6, vx: 0, vy: 0, t0: tm, life: t.washLife, s0: t.Wd * .5, s1: t.Wd * 2.2, a: t.wa, k: 1 }); }
  };
  function drawBoat(spr, x, y, h, sail) {
    var c = cx, sw = spr.w * dpr, sh = spr.h * dpr;
    c.save(); c.translate(x + SH[0] * dpr, y + SH[1] * dpr); c.rotate(h); c.globalAlpha = .34; c.drawImage(spr.o.c, -sw / 2, -sh / 2, sw, sh); c.restore();
    c.save(); c.translate(x, y); c.rotate(h); c.globalAlpha = 1; c.drawImage(spr.c, -sw / 2, -sh / 2, sw, sh); c.restore();
    if (sail) { // la voile : la vue est oblique, elle se dresse vers le haut de l'image ; son ombre part vers le haut à gauche
      var mx = x + Math.cos(h) * 2 * dpr, my = y + Math.sin(h) * 2 * dpr, bx = x - Math.cos(h) * 5 * dpr, by = y - Math.sin(h) * 5 * dpr, H = 13 * dpr;
      c.globalAlpha = .22; c.fillStyle = "#02101e"; c.beginPath(); c.moveTo(mx, my); c.lineTo(bx, by); c.lineTo(mx - H * .75, my - H * .5); c.closePath(); c.fill();
      var gr = c.createLinearGradient(bx, by, mx, my - H); gr.addColorStop(0, "rgba(232,228,220,.95)"); gr.addColorStop(1, "rgba(255,253,248,.98)");
      c.globalAlpha = 1; c.fillStyle = gr; c.beginPath(); c.moveTo(mx, my); c.lineTo(bx, by); c.quadraticCurveTo(mx - 1.5 * dpr, my - H * .45, mx, my - H); c.closePath(); c.fill();
      c.strokeStyle = "rgba(60,60,60,.7)"; c.lineWidth = .5 * dpr; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx, my - H); c.stroke();
    }
  }
  function drawParts(tm) {
    var c = cx, i, n = parts.length, keep = 0;
    for (i = 0; i < n; i++) { var p = parts[i]; if (tm - p.t0 < p.life) parts[keep++] = p; }
    parts.length = keep;
    for (var pass = 1; pass >= 0; pass--) { // d'abord l'eau brassée, puis l'écume par-dessus
      var spr = pass ? SPR.wash : SPR.foam;
      for (i = 0; i < parts.length; i++) {
        var q = parts[i]; if (q.k !== pass) continue;
        var age = tm - q.t0, f = age / q.life, a = q.a * Math.pow(1 - f, 1.6) * Math.min(1, age * 10);
        if (a < .01) continue;
        var r = (q.s0 + (q.s1 - q.s0) * Math.sqrt(f)) * dpr, x = (q.x + q.vx * age) * U, y = (q.y + q.vy * age) * U;
        c.globalAlpha = a; c.drawImage(spr, x - r, y - r, r * 2, r * 2);
      }
    }
    c.globalAlpha = 1;
  }

  /* ---- le soleil sur l'eau */
  function glint(tm) {
    var g = G[(Math.random() * G.length) | 0];
    glints.push({ x: g[0] + (Math.random() - .5) * .3, y: g[1] / AR + (Math.random() - .5) * .2, w: g[2], t0: tm, T: .5 + Math.random() * 1.1, r: .7 + Math.random() * g[2] * 1.5 });
  }
  function drawGlints(tm) {
    var c = cx;
    for (var i = glints.length - 1; i >= 0; i--) {
      var g = glints[i], f = (tm - g.t0) / g.T;
      if (f >= 1) { glints.splice(i, 1); continue; }
      var a = Math.sin(Math.PI * f) * g.w, x = g.x * U, y = g.y * U, r = g.r * dpr;
      c.fillStyle = "rgba(255,244,214," + (.85 * a).toFixed(3) + ")";
      c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
      if (g.w > .5 && a > .3) { // les plus vives font une petite croix
        c.strokeStyle = "rgba(255,248,230," + (.5 * a).toFixed(3) + ")"; c.lineWidth = .7 * dpr; var k = r * 3.2;
        c.beginPath(); c.moveTo(x - k, y); c.lineTo(x + k, y); c.moveTo(x, y - k * .7); c.lineTo(x, y + k * .7); c.stroke();
      }
    }
  }

  /* ---- un petit vol d'oiseaux de mer, de temps en temps */
  var flock = null, nextFlock = 6 + Math.random() * 8;
  function newFlock() {
    var fromL = Math.random() < .5, y0 = 12 + Math.random() * 30, ang = (fromL ? 0 : Math.PI) + (Math.random() - .5) * .5, n = 4 + (Math.random() * 4 | 0), b = [];
    for (var i = 0; i < n; i++) { var row = Math.ceil(i / 2), side = i % 2 ? 1 : -1; b.push({ dx: -row * 1.3 + (Math.random() - .5) * .5, dy: side * row * .9 + (Math.random() - .5) * .4, ph: Math.random() * 6.28, s: .85 + Math.random() * .35 }); }
    flock = { x: fromL ? -4 : 104, y: y0, a: ang, v: 3.2 + Math.random() * 1.2, b: b, t: 0 };
  }
  function stepFlock(dt) {
    if (!flock) { nextFlock -= dt; if (nextFlock <= 0) newFlock(); return; }
    var f = flock; f.t += dt; f.a += Math.sin(f.t * .4) * .0015; f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt;
    if (f.x < -8 || f.x > 108 || f.y < -6 || f.y > 100 / AR + 6) { flock = null; nextFlock = 28 + Math.random() * 30; }
  }
  function mouette(c, x, y, span, flap) { // silhouette pleine (vue oblique, de trois quarts dessus) : ailes en « M », bord de fuite courbe
    var tip = flap * span * .3, peak = -span * .42 + flap * span * .22, tr = span * .3;
    c.beginPath(); c.moveTo(x - span, y + tip);
    c.quadraticCurveTo(x - span * .5, y + peak, x - span * .1, y);
    c.quadraticCurveTo(x, y - span * .1, x + span * .1, y);
    c.quadraticCurveTo(x + span * .5, y + peak, x + span, y + tip);
    c.quadraticCurveTo(x + span * .48, y + peak + tr, x, y + span * .22);
    c.quadraticCurveTo(x - span * .48, y + peak + tr, x - span, y + tip);
    c.fill();
    return tip;
  }
  function drawFlock() {
    if (!flock) return;
    var f = flock, c = cx, ca = Math.cos(f.a), sa = Math.sin(f.a), P = [];
    for (var i = 0; i < f.b.length; i++) {
      var q = f.b[i], x = (f.x + q.dx * ca - q.dy * sa) * U, y = (f.y + q.dx * sa + q.dy * ca) * U;
      var cyc = (f.t * 1.6 + q.ph / 6.28) % 3, flap = cyc < 1.2 ? Math.sin(cyc / 1.2 * 6.28 * 2) : .15; // quelques battements, puis plané
      P.push([x, y, 4.3 * q.s * dpr, flap]);
    }
    // l'ombre sur l'eau, loin dessous (les oiseaux volent haut), puis les oiseaux : blanc cassé, extrémités des ailes grises
    c.globalAlpha = 1; c.fillStyle = "rgba(2,14,30,.17)";
    for (i = 0; i < P.length; i++) mouette(c, P[i][0] - 9 * dpr, P[i][1] - 6 * dpr, P[i][2], P[i][3]);
    for (i = 0; i < P.length; i++) {
      var p = P[i], sp = p[2];
      c.fillStyle = "rgba(246,243,236,.95)"; var tp = mouette(c, p[0], p[1], sp, p[3]);
      c.strokeStyle = "rgba(48,54,62,.85)"; c.lineWidth = .9 * dpr; c.beginPath();
      c.moveTo(p[0] - sp, p[1] + tp); c.lineTo(p[0] - sp * .8, p[1] + tp * .7 + (-sp * .42 + p[3] * sp * .22) * .18);
      c.moveTo(p[0] + sp, p[1] + tp); c.lineTo(p[0] + sp * .8, p[1] + tp * .7 + (-sp * .42 + p[3] * sp * .22) * .18); c.stroke();
    }
  }

  /* ---- boucle */
  var tm = 0, last = 0, raf = 0, gAcc = 0, GRATE = 40, cost = 0, nf = 0; // étincelles par seconde ; coût du dessin (contrôle)
  function sim(dt) {
    tm += dt;
    for (var i = 0; i < boats.length; i++) boats[i].step(dt, tm);
    stepFlock(dt);
    gAcc += dt * GRATE; while (gAcc >= 1) { gAcc--; glint(tm); }
  }
  function draw() {
    var c = cx; c.clearRect(0, 0, ww, wh);
    drawGlints(tm);
    drawParts(tm);
    for (var a = 0; a < anchors.length; a++) { // au mouillage : le bateau tire doucement sur son ancre
      var m = anchors[a]; drawBoat(SPR[m.s] || SPR[m.k], m.x * U, m.y * U, m.h + Math.sin(tm * .5 + m.ph) * .08, false);
    }
    for (var i = 0; i < boats.length; i++) { var b = boats[i]; drawBoat(SPR[b.spr] || SPR[b.kind], b.x * U, b.y * U, b.h, b.kind === "yacht" && !ATL); }
    drawFlock();
  }
  function actif() {
    return ok && !reduce.matches && !pausePref() && !D.hidden && (B.getAttribute("data-lvl") || "0") === "0" && !B.classList.contains("busy") &&
      !(W.AdoraJeu && W.AdoraJeu.isOpen && W.AdoraJeu.isOpen());
  }
  function loop(t) {
    raf = 0;
    if (!actif()) { cv.classList.toggle("off", reduce.matches || pausePref()); return; }
    var dt = last ? Math.min(.05, (t - last) / 1000) : 1 / 60; last = t;
    var t0 = performance.now(); sim(dt); draw(); cost += performance.now() - t0; nf++;
    raf = requestAnimationFrame(loop);
  }
  function relance() { if (!raf && actif()) { last = 0; cv.classList.remove("off"); raf = requestAnimationFrame(loop); } }
  new MutationObserver(relance).observe(B, { attributes: true, attributeFilter: ["class", "data-lvl"] });
  D.addEventListener("visibilitychange", relance);
  if (reduce.addEventListener) reduce.addEventListener("change", relance);
  setInterval(relance, 1000); // bouton « animations en pause », fermeture du jeu
  if (W.ResizeObserver) new ResizeObserver(function () { taille(); if (ok && !raf) draw(); }).observe(world); else W.addEventListener("resize", taille);

  W.AdoraVie = { _place: function (id) { DBG = id ? { id: id, r: [] } : null; placeLabels(); var o = DBG; DBG = null; return o; }, _flock: function (x, y) { newFlock(); flock.x = x; flock.y = y; }, _n: function () { return { bateaux: boats.length, mouillage: anchors.length, ecume: parts.length, reflets: glints.length, actif: actif(), boucle: !!raf, ms: nf ? +(cost / nf).toFixed(3) : 0, images: nf }; } }; // pour les contrôles

  var planche = Promise.all([
    fetch(ROOT + "media/flotte.json?v=" + MV).then(function (r) { return r.json(); }),
    new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = ROOT + "media/flotte.webp?v=" + MV; })
  ]).then(function (a) { return { meta: a[0], img: a[1] }; }, function () { return null; });
  Promise.all([fetch(ROOT + "media/vie.json?v=" + MV).then(function (r) { return r.json(); }), planche]).then(function (A) {
    var V = A[0]; ATL = A[1]; if (ATL) dpr = 0;
    G = V.glints;
    taille(); if (!SPR.foam) { dpr = dpr || 1; sprites(); }
    V.routes.forEach(function (r) { var R = prep(r); for (var k = 0; k < (r.n || 1); k++) boats.push(new Boat(R, r.t, k, !!r.convoi)); });
    (V.anchors || []).forEach(function (a) { anchors.push({ x: a[0], y: a[1] / AR, k: a[2], s: variante(a[2]), h: a[3], ph: Math.random() * 6.28 }); });
    for (var s = 0; s < 300; s++) sim(.1); // 30 s d'avance : à l'arrivée, les bateaux sont déjà en route, sillage compris
    glints.length = 0;
    ok = true; draw(); relance();
  }).catch(function () {});
})();
