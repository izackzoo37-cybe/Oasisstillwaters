/* Falling Christmas snow — crystal snowflakes, fine snow dots and soft bokeh.
   Fixed, click-through canvas on every page.
   To switch it off, remove the <script src="js/snow.js"> line (or set window.OASIS_SNOW = false). */
(function () {
  if (window.OASIS_SNOW === false) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var canvas = document.createElement("canvas");
  canvas.className = "snow-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0, items = [], running = true, t = 0;

  /* ---- Pre-render sprites once (fast drawing every frame) ---- */
  function crystalSprite(size, variant) {
    var pad = 4, s = Math.ceil(size * 2 + pad * 2), c = document.createElement("canvas");
    c.width = c.height = s * dpr;
    var g = c.getContext("2d");
    g.scale(dpr, dpr);
    g.translate(s / 2, s / 2);
    g.strokeStyle = "#fff";
    g.lineCap = "round";
    g.shadowColor = "rgba(190,220,255,0.9)";
    g.shadowBlur = Math.max(2, size * 0.12);
    var lw = Math.max(1, size * 0.085);
    for (var k = 0; k < 6; k++) {
      g.save();
      g.rotate((Math.PI / 3) * k);
      g.lineWidth = lw;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -size); g.stroke();
      g.lineWidth = lw * 0.8;
      // Branches along each arm — three styles for variety
      var spots = variant === 0 ? [0.35, 0.6, 0.82] : variant === 1 ? [0.45, 0.75] : [0.3, 0.55, 0.78];
      for (var j = 0; j < spots.length; j++) {
        var y = -size * spots[j];
        var len = size * (variant === 1 ? 0.32 : 0.26) * (1 - spots[j] * 0.45);
        g.beginPath();
        g.moveTo(0, y); g.lineTo(-len, y - len * 0.9);
        g.moveTo(0, y); g.lineTo(len, y - len * 0.9);
        g.stroke();
      }
      if (variant === 2) { // small diamond tip
        g.beginPath();
        g.moveTo(0, -size * 0.92); g.lineTo(-size * 0.07, -size * 0.84);
        g.lineTo(0, -size * 0.76); g.lineTo(size * 0.07, -size * 0.84); g.closePath(); g.stroke();
      }
      g.restore();
    }
    g.beginPath(); g.fillStyle = "#fff"; g.arc(0, 0, lw * 1.1, 0, Math.PI * 2); g.fill();
    return { img: c, half: s / 2 };
  }
  var crystals = [];
  [14, 22, 34].forEach(function (sz) { for (var v = 0; v < 3; v++) crystals.push(crystalSprite(sz, v)); });

  function bokehSprite(r) {
    var s = Math.ceil(r * 2 + 4), c = document.createElement("canvas");
    c.width = c.height = s * dpr;
    var g = c.getContext("2d");
    g.scale(dpr, dpr);
    var grd = g.createRadialGradient(s / 2, s / 2, r * 0.1, s / 2, s / 2, r);
    grd.addColorStop(0, "rgba(255,255,255,0.10)");
    grd.addColorStop(0.75, "rgba(220,235,255,0.14)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.beginPath(); g.arc(s / 2, s / 2, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.18)"; g.lineWidth = 1;
    g.beginPath(); g.arc(s / 2, s / 2, r - 1, 0, Math.PI * 2); g.stroke();
    return { img: c, half: s / 2 };
  }
  var bokehs = [bokehSprite(36), bokehSprite(52), bokehSprite(70)];

  /* ---- Particles ---- */
  function make(kind, initial) {
    var p = {
      kind: kind,
      x: Math.random() * W,
      y: initial ? Math.random() * H : -40 - Math.random() * 60,
      phase: Math.random() * Math.PI * 2,
      freq: 0.004 + Math.random() * 0.008
    };
    if (kind === "dot") {
      p.r = Math.random() < 0.75 ? 0.8 + Math.random() * 1.6 : 2.4 + Math.random() * 1.8;
      p.v = 0.5 + p.r * 0.3 + Math.random() * 0.4;
      p.sway = 0.3 + Math.random() * 0.8;
      p.a = 0.6 + Math.random() * 0.4;
    } else if (kind === "crystal") {
      var idx = Math.floor(Math.random() * crystals.length);
      p.sprite = crystals[idx];
      p.scale = 0.7 + Math.random() * 0.6;
      p.v = 0.45 + Math.random() * 0.7;
      p.sway = 0.4 + Math.random() * 0.9;
      p.rot = Math.random() * Math.PI;
      p.spin = (Math.random() - 0.5) * 0.012;
      p.a = 0.75 + Math.random() * 0.25;
    } else { // bokeh
      p.sprite = bokehs[Math.floor(Math.random() * bokehs.length)];
      p.v = 0.12 + Math.random() * 0.2;
      p.sway = 0.2 + Math.random() * 0.3;
      p.a = 0.6 + Math.random() * 0.4;
    }
    return p;
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var area = W * H;
    var nDots = Math.round(Math.min(220, Math.max(70, area / 7000)));
    var nCrystals = Math.round(Math.min(26, Math.max(W < 700 ? 6 : 9, area / 55000)));
    var nBokeh = W < 700 ? 4 : 8;
    items = [];
    var i;
    for (i = 0; i < nBokeh; i++) items.push(make("bokeh", true));
    for (i = 0; i < nDots; i++) items.push(make("dot", true));
    for (i = 0; i < nCrystals; i++) items.push(make("crystal", true));
  }

  function frame() {
    if (!running) return;
    t++;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      p.y += p.v;
      p.x += Math.sin(t * p.freq + p.phase) * p.sway * 0.5 + 0.12;
      var lim = p.kind === "dot" ? 10 : 80;
      if (p.y > H + lim || p.x > W + lim) { items[i] = make(p.kind, false); continue; }
      if (p.x < -lim) p.x = W + lim;

      if (p.kind === "dot") {
        ctx.globalAlpha = p.a;
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === "crystal") {
        p.rot += p.spin;
        ctx.globalAlpha = p.a;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        var h = p.sprite.half * p.scale;
        ctx.drawImage(p.sprite.img, -h, -h, h * 2, h * 2);
        ctx.restore();
      } else {
        ctx.globalAlpha = p.a;
        var hb = p.sprite.half;
        ctx.drawImage(p.sprite.img, p.x - hb, p.y - hb, hb * 2, hb * 2);
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) running = false;
    else if (!running) { running = true; requestAnimationFrame(frame); }
  });
  var rt;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
  resize();
  requestAnimationFrame(frame);
})();
