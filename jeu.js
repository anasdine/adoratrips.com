/* Adora Tourism — le mini-jeu jet ski (chargé seulement à la première ouverture). Sans dépendance.
   On pilote un jet ski sur la vraie vue du large : doigt ou souris maintenus là où l'on veut aller, ou flèches du clavier.
   La côte est lue dans media/large-eau.png (masque eau / terre, explorer/jetski/masque.py) : on rebondit sur les rochers.
   Deux modes :
   - « Le défi des bouées » (arcade) : le chrono se vide, chaque bouée rajoute du temps et la suivante apparaît plus loin
     (chemin calculé sur l'eau). Combo qui multiplie les points, perles qui tracent la route, bidons turbo, long-tails qui
     traversent (−2 s si on les touche, bonus si on les frôle), niveaux, sons, record et médailles, rejouer en une touche.
   - « La balade des îles » : une bouée par excursion (explorer/jetski/ports.py) ; en passant près, la fiche de l'île
     s'affiche, avec « Plonger ici » qui ouvre l'excursion. Tour complet chronométré ; la balade reprend au retour. */
(function () {
  "use strict";
  var H = window.AdoraHost, D = document, W = window;
  var tr = H.tr, EN = H.en, ROOT = H.root || "";
  var MW = 3840, MH = 2144;                         // unités du monde = pixels de large-d.webp
  var C = { navy: "#0b1b3a", ink: "#050d1f", cream: "#f3ecdf", sand: "#f2c98f", lagoon: "#62e6d3", coral: "#ff8f6b", gold: "#ffd27a" };
  // bouées des excursions, en % de la vue du large (générées par explorer/jetski/ports.py)
  var PORTS = { "jet-ski": [44.69, 38.99], "khai": [41.77, 66.98], "coral": [26.15, 62.87], "raya": [14.27, 87.13], "boxe": [17.81, 45.34], "kerchor": [23.44, 35.63], "peche": [54.9, 71.83], "phi-phi": [85.94, 73.69], "james-bond": [52.19, 14.74], "hong": [65.94, 12.87], "similan": [6.5, 30.0], "surin": [5.0, 15.0] };
  var LAND = { kerchor: 1, boxe: 1 }, FAR = { similan: 1, surin: 1 };
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var reduce = W.matchMedia && W.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var serif = (getComputedStyle(D.documentElement).getPropertyValue("--serif") || "Georgia, serif").trim();
  var SANS = "500 11px system-ui,-apple-system,sans-serif";

  /* ------------------------------------------------------------ l'écran */
  var css = D.createElement("style");
  css.textContent = [
    ".jeu{position:fixed;inset:0;z-index:95;background:" + C.ink + ";opacity:0;transition:opacity .45s ease;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}",
    ".jeu.on{opacity:1}.jeu>canvas{position:absolute;inset:0;width:100%;height:100%;display:block;outline:none}",
    ".jeu::after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%,transparent 55%,rgba(5,13,31,.42))}",
    ".j-hud{position:absolute;left:0;right:0;top:0;z-index:2;display:flex;gap:26px;align-items:flex-end;padding:18px 120px 26px clamp(18px,3vw,40px);pointer-events:none;background:linear-gradient(to bottom,rgba(5,13,31,.6),transparent);transition:opacity .4s}",
    ".j-hud span{display:flex;flex-direction:column;gap:3px;position:relative}.j-hud small{font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:" + C.sand + "}",
    ".j-hud b{font:400 32px/1 " + serif + ";color:" + C.cream + ";font-variant-numeric:tabular-nums;transition:color .2s}.j-hud b i{font-style:normal;font-size:.55em;color:rgba(243,236,223,.55);margin-left:2px}",
    ".jeu.intro .j-hud,.jeu.intro .j-isle{opacity:0}",
    ".jeu:not(.m-defi) .j-hud-d,.jeu.m-defi .j-hud-b{display:none}.j-hud-d{align-items:flex-start}",
    ".j-hud-d .j-sc{font-size:40px;min-width:3.2em}.j-hud-d .j-t{min-width:2.6em}",
    ".j-bar{display:block;width:96px;height:3px;margin-top:6px;background:rgba(243,236,223,.18);border-radius:2px;overflow:hidden}.j-bar>i{display:block;height:100%;width:100%;background:" + C.lagoon + ";transform-origin:0 50%;transition:background .3s}",
    ".j-hud-d .low b.j-t{color:" + C.coral + ";animation:jpl .5s ease-in-out infinite alternate}.j-hud-d .low .j-bar>i{background:" + C.coral + "}",
    "@keyframes jpl{to{transform:scale(1.12)}}",
    ".j-cb{color:" + C.gold + "!important}.j-cb.up{animation:jup .35s cubic-bezier(.2,.8,.2,1)}@keyframes jup{0%{transform:scale(1.5)}100%{transform:scale(1)}}",
    ".j-x,.j-snd{position:absolute;top:14px;z-index:4;width:40px;height:40px;border:1px solid rgba(243,236,223,.3);border-radius:50%;font-size:22px;line-height:1;color:" + C.cream + ";background:rgba(5,13,31,.45);cursor:pointer;display:grid;place-items:center;padding:0}",
    ".j-x{right:14px}.j-snd{right:62px;font-size:15px}.j-snd svg{width:18px;height:18px}.j-snd[aria-pressed=false] .on,.j-snd[aria-pressed=true] .off{display:none}",
    ".j-x:hover,.j-snd:hover{background:" + C.cream + ";color:" + C.ink + "}",
    ".j-card{position:absolute;left:50%;top:50%;z-index:3;transform:translate(-50%,-50%);width:min(480px,calc(100vw - 32px));max-height:calc(100% - 32px);overflow:auto;padding:30px 30px 26px;background:rgba(11,27,58,.93);border:1px solid rgba(243,236,223,.14);box-shadow:0 30px 80px rgba(0,0,0,.45);text-align:left;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}",
    ".j-card:not([hidden]){animation:jin .45s cubic-bezier(.2,.8,.2,1)}@keyframes jin{from{opacity:0;transform:translate(-50%,-46%)}}",
    ".j-card .eyebrow{margin:0 0 8px}.j-card h2{margin:0 0 12px;font:400 clamp(38px,6vw,54px)/1 " + serif + ";letter-spacing:-.01em}",
    ".j-card p{margin:0 0 14px;color:rgba(243,236,223,.74);font-size:14.5px;line-height:1.5}.j-card .j-big{font:400 76px/1 " + serif + ";color:" + C.cream + ";margin:2px 0 6px;font-variant-numeric:tabular-nums}",
    ".j-rules{list-style:none;margin:0 0 20px;padding:0;display:grid;gap:9px;font-size:13.5px;color:rgba(243,236,223,.82)}",
    ".j-rules li{display:flex;gap:12px;align-items:baseline}.j-rules b{flex:none;width:20px;color:" + C.sand + ";font:400 18px/1 " + serif + "}",
    ".j-btns{display:flex;flex-wrap:wrap;gap:10px}.j-btns button[disabled]{opacity:.5;cursor:wait}",
    ".j-recl{font-size:12px!important;letter-spacing:.18em;text-transform:uppercase;color:" + C.sand + "!important;margin:-4px 0 16px!important}",
    ".j-medal{display:inline-flex;align-items:center;gap:10px;margin:4px 0 10px;font:400 26px/1 " + serif + ";color:" + C.cream + "}",
    ".j-medal i{width:30px;height:30px;border-radius:50%;flex:none;box-shadow:inset 0 -3px 0 rgba(0,0,0,.18),0 0 0 3px rgba(243,236,223,.12)}",
    ".j-stats{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 14px;font-size:13px;color:rgba(243,236,223,.7)}.j-stats b{color:" + C.cream + ";font-weight:500}",
    ".j-promo{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:16px 0 0;padding:12px 0 0;border-top:1px solid rgba(243,236,223,.12);font-size:13px;color:rgba(243,236,223,.72)}",
    ".j-promo button{background:none;border:0;padding:4px 0;color:" + C.sand + ";font:500 12px system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;white-space:nowrap}.j-promo button:hover{color:" + C.cream + "}",
    ".j-key{font-size:11px;color:rgba(243,236,223,.45);margin:12px 0 0!important}",
    ".j-isle{position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));z-index:3;transform:translate(-50%,14px);width:min(400px,calc(100vw - 24px));padding:16px 18px 16px 20px;display:grid;grid-template-columns:1fr auto;gap:4px 16px;align-items:center;",
    "background:rgba(11,27,58,.92);border:1px solid rgba(243,236,223,.16);border-left:2px solid " + C.sand + ";box-shadow:0 18px 50px rgba(0,0,0,.4);opacity:0;pointer-events:none;transition:opacity .3s ease,transform .35s cubic-bezier(.2,.8,.2,1)}",
    ".j-isle.on{opacity:1;transform:translate(-50%,0)}.j-isle.on .j-dive{pointer-events:auto}",
    ".j-isle .ek{grid-column:1/-1;font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:" + C.sand + "}",
    ".j-isle h3{grid-column:1;margin:2px 0 0;font:400 28px/1.05 " + serif + ";color:" + C.cream + "}.j-isle .rp{grid-column:1;margin:0;font-size:12.5px;color:rgba(243,236,223,.66)}",
    ".j-isle .px{grid-column:1;font-size:13px;color:" + C.cream + "}.j-isle .px small{color:" + C.sand + "}",
    ".j-isle .btn-main{grid-column:2;grid-row:2/5;white-space:nowrap}",
    ".j-help{position:absolute;left:50%;top:calc(50% + 64px);z-index:2;transform:translateX(-50%);margin:0;padding:9px 16px;border-radius:40px;background:rgba(5,13,31,.62);color:" + C.cream + ";font-size:13px;white-space:nowrap;opacity:0;transition:opacity .4s;pointer-events:none}",
    ".j-help.on{opacity:1}",
    ".j-pop{position:absolute;left:50%;top:19%;z-index:2;transform:translate(-50%,8px);margin:0;font:italic 400 30px/1.1 " + serif + ";color:" + C.cream + ";text-align:center;opacity:0;transition:opacity .35s,transform .5s cubic-bezier(.2,.8,.2,1);pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.55)}",
    ".j-pop.on{opacity:1;transform:translate(-50%,0)}.j-pop small{display:block;margin-top:6px;font:500 10px/1 system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;font-style:normal;color:" + C.sand + "}",
    ".j-pop.big{font-size:44px}",
    ".j-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}",
    "@media (max-width:600px){.j-hud{gap:14px;padding:14px 100px 22px 14px}.j-hud b{font-size:24px}.j-hud-d .j-sc{font-size:30px;min-width:2.6em}.j-bar{width:64px}.j-hud-d .j-rec{display:none}",
    ".j-card{padding:24px 20px 20px}.j-card .j-big{font-size:62px}.j-isle h3{font-size:24px}.j-pop{font-size:24px;top:15%}.j-pop.big{font-size:34px}}"
  ].join("");
  D.head.appendChild(css);

  var box = D.createElement("div");
  box.className = "jeu intro m-defi"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", tr("Le jet ski : mini-jeu", "The jet ski mini-game"));
  var NB = Object.keys(PORTS).length;
  var SVG_ON = '<svg class="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  var SVG_OFF = '<svg class="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  box.innerHTML =
    '<canvas aria-hidden="true"></canvas>' +
    // tableau de bord du défi
    '<div class="j-hud j-hud-d"><span><small>' + tr("Score", "Score") + '</small><b class="j-sc">0</b></span>' +
    '<span class="j-tbox"><small>' + tr("Chrono", "Time") + '</small><b class="j-t">0</b><i class="j-bar"><i></i></i></span>' +
    '<span><small>' + tr("Combo", "Combo") + '</small><b class="j-cb">×1</b><i class="j-bar j-cbar"><i></i></i></span>' +
    '<span class="j-rec"><small>' + tr("Record", "Best") + '</small><b class="j-bs">–</b></span></div>' +
    // tableau de bord de la balade
    '<div class="j-hud j-hud-b"><span><small>' + tr("Bouées", "Buoys") + '</small><b class="j-n">0<i>/' + NB + '</i></b></span>' +
    '<span><small>' + tr("Chrono", "Time") + '</small><b class="j-tm">0:00</b></span><span><small>' + tr("Record", "Best") + '</small><b class="j-best">–</b></span></div>' +
    '<button class="j-snd" type="button" aria-pressed="true" aria-label="' + tr("Son", "Sound") + '">' + SVG_ON + SVG_OFF + '</button>' +
    '<button class="j-x" type="button" aria-label="' + tr("Fermer le jeu", "Close the game") + '">×</button>' +
    '<p class="j-pop"></p><p class="j-help"></p>' +
    '<div class="j-isle" aria-live="polite"><span class="ek"></span><h3></h3><p class="rp"></p><span class="px"></span>' +
    '<button class="btn-main j-dive" type="button">' + tr("Plonger ici →", "Dive in here →") + '</button></div>' +
    // accueil
    '<div class="j-card j-start"><p class="eyebrow">' + tr("Mini-jeu · la carte en jet ski", "Mini-game · the map by jet ski") + '</p><h2>' + tr("Le défi des bouées", "Buoy rush") + '</h2>' +
    '<p>' + tr("Foncez de bouée en bouée sur la vraie carte de la mer d'Andaman, avant la fin du chrono.", "Race from buoy to buoy across the real map of the Andaman Sea, before the clock runs out.") + '</p>' +
    '<ul class="j-rules"><li><b>1</b><span class="j-how"></span></li>' +
    '<li><b>2</b><span>' + tr("Chaque bouée rajoute du temps. Enchaînez vite : le combo multiplie vos points.", "Every buoy adds time. Chain them fast: your combo multiplies the points.") + '</span></li>' +
    '<li><b>3</b><span>' + tr("Perles = points, bidon turbo = vitesse. Évitez les long-tails : −2 s ; frôlez-les : bonus !", "Pearls = points, turbo can = speed. Dodge the longtail boats: −2 s; skim past them: bonus!") + '</span></li></ul>' +
    '<p class="j-recl" hidden></p>' +
    '<div class="j-btns"><button class="btn-main j-go" type="button" disabled>' + tr("Chargement…", "Loading…") + '</button>' +
    '<button class="btn-ghost j-bal" type="button" disabled>' + tr("Balade des îles", "Island cruise") + '</button></div></div>' +
    // fin du défi
    '<div class="j-card j-over" hidden><p class="eyebrow j-ov-t">' + tr("Temps écoulé !", "Time's up!") + '</p><p class="j-big j-ov-sc">0</p>' +
    '<p class="j-medal"><i></i><span></span></p><p class="j-stats"></p><p class="j-ov-rec"></p>' +
    '<div class="j-btns"><button class="btn-main j-replay" type="button">' + tr("Rejouer", "Play again") + '</button>' +
    '<button class="btn-ghost j-bal2" type="button">' + tr("Balade des îles", "Island cruise") + '</button><button class="btn-ghost j-close" type="button">' + tr("Retour au site", "Back to the site") + '</button></div>' +
    '<p class="j-key">' + tr("Espace ou Entrée : rejouer tout de suite", "Space or Enter: play again right away") + '</p>' +
    '<div class="j-promo"><span class="j-promo-t"></span><button class="j-promo-go" type="button">' + tr("Voir l'excursion →", "See the trip →") + '</button></div></div>' +
    // fin de la balade
    '<div class="j-card j-end" hidden><p class="eyebrow">' + tr("Tour des îles bouclé", "Island tour complete") + '</p><p class="j-big j-fin">0:00</p><h2 class="j-rang"></h2>' +
    '<p class="j-rec2"></p><div class="j-btns"><button class="btn-main j-again" type="button">' + tr("Rejouer", "Play again") + '</button>' +
    '<button class="btn-ghost j-roam" type="button">' + tr("Continuer la balade", "Keep cruising") + '</button><button class="btn-ghost j-defi" type="button">' + tr("Le défi des bouées", "Buoy rush") + '</button>' +
    '<button class="btn-ghost j-close" type="button">' + tr("Retour au site", "Back to the site") + '</button></div></div>' +
    '<p class="j-sr" aria-live="polite"></p>';
  D.body.appendChild(box);
  var cv = box.querySelector("canvas"), ctx = cv.getContext("2d", { alpha: false });
  var $ = function (s) { return box.querySelector(s); };
  var elN = $(".j-n"), elTm = $(".j-tm"), elBest = $(".j-best"), elPop = $(".j-pop"), elHelp = $(".j-help"), elSr = $(".j-sr");
  var cStart = $(".j-start"), cEnd = $(".j-end"), cOver = $(".j-over"), elIsle = $(".j-isle"), btnGo = $(".j-go"), btnBal = $(".j-bal");
  var elSc = $(".j-sc"), elT = $(".j-t"), elTbox = $(".j-tbox"), elTbar = $(".j-tbox .j-bar>i"), elCb = $(".j-cb"), elCbar = $(".j-cbar>i"), elBs = $(".j-bs"), btnSnd = $(".j-snd");
  var touchUI = W.matchMedia && W.matchMedia("(hover: none)").matches;
  $(".j-how").textContent = touchUI ? tr("Gardez le doigt sur l'écran là où vous voulez aller : le jet ski y file.", "Keep your finger on the screen where you want to go: the jet ski heads there.")
    : tr("Maintenez le clic là où vous voulez aller, ou pilotez avec les flèches du clavier.", "Hold the mouse button where you want to go, or steer with the arrow keys.");

  /* ------------------------------------------------------------ la carte et la côte */
  var img = null, mini = null, M = null, E = null, E4 = null, DIST = null, PAR = null, Q = null, GW = 0, GH = 0, CX = 8, CY = 8, ready = false;
  function loadImg(src) { return new Promise(function (res, rej) { var i = new Image(); i.decoding = "async"; i.onload = function () { (i.decode ? i.decode() : Promise.resolve()).then(function () { res(i); }, function () { res(i); }); }; i.onerror = rej; i.src = src; }); }
  function mapSrc() {
    var big = W.innerWidth > 900 && (W.devicePixelRatio || 1) >= 1.5;
    return ROOT + "media/" + (big ? "large-jeu.webp" : "large-d.webp");
  }
  function load() {
    if (load.p) return load.p;
    load.p = Promise.all([loadImg(mapSrc()), loadImg(ROOT + "media/large-eau.png")]).then(function (r) {
      img = r[0];
      var m = r[1], c = D.createElement("canvas"); c.width = m.width; c.height = m.height;
      var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(m, 0, 0);
      var d = g.getImageData(0, 0, m.width, m.height).data;
      GW = m.width; GH = m.height; CX = MW / GW; CY = MH / GH; M = new Uint8Array(GW * GH);
      for (var i = 0; i < M.length; i++) M[i] = d[i * 4] > 127 ? 1 : 0;
      E = erode(M, 2); E4 = erode(M, 5);               // eau navigable (marge 16 u) et eau bien dégagée (pour poser les bouées)
      DIST = new Int32Array(GW * GH); PAR = new Int32Array(GW * GH); Q = new Int32Array(GW * GH);
      paintMini(); ready = true; if (!started) home();
      btnGo.disabled = btnBal.disabled = false; btnGo.textContent = tr("Jouer →", "Play →");
    }).catch(function () { btnGo.textContent = tr("Carte indisponible", "Map unavailable"); });
    return load.p;
  }
  function erode(src, r) {                           // une case reste « eau » si toutes les cases à moins de r le sont (filtre min séparable)
    var a = new Uint8Array(GW * GH), b = new Uint8Array(GW * GH), x, y, k, ok;
    for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) { ok = 1; for (k = -r; k <= r && ok; k++) { var X = x + k; if (X < 0 || X >= GW || !src[y * GW + X]) ok = 0; } a[y * GW + x] = ok; }
    for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) { ok = 1; for (k = -r; k <= r && ok; k++) { var Y = y + k; if (Y < 0 || Y >= GH || !a[Y * GW + x]) ok = 0; } b[y * GW + x] = ok; }
    return b;
  }
  function clear(x0, y0, x1, y1) {                 // la ligne droite entre deux points reste-t-elle sur l'eau (avec une marge) ?
    for (var t = 0; t <= 1.0001; t += .05) { var x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (!water(x, y) || !water(x + 24, y) || !water(x - 24, y) || !water(x, y + 24) || !water(x, y - 24)) return false; }
    return true;
  }
  function water(x, y) {
    if (x < 6 || y < 6 || x > MW - 6 || y > MH - 6) return false;
    return M[((y / CY) | 0) * GW + ((x / CX) | 0)] === 1;
  }
  // plus courts chemins sur l'eau depuis un point (largeur d'abord, 8 voisins) : pour placer la bouée suivante à une vraie distance
  var NX = [1, -1, 0, 0, 1, 1, -1, -1], NY = [0, 0, 1, -1, 1, -1, 1, -1];
  function nearestE(x, y) {
    var cx = (x / CX) | 0, cy = (y / CY) | 0;
    for (var r = 0; r < 16; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      var X = cx + dx, Y = cy + dy; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue;
      if (E[Y * GW + X]) return Y * GW + X;
    }
    return -1;
  }
  function bfs(x, y) {
    DIST.fill(-1);
    var c0 = nearestE(x, y); if (c0 < 0) return -1;
    var qh = 0, qt = 0; Q[qt++] = c0; DIST[c0] = 0; PAR[c0] = -1;
    while (qh < qt) {
      var c = Q[qh++], cx = c % GW, cy = (c / GW) | 0, d = DIST[c] + 1;
      for (var k = 0; k < 8; k++) {
        var nx = cx + NX[k], ny = cy + NY[k]; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        var nc = ny * GW + nx; if (DIST[nc] >= 0 || !E[nc]) continue;
        DIST[nc] = d; PAR[nc] = c; Q[qt++] = nc;
      }
    }
    return c0;
  }
  function cellXY(c) { return [(c % GW + .5) * CX, (((c / GW) | 0) + .5) * CY]; }

  /* ------------------------------------------------------------ état */
  var w = 0, h = 0, dpr = 1, z = 1, zPlay = 1, zCover = 1, sk = 1;
  var raf = 0, last = 0, now = 0, opened = false, paused = false, playing = false, started = false, timing = false, roam = false, mode = "defi";
  var cam = { x: MW / 2, y: MH / 2 }, tween = null, shake = 0, flash = 0;
  var S = { x: 0, y: 0, vx: 0, vy: 0, a: .9, thr: 0, turn: 0 };
  var buoys = [], visited = {}, nVisited = 0, elapsed = 0, best = +(store.get("adora-jetski-best") || 0);
  var keys = {}, ptr = { on: false, x: 0, y: 0 }, near = null, warmed = {};
  var foam = [], drops = [], trail = [], glints = [], pops = 0;
  // le défi
  var DF = { best: +(store.get("adora-jetski-defi") || 0), run: false, over: false, ending: 0, score: 0, disp: 0, time: 0, n: 0, combo: 1, cg: 0, boost: 0, inv: 0,
    target: null, path: [], pearls: [], cans: [], boats: [], floats: [], nextCan: 0, streak: 0, streakT: 0, lastTick: 0, st: { p: 0, mc: 1, nm: 0, hits: 0 } };
  Object.keys(PORTS).forEach(function (id) {
    var e = H.exc(id); if (!e) return;
    buoys.push({ id: id, x: PORTS[id][0] / 100 * MW, y: PORTS[id][1] / 100 * MH, e: e, ph: Math.random(), name: e.nom });
  });
  elBest.textContent = best ? fmt(best) : "–";
  elBs.textContent = DF.best ? num(DF.best) : "–";
  function fmt(t) { var s = Math.floor(t); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function num(n) { return Math.round(n).toLocaleString(EN ? "en-US" : "fr-FR"); }
  function sec(t) { return t.toFixed(1).replace(".", EN ? "." : ","); }
  function idle(f) { if (W.requestIdleCallback) W.requestIdleCallback(f, { timeout: 1500 }); else setTimeout(f, 200); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function home() {
    var bx = PORTS["jet-ski"][0] / 100 * MW, by = PORTS["jet-ski"][1] / 100 * MH, o = [[0, -170], [-150, -110], [150, -110], [170, 0], [0, 170]];
    S.x = bx; S.y = by;
    for (var i = 0; i < o.length; i++) if (!M || clear(bx + o[i][0], by + o[i][1], bx, by)) { S.x = bx + o[i][0]; S.y = by + o[i][1]; break; }
    S.vx = S.vy = 0; S.a = Math.atan2(by - S.y, bx - S.x) || 1.15;
  }
  home();

  function resize() {
    dpr = Math.min(2, W.devicePixelRatio || 1);
    w = box.clientWidth; h = box.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    zCover = Math.max(w / MW, h / MH);
    zPlay = Math.max(zCover * 1.25, clamp(Math.max(w, h) / 1500, .5, 1.05));
    if (!tween) z = playing || started ? zPlay : zCover;
    sk = Math.max(1, 24 / (30 * zPlay));            // le jet ski garde au moins ~24 px à l'écran (téléphone)
    if (ready) paintMini();
  }
  function clampCam() {
    var hw = w / z / 2, hh = h / z / 2;
    cam.x = hw * 2 >= MW ? MW / 2 : clamp(cam.x, hw, MW - hw);
    cam.y = hh * 2 >= MH ? MH / 2 : clamp(cam.y, hh, MH - hh);
  }

  /* ------------------------------------------------------------ le son (synthétisé, aucun fichier) */
  var SND = { on: store.get("adora-jetski-son") !== "0", ac: null, out: null, eng: null, engG: null, engF: null };
  btnSnd.setAttribute("aria-pressed", String(SND.on));
  function audio() {
    if (SND.ac || !SND.on) { if (SND.ac && SND.ac.state === "suspended") SND.ac.resume(); return; }
    try {
      var A = W.AudioContext || W.webkitAudioContext; if (!A) return;
      var ac = new A(); SND.ac = ac; SND.out = ac.createGain(); SND.out.gain.value = .55; SND.out.connect(ac.destination);
      // moteur : dent de scie filtrée, très discrète, qui monte avec la vitesse
      SND.eng = ac.createOscillator(); SND.eng.type = "sawtooth"; SND.eng.frequency.value = 48;
      SND.engF = ac.createBiquadFilter(); SND.engF.type = "lowpass"; SND.engF.frequency.value = 320;
      SND.engG = ac.createGain(); SND.engG.gain.value = 0;
      SND.eng.connect(SND.engF); SND.engF.connect(SND.engG); SND.engG.connect(SND.out); SND.eng.start();
    } catch (e) { SND.ac = null; }
  }
  function beep(f, d, type, g, f2, delay) {
    var ac = SND.ac; if (!ac || !SND.on) return;
    var t = ac.currentTime + (delay || 0), o = ac.createOscillator(), v = ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g || .15, t + .008); v.gain.exponentialRampToValueAtTime(.0008, t + d);
    o.connect(v); v.connect(SND.out); o.start(t); o.stop(t + d + .02);
  }
  var NOISE = null;
  function noise(d, g, fq, q, delay) {
    var ac = SND.ac; if (!ac || !SND.on) return;
    if (!NOISE) { NOISE = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var a = NOISE.getChannelData(0); for (var i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    var t = ac.currentTime + (delay || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = NOISE; f.type = "bandpass"; f.frequency.value = fq || 1000; f.Q.value = q || .8;
    v.gain.setValueAtTime(g || .2, t); v.gain.exponentialRampToValueAtTime(.0008, t + d);
    s.connect(f); f.connect(v); v.connect(SND.out); s.start(t); s.stop(t + d + .02);
  }
  function engine(spd) {
    if (!SND.ac) return;
    var t = SND.ac.currentTime, on = SND.on && playing && !DF.over && opened;
    SND.engG.gain.setTargetAtTime(on ? .012 + .03 * Math.min(1, spd / 320) + (DF.boost > 0 ? .02 : 0) : 0, t, .08);
    SND.eng.frequency.setTargetAtTime(42 + spd * .22 + (DF.boost > 0 ? 30 : 0), t, .1);
    SND.engF.frequency.setTargetAtTime(260 + spd * 1.4, t, .1);
  }
  var SFX = {
    buoy: function (c) { var k = Math.pow(2, Math.min(c, 8) / 12); beep(660 * k, .16, "triangle", .2); beep(990 * k, .22, "triangle", .16, 0, .07); },
    pearl: function (s) { beep(1250 * Math.pow(2, Math.min(s, 12) / 24), .09, "sine", .09); },
    turbo: function () { noise(.7, .22, 900, .6); beep(180, .55, "sawtooth", .05, 720); },
    crash: function () { noise(.4, .45, 260, .7); beep(120, .3, "square", .1, 50); },
    skim: function () { noise(.22, .14, 2600, 1.2); beep(1500, .12, "sine", .05, 2100); },
    tick: function () { beep(1046, .05, "square", .035); },
    level: function () { [523, 659, 784, 1046].forEach(function (f, i) { beep(f, .2, "triangle", .14, 0, i * .07); }); },
    over: function () { beep(440, .7, "triangle", .16, 196); beep(330, .8, "sine", .1, 147, .12); },
    record: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { beep(f, .28, "triangle", .14, 0, .5 + i * .09); }); }
  };

  /* ------------------------------------------------------------ mini-carte (peinte une fois) */
  var MINI = { w: 0, h: 0, x: 0, y: 0 };
  function paintMini() {
    var mw = w < 600 ? 112 : 168, mh = Math.round(mw * MH / MW);
    MINI.w = mw; MINI.h = mh; MINI.x = w - mw - (w < 600 ? 12 : 22); MINI.y = w < 600 ? 66 : h - mh - 22;
    mini = D.createElement("canvas"); mini.width = Math.round(mw * dpr); mini.height = Math.round(mh * dpr);
    var g = mini.getContext("2d"); g.drawImage(img, 0, 0, mini.width, mini.height);
    g.fillStyle = "rgba(5,13,31,.25)"; g.fillRect(0, 0, mini.width, mini.height);
  }

  /* ------------------------------------------------------------ le défi : bouées, perles, turbo, long-tails */
  function allowance(len) {                          // temps donné pour atteindre une bouée : de large à serré au fil des bouées
    var fac = Math.max(.86, 1.55 - DF.n * .04);   // vers la 25e bouée, même un pilote parfait ne gagne plus de temps
    return len / (310 * .8) * fac + Math.max(.45, 1.3 - DF.n * .045);
  }
  function spawnTarget(first) {
    var t0 = performance.now(); spawnCore(first); DF.pmax = Math.max(DF.pmax || 0, performance.now() - t0);
  }
  function spawnCore(first) {
    var c0 = bfs(S.x, S.y); if (c0 < 0) { unstick(); c0 = bfs(S.x, S.y); if (c0 < 0) return; }
    var n = DF.n, dmin = Math.min(1250, (first ? 300 : 420) + 30 * n), dmax = Math.min(2000, (first ? 560 : 760) + 46 * n), cand = [], i, step = CX * 1.12;
    for (var tries = 0; tries < 4 && !cand.length; tries++) {
      for (i = 0; i < DIST.length; i += 2) { var d = DIST[i]; if (d < 0 || !E4[i]) continue; var wd = d * step; if (wd >= dmin && wd <= dmax) cand.push(i); }
      dmin *= .6; dmax *= 1.3;
    }
    if (!cand.length) for (i = 0; i < DIST.length; i++) if (DIST[i] > 20) cand.push(i);
    var c = cand[(Math.random() * cand.length) | 0], p = cellXY(c), path = [], len = 0, q = c, prev = null;
    while (q >= 0) { var xy = cellXY(q); if (prev) len += Math.hypot(xy[0] - prev[0], xy[1] - prev[1]); path.push(xy); prev = xy; q = PAR[q]; }
    path.reverse();
    DF.target = { x: p[0], y: p[1], born: now, ph: Math.random(), len: len };
    DF.path = path;
    var add = allowance(len);
    DF.time = Math.min(20, (first ? 4.5 : DF.time) + add);
    // les perles tracent la route (par grappes), un peu de ballant de part et d'autre
    for (i = 0; i < DF.pearls.length; i++) if (!DF.pearls[i].die) DF.pearls[i].die = now + .7;   // les perles de la route précédente s'effacent
    var acc = 0, put = 0, on = Math.random() < .5, run = 0;
    for (i = 1; i < path.length && put < 18; i++) {
      var a = path[i - 1], b = path[i], sl = Math.hypot(b[0] - a[0], b[1] - a[1]); acc += sl; run += sl;
      if (run > (on ? 230 : 150)) { on = !on; run = 0; }
      if (!on || acc < 120 || len - acc < 110 || acc % 44 > sl) continue;
      var j = Math.min(path.length - 1, i + 3), k = Math.max(0, i - 3), dx = path[j][0] - path[k][0], dy = path[j][1] - path[k][1], dl = Math.hypot(dx, dy) || 1;
      var off = Math.sin(acc / 85) * 24, px = b[0] - dy / dl * off, py = b[1] + dx / dl * off;
      if (!water(px, py)) { px = b[0]; py = b[1]; }
      DF.pearls.push({ x: px, y: py, ph: Math.random() * 6 }); put++;
    }
    if (DF.pearls.length > 70) DF.pearls.splice(0, DF.pearls.length - 70);
    // une traversée de long-tail sur la route (à partir de la 2e bouée), plus d'autres au fil des niveaux
    if (n >= 1) boatOnPath();
    var want = Math.min(10, 1 + Math.floor(n * .55));
    for (var t2 = 0; t2 < 6 && DF.boats.length < want; t2++) boatAround();
  }
  function boatAt(x, y, an, lh) {
    var dx = Math.cos(an), dy = Math.sin(an);
    if (!clear(x - dx * (lh + 40), y - dy * (lh + 40), x + dx * (lh + 40), y + dy * (lh + 40))) return false;
    if (Math.hypot(x - S.x, y - S.y) < 300 || (DF.target && Math.hypot(x - DF.target.x, y - DF.target.y) < 150)) return false;
    for (var i = 0; i < DF.boats.length; i++) if (Math.hypot(DF.boats[i].cx - x, DF.boats[i].cy - y) < 220) return false;
    var cols = [["#2f7fb5", "#e2574c"], ["#e07a3c", "#f2c94c"], ["#3a9d77", "#e2574c"], ["#b8403b", "#2f7fb5"]];
    DF.boats.push({ cx: x, cy: y, dx: dx, dy: dy, lh: lh, s: rand(-1, 1), dir: Math.random() < .5 ? 1 : -1, sp: Math.min(200, rand(60, 100) + DF.n * 4.5), ang: 0, ph: Math.random() * 6,
      col: cols[(Math.random() * cols.length) | 0], near: false, x: x, y: y, born: now, tr: [] });
    var b = DF.boats[DF.boats.length - 1]; b.ang = Math.atan2(dy * b.dir, dx * b.dir);
    return true;
  }
  function boatOnPath() {
    var P = DF.path; if (P.length < 30) return;
    for (var t = 0; t < 10; t++) {
      var i = Math.floor(P.length * rand(.35, .75)), j = Math.min(P.length - 1, i + 4), k = Math.max(0, i - 4);
      var an = Math.atan2(P[j][1] - P[k][1], P[j][0] - P[k][0]) + Math.PI / 2 + rand(-.45, .45);
      if (boatAt(P[i][0], P[i][1], an, rand(130, 230))) return;
    }
  }
  function boatAround() {
    for (var t = 0; t < 14; t++) {
      var r = rand(380, 1300), a = rand(0, 6.283), x = S.x + Math.cos(a) * r, y = S.y + Math.sin(a) * r;
      if (!water(x, y)) continue;
      if (boatAt(x, y, rand(0, 6.283), rand(120, 260))) return;
    }
  }
  function spawnCan() {
    var P = DF.path, x, y;
    for (var t = 0; t < 12; t++) {
      if (P.length > 20 && Math.random() < .7) { var i = Math.floor(P.length * rand(.25, .6)); x = P[i][0] + rand(-40, 40); y = P[i][1] + rand(-40, 40); }
      else { var a = S.a + rand(-1, 1), r = rand(260, 560); x = S.x + Math.cos(a) * r; y = S.y + Math.sin(a) * r; }
      if (water(x, y) && !blocked(x, y)) { DF.cans.push({ x: x, y: y, born: now, ph: Math.random() * 6 }); return; }
    }
  }
  function float(x, y, txt, col, big, dy) { DF.floats.push({ x: x, y: y, t: 0, txt: txt, col: col || C.cream, big: !!big, dy: dy || 0 }); }
  var popQ = [], popAt = -9;
  function pop(txt, small, big) { popQ.push([txt, small, big]); popTick(); }
  function popTick() {                               // une annonce à la fois : la suivante attend que la précédente ait été lue
    var t = performance.now() / 1000;
    if (!popQ.length || t - popAt < 1.15) return;
    popAt = t; var a = popQ.shift(); showPop(a[0], a[1], a[2]);
  }
  function showPop(txt, small, big) {
    elPop.innerHTML = ""; elPop.appendChild(D.createTextNode(txt));
    if (small) { var sm = D.createElement("small"); sm.textContent = small; elPop.appendChild(sm); }
    elPop.classList.toggle("big", !!big);
    elPop.classList.remove("on"); void elPop.offsetWidth; elPop.classList.add("on");
    clearTimeout(pops); pops = setTimeout(function () { elPop.classList.remove("on"); }, 1500);
  }
  function nearIsle(x, y) {
    var bb = null, bd = 1e9;
    for (var i = 0; i < buoys.length; i++) { if (FAR[buoys[i].id] || LAND[buoys[i].id]) continue; var d = Math.hypot(buoys[i].x - x, buoys[i].y - y); if (d < bd) { bd = d; bb = buoys[i]; } }
    return bb;
  }
  function burst(x, y, n, sp, col) { for (var i = 0; i < n; i++) { var an = i / n * 6.283 + rand(-.1, .1), v = sp * rand(.6, 1.1); drops.push({ x: x, y: y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, z: 2, vz: rand(60, 140), t: 0, c: col }); } }
  function defiUpdate(dt) {
    var spd = Math.hypot(S.vx, S.vy), i;
    if (DF.run && !DF.over) {
      DF.time -= dt;
      if (DF.time < 5 && Math.ceil(DF.time) !== DF.lastTick) { DF.lastTick = Math.ceil(DF.time); if (DF.time > 0) SFX.tick(); }
      if (DF.time <= 0) { DF.time = 0; gameOver(); }
    }
    if (DF.boost > 0) DF.boost -= dt;
    if (DF.inv > 0) DF.inv -= dt;
    // combo : la jauge se vide ; vide, le combo redescend d'un cran
    if (DF.run && !DF.over) {
      DF.cg -= dt / Math.max(2.6, 4.4 - DF.n * .05);
      if (DF.cg <= 0) { if (DF.combo > 1) { DF.combo--; DF.cg = .55; } else DF.cg = 0; }
    }
    if (DF.streakT > 0) { DF.streakT -= dt; if (DF.streakT <= 0) DF.streak = 0; }
    var R = 30 * sk;
    // bouée
    var T = DF.target;
    if (T && !DF.over && Math.hypot(T.x - S.x, T.y - S.y) < R + 8 * sk) {
      DF.n++; DF.combo = Math.min(8, DF.combo + 1); DF.cg = 1; DF.st.mc = Math.max(DF.st.mc, DF.combo);
      var pts = 100 * DF.combo; DF.score += pts;
      float(T.x, T.y, "+" + pts, C.gold, true); burst(T.x, T.y, 22, 110, C.coral);
      for (i = 0; i < 20; i++) { var an = i / 20 * 6.283; foam.push({ x: T.x, y: T.y, vx: Math.cos(an) * 90, vy: Math.sin(an) * 90, t: 0, l: 1, r: 2.6 * sk }); }
      SFX.buoy(DF.combo); elCb.classList.remove("up"); void elCb.offsetWidth; elCb.classList.add("up");
      var before = DF.time;
      spawnTarget(false);
      float(T.x, T.y, "+" + sec(DF.time - before) + " s", C.lagoon, false, -36);
      if (DF.n % 4 === 0) { var isl = nearIsle(S.x, S.y); pop(tr("Niveau ", "Level ") + (1 + DF.n / 4), isl ? tr("près de ", "near ") + isl.name : "", true); SFX.level(); }
      elSr.textContent = tr("Bouée ", "Buoy ") + DF.n + ", " + tr("score ", "score ") + num(DF.score) + ".";
    }
    // perles
    for (i = DF.pearls.length - 1; i >= 0; i--) {
      var p = DF.pearls[i];
      if (p.die && now > p.die) { DF.pearls.splice(i, 1); continue; }
      if (Math.hypot(p.x - S.x, p.y - S.y) < R) {
        DF.pearls.splice(i, 1); DF.streak++; DF.streakT = 1.2; DF.st.p++;
        var pp = 10 * DF.combo; DF.score += pp; DF.time = Math.min(20, DF.time + .2); DF.cg = Math.min(1, DF.cg + .12);
        var pf = DF.pfl;
        if (pf && pf.t < .55 && DF.floats.indexOf(pf) >= 0) { pf.sum += pp; pf.txt = "+" + pf.sum; pf.t = Math.min(pf.t, .12); pf.x = p.x; pf.y = p.y; }
        else { DF.pfl = { x: p.x, y: p.y, t: 0, txt: "+" + pp, col: C.cream, big: false, dy: 0, sum: pp }; DF.floats.push(DF.pfl); }
        SFX.pearl(DF.streak);
        for (var k = 0; k < 6; k++) { var a2 = k / 6 * 6.283; foam.push({ x: p.x, y: p.y, vx: Math.cos(a2) * 50, vy: Math.sin(a2) * 50, t: 0, l: .6, r: 1.6 * sk }); }
      }
    }
    // bidons turbo
    if (DF.run && !DF.cans.length && now > DF.nextCan) spawnCan();
    for (i = DF.cans.length - 1; i >= 0; i--) {
      var c = DF.cans[i];
      if (Math.hypot(c.x - S.x, c.y - S.y) < R + 4 * sk) {
        DF.cans.splice(i, 1); DF.boost = 3.2; DF.nextCan = now + rand(9, 15); shake = reduce ? 0 : .35;
        float(c.x, c.y, "TURBO", C.gold, true); SFX.turbo(); burst(c.x, c.y, 16, 120, C.gold);
      } else if (now - c.born > 16 || Math.hypot(c.x - S.x, c.y - S.y) > 2200) { DF.cans.splice(i, 1); DF.nextCan = now + 3; }
    }
    // long-tails : allers-retours ; touchés = −2 s ; frôlés à bonne vitesse = bonus
    for (i = DF.boats.length - 1; i >= 0; i--) {
      var b = DF.boats[i], edge = 1 - Math.abs(b.s), sf = clamp(edge * 5, .18, 1);
      b.s += b.dir * b.sp * sf * dt / b.lh;
      if (b.s > 1) { b.s = 1; b.dir = -1; } else if (b.s < -1) { b.s = -1; b.dir = 1; }
      var ta = Math.atan2(b.dy * b.dir, b.dx * b.dir); b.ang += angDiff(ta, b.ang) * Math.min(1, dt * 2.6);
      b.x = b.cx + b.dx * b.s * b.lh; b.y = b.cy + b.dy * b.s * b.lh;
      var hx = Math.cos(b.ang), hy = Math.sin(b.ang), L = 28 * sk, stx = b.x - hx * 30 * sk, sty = b.y - hy * 30 * sk, lt = b.tr[b.tr.length - 1];
      if (!lt || Math.hypot(lt.x - stx, lt.y - sty) > 6 * sk) b.tr.push({ x: stx, y: sty, t: now });
      while (b.tr.length && now - b.tr[0].t > 1.6) b.tr.shift();
      var ax = b.x - hx * L, ay = b.y - hy * L, bx2 = b.x + hx * L, by2 = b.y + hy * L;
      var ex = bx2 - ax, ey = by2 - ay, tt = clamp(((S.x - ax) * ex + (S.y - ay) * ey) / (ex * ex + ey * ey), 0, 1), qx = ax + ex * tt, qy = ay + ey * tt;
      var dd = Math.hypot(S.x - qx, S.y - qy), hitR = 18 * sk;
      if (!DF.over && dd < hitR) {
        if (DF.boost > 0) { /* au turbo, on passe au travers */ }
        else if (DF.inv <= 0) {
          DF.inv = 1.4; DF.time = Math.max(0, DF.time - 2); DF.combo = 1; DF.cg = 0; DF.st.hits++;
          var nx = (S.x - qx) / (dd || 1), ny = (S.y - qy) / (dd || 1);
          S.vx = nx * 170 + hx * b.dir * 30; S.vy = ny * 170 + hy * b.dir * 30;
          shake = reduce ? 0 : .9; flash = 1; float(S.x, S.y, "−2 s", C.coral, true); SFX.crash();
          burst(S.x, S.y, 18, 120);
          if (navigator.vibrate && touchUI) try { navigator.vibrate([20, 30, 30]); } catch (e) {}
        }
      } else if (!DF.over && dd < hitR + 30 * sk && spd > 170 && !b.near && DF.inv <= 0) {
        b.near = true; DF.st.nm++;
        var nm = 50 * DF.combo; DF.score += nm; DF.cg = Math.min(1, DF.cg + .25);
        float(S.x, S.y - 30 * sk, tr("Frôlé ! +", "Close shave! +") + nm, C.lagoon); SFX.skim();
      } else if (dd > hitR + 90 * sk) b.near = false;
      if (Math.hypot(b.x - S.x, b.y - S.y) > 2300) DF.boats.splice(i, 1);
    }
    // médailles et record franchis en pleine course
    if (DF.run) {
      for (var mi = MEDALS.length - 1; mi >= 0; mi--) if (DF.score >= MEDALS[mi][0] && MEDALS.length - mi > DF.md) {
        DF.md = MEDALS.length - mi; pop(MEDALS[mi][1], tr("débloquée en pleine course", "unlocked mid-race"), true); SFX.level();
      }
      if (DF.best > 0 && DF.score > DF.best && !DF.recPop) { DF.recPop = true; pop(tr("Nouveau record !", "New best!"), tr("continuez !", "keep going!"), true); SFX.level(); }
    }
    // textes flottants
    for (i = DF.floats.length - 1; i >= 0; i--) { DF.floats[i].t += dt; if (DF.floats[i].t > 1.15) DF.floats.splice(i, 1); }
    // tableau de bord
    DF.disp += (DF.score - DF.disp) * Math.min(1, dt * 9); if (Math.abs(DF.score - DF.disp) < 1) DF.disp = DF.score;
    var s = num(DF.disp); if (elSc.textContent !== s) elSc.textContent = s;
    var tx = sec(DF.time); if (elT.textContent !== tx) elT.textContent = tx;
    elTbar.style.transform = "scaleX(" + Math.min(1, DF.time / 20).toFixed(3) + ")";
    var low = DF.run && DF.time < 5 && !DF.over; if (elTbox.classList.contains("low") !== low) elTbox.classList.toggle("low", low);
    var cb = "×" + DF.combo; if (elCb.textContent !== cb) elCb.textContent = cb;
    elCbar.style.transform = "scaleX(" + Math.max(0, DF.cg).toFixed(3) + ")";
  }
  function resetDefi() {
    DF.run = false; DF.over = false; DF.ending = 0; DF.score = DF.disp = 0; DF.n = 0; DF.combo = 1; DF.cg = 0; DF.boost = 0; DF.inv = 0;
    DF.pearls = []; DF.cans = []; DF.boats = []; DF.floats = []; DF.streak = 0; DF.md = 0; DF.recPop = false; popQ = []; DF.lastTick = 0; DF.nextCan = now + 6; DF.st = { p: 0, mc: 1, nm: 0, hits: 0 };
    foam = []; drops = []; trail = []; shake = 0; flash = 0;
    home(); S.vx = S.vy = 0;
    spawnTarget(true); boatAround();
    elTbox.classList.remove("low"); elSc.textContent = "0"; elCb.textContent = "×1";
  }
  var MEDALS = [[12000, tr("Légende de l'Andaman", "Andaman legend"), "linear-gradient(135deg,#e8f6ff,#9fd4ef 45%,#62e6d3)"],
    [7000, tr("Médaille d'or", "Gold medal"), "linear-gradient(135deg,#fff1b8,#ffd27a 45%,#d9a23c)"],
    [3500, tr("Médaille d'argent", "Silver medal"), "linear-gradient(135deg,#ffffff,#d6dce4 45%,#9aa6b4)"],
    [1200, tr("Médaille de bronze", "Bronze medal"), "linear-gradient(135deg,#ffd3b0,#d88a55 45%,#a35a2c)"]];
  function gameOver() {
    if (DF.over) return;
    DF.over = true; DF.ending = reduce ? .01 : 1.1; DF.run = false; ptr.on = false; keys = {}; popQ = []; elPop.classList.remove("on");
    SFX.over(); elTbox.classList.remove("low");
  }
  function showOver() {
    playing = false;
    var sc = DF.score, rec = sc > DF.best;
    if (rec) { DF.best = sc; store.set("adora-jetski-defi", String(sc)); SFX.record(); }
    elBs.textContent = DF.best ? num(DF.best) : "–";
    $(".j-ov-sc").textContent = num(sc);
    var md = null; for (var i = 0; i < MEDALS.length; i++) if (sc >= MEDALS[i][0]) { md = MEDALS[i]; break; }
    var mEl = $(".j-medal");
    if (md) { mEl.hidden = false; mEl.querySelector("i").style.background = md[2]; mEl.querySelector("span").textContent = md[1]; }
    else { mEl.hidden = false; mEl.querySelector("i").style.background = "rgba(243,236,223,.15)"; mEl.querySelector("span").textContent = tr("Bronze à ", "Bronze at ") + num(MEDALS[3][0]); }
    var st = $(".j-stats"); st.innerHTML = "";
    [[DF.n, tr(" bouée" + (DF.n > 1 ? "s" : ""), " buoy" + (DF.n > 1 ? "s" : ""))], ["×" + DF.st.mc, tr(" combo max", " best combo")], [DF.st.p, tr(" perle" + (DF.st.p > 1 ? "s" : ""), " pearl" + (DF.st.p > 1 ? "s" : ""))], [DF.st.nm, tr(" frôlé" + (DF.st.nm > 1 ? "s" : ""), " close shave" + (DF.st.nm > 1 ? "s" : ""))]].forEach(function (x) {
      var s = D.createElement("span"), b = D.createElement("b"); b.textContent = x[0]; s.appendChild(b); s.appendChild(D.createTextNode(x[1])); st.appendChild(s);
    });
    var next = null; for (i = MEDALS.length - 1; i >= 0; i--) if (sc < MEDALS[i][0]) { next = MEDALS[i]; break; }
    $(".j-ov-rec").textContent = rec ? tr("Nouveau record sur cet appareil !", "New best on this device!") :
      tr("Record : ", "Best: ") + num(DF.best) + (next ? tr(" · prochaine médaille à ", " · next medal at ") + num(next[0]) : "");
    $(".j-ov-t").textContent = rec ? tr("Nouveau record !", "New best!") : tr("Temps écoulé !", "Time's up!");
    var p = H.prix ? H.prix("jet-ski") : null, e = H.exc("jet-ski");
    $(".j-promo-t").textContent = tr("Envie du vrai ? ", "Fancy the real thing? ") + (e ? e.nom : "Jet ski") + (p ? tr(" · dès ", " · from ") + p.main + (e && e.unit ? " " + e.unit : "") : "");
    cOver.hidden = false;
    elSr.textContent = tr("Partie terminée. Score ", "Game over. Score ") + num(sc) + ".";
    setTimeout(function () { $(".j-replay").focus({ preventScroll: true }); }, 50);
  }

  /* ------------------------------------------------------------ pilotage */
  var ACC = 330, VMAX = 310, TURN = 2.9;
  function update(dt) {
    // fin de partie : ralenti, puis le tableau des scores
    if (mode === "defi" && DF.over && DF.ending > 0) { DF.ending -= dt; dt *= .3; if (DF.ending <= 0) showOver(); }
    now += dt;
    if (tween) {
      tween.t += dt / tween.d; var k = ease(Math.min(1, tween.t));
      z = Math.exp(Math.log(tween.z0) + (Math.log(tween.z1) - Math.log(tween.z0)) * k);
      cam.x = tween.x0 + (S.x - tween.x0) * k; cam.y = tween.y0 + (S.y - tween.y0) * k;
      if (tween.t >= 1) { tween = null; z = zPlay; }
    }
    var thr = 0, steer = null, kt = 0, brake = false, live = playing && !(mode === "defi" && DF.over);
    if (live) {
      if (ptr.on) {
        var wx = cam.x + (ptr.x - w / 2) / z, wy = cam.y + (ptr.y - h / 2) / z, dx = wx - S.x, dy = wy - S.y, d = Math.hypot(dx, dy);
        if (d > 18 * sk) { steer = Math.atan2(dy, dx); thr = clamp((d - 14 * sk) / (150 * sk), .25, 1); }
      }
      if (keys.up) thr = 1;
      if (keys.down) brake = true;
      kt = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (mode === "balade" && (thr > 0 || kt) && !timing && !roam && nVisited < NB) { timing = true; elHelp.classList.remove("on"); }
      if (mode === "defi" && (thr > 0 || kt) && !DF.run) { DF.run = true; elHelp.classList.remove("on"); }
      if (thr > 0 || kt) elHelp.classList.remove("on");
    }
    var bo = mode === "defi" && DF.boost > 0, vmax = VMAX * (bo ? 1.5 : 1), acc = ACC * (bo ? 1.9 : 1);
    if (bo) thr = Math.max(thr, .55);
    var fx = Math.cos(S.a), fy = Math.sin(S.a);
    var fwd = S.vx * fx + S.vy * fy, side = -S.vx * fy + S.vy * fx, spd = Math.hypot(S.vx, S.vy);
    var tmax = TURN * (.42 + .58 * Math.min(1, spd / 150)) * dt, turned = 0;
    if (steer !== null) { turned = clamp(angDiff(steer, S.a), -tmax, tmax); }
    else if (kt) turned = kt * tmax;
    S.a += turned; S.turn += (turned / Math.max(dt, 1e-3) - S.turn) * Math.min(1, dt * 8);
    fx = Math.cos(S.a); fy = Math.sin(S.a);
    // on garde la vitesse mais elle glisse : l'avant se réaligne vite, le côté dérape un peu (sensation de jet ski)
    fwd += thr * acc * dt;
    fwd *= Math.exp(-(brake ? 2.4 : thr > 0 ? .35 : .75) * dt);
    side *= Math.exp(-3.4 * dt);
    fwd = clamp(fwd, -50, vmax);
    S.vx = fwd * fx - side * fy; S.vy = fwd * fy + side * fx; S.thr += (thr - S.thr) * Math.min(1, dt * 6);
    // côte : le jet ski est un disque de 10 u ; contre la terre, on enlève la part de vitesse qui y entre et l'on glisse le long
    var nx = S.x + S.vx * dt, ny = S.y + S.vy * dt;
    if (blocked(nx, ny)) {
      var n = normal(nx, ny), vn = S.vx * n[0] + S.vy * n[1];
      if (vn < 0) {
        var e = -vn > 140 ? .45 : 0, fr = Math.exp(-2.4 * dt);
        S.vx -= (1 + e) * vn * n[0]; S.vy -= (1 + e) * vn * n[1]; S.vx *= fr; S.vy *= fr;
        impact(-vn, n);
      }
      nx = S.x + S.vx * dt; ny = S.y + S.vy * dt;
      if (!blocked(nx, ny)) { S.x = nx; S.y = ny; }
      else if (!blocked(S.x + n[0] * 2, S.y + n[1] * 2)) { S.x += n[0] * 2; S.y += n[1] * 2; }
    } else { S.x = nx; S.y = ny; }
    if (blocked(S.x, S.y) && !water(S.x, S.y)) unstick();
    spd = Math.hypot(S.vx, S.vy);
    // caméra : suit le jet ski avec un peu d'avance ; au turbo et à pleine vitesse, elle prend un peu de recul
    if (!tween && (playing || started)) {
      var lx = S.x + S.vx * .42, ly = S.y + S.vy * .42, f = 1 - Math.exp(-dt * 3.2);
      cam.x += (lx - cam.x) * f; cam.y += (ly - cam.y) * f;
      if (mode === "defi") { var zt = zPlay * (bo ? .84 : 1 - .07 * Math.min(1, spd / VMAX)); z += (zt - z) * Math.min(1, dt * 2.2); }
    }
    clampCam();
    if (shake > 0) shake = Math.max(0, shake - dt * 2.6);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    fx = Math.cos(S.a); fy = Math.sin(S.a);
    // sillage
    var sx = S.x - fx * 13 * sk, sy = S.y - fy * 13 * sk;
    if (spd > 18) {
      var nf = Math.min(bo ? 5 : 3, spd / 90 + (Math.random() < (spd / 90) % 1 ? 1 : 0)) | 0;
      for (var i = 0; i < nf; i++) {
        var sd = Math.random() < .5 ? -1 : 1, lat = spd * rand(.12, .22);
        foam.push({ x: sx + -fy * sd * 5 * sk, y: sy + fx * sd * 5 * sk, vx: -fy * sd * lat - fx * spd * .08, vy: fx * sd * lat - fy * spd * .08, t: 0, l: rand(1.1, 1.9), r: rand(1.6, 3.2) * sk });
      }
      var lt = trail[trail.length - 1];
      if (!lt || Math.hypot(lt.x - sx, lt.y - sy) > 4 * sk) trail.push({ x: sx, y: sy, t: now, v: spd });
    }
    while (trail.length && now - trail[0].t > 1.5) trail.shift();
    // gerbes d'eau dans les virages serrés (et en continu au turbo)
    if ((spd > 120 && Math.abs(S.turn) > 1.1) || (bo && Math.random() < .6)) {
      var out = S.turn > 0 ? -1 : 1, m = Math.random() < .7 ? 2 : 1;
      for (i = 0; i < m; i++) drops.push({ x: S.x - fx * 10 * sk, y: S.y - fy * 10 * sk, vx: -fy * out * rand(50, 120) - fx * rand(20, 80) + S.vx * .2, vy: fx * out * rand(50, 120) - fy * rand(20, 80) + S.vy * .2, z: 2, vz: rand(40, 90), t: 0 });
    }
    for (i = foam.length - 1; i >= 0; i--) { var p = foam[i]; p.t += dt; if (p.t > p.l) { foam.splice(i, 1); continue; } var dmp = Math.exp(-1.8 * dt); p.vx *= dmp; p.vy *= dmp; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (i = drops.length - 1; i >= 0; i--) {
      var q = drops[i]; q.t += dt; q.vz -= 260 * dt; q.z += q.vz * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.z < 0) { drops.splice(i, 1); if (foam.length < 420) foam.push({ x: q.x, y: q.y, vx: 0, vy: 0, t: 0, l: .9, r: 1.6 * sk }); }
    }
    if (foam.length > 480) foam.splice(0, foam.length - 480);
    if (drops.length > 260) drops.splice(0, drops.length - 260);
    // reflets du soleil sur l'eau (la mer vit un peu)
    if (!reduce && glints.length < 46 && Math.random() < dt * 40) {
      var gx = cam.x + rand(-.5, .5) * w / z, gy = cam.y + rand(-.5, .5) * h / z;
      if (water(gx, gy)) glints.push({ x: gx, y: gy, t: 0, l: rand(.6, 1.4) });
    }
    for (i = glints.length - 1; i >= 0; i--) { glints[i].t += dt; if (glints[i].t > glints[i].l) glints.splice(i, 1); }
    if (mode === "defi") { if (playing) defiUpdate(dt); engine(spd); return; }
    engine(0);
    // bouées des excursions (balade)
    if (playing) {
      var nb = null, nd = 1e9;
      for (i = 0; i < buoys.length; i++) {
        var b = buoys[i], bd = Math.hypot(b.x - S.x, b.y - S.y);
        if (bd < nd) { nd = bd; nb = b; }
        if (bd < 320 && !warmed[b.id] && H.warm) { warmed[b.id] = 1; idle(H.warm.bind(null, b.id)); }   // la plongée vers l'île se précharge, hors de l'image en cours
        if (bd < 64 * sk && !visited[b.id]) stamp(b);
      }
      setNear(nd < 120 * sk ? nb : null);
    }
    if (timing) { elapsed += dt; var s = fmt(elapsed); if (elTm.textContent !== s) elTm.textContent = s; }
  }
  var RING = [[1, 0], [.707, .707], [0, 1], [-.707, .707], [-1, 0], [-.707, -.707], [0, -1], [.707, -.707]];
  function blocked(x, y) {
    if (!water(x, y)) return true;
    var r = 10 * sk;
    for (var i = 0; i < 8; i++) if (!water(x + RING[i][0] * r, y + RING[i][1] * r)) return true;
    return false;
  }
  function normal(x, y) {                           // direction de l'eau libre : on regarde autour quelles directions sont de la terre
    var ax = 0, ay = 0, R = 22 * sk;
    for (var k = 0; k < 16; k++) { var an = k / 16 * Math.PI * 2, cx = Math.cos(an), cy = Math.sin(an); if (!water(x + cx * R, y + cy * R)) { ax -= cx; ay -= cy; } }
    var l = Math.hypot(ax, ay);
    if (l < 1e-3) { var v = Math.hypot(S.vx, S.vy) || 1; return [-S.vx / v, -S.vy / v]; }
    return [ax / l, ay / l];
  }
  var lastHit = -9;
  function impact(hit, n) {
    if (hit < 55 || now - lastHit < .3) return;
    lastHit = now;
    if (!reduce) shake = Math.min(1, hit / 240);
    var nd = Math.min(26, hit / 7) | 0, base = Math.atan2(n[1], n[0]);
    for (var i = 0; i < nd; i++) { var a2 = base + rand(-1.2, 1.2), sp = rand(40, 130); drops.push({ x: S.x, y: S.y, vx: Math.cos(a2) * sp, vy: Math.sin(a2) * sp, z: 2, vz: rand(50, 120), t: 0 }); }
    if (hit > 110) noise(.2, .2, 400, .8);
    if (navigator.vibrate && touchUI && hit > 110) try { navigator.vibrate(14); } catch (e) {}
  }
  function unstick() {
    // si l'on s'est retrouvé sur la terre (redimensionnement…), on cherche l'eau la plus proche en spirale
    for (var r = 8; r < 600; r += 8) for (var k = 0; k < 24; k++) {
      var an = k / 24 * Math.PI * 2, x = S.x + Math.cos(an) * r, y = S.y + Math.sin(an) * r;
      if (!blocked(x, y)) { S.x = x; S.y = y; S.vx = S.vy = 0; return; }
    }
    home();
  }
  function stamp(b) {
    visited[b.id] = 1; nVisited++;
    elN.innerHTML = nVisited + "<i>/" + NB + "</i>";
    pop(b.name, nVisited < NB ? tr("Bouée " + nVisited + " sur " + NB, "Buoy " + nVisited + " of " + NB) : tr("Les " + NB + " bouées !", "All " + NB + " buoys!"));
    elSr.textContent = b.name + tr(" : bouée validée, ", ": buoy tagged, ") + nVisited + tr(" sur ", " of ") + NB + ".";
    SFX.buoy(nVisited / 2);
    for (var i = 0; i < 18; i++) { var an = i / 18 * Math.PI * 2; foam.push({ x: b.x, y: b.y, vx: Math.cos(an) * 70, vy: Math.sin(an) * 70, t: 0, l: 1, r: 2.4 * sk }); }
    if (nVisited === NB && !roam) setTimeout(finish, 900);
  }
  function setNear(b) {
    var id = b ? b.id : null;
    if (id === near) return;
    near = id;
    if (!b) { elIsle.classList.remove("on"); return; }
    var e = b.e, p = H.prix ? H.prix(id) : null;
    $(".j-isle .ek").textContent = tr("Excursion ", "Trip ") + e.n + " · " + e.duree;
    $(".j-isle h3").textContent = e.nom;
    $(".j-isle .rp").textContent = e.repere + (LAND[id] ? tr(" · à terre", " · on land") : FAR[id] ? tr(" · au large, hors de cette carte", " · offshore, off this map") : "");
    var px = $(".j-isle .px"); px.textContent = "";
    if (p) { var s = D.createElement("small"); s.textContent = tr("dès", "from"); px.appendChild(s); px.appendChild(D.createTextNode(" ")); px.appendChild(D.createTextNode(p.main + (e.unit ? " " + e.unit : ""))); }
    $(".j-isle .j-dive").setAttribute("data-to", id);
    elIsle.classList.add("on");
  }

  /* ------------------------------------------------------------ dessin */
  function draw() {
    var vw = w / z, vh = h / z, ox = cam.x - vw / 2, oy = cam.y - vh / 2;
    if (shake > 0) { var sa = shake * shake * 7 / z; ox += rand(-sa, sa); oy += rand(-sa, sa); }
    var IS = img.naturalWidth / MW, IY = img.naturalHeight / MH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, Math.max(0, ox * IS), Math.max(0, oy * IY), vw * IS, vh * IY, 0, 0, w, h);
    // monde
    var k = dpr * z, defi = mode === "defi" && (playing || DF.over);
    ctx.setTransform(k, 0, 0, k, -ox * k, -oy * k);
    var i, p;
    for (i = 0; i < glints.length; i++) {
      var gg = glints[i], al = Math.sin(Math.PI * gg.t / gg.l) * .55;
      ctx.fillStyle = "rgba(255,250,235," + al.toFixed(3) + ")"; ctx.fillRect(gg.x - 1.6 / z, gg.y - .5 / z, 3.2 / z, 1 / z); ctx.fillRect(gg.x - .5 / z, gg.y - 1.1 / z, 1 / z, 2.2 / z);
    }
    if (defi) { ctx.lineCap = "round"; ctx.lineJoin = "round"; for (i = 0; i < DF.boats.length; i++) boatWake(DF.boats[i], ox, oy, vw, vh); }
    // traînée blanche derrière le jet ski
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    var bo = mode === "defi" && DF.boost > 0;
    for (i = 1; i < trail.length; i++) {
      var a0 = trail[i - 1], a1 = trail[i], age = now - a1.t, f = 1 - age / 1.5;
      if (f <= 0) continue;
      ctx.strokeStyle = "rgba(255,255,255," + (.5 * f * f * Math.min(1, a1.v / 120)).toFixed(3) + ")";
      ctx.lineWidth = (3.5 + age * 9) * sk;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (i = 0; i < foam.length; i++) {
      p = foam[i]; var fa = 1 - p.t / p.l;
      ctx.globalAlpha = .55 * fa * fa;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + p.t * 1.6), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (defi) {
      for (i = 0; i < DF.pearls.length; i++) drawPearl(DF.pearls[i]);
      for (i = 0; i < DF.cans.length; i++) drawCan(DF.cans[i]);
      if (DF.target) drawTarget(DF.target);
      for (i = 0; i < DF.boats.length; i++) drawBoat(DF.boats[i]);
    } else for (i = 0; i < buoys.length; i++) drawBuoy(buoys[i]);
    // jet ski (il clignote juste après un choc)
    var bob = Math.sin(now * 5.2) * .035 * Math.min(1, .4 + Math.hypot(S.vx, S.vy) / 200);
    if (!(mode === "defi" && DF.inv > 0 && Math.floor(now * 12) % 2)) {
      var hs = mode === "defi" ? 1.3 : 1;
      if (bo) { ctx.fillStyle = "rgba(255,210,122,.28)"; ctx.beginPath(); ctx.arc(S.x, S.y, (24 + Math.sin(now * 30) * 3) * sk * hs, 0, 6.283); ctx.fill(); }
      ctx.save(); ctx.translate(S.x, S.y); ctx.rotate(S.a + clamp(S.turn, -2, 2) * .04); ctx.scale(sk * hs * (1 + bob), sk * hs * (1 - bob * .5)); drawSki(ctx); ctx.restore();
    }
    // gouttes en l'air
    for (i = 0; i < drops.length; i++) { p = drops[i]; ctx.fillStyle = p.c || "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(p.x, p.y - p.z * .6, 1.3 * sk, 0, 6.283); ctx.fill(); }
    // écran
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bo) speedLines();
    if (playing || started || DF.over) {
      if (defi) { floats(ox, oy); arrowTo(DF.target, tr("BOUÉE", "BUOY"), ox, oy); }
      else { for (i = 0; i < buoys.length; i++) label(buoys[i], ox, oy); arrow(ox, oy); }
      if (ptr.on && playing) { ctx.strokeStyle = "rgba(243,236,223,.55)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ptr.x, ptr.y, 14 + Math.sin(now * 6) * 2, 0, 6.283); ctx.stroke(); }
      drawMini(ox, oy, vw, vh);
    }
    // voile rouge : choc, ou chrono presque vide
    var red = flash * .28 + (mode === "defi" && DF.run && DF.time < 5 ? (.06 + .06 * Math.sin(now * 9)) * (1 - DF.time / 5) : 0);
    if (red > .005) {
      var gr = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75);
      gr.addColorStop(0, "rgba(255,90,60,0)"); gr.addColorStop(1, "rgba(255,90,60," + red.toFixed(3) + ")");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    }
  }
  function drawBuoy(b) {
    var x = b.x, y = b.y, v = visited[b.id], s = sk * 1.1, t = (now * .55 + b.ph) % 1;
    ctx.strokeStyle = "rgba(243,236,223," + ((1 - t) * (v ? .25 : .6)).toFixed(3) + ")"; ctx.lineWidth = 1.4 / z;
    ctx.beginPath(); ctx.arc(x, y, (8 + t * 30) * s, 0, 6.283); ctx.stroke();
    buoyBody(x, y, s, v ? C.lagoon : C.coral, b.ph);
  }
  function buoyBody(x, y, s, col, ph) {
    var bo = Math.sin(now * 3 + ph * 6) * .8 * s;
    ctx.fillStyle = "rgba(5,13,31,.3)"; ctx.beginPath(); ctx.ellipse(x + 2.5 * s, y + 3 * s, 7 * s, 5 * s, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y + bo, 7 * s, 0, 6.283); ctx.fill();
    ctx.fillStyle = C.cream; ctx.beginPath(); ctx.arc(x, y + bo, 7 * s, Math.PI * .15, Math.PI * .85); ctx.lineTo(x, y + bo); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + bo, 7 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.lineTo(x, y + bo); ctx.fill();
    ctx.strokeStyle = C.navy; ctx.lineWidth = .9 * s; ctx.beginPath(); ctx.arc(x, y + bo, 7 * s, 0, 6.283); ctx.stroke();
    ctx.fillStyle = C.navy; ctx.beginPath(); ctx.arc(x, y + bo, 1.8 * s, 0, 6.283); ctx.fill();
  }
  function drawTarget(T) {
    var s = sk * 1.55, x = T.x, y = T.y, age = now - T.born, grow = Math.min(1, age / .35), g;
    // colonne de lumière (on la voit de loin) et halo
    g = ctx.createLinearGradient(x, y - 120 * s, x, y);
    g.addColorStop(0, "rgba(255,210,122,0)"); g.addColorStop(1, "rgba(255,210,122," + (.38 * grow).toFixed(3) + ")");
    ctx.fillStyle = g; ctx.fillRect(x - 5 * s, y - 120 * s, 10 * s, 120 * s);
    g = ctx.createRadialGradient(x, y, 0, x, y, 34 * s);
    g.addColorStop(0, "rgba(255,210,122,.35)"); g.addColorStop(1, "rgba(255,210,122,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 34 * s, 0, 6.283); ctx.fill();
    for (var r = 0; r < 3; r++) {
      var t = (now * .7 + r / 3) % 1;
      ctx.strokeStyle = "rgba(255,210,122," + ((1 - t) * .75).toFixed(3) + ")"; ctx.lineWidth = 2 / z;
      ctx.beginPath(); ctx.arc(x, y, (9 + t * 38) * s, 0, 6.283); ctx.stroke();
    }
    buoyBody(x, y, s * (.6 + .4 * (grow < 1 ? 1.2 - .2 * grow : 1)), C.coral, T.ph);
  }
  function drawPearl(p) {
    var x = p.x, y = p.y + Math.sin(now * 3 + p.ph) * 1.2 * sk, r = 4.2 * sk, tw = .6 + .4 * Math.sin(now * 5 + p.ph * 3);
    if (p.die) { var k = (p.die - now) / .7; if (k <= 0) return; r *= k; }
    ctx.fillStyle = "rgba(255,255,255," + (.18 * tw).toFixed(3) + ")"; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 6.283); ctx.fill();
    var g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
    g.addColorStop(0, "#ffffff"); g.addColorStop(.55, "#f6ece6"); g.addColorStop(1, "#d8c3cf");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  function drawCan(c) {
    var x = c.x, y = c.y + Math.sin(now * 3 + c.ph) * 1.5 * sk, s = sk * 1.25, life = 16 - (now - c.born);
    if (life < 3 && Math.floor(now * 8) % 2) return;     // clignote avant de disparaître
    ctx.strokeStyle = "rgba(255,210,122,.7)"; ctx.lineWidth = 1.6 / z;
    ctx.beginPath(); ctx.arc(x, y, (13 + Math.sin(now * 6) * 2) * s, 0, 6.283); ctx.stroke();
    ctx.fillStyle = "rgba(5,13,31,.3)"; ctx.beginPath(); ctx.ellipse(x + 2 * s, y + 3 * s, 9 * s, 6 * s, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(x, y, 9 * s, 0, 6.283); ctx.fill();
    ctx.strokeStyle = C.navy; ctx.lineWidth = 1 * s; ctx.stroke();
    ctx.fillStyle = C.navy; ctx.beginPath();
    ctx.moveTo(x + 1.5 * s, y - 6 * s); ctx.lineTo(x - 3.5 * s, y + 1 * s); ctx.lineTo(x - .2 * s, y + 1 * s); ctx.lineTo(x - 1.5 * s, y + 6 * s); ctx.lineTo(x + 3.5 * s, y - 1 * s); ctx.lineTo(x + .2 * s, y - 1 * s); ctx.closePath(); ctx.fill();
  }
  function boatWake(b, ox, oy, vw, vh) {
    if (b.x < ox - 200 || b.x > ox + vw + 200 || b.y < oy - 200 || b.y > oy + vh + 200) return;
    var T = b.tr, n = T.length, s = sk, c, i;
    if (n > 2) for (c = 0; c < 3; c++) {                // trois tronçons : plus loin, plus large et plus pâle
      var a = Math.floor(n * (2 - c) / 3), e = Math.min(n - 1, Math.floor(n * (3 - c) / 3) + 1);
      if (e - a < 1) continue;
      ctx.strokeStyle = "rgba(255,255,255," + (.16 + .12 * c).toFixed(2) + ")"; ctx.lineWidth = (14 - c * 4) * s;
      ctx.beginPath(); ctx.moveTo(T[a].x, T[a].y); for (i = a + 1; i <= e; i++) ctx.lineTo(T[i].x, T[i].y); ctx.stroke();
    }
    var hx = Math.cos(b.ang), hy = Math.sin(b.ang);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.ellipse(b.x + hx * 34 * s, b.y + hy * 34 * s, 7 * s, 4.5 * s, b.ang, 0, 6.283); ctx.fill();
  }
  // le long-tail vu du ciel, l'avant vers +x (~66 u de long)
  function drawBoat(b) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.ang + Math.sin(now * 2 + b.ph) * .015); ctx.scale(sk, sk);
    var g = ctx;
    g.fillStyle = "rgba(5,13,31,.3)"; g.beginPath(); g.ellipse(3, 5, 34, 8, 0, 0, 6.283); g.fill();
    // coque en bois, proue relevée
    g.beginPath(); g.moveTo(36, 0); g.bezierCurveTo(28, -6.5, 10, -8, -26, -6.2); g.quadraticCurveTo(-31, -5, -31, 0); g.quadraticCurveTo(-31, 5, -26, 6.2); g.bezierCurveTo(10, 8, 28, 6.5, 36, 0); g.closePath();
    g.fillStyle = "#8a5a32"; g.fill(); g.lineWidth = .8; g.strokeStyle = "#4a2e1a"; g.stroke();
    g.strokeStyle = "rgba(255,226,180,.25)"; g.lineWidth = .6; g.beginPath(); g.moveTo(30, -2); g.lineTo(-27, -3.4); g.moveTo(30, 2); g.lineTo(-27, 3.4); g.stroke();
    // rubans de couleur à la proue (offrandes)
    var cl = ["#e2574c", "#f2c94c", "#3a9dd8", "#ffffff"];
    for (var i = 0; i < 4; i++) { g.strokeStyle = cl[i]; g.lineWidth = 1.4; g.beginPath(); g.moveTo(35, 0); g.lineTo(39 + Math.sin(now * 8 + i) * 1.2, -2.4 + i * 1.6); g.stroke(); }
    // bâche
    g.fillStyle = b.col[0]; g.fillRect(-14, -6.4, 26, 12.8);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(-14, -6.4, 26, 2.2);
    g.fillStyle = b.col[1]; g.fillRect(-14, -6.4, 3, 12.8); g.fillRect(9, -6.4, 3, 12.8);
    // moteur et longue queue
    g.fillStyle = "#3b3b3b"; g.fillRect(-30, -3, 6, 6);
    g.strokeStyle = "#2a2a2a"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-28, 0); g.lineTo(-48, 0); g.stroke();
    g.restore();
  }
  function label(b, ox, oy) {
    var X = (b.x - ox) * z, Y = (b.y - oy) * z - 20 * sk * z - 14;
    if (X < -120 || X > w + 120 || Y < -40 || Y > h + 40) return;
    var v = visited[b.id];
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.font = "400 " + (w < 600 ? 17 : 20) + "px " + serif;
    ctx.shadowColor = "rgba(5,13,31,.75)"; ctx.shadowBlur = 10;
    ctx.fillStyle = v ? "rgba(243,236,223,.62)" : C.cream;
    ctx.fillText((FAR[b.id] ? "↖ " : "") + b.name + (v ? " ✓" : ""), X, Y);
    if (!v) {
      var pr = H.prix ? H.prix(b.id) : null;
      if (pr) { ctx.font = "500 10px system-ui,-apple-system,sans-serif"; ctx.fillStyle = C.sand; ctx.fillText((tr("dès ", "from ") + pr.main).toUpperCase(), X, Y + 15); }
    }
    ctx.shadowBlur = 0;
  }
  function floats(ox, oy) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = "rgba(5,13,31,.8)"; ctx.shadowBlur = 10;
    for (var i = 0; i < DF.floats.length; i++) {
      var f = DF.floats[i], k = f.t / 1.15, X = (f.x - ox) * z, Y = (f.y - oy) * z - 26 - k * 46 + f.dy;
      var sc = f.big ? (k < .15 ? .7 + k * 3 : 1.15) : 1;
      ctx.globalAlpha = k < .7 ? 1 : 1 - (k - .7) / .3;
      ctx.font = "italic 400 " + Math.round((f.big ? 30 : 20) * sc) + "px " + serif; ctx.fillStyle = f.col;
      ctx.fillText(f.txt, X, Y);
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  function speedLines() {
    var a = Math.atan2(S.vy, S.vx), n = 16;
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1.2;
    for (var i = 0; i < n; i++) {
      var r = Math.max(w, h) * rand(.32, .62), b = rand(0, 6.283), x = w / 2 + Math.cos(b) * r, y = h / 2 + Math.sin(b) * r, l = rand(30, 80);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * l, y - Math.sin(a) * l); ctx.stroke();
    }
  }
  function arrowTo(tb, name, ox, oy) {
    if (!tb) return;
    var X = (tb.x - ox) * z, Y = (tb.y - oy) * z, m = 46, top = w < 600 ? 150 : 110, e = 16;
    if (X > e && X < w - e && Y > top && Y < h - e) return;      // la bouée est à l'écran : pas de flèche par-dessus
    var cx = w / 2, cy = h / 2, dx = X - cx, dy = Y - cy, s = Math.min((w / 2 - m) / Math.abs(dx || 1e-6), ((dy < 0 ? cy - top : h - m - cy)) / Math.abs(dy || 1e-6));
    var ax = cx + dx * s, ay = cy + dy * s, an = Math.atan2(dy, dx), pulse = 1 + Math.sin(now * 6) * .06;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(an); ctx.scale(pulse, pulse);
    ctx.fillStyle = "rgba(11,27,58,.85)"; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.283); ctx.fill();
    ctx.strokeStyle = mode === "defi" ? C.gold : C.sand; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = mode === "defi" ? C.gold : C.sand; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-4, -6); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = SANS; ctx.fillStyle = C.cream; ctx.textAlign = ax < 90 ? "left" : ax > w - 90 ? "right" : "center"; ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(5,13,31,.8)"; ctx.shadowBlur = 8;
    ctx.fillText(name.toUpperCase(), ax < 90 ? ax - 14 : ax > w - 90 ? ax + 14 : ax, ay + (ay > h / 2 ? -26 : 32));
    ctx.shadowBlur = 0;
  }
  function arrow(ox, oy) {
    var tb = null, td = 1e9;
    for (var i = 0; i < buoys.length; i++) { var b = buoys[i]; if (visited[b.id]) continue; var d = Math.hypot(b.x - S.x, b.y - S.y); if (d < td) { td = d; tb = b; } }
    if (tb) arrowTo(tb, tb.name, ox, oy);
  }
  function drawMini(ox, oy, vw, vh) {
    if (!mini) return;
    var X = MINI.x, Y = MINI.y, mw = MINI.w, mh = MINI.h, f = mw / MW, i;
    ctx.globalAlpha = .92; ctx.drawImage(mini, X, Y, mw, mh); ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(243,236,223,.35)"; ctx.lineWidth = 1; ctx.strokeRect(X + .5, Y + .5, mw - 1, mh - 1);
    ctx.strokeStyle = "rgba(243,236,223,.8)"; ctx.strokeRect(X + Math.max(0, ox * f) + .5, Y + Math.max(0, oy * f) + .5, Math.min(mw, vw * f) - 1, Math.min(mh, vh * f) - 1);
    if (mode === "defi") {
      ctx.fillStyle = "rgba(11,27,58,.9)";
      for (i = 0; i < DF.boats.length; i++) { ctx.beginPath(); ctx.arc(X + DF.boats[i].x * f, Y + DF.boats[i].y * f, 1.8, 0, 6.283); ctx.fill(); }
      if (DF.target) { ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(X + DF.target.x * f, Y + DF.target.y * f, 3 + Math.sin(now * 6), 0, 6.283); ctx.fill(); }
    } else for (i = 0; i < buoys.length; i++) {
      var b = buoys[i]; ctx.fillStyle = visited[b.id] ? C.lagoon : C.coral;
      ctx.beginPath(); ctx.arc(X + b.x * f, Y + b.y * f, 2.4, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = C.cream; ctx.beginPath(); ctx.arc(X + S.x * f, Y + S.y * f, 3.2, 0, 6.283); ctx.fill();
    ctx.strokeStyle = C.navy; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // le jet ski vu du ciel, l'avant vers +x (unités du monde, ~34 de long)
  function drawSki(g) {
    g.fillStyle = "rgba(5,13,31,.32)";
    g.beginPath(); g.ellipse(3, 4.5, 17, 7, 0, 0, 6.283); g.fill();
    // coque
    g.beginPath(); g.moveTo(18.5, 0);
    g.bezierCurveTo(14, -7.2, 3, -7.8, -12.5, -6.8); g.quadraticCurveTo(-15.5, -6.2, -15.5, -3.5); g.lineTo(-15.5, 3.5); g.quadraticCurveTo(-15.5, 6.2, -12.5, 6.8);
    g.bezierCurveTo(3, 7.8, 14, 7.2, 18.5, 0); g.closePath();
    g.fillStyle = C.cream; g.fill(); g.lineWidth = .7; g.strokeStyle = "rgba(11,27,58,.7)"; g.stroke();
    // bande sable sur le flanc, capot marine
    g.fillStyle = C.sand;
    g.beginPath(); g.moveTo(16, -1.6); g.bezierCurveTo(11, -6.2, 2, -6.6, -12, -5.9); g.lineTo(-12, -4.6); g.bezierCurveTo(2, -5.2, 10, -4.9, 16, -1.6); g.fill();
    g.beginPath(); g.moveTo(16, 1.6); g.bezierCurveTo(11, 6.2, 2, 6.6, -12, 5.9); g.lineTo(-12, 4.6); g.bezierCurveTo(2, 5.2, 10, 4.9, 16, 1.6); g.fill();
    g.fillStyle = C.navy;
    g.beginPath(); g.moveTo(15, 0); g.bezierCurveTo(12, -3.6, 8, -3.8, 5.5, -3.4); g.lineTo(5.5, 3.4); g.bezierCurveTo(8, 3.8, 12, 3.6, 15, 0); g.fill();
    // selle
    g.beginPath(); g.moveTo(3, -2.6); g.lineTo(-11, -2.4); g.quadraticCurveTo(-13, 0, -11, 2.4); g.lineTo(3, 2.6); g.quadraticCurveTo(4.2, 0, 3, -2.6); g.fill();
    // guidon
    g.strokeStyle = C.navy; g.lineWidth = 1.3; g.lineCap = "round";
    g.beginPath(); g.moveTo(4.5, -5.4); g.lineTo(5.2, 0); g.lineTo(4.5, 5.4); g.stroke();
    // pilote : gilet corail, bras vers le guidon, tête
    g.strokeStyle = "#e9b98f"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-2, -3.6); g.lineTo(4.2, -5.2); g.moveTo(-2, 3.6); g.lineTo(4.2, 5.2); g.stroke();
    g.fillStyle = C.coral; g.beginPath(); g.ellipse(-3.2, 0, 3.6, 4.9, 0, 0, 6.283); g.fill();
    g.fillStyle = "#2a1d16"; g.beginPath(); g.arc(-2.2, 0, 2.5, 0, 6.283); g.fill();
    g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(-1.6, -.8, .9, 0, 6.283); g.fill();
  }

  /* ------------------------------------------------------------ boucle */
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (paused || !ready) { last = 0; return; }
    var dt = last ? Math.min(.05, (t - last) / 1000) : 1 / 60; last = t;
    update(dt); draw(); if (popQ.length) popTick();
  }

  /* ------------------------------------------------------------ parties */
  function setMode(m) { mode = m; box.classList.toggle("m-defi", m === "defi"); }
  function hideCards() { cStart.hidden = true; cEnd.hidden = true; cOver.hidden = true; }
  function go(m) {
    if (!ready) return;
    audio();
    hideCards(); setMode(m || mode); elIsle.classList.remove("on"); near = null;
    if (mode === "defi") resetDefi();
    else if (!started) { started = true; reset(false); }
    started = true;
    playing = true; box.classList.remove("intro");
    tween = { t: 0, d: reduce ? .01 : 1.3, z0: z, z1: zPlay, x0: cam.x, y0: cam.y };
    elHelp.textContent = mode === "defi" ? (touchUI ? tr("Doigt sur l'écran : foncez vers la bouée dorée !", "Finger on the screen: race to the golden buoy!") : tr("Clic maintenu ou flèches : foncez vers la bouée dorée !", "Hold the mouse or use the arrows: race to the golden buoy!"))
      : (touchUI ? tr("Gardez le doigt là où vous voulez aller", "Keep your finger where you want to go") : tr("Maintenez le clic là où vous voulez aller · ou les flèches", "Hold the mouse button where you want to go · or use the arrows"));
    if (mode === "defi" || nVisited === 0) setTimeout(function () { if (playing && (mode === "defi" ? !DF.run : !timing)) elHelp.classList.add("on"); }, reduce ? 0 : 1100);
    cv.focus({ preventScroll: true });
  }
  function replay() {                                  // rejouer tout de suite, sans repasser par l'accueil
    audio(); hideCards(); setMode("defi"); resetDefi();
    playing = true; cam.x = S.x; cam.y = S.y; z = zPlay;
    elHelp.classList.remove("on");
    cv.focus({ preventScroll: true });
  }
  function reset(full) {
    visited = {}; nVisited = 0; elapsed = 0; timing = false; roam = false; near = null;
    elN.innerHTML = "0<i>/" + NB + "</i>"; elTm.textContent = "0:00"; elIsle.classList.remove("on");
    foam = []; drops = []; trail = [];
    if (full) home();
  }
  function finish() {
    if (nVisited < NB || mode !== "balade") return;
    timing = false; playing = false; ptr.on = false; keys = {};
    var t = elapsed, rec = !best || t < best;
    if (rec) { best = t; store.set("adora-jetski-best", String(best)); SFX.record(); }
    elBest.textContent = fmt(best);
    $(".j-fin").textContent = fmt(t);
    $(".j-rang").textContent = t < 75 ? tr("Pilote de la mer d'Andaman", "Andaman Sea ace") : t < 120 ? tr("Capitaine des îles", "Island captain") : tr("Belle balade !", "Lovely ride!");
    $(".j-rec2").textContent = rec ? tr("Nouveau record sur cet appareil !", "New best time on this device!") : tr("Record : ", "Best: ") + fmt(best);
    elIsle.classList.remove("on"); near = null;
    cEnd.hidden = false;
    elSr.textContent = tr("Tour des îles bouclé en ", "Island tour done in ") + fmt(t) + ".";
    setTimeout(function () { $(".j-again").focus({ preventScroll: true }); }, 50);
  }

  /* ------------------------------------------------------------ commandes */
  function setPtr(ev) { var r = cv.getBoundingClientRect(); ptr.x = ev.clientX - r.left; ptr.y = ev.clientY - r.top; }
  cv.addEventListener("pointerdown", function (ev) {
    if (!playing) return;
    audio();
    ptr.on = true; setPtr(ev);
    try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
    ev.preventDefault();
  });
  cv.addEventListener("pointermove", function (ev) { if (ptr.on) setPtr(ev); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { cv.addEventListener(n, function () { ptr.on = false; }); });
  var KM = { arrowup: "up", z: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", q: "left", a: "left", arrowright: "right", d: "right" };
  box.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
    if ((ev.key === " " || ev.key === "Enter") && !cOver.hidden && !(ev.target && ev.target.closest && ev.target.closest("button:not(.j-replay)"))) { ev.preventDefault(); replay(); return; }
    var k = KM[(ev.key || "").toLowerCase()];
    if (k && playing && !(ev.target && ev.target.closest && ev.target.closest("button"))) { keys[k] = true; ev.preventDefault(); audio(); }
    else if (k && playing && /^Arrow/.test(ev.key)) { keys[k] = true; ev.preventDefault(); }
    if (ev.key === "Tab") {
      var f = Array.prototype.filter.call(box.querySelectorAll("button"), function (x) { return x.offsetParent !== null && !x.disabled && getComputedStyle(x.closest(".j-isle") || x).opacity !== "0"; });
      if (!f.length) return;
      if (ev.shiftKey && D.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && D.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    }
  });
  box.addEventListener("keyup", function (ev) { var k = KM[(ev.key || "").toLowerCase()]; if (k) keys[k] = false; });
  W.addEventListener("blur", function () { keys = {}; ptr.on = false; });
  box.addEventListener("click", function (ev) {
    var t = ev.target;
    if (t.closest(".j-go")) go("defi");
    else if (t.closest(".j-replay")) replay();
    else if (t.closest(".j-bal") || t.closest(".j-bal2")) { if (mode === "balade" && started && nVisited === NB) reset(true); go("balade"); }
    else if (t.closest(".j-defi")) go("defi");
    else if (t.closest(".j-again")) { reset(true); setMode("balade"); started = true; hideCards(); playing = true; cam.x = S.x; cam.y = S.y; go("balade"); }
    else if (t.closest(".j-roam")) { roam = true; hideCards(); playing = true; cv.focus({ preventScroll: true }); }
    else if (t.closest(".j-snd")) { SND.on = !SND.on; store.set("adora-jetski-son", SND.on ? "1" : "0"); btnSnd.setAttribute("aria-pressed", String(SND.on)); if (SND.on) audio(); else if (SND.engG) SND.engG.gain.value = 0; }
    else if (t.closest(".j-x") || t.closest(".j-close")) close();
    else if (t.closest(".j-promo-go")) { close(true); H.nav(1, "jet-ski"); }
    else if (t.closest(".j-dive")) { var id = t.closest(".j-dive").getAttribute("data-to"); close(true); H.nav(1, id); }
  });
  W.addEventListener("resize", function () { if (opened) resize(); });
  D.addEventListener("visibilitychange", function () { paused = D.hidden; last = 0; keys = {}; ptr.on = false; if (SND.ac) { if (D.hidden) SND.ac.suspend(); else if (opened) SND.ac.resume(); } });

  /* ------------------------------------------------------------ ouverture, fermeture */
  var from = null;
  function open() {
    from = D.activeElement; opened = true; paused = false;
    box.hidden = false; resize(); load();
    keys = {}; ptr.on = false; near = null; elIsle.classList.remove("on");
    if (mode === "balade" && started && (nVisited < NB || roam)) {
      // on revient d'une île : la balade reprend où on l'avait laissée (le chrono était en pause)
      box.classList.remove("intro"); hideCards();
      playing = true; z = zPlay; cam.x = S.x; cam.y = S.y; S.vx *= .2; S.vy *= .2;
    } else {
      // le défi recommence toujours depuis l'accueil
      box.classList.add("intro"); playing = false; z = zCover; cam.x = MW / 2; cam.y = MH / 2;
      DF.over = false; DF.run = false; DF.ending = 0; setMode("defi"); hideCards(); cStart.hidden = false;
      var rl = $(".j-recl"); rl.hidden = !DF.best; rl.textContent = tr("Votre record : ", "Your best: ") + num(DF.best);
      if (ready) { btnGo.disabled = btnBal.disabled = false; btnGo.textContent = tr("Jouer →", "Play →"); }
    }
    if (SND.ac && SND.on) SND.ac.resume();
    void box.offsetWidth; box.classList.add("on");
    last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    setTimeout(function () { (playing ? cv : $(".j-card:not([hidden]) .btn-main") || $(".j-x")).focus({ preventScroll: true }); }, 60);
  }
  function close(toIsland) {
    if (!opened) return;
    opened = false; playing = false; ptr.on = false; keys = {};
    if (mode === "defi") { DF.run = false; DF.over = false; }
    box.classList.remove("on"); elIsle.classList.remove("on"); elHelp.classList.remove("on");
    if (SND.engG) SND.engG.gain.value = 0;
    setTimeout(function () { if (!opened) { box.hidden = true; cancelAnimationFrame(raf); if (SND.ac) SND.ac.suspend(); } }, 480);
    if (!toIsland && from && from.focus) from.focus({ preventScroll: true });
    if (!toIsland) H.closed();
  }
  cv.tabIndex = -1;
  W.AdoraJeu = { start: open, close: close, isOpen: function () { return opened; }, _p: PORTS, _tp: function (x, y) { S.x = x; S.y = y; S.vx = S.vy = 0; cam.x = x; cam.y = y; }, _v: function () { return visited; }, _m: function () { return { M: Array.from(M), GW: GW, GH: GH }; }, _w: function (x, y) { return water(x, y); },
    _P: function () { return DF.path; }, _B: function () { return DF.boats.map(function (b) { return [Math.round(b.x), Math.round(b.y)]; }); },
    _d: function () { return { mode: mode, run: DF.run, over: DF.over, score: DF.score, time: +DF.time.toFixed(2), n: DF.n, combo: DF.combo, boost: +DF.boost.toFixed(2), tg: DF.target ? [Math.round(DF.target.x), Math.round(DF.target.y)] : null, path: DF.path.length, pearls: DF.pearls.length, boats: DF.boats.length, cans: DF.cans.length, best: DF.best, pmax: +(DF.pmax || 0).toFixed(1) }; },
    _s: function () { return { x: S.x, y: S.y, v: Math.hypot(S.vx, S.vy), z: z, n: nVisited, t: elapsed, near: near, playing: playing, p: ptr.on, thr: +S.thr.toFixed(2), a: +S.a.toFixed(2), vx: +S.vx.toFixed(1), vy: +S.vy.toFixed(1), sx: (S.x - cam.x) * z + w / 2, sy: (S.y - cam.y) * z + h / 2, mode: mode }; } };
})();
