/* Adora Tourism — « Explorateur » : le large → l'île → le spot, plongées vidéo au clic. Sans dépendance. */
(function () {
  "use strict";
  var D = document, W = window, B = D.body;
  var Q = function (s, el) { return (el || D).querySelector(s); };
  var QA = function (s, el) { return Array.prototype.slice.call((el || D).querySelectorAll(s)); };
  var DATA = JSON.parse(Q("#app-data").textContent);
  var CAT = DATA.cat, EXC = DATA.exc, ORDER = DATA.order, RATES = DATA.rates;
  var WHATSAPP = ""; // numéro au format international sans « + » (ex. 66XXXXXXXXX) : à compléter par Adora
  var ROOT = B.getAttribute("data-root") || "", EN = D.documentElement.lang === "en";
  function tr(fr, en) { return EN ? en : fr; }
  var reduce = W.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var small = W.matchMedia("(max-width: 900px)");
  var hover = W.matchMedia("(hover: hover) and (pointer: fine)");
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var mk = function (n) { try { performance.mark(n); } catch (e) {} };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var frame = function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); };

  /* ------------------------------------------------------------ prix en 3 devises (comme la v1) */
  var NBSP = " ", NNBSP = " ";
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, EN ? "," : NNBSP); }
  function baht(t) { return EN ? "฿" + grp(t) : grp(t) + NBSP + "฿"; }
  function euro(t) { var n = grp(Math.round(t / RATES.EUR)); return "≈ " + (EN ? "€" + n : n + NBSP + "€"); }
  function dollar(t) { var n = grp(Math.round(t / RATES.USD)); return "≈ " + (EN ? "$" + n : n + NBSP + "$"); }
  var FMT = { THB: baht, EUR: euro, USD: dollar };
  var cur = store.get("adora-devise");
  if (!FMT[cur]) cur = "THB";
  function priceParts(t) {
    var order = cur === "THB" ? ["THB", "EUR", "USD"] : cur === "EUR" ? ["EUR", "THB", "USD"] : ["USD", "THB", "EUR"];
    return { main: FMT[order[0]](t), alt: FMT[order[1]](t) + " · " + FMT[order[2]](t) };
  }
  function paintPrice(el) {
    var p = priceParts(+el.getAttribute("data-thb")), m = Q(".p-main .v", el), a = Q(".p-alt", el);
    if (m) m.textContent = p.main;
    if (a) a.textContent = p.alt;
  }
  function paintAll(root) { QA(".price[data-thb]", root).forEach(paintPrice); }
  function priceHTML(t, unit) {
    return '<span class="price" data-thb="' + t + '"><span class="p-main"><span class="v"></span>' + (unit ? ' <small class="u">' + unit + "</small>" : "") + '</span><span class="p-alt"></span></span>';
  }
  function setCur(c) {
    mk("devise");
    cur = c; store.set("adora-devise", c);
    QA("[data-cur]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-cur") === c ? "true" : "false"); });
    paintAll(); majTotal();
  }

  /* ------------------------------------------------------------ boucles sans couture
     L'attribut loop fait revenir le navigateur au début : 2 à 3 images de pause à chaque tour. Ici, la vidéo (MP4
     fragmenté, sans images B) est ajoutée à la suite d'elle-même dans un tampon Media Source en mode « sequence » :
     la lecture ne revient jamais en arrière, donc aucune pause. Sinon (navigateur sans Media Source) : loop classique. */
  var MSrc = W.ManagedMediaSource || W.MediaSource, LOOPMIME = 'video/mp4; codecs="avc1.640028"';
  var mseOK = !!(MSrc && MSrc.isTypeSupported && MSrc.isTypeSupported(LOOPMIME) && W.fetch && W.URL && URL.createObjectURL);
  var bufs = {};
  function loopBuf(url) {
    if (!bufs[url]) bufs[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        var dv = new DataView(buf), o = 0, init = null, media = [];
        while (o + 8 <= buf.byteLength) {
          var sz = dv.getUint32(o), ty = String.fromCharCode(dv.getUint8(o + 4), dv.getUint8(o + 5), dv.getUint8(o + 6), dv.getUint8(o + 7));
          if (sz < 8) break;
          if (ty === "moof" && !init) init = buf.slice(0, o);
          if (ty === "moof" || ty === "mdat") media.push(new Uint8Array(buf, o, sz));
          o += sz;
        }
        if (!init || !media.length) throw new Error("mp4");
        var n = 0; media.forEach(function (m) { n += m.length; });
        var all = new Uint8Array(n), at = 0; media.forEach(function (m) { all.set(m, at); at += m.length; });
        return { init: init, media: all.buffer };
      });
    bufs[url].catch(function () { delete bufs[url]; });
    return bufs[url];
  }
  function dropVideo(v) { v.pause(); loopStop(v); v.removeAttribute("src"); v.load(); v.remove(); }
  function loopStop(v) { if (v._loop) { v._loop(); v._loop = null; } }
  function loopSrc(v, url) {
    loopStop(v);
    function classic() { v.loop = true; v.src = url; }
    if (!mseOK) { classic(); return Promise.resolve(); }
    var ms = new MSrc(), dead = false, sb = null, dur = 0, obj = URL.createObjectURL(ms);
    if (MSrc === W.ManagedMediaSource) v.disableRemotePlayback = true;
    v.loop = false;
    function pump() {
      if (dead || !sb || sb.updating || ms.readyState !== "open") return;
      var b = sb.buffered; if (!b.length) return;
      var end = b.end(b.length - 1), cur = v.currentTime;
      if (!dur) dur = end;
      try {
        if (end - cur < dur + 1.2) { sb.appendBuffer(v._media); return; }
        // on efface seulement des tours entiers déjà joués : chaque tour commence par une image clé (effacer au milieu
        // d'un groupe d'images effacerait aussi la suite, jusqu'à l'image clé suivante)
        var k = Math.floor(cur / dur) - 1;
        if (k >= 1 && k * dur - b.start(0) > .5) sb.remove(b.start(0), k * dur - .005);
      } catch (e) {}
    }
    v._dbg = function () { return { ms: ms.readyState, sb: sb ? { up: sb.updating, buf: sb.buffered.length ? [sb.buffered.start(0), sb.buffered.end(sb.buffered.length - 1), sb.buffered.length] : null } : null, dur: dur, cur: v.currentTime, rs: v.readyState }; };
    v._loop = function () { dead = true; v.removeEventListener("timeupdate", pump); try { URL.revokeObjectURL(obj); } catch (e) {} };
    var ready = new Promise(function (res) {
      ms.addEventListener("sourceopen", function () {
        loopBuf(url).then(function (p) {
          if (dead) return res();
          sb = ms.addSourceBuffer(LOOPMIME); sb.mode = "sequence"; v._media = p.media;
          sb.addEventListener("updateend", pump);
          sb.appendBuffer(p.init);
          sb.addEventListener("updateend", function once() { sb.removeEventListener("updateend", once); if (!dead) sb.appendBuffer(p.media); res(); });
        }).catch(function () { if (!dead) { v._loop = null; classic(); } res(); });
      }, { once: true });
    });
    v.addEventListener("timeupdate", pump);
    v.src = obj;
    return ready;
  }

  /* ------------------------------------------------------------ médias */
  var paused = store.get("adora-pause") === "1";
  function motion() { return !reduce && !paused; }
  function sz() { return small.matches ? "m" : "d"; }
  function clipSrc(id, kind) { return ROOT + "media/" + id + "-" + kind + "-" + sz() + ".mp4"; }
  function stillSrc(id, kind, s) { return ROOT + "media/" + id + "-" + kind + "-" + (s || sz()) + ".webp"; }

  // petite réserve de vidéos préchargées (survol d'une île = on commence à charger sa plongée)
  var pool = {}, poolOrder = [];
  function vid(src) {
    if (pool[src]) return pool[src];
    var v = D.createElement("video");
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", "");
    v.preload = "auto"; v.disablePictureInPicture = true;
    v.addEventListener("error", function () { v._bad = true; });
    // en ligne : on télécharge la vidéo entière avant de la jouer (en local / fichier : lecture directe)
    if (/^https?:$/.test(location.protocol) && W.fetch && W.URL && URL.createObjectURL) {
      v._wait = fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (b) { v._url = URL.createObjectURL(new Blob([b], { type: "video/mp4" })); v.src = v._url; v.load(); }, function () { v.src = src; v.load(); });
    } else { v.src = src; v._wait = Promise.resolve(); }
    pool[src] = v; poolOrder.push(src);
    if (poolOrder.length > 12) {
      var old = poolOrder.shift(), ov = pool[old]; delete pool[old];
      if (ov && !ov.parentNode) { ov.removeAttribute("src"); ov.load(); if (ov._url) URL.revokeObjectURL(ov._url); }
    }
    return v;
  }
  function warm(id, kinds) { if (!motion()) return; kinds.forEach(function (k) { vid(clipSrc(id, k)); }); }
  function ready(v, ms) {
    var t0 = Date.now();
    return Promise.race([v._wait || Promise.resolve(), wait(ms || 6000)]).then(function () { return ready2(v, Math.max(400, (ms || 6000) - (Date.now() - t0))); });
  }
  function ready2(v, ms) {
    return new Promise(function (res) {
      if (v._bad) return res(false);
      if (v.readyState >= 3) return res(true);
      var t = setTimeout(function () { done(v.readyState >= 3); }, ms);
      function done(ok) { clearTimeout(t); v.removeEventListener("canplay", ok1); v.removeEventListener("error", ko); res(ok); }
      function ok1() { done(true); }
      function ko() { done(false); }
      v.addEventListener("canplay", ok1); v.addEventListener("error", ko);
      if (v.readyState === 0 && v.networkState !== 2) v.load();
    });
  }
  var fxbox = Q("#fxbox"), haze = Q("#haze"), shadeEl = Q("#shade");
  function shade(n) { shadeEl.setAttribute("data-on", String(n)); }
  // joue une vidéo par-dessus la scène ; elle n'apparaît qu'une fois sa 1re image réellement peinte (pas de flash noir)
  // renvoie { shown, ended } ; near = { at: secondes avant la fin, fn } pour lancer la brume juste avant la fin
  function playClip(v, rate, near, soft) {
    var resShown, resEnded, isShown = false, end = false, fired = false;
    var shown = new Promise(function (r) { resShown = r; }), ended = new Promise(function (r) { resEnded = r; });
    QA("video", fxbox).forEach(function (o) { if (o !== v) { o.pause(); fxbox.removeChild(o); } });
    fxbox.classList.remove("fade"); fxbox.classList.toggle("soft", !!soft);
    if (v.parentNode !== fxbox) fxbox.appendChild(v);
    if (v.currentTime > .01) { try { v.currentTime = 0; } catch (e) {} }
    v.playbackRate = rate || 1;
    function reveal() { if (isShown) return; isShown = true; mk("clip-visible"); fxbox.classList.add("on"); resShown(); }
    function onPlaying() {
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function () { reveal(); });
      requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(reveal, 60); }); });
    }
    function tick() {
      if (end) return;
      if (near && !fired && v.duration && (v.duration - v.currentTime) / v.playbackRate < near.at) { fired = true; near.fn(); }
      requestAnimationFrame(tick);
    }
    function fin() { if (end) return; end = true; mk("clip-fin"); clearTimeout(guard); try { var q = v.getVideoPlaybackQuality(); (W.__vq = W.__vq || []).push([v.currentSrc.split("/").pop(), q.droppedVideoFrames, q.totalVideoFrames]); } catch (e) {} reveal(); if (near && !fired) { fired = true; near.fn(); } resEnded(); }
    var guard = setTimeout(fin, ((v.duration || 3.1) / (rate || 1)) * 1000 + 3500);
    v.addEventListener("playing", onPlaying, { once: true });
    v.addEventListener("ended", fin, { once: true });
    function start() { mk("clip-play"); var p = v.play(); if (p && p.catch) p.catch(fin); requestAnimationFrame(tick); }
    // les vidéos démarrent et s'arrêtent en douceur (courbe de vitesse au montage) : l'image que Chrome saute au lancement est invisible
    start();
    return { shown: shown, ended: ended };
  }
  // retire la vidéo ; en fondu (0,4 s) quand l'image fixe identique est déjà dessous
  function hideClip(fade) {
    if (!fade) { fxbox.classList.remove("on", "fade", "soft"); QA("video", fxbox).forEach(function (o) { o.pause(); fxbox.removeChild(o); }); return Promise.resolve(); }
    mk("fondu"); fxbox.classList.remove("soft"); fxbox.classList.add("fade"); fxbox.classList.remove("on");
    return wait(420).then(function () { if (!fxbox.classList.contains("on")) { fxbox.classList.remove("fade"); QA("video", fxbox).forEach(function (o) { o.pause(); fxbox.removeChild(o); }); } });
  }
  // les clips qui arrivent sur l'île finissent par 0,5 s de « mise au point » (la dernière image se fond dans l'image fixe, au montage) :
  // l'île, son ombrage et le panneau se mettent en place pendant cette mise au point, sous la vidéo ; le fondu final est alors invisible
  var FOCUS = .5;
  function landing(before) {
    return { at: FOCUS + .04, fn: function () { if (before) before(); show(lv1, true); shade(1); requestAnimationFrame(function () { lv1.classList.add("show"); }); } };
  }
  function landed() { show(lv1, true); shade(1); lv1.classList.add("show"); }
  function hazeTo(on, s) {
    haze.style.setProperty("--hz", (s == null ? .6 : s) + "s");
    haze.classList.toggle("on", on);
    return wait((s == null ? .6 : s) * 1000);
  }
  function imgReady(img) {
    return new Promise(function (res) {
      function d() { if (img.decode) img.decode().then(res, res); else res(); }
      if (img.complete && img.naturalWidth) return d();
      img.addEventListener("load", d, { once: true }); img.addEventListener("error", res, { once: true });
      setTimeout(res, 5000);
    });
  }

  /* ------------------------------------------------------------ niveaux */
  var lv0 = Q("#lv0"), lv1 = Q("#lv1"), lv2 = Q("#lv2"), world = Q("#world"), panel = Q("#panel");
  var l1img = Q("#l1img"), l1src = Q("#l1src"), l2img = Q("#l2img"), l2src = Q("#l2src");
  var state = { lvl: 0, id: null }, busy = false, pending = null;
  function baseT() { return small.matches ? "" : "translate(-50%, -50%) "; }
  function hot(id) { var h = EXC[id].hot || {}; return h.far ? { x: 6, y: 8, r: 3 } : h; }
  function zoomWorld(id, on, ms) {
    mk(on ? "zoom-avant" : "zoom-arriere");
    var h = hot(id);
    world.style.transition = "none";
    world.style.transformOrigin = h.x + "% " + h.y + "%";
    if (!on) world.style.transform = baseT() + "scale(2.8)";
    void world.offsetWidth;
    world.style.transition = "transform " + (ms / 1000) + "s " + (on ? "cubic-bezier(.55,0,.75,.2)" : "cubic-bezier(.16,1,.3,1)");
    world.style.transform = baseT() + (on ? "scale(2.8)" : "scale(1)");
    return wait(ms);
  }
  function resetWorld() { world.style.transition = "none"; world.style.transform = small.matches ? "none" : ""; world.style.transformOrigin = ""; }
  function centerOn(id) { // mobile : la carte se fait glisser ; on amène l'île au centre avant de plonger
    if (!small.matches) return Promise.resolve();
    var h = hot(id), x = world.offsetWidth * h.x / 100 - lv0.clientWidth / 2;
    if (Math.abs(lv0.scrollLeft - x) < 30) return Promise.resolve();
    lv0.scrollTo({ left: x, behavior: motion() ? "smooth" : "auto" });
    return wait(motion() ? 450 : 0);
  }

  function fillIsland(id) {
    mk("remplit-ile");
    var e = EXC[id], t = Q("#p-" + id);
    l1src.srcset = stillSrc(id, "ile", "m"); l1img.src = stillSrc(id, "ile", "d");
    l1img.alt = tr(e.nom + " vue du ciel", e.nom + " from the air");
    Q("#l1credit").textContent = e.credit;
    panel.innerHTML = ""; panel.appendChild(t.content.cloneNode(true)); panel.scrollTop = 0;
    paintAll(panel); galInit();
    return imgReady(l1img);
  }
  function fillSpot(id) {
    mk("remplit-spot");
    var e = EXC[id];
    l2src.srcset = stillSrc(id, "spot", "m"); l2img.src = stillSrc(id, "spot", "d");
    l2img.alt = e.spot[0] + " · " + e.nom;
    Q("#spot-k").textContent = e.n + " · " + e.nom;
    Q("#spot-title").textContent = e.spot[0];
    Q("#spot-s").textContent = e.spot[1];
    Q("#spot-up").textContent = tr("↑ Remonter · ", "↑ Back up · ") + e.nom;
    return imgReady(l2img);
  }
  function show(lv, on) { mk((on ? "affiche-" : "cache-") + lv.id); lv.hidden = !on; if (!on) lv.classList.remove("show"); }
  function settle(t) {
    state = { lvl: t.lvl, id: t.id };
    B.setAttribute("data-lvl", t.lvl);
    D.title = t.lvl === 0 ? tr("Adora Tourism · Excursions à Phuket", "Adora Tourism · Phuket excursions") : (t.lvl === 2 ? EXC[t.id].spot[0] + " · " : "") + EXC[t.id].nom + " · Adora Tourism";
    QA(".chip, .far button").forEach(function (c) { c.classList.toggle("on", c.getAttribute("data-x") === t.id); });
  }
  function focusLevel(t) {
    var el = t.lvl === 1 ? Q(".p-t", panel) : t.lvl === 2 ? Q("#spot-title") : null;
    if (el) { el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); }
  }

  // ---- le spot vivant : une boucle douce (Wan 2.2 en local, agrandie par SeedVR2) se pose en fondu sur l'image fixe
  var l2v = Q("#l2v"), l2For = null;
  function l2Src(id) { return ROOT + "media/" + id + "-vivant-" + sz() + ".mp4"; }
  function spotLive(id) {
    if (!motion() || !EXC[id] || !EXC[id].sv || D.hidden) return;
    l2For = id;
    l2v.classList.remove("on", "off");
    loopSrc(l2v, l2Src(id)).then(function () {
      if (l2For !== id || state.lvl !== 2 || state.id !== id || busy) return;
      var p = l2v.play(); if (p && p.catch) p.catch(function () {});
      var shown = function () { if (l2For === id && state.lvl === 2) l2v.classList.add("on"); };
      if (l2v.requestVideoFrameCallback) l2v.requestVideoFrameCallback(function () { requestAnimationFrame(shown); });
      else l2v.addEventListener("playing", shown, { once: true });
    });
  }
  // on revient à l'image fixe (identique au début des vidéos de transition) : fondu de 0,3 s
  function spotStill(now) {
    l2For = null;
    if (!l2v.classList.contains("on")) { l2v.pause(); return; }
    l2v.classList.add("off"); l2v.classList.remove("on");
    if (now) { l2v.pause(); return; }
    setTimeout(function () { if (!l2For) l2v.pause(); }, 320);
  }
  function warmSpot(id) { if (motion() && EXC[id] && EXC[id].sv && mseOK) loopBuf(l2Src(id)); }

  // ---- les transitions : vidéos à 60 i/s exacts, lues à vitesse 1, départ/arrivée adoucis au montage (découvrir ~2,6 s · revenir ~1,4 s)
  function setZoomed(id) { var h = hot(id); world.style.transition = "none"; world.style.transformOrigin = h.x + "% " + h.y + "%"; world.style.transform = baseT() + "scale(2.8)"; }
  async function largeToIsland(id) {
    hideTip(); await centerOn(id);
    var v = motion() ? vid(clipSrc(id, "in")) : null;
    var filled = fillIsland(id);
    if (v) {
      var z = zoomWorld(id, true, 950), h = wait(330).then(function () { return hazeTo(true, .6); });
      var ok = await ready(v, 7000);
      await Promise.all([z, h, filled]);
      if (ok) {
        var c = playClip(v, 1, landing());
        await c.shown; show(lv0, false); hazeTo(false, .5);
        await c.ended;
        landed(); await hideClip(true);
      } else { show(lv0, false); show(lv1, true); shade(1); lv1.classList.add("show"); await hazeTo(false, .6); }
    } else {
      await hazeTo(true, .35); await filled; show(lv0, false); show(lv1, true); shade(1); lv1.classList.add("show"); await hazeTo(false, .45);
    }
    resetWorld();
  }
  async function islandToLarge(id) {
    lv1.classList.remove("show");
    var v = motion() ? vid(clipSrc(id, "out")) : null;
    if (v) {
      var ok = await Promise.all([ready(v, 7000), wait(150)]).then(function (r) { return r[0]; });
      if (ok) {
        var c = playClip(v, 1, { at: .36, fn: function () { hazeTo(true, .34); } }, true);
        await c.shown; shade(0); await c.ended; await wait(60);
      } else await hazeTo(true, .5);
      setZoomed(id); show(lv1, false); show(lv0, true); shade(0); await hideClip(false); await frame();
      hazeTo(false, .7); await zoomWorld(id, false, 1150);
    } else {
      await hazeTo(true, .35); show(lv1, false); show(lv0, true); shade(0); await hazeTo(false, .45);
    }
    resetWorld();
  }
  async function islandToIsland(a, b) {
    lv1.classList.remove("show");
    var v1 = motion() ? vid(clipSrc(a, "out")) : null, v2 = motion() ? vid(clipSrc(b, "in")) : null;
    if (v1 && v2) {
      var ok = await Promise.all([ready(v1, 7000), wait(150)]).then(function (r) { return r[0]; });
      if (ok) {
        var c1 = playClip(v1, 1, { at: .32, fn: function () { hazeTo(true, .3); } }, true);
        await c1.shown; shade(0); await c1.ended; await wait(40);
      } else { await hazeTo(true, .45); }
      show(lv1, false);
      var filled = fillIsland(b);
      var ok2 = await ready(v2, 7000); await filled;
      if (ok2) {
        var c2 = playClip(v2, 1, landing());
        await c2.shown; hazeTo(false, .4); await c2.ended;
        landed(); await hideClip(true);
      } else { await hideClip(false); show(lv1, true); shade(1); lv1.classList.add("show"); await hazeTo(false, .5); }
    } else {
      await hazeTo(true, .35); await fillIsland(b); lv1.classList.add("show"); await hazeTo(false, .45);
    }
  }
  async function islandToSpot(id) {
    lv1.classList.remove("show");
    var v = motion() ? vid(clipSrc(id, "dive")) : null, filled = fillSpot(id);
    if (v) {
      var ok = await Promise.all([ready(v, 7000), wait(150), filled]).then(function (r) { return r[0]; });
      if (ok) {
        var c = playClip(v, 1, null, true);
        await c.shown; shade(0); await c.ended;
        show(lv1, false); show(lv2, true); shade(2); await frame(); lv2.classList.add("show"); await hideClip(true);
      } else { await hazeTo(true, .45); show(lv1, false); show(lv2, true); shade(2); lv2.classList.add("show"); await hazeTo(false, .5); }
    } else { await hazeTo(true, .35); await filled; show(lv1, false); show(lv2, true); shade(2); lv2.classList.add("show"); await hazeTo(false, .45); }
  }
  async function spotToIsland(id) {
    lv2.classList.remove("show");
    spotStill();
    var v = motion() ? vid(clipSrc(id, "rise")) : null;
    if (v) {
      var ok = await Promise.all([ready(v, 7000), wait(150)]).then(function (r) { return r[0]; });
      if (ok) {
        var c = playClip(v, 1, landing(function () { show(lv2, false); }), true);
        await c.shown; shade(0); await c.ended;
        landed(); await hideClip(true);
      } else { await hazeTo(true, .45); show(lv2, false); show(lv1, true); shade(1); lv1.classList.add("show"); await hazeTo(false, .5); }
    } else { await hazeTo(true, .35); show(lv2, false); show(lv1, true); shade(1); lv1.classList.add("show"); await hazeTo(false, .45); }
  }
  async function spotToLarge(id) {
    lv2.classList.remove("show");
    spotStill();
    await hazeTo(true, motion() ? .6 : .35);
    show(lv2, false); show(lv0, true); shade(0);
    if (motion()) { setZoomed(id); await frame(); hazeTo(false, .7); await zoomWorld(id, false, 1150); }
    else await hazeTo(false, .45);
    resetWorld();
  }

  async function go(t) {
    var f = state;
    if (f.lvl === t.lvl && f.id === t.id) return;
    busy = true; B.classList.add("busy"); closeSheet(true); pauseLive();
    try {
      if (f.lvl === 0) {
        await largeToIsland(t.id); settle({ lvl: 1, id: t.id }); warm(t.id, ["dive", "out"]);
        if (t.lvl === 2) await islandToSpot(t.id);
      } else if (f.lvl === 1) {
        if (t.lvl === 0) await islandToLarge(f.id);
        else {
          if (t.id !== f.id) { await islandToIsland(f.id, t.id); settle({ lvl: 1, id: t.id }); }
          if (t.lvl === 2) await islandToSpot(t.id);
        }
      } else {
        if (t.lvl === 0) await spotToLarge(f.id);
        else {
          await spotToIsland(f.id); settle({ lvl: 1, id: f.id });
          if (t.id !== f.id) { await islandToIsland(f.id, t.id); settle({ lvl: 1, id: t.id }); }
          if (t.lvl === 2) await islandToSpot(t.id);
        }
      }
      settle(t);
      if (t.lvl === 1) { warm(t.id, ["dive", "out"]); var nx = neighbour(t.id, 1); setTimeout(function () { if (state.lvl === 1) warm(nx, ["in"]); }, 1200); }
      if (t.lvl === 2) { warm(t.id, ["rise"]); spotLive(t.id); }
      if (t.lvl === 1) setTimeout(function () { if (state.lvl === 1) warmSpot(t.id); }, 1600);
      focusLevel(t);
    } catch (err) {
      // filet de sécurité : on affiche directement le niveau demandé
      hideClip(false); haze.classList.remove("on"); resetWorld();
      show(lv0, t.lvl === 0); show(lv1, t.lvl === 1); show(lv2, t.lvl === 2); shade(t.lvl);
      if (t.lvl >= 1) { fillIsland(t.id); lv1.classList.add("show"); }
      if (t.lvl === 2) { fillSpot(t.id); lv2.classList.add("show"); }
      settle(t);
      if (t.lvl === 2) spotLive(t.id); else spotStill(true);
    } finally {
      busy = false; B.classList.remove("busy");
      if (pending) { var p = pending; pending = null; go(p); }
      else if (state.lvl === 1) setTimeout(panelPlay, 380);
    }
  }
  function parse() {
    var p = location.hash.replace(/^#\/?/, "").split("/");
    return EXC[p[0]] ? { lvl: p[1] === "spot" ? 2 : 1, id: p[0] } : { lvl: 0, id: null };
  }
  function route() { var t = parse(); if (busy) { pending = t; return; } go(t); }
  function nav(lvl, id) {
    var h = lvl === 0 ? "#/" : "#/" + id + (lvl === 2 ? "/spot" : "");
    if (location.hash === h || (lvl === 0 && !location.hash)) { route(); return; }
    location.hash = h;
  }
  W.addEventListener("hashchange", route);
  function neighbour(id, d) { var i = ORDER.indexOf(id); return ORDER[(i + d + ORDER.length) % ORDER.length]; }

  /* ------------------------------------------------------------ survol des îles */
  var tip = Q("#tip"), tipFor = null;
  function showTip(id, anchor) {
    if (!hover.matches || state.lvl !== 0 || busy) return;
    var e = EXC[id];
    QA(".spot").forEach(function (s) { s.classList.toggle("on", s.getAttribute("data-x") === id); });
    QA(".chip").forEach(function (c) { c.classList.toggle("on", c.getAttribute("data-x") === id); });
    warm(id, ["in"]);
    if (tipFor !== id) {
      tip.innerHTML = '<div class="tk">' + tr("Excursion ", "Trip ") + e.n + " · " + e.duree + '</div><div class="tt"></div><div class="ts"></div><div class="tp"><small>' + tr("dès", "from") + '</small>' + priceHTML(e.min, e.unit) + '</div><div class="tc">' + tr("Cliquer pour plonger", "Click to dive in") + '</div>';
      Q(".tt", tip).textContent = e.nom; Q(".ts", tip).textContent = e.repere + " · " + e.f.length + tr(" formule", " package") + (e.f.length > 1 ? "s" : "");
      paintAll(tip); tipFor = id;
    }
    var spot = Q('.spot[data-x="' + id + '"]') || anchor; if (!spot) return;
    tip.hidden = false;
    var r = spot.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, vw = W.innerWidth, vh = W.innerHeight;
    var ring = Q(".ring", spot), rw = ring ? ring.offsetWidth / 2 : 20;
    var x = r.left + rw + 18; if (x + tw > vw - 16) x = r.left - rw - 18 - tw;
    var y = r.top - th / 2; y = Math.max(86, Math.min(vh - th - 90, y));
    tip.style.left = Math.max(12, x) + "px"; tip.style.top = y + "px";
    tip.classList.add("on");
  }
  function hideTip() { tip.classList.remove("on"); QA(".spot.on, .strip .chip.on").forEach(function (s) { if (s.getAttribute("data-x") !== state.id) s.classList.remove("on"); }); }
  QA(".spot, .strip .chip, .far button").forEach(function (b) {
    var id = b.getAttribute("data-x");
    b.addEventListener("mouseenter", function () { showTip(id, b); });
    b.addEventListener("mouseleave", hideTip);
    b.addEventListener("focus", function () { showTip(id, b); });
    b.addEventListener("blur", hideTip);
    b.addEventListener("touchstart", function () { warm(id, ["in"]); }, { passive: true });
  });

  /* ------------------------------------------------------------ feuilles */
  var veil = Q("#veil"), opened = null, opener = null;
  function openSheet(el, focusEl) {
    mk("tiroir");
    if (opened && opened !== el) opened.classList.remove("on");
    if (!opened) opener = D.activeElement;
    opened = el; el.classList.add("on"); veil.classList.add("on"); pauseLive();
    setTimeout(function () { (focusEl || Q(".x", el) || el).focus({ preventScroll: true }); }, 80);
  }
  function closeSheet(silent) {
    if (!opened) return;
    opened.classList.remove("on"); veil.classList.remove("on"); opened = null; pauseLive(); setTimeout(panelPlay, 300);
    if (!silent && opener && opener.focus) opener.focus({ preventScroll: true });
  }
  veil.addEventListener("click", function () { closeSheet(); });
  D.addEventListener("keydown", function (ev) {
    if (lbOpen) {
      if (ev.key === "Escape") { ev.preventDefault(); closeLB(); }
      else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { ev.preventDefault(); lbShow(lbI + (ev.key === "ArrowRight" ? 1 : -1)); }
      else if (ev.key === "Tab") {
        var g = QA("button:not([hidden])", lb).filter(function (x) { return x.offsetParent !== null; });
        if (ev.shiftKey && D.activeElement === g[0]) { ev.preventDefault(); g[g.length - 1].focus(); }
        else if (!ev.shiftKey && D.activeElement === g[g.length - 1]) { ev.preventDefault(); g[0].focus(); }
      }
      return;
    }
    if (gameOpen()) return;
    if (ev.key === "Escape") {
      if (opened) { closeSheet(); return; }
      if (!busy && state.lvl === 2) nav(1, state.id); else if (!busy && state.lvl === 1) nav(0);
      return;
    }
    if (!opened && state.lvl === 1 && !busy && (ev.key === "ArrowRight" || ev.key === "ArrowLeft") && !/INPUT|SELECT|TEXTAREA/.test(D.activeElement.tagName)) {
      nav(1, neighbour(state.id, ev.key === "ArrowRight" ? 1 : -1));
    }
    if (ev.key === "Tab" && opened) {
      var f = QA('a[href]:not([hidden]), button:not([disabled]):not([hidden]), input:not([hidden]), select, textarea, summary', opened).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (ev.shiftKey && D.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && D.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    }
  });

  /* ------------------------------------------------------------ réservation (logique identique au site d'origine) */
  var resa = Q("#resa"), form = Q("#f-resa"), formDem = Q("#f-dem"), envoi = Q("#envoi");
  var fProg = Q("#f-prog"), fDate = Q("#f-date"), fTot = Q("#f-tot"), fNote = Q("#f-note"), waLien = Q("#wa-lien");
  var auj = new Date(); auj.setMinutes(auj.getMinutes() - auj.getTimezoneOffset()); fDate.min = auj.toISOString().slice(0, 10);
  var nb = { ad: 2, en: 0 }, demandeMode = false, demande = null;
  function calc() {
    var o = CAT[fProg.value]; if (!o) return { t: 0, note: "" };
    var t, note = "";
    if (o.paliers) {
      var pers = nb.ad + nb.en, pal = o.paliers.filter(function (x) { return x.personnes >= pers; })[0];
      if (pers < o.paliers[0].personnes) pal = o.paliers[0];
      if (!pal) { t = 0; note = tr("Au-delà de " + o.paliers[o.paliers.length - 1].personnes + " personnes : sur demande.", "Over " + o.paliers[o.paliers.length - 1].personnes + " people: on request."); }
      else { t = pal.prix; note = tr("Prix du bateau pour " + pal.personnes + " personnes.", "Boat price for " + pal.personnes + " people."); }
    } else if (o.unite === "par jet ski" || o.unite === "per jet ski") {
      var js = Math.max(1, Math.ceil((nb.ad + nb.en) / 2)); t = js * o.adulte;
      note = js + " jet ski" + (js > 1 ? "s" : "") + tr(" (2 personnes par machine au plus, à valider).", " (2 people per machine at most, to be confirmed).");
    } else {
      var pe = o.prixEnfant != null ? o.prixEnfant : o.adulte; t = nb.ad * o.adulte + nb.en * pe;
      if (o.enfant) note = tr("Tarif enfant : ", "Child rate: ") + o.enfant + ".";
    }
    return { t: t, note: note, o: o };
  }
  function majTotal() {
    Q("#f-ad-out").textContent = nb.ad; Q("#f-en-out").textContent = nb.en;
    var r = calc();
    if (r.t) {
      var p = priceParts(r.t);
      fTot.innerHTML = '<span class="p-main"></span><span class="p-alt"></span>';
      Q(".p-main", fTot).textContent = p.main; Q(".p-alt", fTot).textContent = p.alt;
    } else fTot.innerHTML = '<span class="p-main">' + tr("Sur demande", "On request") + '</span>';
    fNote.textContent = r.note || ""; fNote.hidden = !r.note;
  }
  function modeFeuille(dem, sur) {
    demandeMode = !!dem;
    Q("#resa-sur").textContent = dem ? (sur || tr("Bientôt", "Coming soon")) : tr("Réservation · Par WhatsApp", "Booking · By WhatsApp");
    Q("#resa-title").textContent = dem ? tr("Envoyer ma demande", "Send my request") : tr("Préparer ma sortie", "Plan my trip");
    form.hidden = !!dem; formDem.hidden = !dem; envoi.hidden = true;
  }
  function openResa(prog) {
    modeFeuille(false);
    if (prog && CAT[prog]) fProg.value = prog;
    else if (state.id) fProg.value = EXC[state.id].f[0];
    majTotal(); openSheet(resa, fProg);
  }
  fProg.addEventListener("change", majTotal);
  form.addEventListener("submit", function (ev) {
    ev.preventDefault(); var r = calc(); if (!r.o) return;
    var opt = fProg.options[fProg.selectedIndex], dest = opt.parentNode.label;
    var tbd = tr("à préciser", "to be confirmed");
    var dt = fDate.value ? tr("Le ", "") + new Date(fDate.value + "T12:00:00").toLocaleDateString(tr("fr-FR", "en-GB"), { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : tr("Date : à préciser", "Date: to be confirmed");
    var txt = tr("Bonjour Adora Tourism, je souhaite réserver :", "Hello Adora Tourism, I would like to book:") + "\n" + dest + " · " + r.o.libelle + "\n" + dt + "\n" +
      nb.ad + tr(" adulte", " adult") + (nb.ad > 1 ? "s" : "") + (nb.en ? ", " + nb.en + tr(" enfant", (nb.en > 1 ? " childr" : " child")) + (nb.en > 1 ? tr("s", "en") : "") : "") +
      tr("\nHôtel : ", "\nHotel: ") + (Q("#f-hotel").value.trim() || tbd) +
      tr("\nNom : ", "\nName: ") + (Q("#f-nom").value.trim() || tbd) +
      tr("\nTotal affiché : ", "\nTotal shown: ") + (r.t ? baht(r.t) + " (" + euro(r.t) + " · " + dollar(r.t) + ")" : tr("sur demande", "on request"));
    montrerMessage(txt);
  });
  function montrerMessage(txt) {
    Q("#message").textContent = txt;
    if (WHATSAPP) {
      waLien.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(txt); waLien.hidden = false;
      Q("#envoi-note").textContent = tr("Votre message est prêt. Ouvrez WhatsApp pour l'envoyer, ou copiez-le.", "Your message is ready. Open WhatsApp to send it, or copy it.");
    } else {
      waLien.hidden = true;
      Q("#envoi-note").textContent = tr("Démo : le numéro WhatsApp d'Adora Tourism sera branché ici. Voici le message qui partira, prêt à copier.", "Demo: Adora Tourism's WhatsApp number will be connected here. Here is the message that will be sent, ready to copy.");
    }
    Q("#copier").textContent = tr("Copier le message", "Copy the message");
    form.hidden = true; formDem.hidden = true; envoi.hidden = false;
    Q(".sh-body", resa).scrollTop = 0;
    (WHATSAPP ? waLien : Q("#copier")).focus({ preventScroll: true });
  }
  Q("#modifier").addEventListener("click", function () {
    envoi.hidden = true;
    if (demandeMode) { formDem.hidden = false; Q("#dem-texte").focus({ preventScroll: true }); }
    else { form.hidden = false; fProg.focus({ preventScroll: true }); }
  });
  Q("#copier").addEventListener("click", function () {
    var t = Q("#message").textContent, b = this;
    function choisir() { var r = D.createRange(); r.selectNodeContents(Q("#message")); var s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = tr("Texte sélectionné, copiez-le", "Text selected, copy it"); }
    try { navigator.clipboard.writeText(t).then(function () { b.textContent = tr("Message copié", "Message copied"); }, choisir); } catch (e) { choisir(); }
  });

  /* ------------------------------------------------------------ Où ? Quoi ? (comme le site d'origine) */
  var UNI = {
    pays: { thailande: { nom: tr("Thaïlande", "Thailand"), lieu: "Phuket", ouvert: true, libre: false }, autre: { nom: tr("Autre pays", "Another country"), lieu: "", ouvert: false, libre: true } },
    types: { excursions: { nom: tr("Excursions", "Trips"), court: tr("Excursions", "Trips"), ouvert: true }, hotels: { nom: tr("Hôtels", "Hotels"), court: tr("Hôtels", "Hotels"), ouvert: false }, vehicules: { nom: tr("Location de véhicules", "Vehicle hire"), court: tr("Véhicules", "Vehicles"), ouvert: false }, surmesure: { nom: tr("Sortie sur mesure", "Tailor-made trip"), court: tr("Sur mesure", "Tailor-made"), ouvert: false } }
  };
  var picker = Q("#picker");
  function vise() { return { pays: Q('input[name="ou"]:checked', picker).value, type: Q('input[name="quoi"]:checked', picker).value }; }
  function ouvert(c) { var p = UNI.pays[c.pays], t = UNI.types[c.type]; return p.ouvert && t.ouvert; }
  function nomCombo(c) { return UNI.pays[c.pays].nom + " · " + UNI.types[c.type].court; }
  function majUnivers() {
    var c = vise(), ok = ouvert(c);
    var ex = Q("[data-note]", picker); ex.textContent = UNI.pays[c.pays].ouvert ? ex.getAttribute("data-note") : tr("Bientôt", "Coming soon");
    Q("#picker-go").hidden = !ok; Q("#picker-dem").hidden = ok; Q("#picker-back").hidden = ok;
  }
  picker.addEventListener("change", majUnivers);
  picker.addEventListener("submit", function (ev) { ev.preventDefault(); if (ouvert(vise())) { closeSheet(true); nav(0); } });
  Q("#picker-back").addEventListener("click", function () { Q('input[value="thailande"]', picker).checked = true; Q('input[value="excursions"]', picker).checked = true; majUnivers(); Q("#picker-go").focus(); });
  Q("#picker-dem").addEventListener("click", function () {
    var c = vise(); demande = c; var p = UNI.pays[c.pays];
    modeFeuille(true); Q("#dem-pays-champ").hidden = !p.libre;
    Q("#dem-intro").textContent = nomCombo(c) + tr(" : pas encore ouvert, aucun prix à afficher. Écrivez ce que vous cherchez : votre demande part par WhatsApp.", ": not open yet, so no prices to show. Tell us what you're looking for: your request goes out by WhatsApp.");
    openSheet(resa, p.libre ? Q("#dem-pays") : Q("#dem-texte"));
  });
  formDem.addEventListener("submit", function (ev) {
    ev.preventDefault(); if (!demande) return;
    var p = UNI.pays[demande.pays], t = UNI.types[demande.type];
    var tbd = tr("à préciser", "to be confirmed");
    var ou = p.libre ? (Q("#dem-pays").value.trim() || tr("pays à préciser", "country to be confirmed")) : p.nom + (p.lieu ? " (" + p.lieu + ")" : "");
    montrerMessage(tr("Bonjour Adora Tourism, je cherche :", "Hello Adora Tourism, I'm looking for:") + "\n" + t.nom + " · " + ou + tr("\nMa demande : ", "\nMy request: ") + (Q("#dem-texte").value.trim() || tbd) + tr("\nNom : ", "\nName: ") + (Q("#dem-nom").value.trim() || tbd));
  });
  majUnivers();


  /* ------------------------------------------------------------ ce que vous allez vivre : galerie du panneau, tiroir Activités, visionneuse */
  var ACT = DATA.act || {};
  function actSrc(k, s) { return ROOT + "media/act/" + k + "-" + s; }
  var live = null, lbOpen = false; // une seule vidéo de galerie joue à la fois
  function cardVideo(card) {
    var v = Q("video", card);
    if (v) return v;
    v = D.createElement("video");
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = "auto"; v.disablePictureInPicture = true;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
    v.addEventListener("playing", function () {
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function () { card.classList.add("live"); }); else card.classList.add("live");
    });
    if (card.getAttribute("data-m") === "1") {      // lecture unique : la vidéo part de la photo et s'arrête sur sa dernière image
      v._once = true; v.src = actSrc(card.getAttribute("data-act"), "c.mp4"); v._ready = Promise.resolve();
    } else v._ready = loopSrc(v, actSrc(card.getAttribute("data-act"), "c.mp4"));
    Q(".v-media", card).appendChild(v);
    return v;
  }
  function canPlay() { return motion() && !busy && !lbOpen && !D.hidden; }
  function playCard(card) {
    if (live && live._card !== card) live.pause();
    if (!card || card.getAttribute("data-v") !== "1" || !motion()) { live = null; return; }
    var v = cardVideo(card); v._card = card; live = v;
    v._ready.then(function () {
      if (live !== v || !canPlay()) return;
      function go() { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      if (v._once && v.ended) {                       // déjà jouée : fondu vers la photo (= première image), puis on rejoue
        card.classList.remove("live");
        setTimeout(function () { if (live !== v || !canPlay()) return; try { v.currentTime = 0; } catch (e) {} go(); }, 520);
      } else go();
    });
  }
  function pauseLive() { if (live) live.pause(); }
  function panelPlay() {
    if (state.lvl !== 1 || busy || lbOpen || opened) return;
    var row = Q(".v-row", panel);
    if (row && row._cur && row._inView !== false) playCard(row._cur); else pauseLive();
  }
  var galObs = null, galSec = null;
  function galInit() {
    if (galObs) { galObs.disconnect(); galObs = null; }
    if (galSec) { galSec.disconnect(); galSec = null; }
    pauseLive(); live = null;
    var row = Q(".v-row", panel);
    if (!row || !W.IntersectionObserver) return;
    var cards = QA(".v-card", row), cnt = Q(".v-n b", panel);
    row._cur = cards[0]; if (cards[0]) cards[0].classList.add("on");
    galObs = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { en.target._r = en.intersectionRatio; });
      var best = null;
      cards.forEach(function (c) { if ((c._r || 0) > ((best && best._r) || 0)) best = c; });
      if (best && best._r > .6 && best !== row._cur) {
        row._cur = best;
        cards.forEach(function (c) { c.classList.toggle("on", c === best); });
        if (cnt) cnt.textContent = cards.indexOf(best) + 1;
        panelPlay();
      }
    }, { root: row, threshold: [0, .3, .6, .9, 1] });
    cards.forEach(function (c) { galObs.observe(c); });
    galSec = new IntersectionObserver(function (ents) { row._inView = ents[0].isIntersecting; panelPlay(); }, { root: panel, threshold: .25 });
    galSec.observe(row);
  }
  function galStep(btn, dir) {
    var row = Q(".v-row", btn.closest(".vivre")), cards = QA(".v-card", row), i = cards.indexOf(row._cur || cards[0]);
    var j = (i + dir + cards.length) % cards.length, li = cards[j].parentNode;
    row.scrollTo({ left: li.offsetLeft - row.firstElementChild.offsetLeft, behavior: motion() ? "smooth" : "auto" });
  }

  // tiroir « Ce que vous allez vivre » : filtres + lecture au survol
  var sAct = Q("#s-activites");
  if (sAct) {
    sAct.addEventListener("click", function (ev) {
      var f = ev.target.closest("[data-filt]"); if (!f) return;
      var k = f.getAttribute("data-filt");
      QA("[data-filt]", sAct).forEach(function (b) { b.setAttribute("aria-pressed", b === f ? "true" : "false"); });
      QA(".agrid li", sAct).forEach(function (li) { li.classList.toggle("off", k !== "tout" && (" " + li.getAttribute("data-tags") + " ").indexOf(" " + k + " ") < 0); });
    });
    QA(".a-card", sAct).forEach(function (c) {
      c.addEventListener("mouseenter", function () { if (hover.matches) playCard(c); });
      c.addEventListener("mouseleave", function () { if (live && live._card === c) live.pause(); });
    });
  }

  // visionneuse plein écran
  var lb = Q("#lb"), lbImg = Q("#lb-img"), lbBox = Q("#lb-vbox"), lbMedia = Q(".lb-media"), lbList = [], lbI = 0, lbFrom = null, lbV = null, lbT = 0;
  function lbPaint() {
    var k = lbList[lbI], a = ACT[k], e = EXC[a.x];
    lbImg.src = actSrc(k, "l.webp"); lbImg.alt = a.t + " · " + e.nom;
    Q("#lb-k").textContent = tr("Excursion ", "Trip ") + e.n + " · " + e.nom;
    Q("#lb-t").textContent = a.t; Q("#lb-s").textContent = a.s;
    var b = Q("#lb-b"); b.hidden = !a.b;
    b.textContent = a.b ? a.b + tr(" : selon la formule, notre partenaire vous confirme si la sortie s'y arrête.", ": depending on the package, our partner confirms whether the trip stops there.") : "";
    Q("#lb-cr").textContent = a.cr;
    Q("#lb-n").textContent = lbList.length > 1 ? (lbI + 1) + " / " + lbList.length : "";
    QA(".lb-arr", lb).forEach(function (x) { x.hidden = lbList.length < 2; });
    if (lbV) { dropVideo(lbV); lbV = null; }
    if (a.v && motion()) {
      var v = D.createElement("video");
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = "auto"; v.disablePictureInPicture = true;
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
      v.addEventListener("playing", function () { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function () { v.classList.add("on"); }); else v.classList.add("on"); });
      lbBox.appendChild(v); lbV = v;
      var rd = a.m ? (v.src = actSrc(k, "l.mp4"), Promise.resolve()) : loopSrc(v, actSrc(k, "l.mp4"));
      rd.then(function () { if (lbV === v && lbOpen) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } });
    }
    return imgReady(lbImg);
  }
  function lbShow(i) {
    lbI = (i + lbList.length) % lbList.length;
    var t = ++lbT;
    if (!lb.classList.contains("on")) return lbPaint();
    lb.classList.add("swap"); lbMedia.classList.add("swap");
    setTimeout(function () {
      if (t !== lbT) return;
      lbPaint().then(function () { if (t === lbT) { lb.classList.remove("swap"); lbMedia.classList.remove("swap"); } });
    }, 200);
  }
  function openLB(list, i) {
    lbList = list; lbFrom = D.activeElement; lbOpen = true; pauseLive();
    lb.hidden = false; lbShow(i); void lb.offsetWidth; lb.classList.add("on");
    setTimeout(function () { Q(".lb-x", lb).focus({ preventScroll: true }); }, 60);
  }
  function closeLB(back) {
    if (!lbOpen) return;
    lbOpen = false; lb.classList.remove("on"); lbT++;
    if (lbV) lbV.pause();
    setTimeout(function () { if (!lbOpen) { lb.hidden = true; if (lbV) { dropVideo(lbV); lbV = null; } } }, 320);
    if (back !== false && lbFrom && lbFrom.focus) lbFrom.focus({ preventScroll: true });
    if (opened === sAct) return;
    panelPlay();
  }
  lb.addEventListener("click", function (ev) {
    var t = ev.target, d;
    if (t.closest("[data-lbclose]") || t === lb) { closeLB(); return; }
    if ((d = t.closest("[data-lbdir]"))) { lbShow(lbI + (+d.getAttribute("data-lbdir"))); return; }
    if (t.closest("#lb-go")) { var x = ACT[lbList[lbI]].x; closeLB(false); if (opened) closeSheet(true); nav(1, x); return; }
    if (t.closest("#lb-book")) { var y = ACT[lbList[lbI]].x; closeLB(false); openResa(EXC[y].f[0]); return; }
  });
  var lbX0 = null;
  lb.addEventListener("touchstart", function (ev) { lbX0 = ev.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (ev) {
    if (lbX0 == null) return;
    var dx = ev.changedTouches[0].clientX - lbX0; lbX0 = null;
    if (Math.abs(dx) > 50 && lbList.length > 1) lbShow(lbI + (dx < 0 ? 1 : -1));
  }, { passive: true });
  function actList(card) {
    var box = card.closest(".v-row, .agrid");
    return QA(".v-card", box).filter(function (c) { var li = c.parentNode; return !li.classList.contains("off"); }).map(function (c) { return c.getAttribute("data-act"); });
  }
  D.addEventListener("visibilitychange", function () {
    if (D.hidden) { pauseLive(); if (lbV) lbV.pause(); if (state.lvl === 2) l2v.pause(); }
    else { if (lbOpen && lbV) lbV.play().catch(function () {}); else panelPlay(); if (state.lvl === 2 && !busy && l2v.classList.contains("on")) l2v.play().catch(function () {}); else if (state.lvl === 2 && !busy) spotLive(state.id); }
  });

  // demande sur mesure (hors catalogue : singes, autres animaux, autre île…)
  function openDemande() {
    demande = { pays: "thailande", type: "surmesure" };
    modeFeuille(true, tr("Sur demande", "On request"));
    Q("#dem-pays-champ").hidden = true;
    Q("#dem-intro").textContent = tr("Une sortie hors catalogue, d'autres animaux, une île de plus… Décrivez votre envie : notre partenaire vous dit ce qui est possible et à quel prix.",
      "Something off the menu, other animals, one more island… Tell us what you have in mind: our partner will tell you what's possible and at what price.");
    openSheet(resa, Q("#dem-texte"));
  }

  /* ------------------------------------------------------------ le mini-jeu « Le tour des îles en jet ski » (chargé à la première ouverture) */
  // FR / EN : on garde l'endroit où l'on est (île, spot) en changeant de langue
  QA(".lng a").forEach(function (l) { l.addEventListener("click", function () { if (location.hash) l.href = l.getAttribute("href").split("#")[0] + location.hash; }); });
  W.AdoraHost = { tr: tr, en: EN, root: ROOT, exc: function (id) { return EXC[id]; }, prix: function (id) { return priceParts(EXC[id].min); },
    warm: function (id) { warm(id, ["in"]); }, nav: function (l, id) { nav(l, id); }, closed: function () { if (!opened) panelPlay(); } };
  function gameOpen() { return !!(W.AdoraJeu && W.AdoraJeu.isOpen()); }
  function openGame() {
    if (opened) closeSheet(true);
    closeLB(false); pauseLive();
    if (W.AdoraJeu) { W.AdoraJeu.start(); return; }
    var sc = D.createElement("script");
    sc.src = ROOT + "jeu.js?v=" + (B.getAttribute("data-jv") || "1");
    sc.onload = function () { W.AdoraJeu.start(); };
    D.head.appendChild(sc);
  }

  /* ------------------------------------------------------------ pause des animations */
  var pauseBtn = Q("#pause");
  function applyPause() { pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false"); B.classList.toggle("still", paused); }
  pauseBtn.addEventListener("click", function () {
    paused = !paused; store.set("adora-pause", paused ? "1" : "0"); applyPause();
    if (paused) { spotStill(true); pauseLive(); } else if (state.lvl === 2 && !busy) spotLive(state.id); else if (state.lvl === 1) panelPlay();
  });
  applyPause();

  /* ------------------------------------------------------------ clics délégués */
  D.addEventListener("click", function (ev) {
    var t = ev.target, x;
    if ((x = t.closest("[data-cur]"))) { setCur(x.getAttribute("data-cur")); return; }
    if ((x = t.closest("[data-act]"))) { ev.preventDefault(); var L = actList(x); openLB(L, L.indexOf(x.getAttribute("data-act"))); return; }
    if ((x = t.closest("[data-vdir]"))) { galStep(x, +x.getAttribute("data-vdir")); return; }
    if (t.closest("[data-demande]")) { ev.preventDefault(); openDemande(); return; }
    if (t.closest("[data-jeu]")) { ev.preventDefault(); openGame(); return; }
    if ((x = t.closest("[data-book]"))) { ev.preventDefault(); openResa(x.getAttribute("data-book")); return; }
    if ((x = t.closest("[data-sheet]"))) { ev.preventDefault(); var s = Q("#s-" + x.getAttribute("data-sheet")); if (s) openSheet(s); return; }
    if (t.closest("[data-close]")) { closeSheet(); return; }
    if ((x = t.closest("[data-x]"))) { ev.preventDefault(); if (opened) closeSheet(true); nav(1, x.getAttribute("data-x")); return; }
    if ((x = t.closest("[data-go]"))) {
      ev.preventDefault();
      var g = x.getAttribute("data-go"), id = state.id;
      if (g === "home") nav(0);
      else if (g === "up") { if (state.lvl === 2) nav(1, id); else nav(0); }
      else if (g === "spot" && id) nav(2, id);
      else if ((g === "next" || g === "prev") && id) nav(1, neighbour(id, g === "next" ? 1 : -1));
      else if (g === "book") openResa(id ? EXC[id].f[0] : "");
      return;
    }
    if ((x = t.closest("[data-step]"))) {
      var c = x.getAttribute("data-step");
      nb[c] = Math.max(c === "ad" ? 1 : 0, Math.min(20, nb[c] + (+x.getAttribute("data-d")))); majTotal(); return;
    }
  });

  /* ------------------------------------------------------------ démarrage */
  setCur(cur);
  resetWorld();
  if (small.matches) { // mobile : la carte s'ouvre centrée sur Phuket et l'est de la baie
    var startX = world.offsetWidth * .28 - lv0.clientWidth / 2; lv0.scrollLeft = Math.max(0, startX);
  }
  small.addEventListener && small.addEventListener("change", function () { resetWorld(); });
  var first = parse();
  if (first.lvl) {
    show(lv0, false); fillIsland(first.id); show(lv1, true); shade(1); lv1.classList.add("show"); settle({ lvl: 1, id: first.id });
    if (first.lvl === 2) { fillSpot(first.id); show(lv1, false); lv1.classList.remove("show"); show(lv2, true); shade(2); lv2.classList.add("show"); }
    settle(first); warm(first.id, first.lvl === 2 ? ["rise"] : ["dive", "out"]);
    if (first.lvl === 2) imgReady(l2img).then(function () { setTimeout(function () { spotLive(first.id); }, 500); });
  } else if (motion()) {
    world.style.transform = baseT() + "scale(1.06)";
    Q("#overview").decode ? Q("#overview").decode().then(intro, intro) : intro();
  }
  // le décodeur vidéo de Chrome s'initialise au 1er lancement : on le réveille en silence pendant que la carte est immobile
  function warmDecoder() {
    if (!motion() || state.lvl !== 0) return;
    var v = vid(clipSrc(ORDER[4], "in"));
    ready(v, 8000).then(function (ok) {
      if (!ok || v.parentNode || state.lvl !== 0 || busy) return;
      var p = v.play();
      if (p && p.then) p.then(function () { setTimeout(function () { if (!v.parentNode) { v.pause(); try { v.currentTime = 0; } catch (e) {} } }, 120); }, function () {});
    });
  }
  setTimeout(function () { (W.requestIdleCallback || setTimeout)(warmDecoder, { timeout: 1500 }); }, 2800);
  function intro() { world.style.transition = "transform 2.6s cubic-bezier(.16,1,.3,1)"; requestAnimationFrame(function () { world.style.transform = small.matches ? "none" : ""; }); setTimeout(resetWorld, 2700); }
})();
