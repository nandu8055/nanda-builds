/* ============================================================
   main.js — 3D miniature world engine (Three.js via CDN)
   Content lives in data.js, styles in css/style.css.
   ============================================================ */
function initWorld() {
"use strict";
var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var isMobile = Math.min(window.innerWidth, window.innerHeight) < 700;

/* ================= renderer / scene ================= */
var canvas = document.getElementById("scene");
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 1.9));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

var scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9fc3dd, 0.0075);
var camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 420);

/* Image-based lighting: PMREM from a tiny procedural sky/sun/sea env scene */
try {
  var envScene = new THREE.Scene();
  var envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12),
    new THREE.ShaderMaterial({ side: THREE.BackSide,
      vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying vec3 vP; void main(){ float h=clamp(normalize(vP).y*0.5+0.5,0.0,1.0);" +
        " vec3 c=mix(vec3(0.13,0.37,0.48), vec3(0.55,0.74,0.90), pow(h,0.8));" +
        " c=mix(vec3(0.20,0.42,0.36), c, smoothstep(0.32,0.52,h));" +
        " gl_FragColor=vec4(c*1.05,1.0); }" }));
  envScene.add(envSky);
  var envSun = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.2, 2.2) }));
  envSun.position.set(24, 26, 14); envScene.add(envSun);
  var envWarm = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.95, 0.55) }));
  envWarm.position.set(-28, 6, -18); envScene.add(envWarm);
  var pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.06).texture;
  pmrem.dispose();
} catch (e) { /* lights below still carry the scene */ }

if ("environmentIntensity" in scene) scene.environmentIntensity = 0.55;
var hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a6b52, 0.52);
scene.add(hemi);
var sun = new THREE.DirectionalLight(0xffe3b3, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 110;
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 2.2;
scene.add(sun); scene.add(sun.target);
/* cool bounce from the sea side so shadow faces never go dead black */
var fill = new THREE.DirectionalLight(0x8fb8dd, 0.38);
fill.position.set(-34, 16, 34); scene.add(fill);
var rim = new THREE.DirectionalLight(0xffd9a3, 0.22);
rim.position.set(-18, 24, -40); scene.add(rim);

/* ================= helpers ================= */
function seeded(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
var rnd = seeded(20261230);
function noise2(x, y) {
  return Math.sin(x * 1.7 + y * 2.3) * 0.5 + Math.sin(x * 3.1 - y * 1.3) * 0.3 + Math.sin((x + y) * 5.2) * 0.2;
}
function mat(color, rough, metal) {
  var m = new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.8 : rough, metalness: metal || 0 });
  if (typeof TEX !== "undefined" && TEX.detail) {
    m.map = TEX.detail.map; m.normalMap = TEX.detail.normalMap;
    m.normalScale = new THREE.Vector2(0.35, 0.35);
    m.roughnessMap = TEX.detail.roughnessMap;
  }
  m.envMapIntensity = metal ? 0.85 : 0.45;
  return m;
}
function box(w, h, d, material, x, y, z) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function softSprite(inner, outer) {
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var g = c.getContext("2d");
  var grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  var t = new THREE.CanvasTexture(c); return t;
}
var PAL = {
  grass: new THREE.Color(0x4e9a4c), grassDry: new THREE.Color(0x7ab35e),
  rock: new THREE.Color(0x8a7a68), rockDark: new THREE.Color(0x65584c),
  sand: new THREE.Color(0xe3cf9e), cream: 0xf3e9d2, terra: 0xc96f4a,
  teal: 0x2e7d86, navy: 0x22384f, wood: 0x8a6642, amber: 0xffb454
};

/* ================= procedural PBR textures =================
   Seeded canvas albedo (sRGB) + Sobel normal + roughness (linear),
   shared sets so the whole world stays light. Tintable sets are painted
   near-neutral and multiplied by the material colour. */
var TEX = (function () {
  var maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function cnv(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function heightToNormal(hc, strength) {
    var w = hc.width, h = hc.height;
    var src = hc.getContext("2d").getImageData(0, 0, w, h).data;
    var out = cnv(w, h), og = out.getContext("2d");
    var img = og.createImageData(w, h), d = img.data;
    function H(x, y) { return src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255; }
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var dx = (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1)) -
               (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1));
      var dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) -
               (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      var nx = dx * strength, ny = dy * strength, nz = 1;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz), i = (y * w + x) * 4;
      d[i] = (nx / len * 0.5 + 0.5) * 255;
      d[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      d[i + 2] = (nz / len * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    og.putImageData(img, 0, 0); return out;
  }
  function toTex(canvas, srgb) {
    var t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  /* painter(albedoCtx, heightCtx, roughCtx, w, h, R) */
  function makeSet(w, h, seed, strength, painter) {
    var ac = cnv(w, h), hc = cnv(w, h), rc = cnv(w, h);
    var a = ac.getContext("2d"), hh = hc.getContext("2d"), r = rc.getContext("2d");
    a.fillStyle = "#ffffff"; a.fillRect(0, 0, w, h);
    hh.fillStyle = "#808080"; hh.fillRect(0, 0, w, h);
    r.fillStyle = "#d6d6d6"; r.fillRect(0, 0, w, h);
    painter(a, hh, r, w, h, rng(seed));
    return { map: toTex(ac, true), normalMap: toTex(heightToNormal(hc, strength), false),
             roughnessMap: toTex(rc, false) };
  }
  function speckle(a, hh, R, w, h, n, dark, light, maxS) {
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = R() * h, s = 0.6 + R() * (maxS || 2.2);
      a.fillStyle = R() < 0.55 ? dark : light;
      a.globalAlpha = 0.05 + R() * 0.16; a.fillRect(x, y, s, s);
      var g = 90 + Math.floor(R() * 90);
      hh.fillStyle = "rgb(" + g + "," + g + "," + g + ")";
      hh.globalAlpha = 0.5; hh.fillRect(x, y, s, s);
    }
    a.globalAlpha = 1; hh.globalAlpha = 1;
  }
  function blotches(a, R, w, h, n, color, alpha, rMin, rMax) {
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = R() * h, rad = rMin + R() * (rMax - rMin);
      var grad = a.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, color); grad.addColorStop(1, "rgba(0,0,0,0)");
      a.globalAlpha = alpha * (0.5 + R() * 0.5); a.fillStyle = grad;
      a.beginPath(); a.arc(x, y, rad, 0, 6.29); a.fill();
    }
    a.globalAlpha = 1;
  }
  function streaks(a, R, w, h, n, color, alpha) { /* rain / grime runs */
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = R() * h * 0.6, len = 20 + R() * h * 0.55;
      var grad = a.createLinearGradient(0, y, 0, y + len);
      grad.addColorStop(0, color); grad.addColorStop(1, "rgba(0,0,0,0)");
      a.globalAlpha = alpha * (0.4 + R() * 0.6); a.fillStyle = grad;
      a.fillRect(x, y, 1 + R() * 3.5, len);
    }
    a.globalAlpha = 1;
  }
  function shade(v) { v = Math.max(0, Math.min(255, Math.round(v)));
    return "rgb(" + v + "," + v + "," + v + ")"; }

  var sets = {};
  /* subtle neutral grain used by every plain material */
  sets.detail = makeSet(128, 128, 11, 0.9, function (a, hh, r, w, h, R) {
    a.fillStyle = "#f4f1ea"; a.fillRect(0, 0, w, h);
    blotches(a, R, w, h, 26, "rgba(150,140,120,1)", 0.10, 8, 34);
    speckle(a, hh, R, w, h, 2600, "#8a8074", "#ffffff", 1.8);
  });
  /* plaster walls: warm white, rain streaks, grime at the foot */
  sets.plaster = makeSet(512, 512, 23, 1.15, function (a, hh, r, w, h, R) {
    a.fillStyle = "#f7f1e2"; a.fillRect(0, 0, w, h);
    blotches(a, R, w, h, 60, "rgba(196,170,130,1)", 0.13, 20, 110);
    blotches(a, R, w, h, 34, "rgba(140,150,140,1)", 0.09, 14, 70);
    streaks(a, R, w, h, 46, "rgba(120,105,85,1)", 0.16);
    speckle(a, hh, R, w, h, 9000, "#9a8a72", "#fffdf4", 2.4);
    for (var i = 0; i < 7; i++) { /* hairline cracks */
      var x = R() * w, y = R() * h * 0.7;
      a.strokeStyle = "rgba(105,92,74,0.5)"; hh.strokeStyle = "#3a3a3a"; a.lineWidth = 1;
      a.beginPath(); hh.beginPath(); a.moveTo(x, y); hh.moveTo(x, y);
      for (var s = 0; s < 6; s++) { x += (R() - 0.5) * 26; y += 14 + R() * 26; a.lineTo(x, y); hh.lineTo(x, y); }
      a.stroke(); hh.stroke();
    }
    var grime = a.createLinearGradient(0, h * 0.78, 0, h);
    grime.addColorStop(0, "rgba(90,84,60,0)"); grime.addColorStop(1, "rgba(90,84,60,0.34)");
    a.fillStyle = grime; a.fillRect(0, h * 0.78, w, h * 0.22);
    r.fillStyle = "#e2e2e2"; r.fillRect(0, 0, w, h);
    blotches(r, R, w, h, 30, "rgba(255,255,255,1)", 0.5, 16, 80);
  });
  /* staggered brick with mortar (full colour) */
  sets.brick = makeSet(512, 512, 37, 2.2, function (a, hh, r, w, h, R) {
    a.fillStyle = "#b3a48e"; a.fillRect(0, 0, w, h);
    hh.fillStyle = "#2e2e2e"; hh.fillRect(0, 0, w, h);
    var bh = 42, bw = 118, gap = 7;
    for (var row = 0, y = 0; y < h + bh; row++, y += bh + gap) {
      var off = (row % 2) * (bw / 2);
      for (var x = -bw; x < w + bw; x += bw + gap) {
        var tone = 0.82 + R() * 0.36;
        a.fillStyle = "rgb(" + Math.round(172 * tone) + "," + Math.round(96 * tone) + "," + Math.round(72 * tone) + ")";
        a.fillRect(x + off, y, bw, bh);
        a.fillStyle = "rgba(255,220,190,0.20)"; a.fillRect(x + off, y, bw, 5);
        a.fillStyle = "rgba(40,16,8,0.28)"; a.fillRect(x + off, y + bh - 6, bw, 6);
        hh.fillStyle = shade(168 + R() * 40); hh.fillRect(x + off, y, bw, bh);
      }
    }
    speckle(a, hh, R, w, h, 7000, "#5e3423", "#e8b48f", 2.6);
    blotches(a, R, w, h, 22, "rgba(70,80,55,1)", 0.10, 12, 60); /* moss hints */
    streaks(a, R, w, h, 26, "rgba(60,40,30,1)", 0.14);
  });
  /* ashlar stone blocks */
  sets.stone = makeSet(512, 512, 41, 2.0, function (a, hh, r, w, h, R) {
    a.fillStyle = "#8d8272"; a.fillRect(0, 0, w, h);
    hh.fillStyle = "#262626"; hh.fillRect(0, 0, w, h);
    var bh = 86;
    for (var row = 0, y = 0; y < h + bh; row++, y += bh + 8) {
      var x = (row % 2) * -70;
      while (x < w + 40) {
        var bw = 110 + R() * 90, tone = 0.86 + R() * 0.28;
        a.fillStyle = "rgb(" + Math.round(196 * tone) + "," + Math.round(184 * tone) + "," + Math.round(162 * tone) + ")";
        a.fillRect(x, y, bw, bh);
        a.fillStyle = "rgba(255,250,235,0.22)"; a.fillRect(x, y, bw, 6);
        a.fillStyle = "rgba(50,42,30,0.30)"; a.fillRect(x, y + bh - 8, bw, 8);
        hh.fillStyle = shade(165 + R() * 45); hh.fillRect(x, y, bw, bh);
        x += bw + 8;
      }
    }
    speckle(a, hh, R, w, h, 9000, "#6b6050", "#f2ead6", 2.8);
    blotches(a, R, w, h, 30, "rgba(96,120,70,1)", 0.13, 10, 54);
    streaks(a, R, w, h, 30, "rgba(70,66,52,1)", 0.16);
  });
  /* overlapping roof tiles, tintable */
  sets.roof = makeSet(512, 512, 53, 2.6, function (a, hh, r, w, h, R) {
    a.fillStyle = "#cfc4b8"; a.fillRect(0, 0, w, h);
    var th = 64, tw = 64;
    for (var row = 0, y = -th; y < h + th; row++, y += th * 0.78) {
      var off = (row % 2) * tw * 0.5;
      for (var x = -tw; x < w + tw; x += tw) {
        var tone = 0.84 + R() * 0.3;
        var grad = a.createLinearGradient(x + off, y, x + off + tw, y);
        grad.addColorStop(0, "rgb(" + Math.round(150 * tone) + "," + Math.round(138 * tone) + "," + Math.round(126 * tone) + ")");
        grad.addColorStop(0.5, "rgb(" + Math.round(238 * tone) + "," + Math.round(228 * tone) + "," + Math.round(214 * tone) + ")");
        grad.addColorStop(1, "rgb(" + Math.round(140 * tone) + "," + Math.round(128 * tone) + "," + Math.round(116 * tone) + ")");
        a.fillStyle = grad;
        a.beginPath();
        a.moveTo(x + off + 2, y); a.lineTo(x + off + tw - 2, y);
        a.lineTo(x + off + tw - 2, y + th - 12);
        a.quadraticCurveTo(x + off + tw / 2, y + th + 8, x + off + 2, y + th - 12);
        a.closePath(); a.fill();
        a.fillStyle = "rgba(30,22,16,0.35)"; a.fillRect(x + off + 2, y + th - 14, tw - 4, 5);
        var hg = hh.createLinearGradient(x + off, y, x + off + tw, y);
        hg.addColorStop(0, "#4a4a4a"); hg.addColorStop(0.5, "#d8d8d8"); hg.addColorStop(1, "#4a4a4a");
        hh.fillStyle = hg; hh.fillRect(x + off + 2, y, tw - 4, th);
        hh.fillStyle = "#1c1c1c"; hh.fillRect(x + off, y + th - 12, tw, 6);
      }
    }
    speckle(a, hh, R, w, h, 5000, "#7a6a58", "#fff6e8", 2.2);
    blotches(a, R, w, h, 18, "rgba(90,110,64,1)", 0.10, 10, 46);
  });
  /* wood planks with grain + knots (full colour) */
  function woodPainter(vertical) {
    return function (a, hh, r, w, h, R) {
      a.fillStyle = "#a97c50"; a.fillRect(0, 0, w, h);
      var planks = 5, pw = (vertical ? w : h) / planks;
      for (var p = 0; p < planks; p++) {
        var tone = 0.86 + R() * 0.3;
        a.fillStyle = "rgb(" + Math.round(178 * tone) + "," + Math.round(132 * tone) + "," + Math.round(86 * tone) + ")";
        if (vertical) a.fillRect(p * pw, 0, pw, h); else a.fillRect(0, p * pw, w, pw);
        hh.fillStyle = shade(150 + R() * 40);
        if (vertical) hh.fillRect(p * pw, 0, pw, h); else hh.fillRect(0, p * pw, w, pw);
        for (var gLine = 0; gLine < 26; gLine++) { /* grain */
          var off = R() * pw, dark = R() < 0.6;
          a.strokeStyle = dark ? "rgba(96,60,32,0.35)" : "rgba(232,196,150,0.35)";
          a.lineWidth = 0.8 + R() * 1.6; a.beginPath();
          var steps = 14;
          for (var s = 0; s <= steps; s++) {
            var t = s / steps, wob = Math.sin(t * 9 + R() * 6) * 2.4;
            var gx = vertical ? p * pw + off + wob : t * w;
            var gy = vertical ? t * h : p * pw + off + wob;
            if (s === 0) a.moveTo(gx, gy); else a.lineTo(gx, gy);
          }
          a.stroke();
        }
        if (R() < 0.85) { /* knot */
          var kx = vertical ? p * pw + pw * (0.3 + R() * 0.4) : R() * w;
          var ky = vertical ? R() * h : p * pw + pw * (0.3 + R() * 0.4);
          for (var ring = 5; ring > 0; ring--) {
            a.strokeStyle = "rgba(84,50,26," + (0.25 + ring * 0.1) + ")";
            a.lineWidth = 1.6; a.beginPath();
            a.ellipse(kx, ky, ring * 2.6, ring * 1.8, vertical ? 1.57 : 0, 0, 6.29); a.stroke();
          }
          a.fillStyle = "#4e2f18"; a.beginPath(); a.arc(kx, ky, 3, 0, 6.29); a.fill();
        }
        a.fillStyle = "rgba(46,28,14,0.75)";
        if (vertical) a.fillRect(p * pw - 1.5, 0, 3, h); else a.fillRect(0, p * pw - 1.5, w, 3);
        hh.fillStyle = "#202020";
        if (vertical) hh.fillRect(p * pw - 2, 0, 4, h); else hh.fillRect(0, p * pw - 2, w, 4);
      }
      speckle(a, hh, R, w, h, 2600, "#6e4525", "#eecfa4", 2);
      r.fillStyle = "#c4c4c4"; r.fillRect(0, 0, w, h);
    };
  }
  sets.wood = makeSet(512, 512, 67, 1.8, woodPainter(false));
  sets.door = makeSet(256, 512, 71, 1.8, woodPainter(true));
  /* cobble / stepping stone top */
  sets.cobble = makeSet(512, 512, 83, 2.4, function (a, hh, r, w, h, R) {
    a.fillStyle = "#7c7264"; a.fillRect(0, 0, w, h);
    hh.fillStyle = "#222"; hh.fillRect(0, 0, w, h);
    var cell = 86;
    for (var gy = 0; gy < h / cell + 1; gy++) for (var gx = 0; gx < w / cell + 1; gx++) {
      var cx = gx * cell + cell / 2 + (R() - 0.5) * 14, cy = gy * cell + cell / 2 + (R() - 0.5) * 14;
      var rad = cell * (0.36 + R() * 0.1), tone = 0.85 + R() * 0.32;
      var grad = a.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
      grad.addColorStop(0, "rgb(" + Math.round(226 * tone) + "," + Math.round(216 * tone) + "," + Math.round(196 * tone) + ")");
      grad.addColorStop(1, "rgb(" + Math.round(146 * tone) + "," + Math.round(136 * tone) + "," + Math.round(118 * tone) + ")");
      a.fillStyle = grad; a.beginPath();
      a.ellipse(cx, cy, rad, rad * (0.78 + R() * 0.2), R() * 3, 0, 6.29); a.fill();
      var hg = hh.createRadialGradient(cx, cy, 2, cx, cy, rad);
      hg.addColorStop(0, "#e8e8e8"); hg.addColorStop(1, "#3a3a3a");
      hh.fillStyle = hg; hh.beginPath(); hh.ellipse(cx, cy, rad, rad * 0.85, 0, 0, 6.29); hh.fill();
    }
    speckle(a, hh, R, w, h, 7000, "#5c5346", "#f4ecd8", 2.4);
    blotches(a, R, w, h, 26, "rgba(92,118,66,1)", 0.16, 8, 40);
  });
  /* island ground detail: neutral, multiplied by slope vertex colours */
  sets.ground = makeSet(512, 512, 97, 1.5, function (a, hh, r, w, h, R) {
    a.fillStyle = "#f2f0e6"; a.fillRect(0, 0, w, h);
    blotches(a, R, w, h, 70, "rgba(150,150,120,1)", 0.16, 16, 90);
    blotches(a, R, w, h, 40, "rgba(110,110,96,1)", 0.13, 10, 56);
    speckle(a, hh, R, w, h, 14000, "#7e7c6c", "#ffffff", 2.2);
    for (var i = 0; i < 2600; i++) { /* tiny blade / grit strokes */
      var x = R() * w, y = R() * h;
      a.strokeStyle = R() < 0.5 ? "rgba(96,104,80,0.5)" : "rgba(255,255,248,0.55)";
      a.lineWidth = 1.1; a.beginPath(); a.moveTo(x, y);
      a.lineTo(x + (R() - 0.5) * 4, y - 3 - R() * 5); a.stroke();
    }
    r.fillStyle = "#e8e8e8"; r.fillRect(0, 0, w, h);
  });
  /* rock strata for the mountain, tintable */
  sets.rock = makeSet(512, 512, 103, 2.4, function (a, hh, r, w, h, R) {
    a.fillStyle = "#e6e0d4"; a.fillRect(0, 0, w, h);
    for (var y = 0; y < h; y += 14 + R() * 30) {
      var tone = 0.78 + R() * 0.34;
      a.fillStyle = "rgba(" + Math.round(150 * tone) + "," + Math.round(140 * tone) + "," + Math.round(126 * tone) + ",0.55)";
      a.fillRect(0, y, w, 8 + R() * 22);
      hh.fillStyle = shade(90 + R() * 110); hh.fillRect(0, y, w, 10 + R() * 20);
    }
    for (var i = 0; i < 26; i++) { /* fissures */
      var x = R() * w, yy = R() * h;
      a.strokeStyle = "rgba(70,62,52,0.55)"; hh.strokeStyle = "#1e1e1e"; a.lineWidth = 1.6;
      a.beginPath(); hh.beginPath(); a.moveTo(x, yy); hh.moveTo(x, yy);
      for (var s = 0; s < 5; s++) { x += (R() - 0.5) * 34; yy += 16 + R() * 30; a.lineTo(x, yy); hh.lineTo(x, yy); }
      a.stroke(); hh.stroke();
    }
    speckle(a, hh, R, w, h, 10000, "#6e6455", "#fffaf0", 2.6);
  });
  /* pine foliage, tintable */
  sets.foliage = makeSet(256, 256, 109, 1.9, function (a, hh, r, w, h, R) {
    a.fillStyle = "#cfe0cc"; a.fillRect(0, 0, w, h);
    for (var i = 0; i < 3400; i++) {
      var x = R() * w, y = R() * h, ang = R() * 6.29, len = 5 + R() * 9;
      var dark = R() < 0.55;
      a.strokeStyle = dark ? "rgba(52,84,54,0.75)" : "rgba(226,244,214,0.8)";
      a.lineWidth = 1.3; a.beginPath(); a.moveTo(x, y);
      a.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); a.stroke();
      var g = 80 + Math.floor(R() * 110);
      hh.strokeStyle = shade(g); hh.lineWidth = 1.6;
      hh.beginPath(); hh.moveTo(x, y); hh.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); hh.stroke();
    }
    blotches(a, R, w, h, 20, "rgba(60,90,58,1)", 0.18, 12, 44);
  });
  /* bark */
  sets.bark = makeSet(128, 256, 113, 2.2, function (a, hh, r, w, h, R) {
    a.fillStyle = "#8a6a4c"; a.fillRect(0, 0, w, h);
    for (var i = 0; i < 60; i++) {
      var x = R() * w;
      a.strokeStyle = R() < 0.6 ? "rgba(62,40,24,0.8)" : "rgba(196,160,118,0.7)";
      a.lineWidth = 1.5 + R() * 3.5; a.beginPath(); a.moveTo(x, -6);
      a.bezierCurveTo(x + (R() - 0.5) * 16, h * 0.33, x + (R() - 0.5) * 16, h * 0.66, x + (R() - 0.5) * 10, h + 6);
      a.stroke();
      hh.strokeStyle = R() < 0.6 ? "#2c2c2c" : "#c8c8c8"; hh.lineWidth = 2.4;
      hh.beginPath(); hh.moveTo(x, -6); hh.lineTo(x + (R() - 0.5) * 12, h + 6); hh.stroke();
    }
    speckle(a, hh, R, w, h, 1400, "#4e3420", "#d8b48c", 2);
  });
  /* brushed metal panel with vents + screws, tintable */
  sets.metal = makeSet(256, 256, 127, 1.3, function (a, hh, r, w, h, R) {
    a.fillStyle = "#d9dee2"; a.fillRect(0, 0, w, h);
    for (var i = 0; i < 900; i++) {
      var x = R() * w;
      a.strokeStyle = R() < 0.5 ? "rgba(120,130,140,0.28)" : "rgba(255,255,255,0.4)";
      a.lineWidth = 1; a.beginPath(); a.moveTo(x, 0); a.lineTo(x + (R() - 0.5) * 6, h); a.stroke();
    }
    a.strokeStyle = "rgba(70,80,92,0.65)"; a.lineWidth = 3; a.strokeRect(9, 9, w - 18, h - 18);
    hh.strokeStyle = "#333"; hh.lineWidth = 4; hh.strokeRect(9, 9, w - 18, h - 18);
    for (var v = 0; v < 7; v++) { /* vent slits */
      a.fillStyle = "rgba(38,46,56,0.85)"; a.fillRect(34, h - 92 + v * 11, w - 68, 5);
      hh.fillStyle = "#1a1a1a"; hh.fillRect(34, h - 92 + v * 11, w - 68, 5);
    }
    [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]].forEach(function (p) {
      a.fillStyle = "#9aa4ae"; a.beginPath(); a.arc(p[0], p[1], 7, 0, 6.29); a.fill();
      a.strokeStyle = "rgba(40,48,58,0.8)"; a.lineWidth = 2;
      a.beginPath(); a.moveTo(p[0] - 4.5, p[1]); a.lineTo(p[0] + 4.5, p[1]); a.stroke();
      hh.fillStyle = "#e0e0e0"; hh.beginPath(); hh.arc(p[0], p[1], 7, 0, 6.29); hh.fill();
    });
    blotches(a, R, w, h, 14, "rgba(110,120,128,1)", 0.12, 10, 44);
    r.fillStyle = "#6e6e6e"; r.fillRect(0, 0, w, h);
    blotches(r, R, w, h, 22, "rgba(190,190,190,1)", 0.55, 10, 50);
  });
  /* brass with patina */
  sets.brass = makeSet(256, 256, 131, 1.1, function (a, hh, r, w, h, R) {
    a.fillStyle = "#c9974e"; a.fillRect(0, 0, w, h);
    for (var i = 0; i < 700; i++) {
      var x = R() * w;
      a.strokeStyle = R() < 0.5 ? "rgba(146,102,44,0.35)" : "rgba(255,226,160,0.45)";
      a.lineWidth = 1; a.beginPath(); a.moveTo(x, 0); a.lineTo(x + (R() - 0.5) * 8, h); a.stroke();
    }
    blotches(a, R, w, h, 26, "rgba(92,128,110,1)", 0.20, 6, 34); /* verdigris */
    blotches(a, R, w, h, 18, "rgba(96,64,30,1)", 0.16, 8, 40);
    speckle(a, hh, R, w, h, 1600, "#7a5224", "#ffe6ae", 1.8);
    r.fillStyle = "#7d7d7d"; r.fillRect(0, 0, w, h);
    blotches(r, R, w, h, 26, "rgba(210,210,210,1)", 0.6, 8, 44);
  });
  /* twisted rope */
  sets.rope = makeSet(128, 128, 137, 2.0, function (a, hh, r, w, h, R) {
    a.fillStyle = "#b08d5e"; a.fillRect(0, 0, w, h);
    for (var i = -4; i < 12; i++) {
      a.strokeStyle = i % 2 ? "rgba(84,58,32,0.85)" : "rgba(226,196,150,0.85)";
      a.lineWidth = 9; a.beginPath();
      a.moveTo(i * 18 - 20, h + 10); a.lineTo(i * 18 + 46, -10); a.stroke();
      hh.strokeStyle = i % 2 ? "#2e2e2e" : "#d2d2d2"; hh.lineWidth = 9;
      hh.beginPath(); hh.moveTo(i * 18 - 20, h + 10); hh.lineTo(i * 18 + 46, -10); hh.stroke();
    }
    speckle(a, hh, R, w, h, 900, "#6e4c28", "#f0d8ae", 1.6);
  });
  /* weathered painted surface (lighthouse bands, stall fronts), tintable */
  sets.paint = makeSet(512, 512, 139, 1.25, function (a, hh, r, w, h, R) {
    a.fillStyle = "#f6f2ea"; a.fillRect(0, 0, w, h);
    blotches(a, R, w, h, 44, "rgba(170,160,146,1)", 0.14, 16, 80);
    streaks(a, R, w, h, 64, "rgba(128,116,100,1)", 0.20);
    streaks(a, R, w, h, 18, "rgba(150,92,60,1)", 0.16); /* rust weep */
    for (var i = 0; i < 90; i++) { /* chipped paint flecks */
      var x = R() * w, y = R() * h, s = 2 + R() * 7;
      a.fillStyle = "rgba(148,138,124,0.85)";
      a.beginPath(); a.ellipse(x, y, s, s * 0.6, R() * 3, 0, 6.29); a.fill();
      hh.fillStyle = "#4a4a4a"; hh.beginPath(); hh.ellipse(x, y, s, s * 0.6, 0, 0, 6.29); hh.fill();
    }
    speckle(a, hh, R, w, h, 6000, "#98907e", "#fffdf6", 2);
    var salt = a.createLinearGradient(0, h * 0.82, 0, h);
    salt.addColorStop(0, "rgba(240,244,238,0)"); salt.addColorStop(1, "rgba(240,244,238,0.4)");
    a.fillStyle = salt; a.fillRect(0, h * 0.82, w, h * 0.18);
    r.fillStyle = "#c9c9c9"; r.fillRect(0, 0, w, h);
    blotches(r, R, w, h, 30, "rgba(240,240,240,1)", 0.55, 12, 70);
  });
  /* tech panel for API blocks, tintable */
  sets.panel = makeSet(256, 256, 149, 1.2, function (a, hh, r, w, h, R) {
    a.fillStyle = "#e8ecec"; a.fillRect(0, 0, w, h);
    blotches(a, R, w, h, 18, "rgba(150,160,160,1)", 0.14, 12, 60);
    a.strokeStyle = "rgba(70,84,90,0.7)"; a.lineWidth = 3; a.strokeRect(14, 14, w - 28, h - 28);
    a.strokeStyle = "rgba(70,84,90,0.4)"; a.lineWidth = 2;
    a.beginPath(); a.moveTo(14, h * 0.62); a.lineTo(w - 14, h * 0.62); a.stroke();
    for (var i = 0; i < 5; i++) {
      a.fillStyle = "rgba(60,74,82,0.8)"; a.fillRect(30 + i * 42, h - 62, 26, 9);
    }
    [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(function (p) {
      a.fillStyle = "#8b979c"; a.beginPath(); a.arc(p[0], p[1], 6, 0, 6.29); a.fill();
      hh.fillStyle = "#dedede"; hh.beginPath(); hh.arc(p[0], p[1], 6, 0, 6.29); hh.fill();
    });
    speckle(a, hh, R, w, h, 1200, "#8a9494", "#ffffff", 1.8);
    r.fillStyle = "#8c8c8c"; r.fillRect(0, 0, w, h);
  });
  return sets;
})();

/* clone a set with its own repeat (shares the canvas images) */
function repSet(set, rx, ry) {
  function cl(t) { var c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }
  return { map: cl(set.map), normalMap: cl(set.normalMap), roughnessMap: cl(set.roughnessMap) };
}
function pbr(color, set, opts) {
  opts = opts || {};
  var m = new THREE.MeshStandardMaterial({
    color: color, map: set.map, normalMap: set.normalMap,
    normalScale: new THREE.Vector2(opts.normal == null ? 0.75 : opts.normal,
                                   opts.normal == null ? 0.75 : opts.normal),
    roughnessMap: set.roughnessMap,
    roughness: opts.rough == null ? 1 : opts.rough,
    metalness: opts.metal || 0,
    flatShading: !!opts.flat,
    vertexColors: !!opts.vertexColors
  });
  m.envMapIntensity = opts.metal ? 0.9 : 0.45;
  if (opts.emissive != null) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity || 0; }
  return m;
}
/* soft contact-shadow disc to ground buildings on the grass */
var aoTex = softSprite("rgba(18,30,22,0.55)", "rgba(18,30,22,0)");
function aoDisc(r) {
  var m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}

/* ================= sky dome (day -> dusk) ================= */
var skyUniforms = {
  uDusk: { value: 0 },
  uTopDay: { value: new THREE.Color(0x7fb6dd) }, uHorDay: { value: new THREE.Color(0xd9ecf4) },
  uTopDusk: { value: new THREE.Color(0x1d2c52) }, uHorDusk: { value: new THREE.Color(0xf2a56b) }
};
var sky = new THREE.Mesh(
  new THREE.SphereGeometry(300, 32, 18),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: [
      "uniform float uDusk; uniform vec3 uTopDay,uHorDay,uTopDusk,uHorDusk; varying vec3 vP;",
      "void main(){ float h = clamp(normalize(vP).y*1.6+0.25, 0.0, 1.0);",
      " vec3 day = mix(uHorDay, uTopDay, pow(h,0.75));",
      " vec3 dusk = mix(uHorDusk, uTopDusk, pow(h,0.62));",
      " gl_FragColor = vec4(mix(day, dusk, uDusk), 1.0); }"
    ].join("\n")
  })
);
scene.add(sky);

/* stars fade in at dusk */
var starGeo = new THREE.BufferGeometry();
(function () {
  var n = 700, pos = new Float32Array(n * 3);
  for (var i = 0; i < n; i++) {
    var th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 0.85);
    var r = 270;
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) + 6;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 35;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
})();
var starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false,
  transparent: true, opacity: 0, map: softSprite("rgba(255,255,255,1)", "rgba(255,255,255,0)"),
  depthWrite: false, fog: false });
scene.add(new THREE.Points(starGeo, starMat));

/* ================= ocean (vertex displacement + fresnel) ================= */
var oceanUniforms = {
  uTime: { value: 0 }, uDusk: { value: 0 },
  uDeep: { value: new THREE.Color(0x1d5f7a) }, uShallow: { value: new THREE.Color(0x4fb3b0) },
  uDeepDusk: { value: new THREE.Color(0x14294d) }, uShallowDusk: { value: new THREE.Color(0x7a5a7d) },
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4) }
};
var ocean = new THREE.Mesh(
  new THREE.PlaneGeometry(460, 460, 110, 110),
  new THREE.ShaderMaterial({
    transparent: true, uniforms: oceanUniforms, fog: false,
    vertexShader: [
      "uniform float uTime; varying vec3 vW; varying vec3 vN;",
      "float wave(vec2 p, float t){",
      " return sin(p.x*0.16+t*1.1)*0.34 + sin(p.y*0.21-t*0.9)*0.28",
      "      + sin((p.x+p.y)*0.09+t*0.6)*0.42 + sin(length(p)*0.14-t*1.3)*0.18; }",
      "void main(){ vec4 wp = modelMatrix*vec4(position,1.0);",
      " float h = wave(wp.xz, uTime); wp.y += h;",
      " float e = 1.4;",
      " float hx = wave(wp.xz+vec2(e,0.0), uTime) - h;",
      " float hz = wave(wp.xz+vec2(0.0,e), uTime) - h;",
      " vN = normalize(vec3(-hx/e, 1.0, -hz/e)); vW = wp.xyz;",
      " gl_Position = projectionMatrix*viewMatrix*wp; }"
    ].join("\n"),
    fragmentShader: [
      "uniform float uTime,uDusk; uniform vec3 uDeep,uShallow,uDeepDusk,uShallowDusk,uSunDir;",
      "varying vec3 vW; varying vec3 vN;",
      "void main(){ vec3 V = normalize(cameraPosition - vW);",
      " float fres = pow(1.0 - max(dot(V, vN), 0.0), 2.4);",
      " vec3 deep = mix(uDeep, uDeepDusk, uDusk);",
      " vec3 shal = mix(uShallow, uShallowDusk, uDusk);",
      " vec3 col = mix(deep, shal, fres*0.85 + 0.12);",
      " vec3 H = normalize(V + normalize(uSunDir));",
      " col += pow(max(dot(vN,H),0.0), 90.0) * mix(vec3(1.0,0.9,0.7), vec3(1.0,0.62,0.38), uDusk) * 0.85;",
      " float sparkle = smoothstep(0.965, 1.0, sin(vW.x*7.0+uTime*2.0)*sin(vW.z*6.3-uTime*1.7));",
      " col += sparkle * 0.16;",
      " float dist = length(cameraPosition - vW);",
      " float fogF = 1.0 - exp(-dist*0.0075);",
      " col = mix(col, mix(vec3(0.62,0.76,0.87), vec3(0.30,0.30,0.46), uDusk), fogF*0.85);",
      " gl_FragColor = vec4(col, 0.94); }"
    ].join("\n")
  })
);
ocean.rotation.x = -Math.PI / 2;
ocean.position.set(0, -2.35, -35);
scene.add(ocean);

/* ================= procedural islands (slope-masked vertex colors) ================= */
var treeSpots = [], grassSpots = [], rockSpots = [];
function makeIsland(cx, cz, radius, seed, opts) {
  opts = opts || {};
  var profile = [
    [0.001, -5.1], [radius * 0.16, -4.5], [radius * 0.42, -3.4], [radius * 0.72, -2.1],
    [radius * 0.94, -0.9], [radius, 0.05], [radius * 0.85, 0.42], [radius * 0.55, 0.58],
    [0.001, 0.62]
  ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
  var geo = new THREE.LatheGeometry(profile, 56);
  var pos = geo.attributes.position;
  for (var i = 0; i < pos.count; i++) {
    var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    var r = Math.hypot(x, z);
    if (r > 0.05) {
      var ang = Math.atan2(z, x);
      var bump = 1 + noise2(Math.cos(ang) * 2 + seed, Math.sin(ang) * 2 + y * 0.55) * (y > 0.35 ? 0.035 : 0.13);
      pos.setX(i, x * bump); pos.setZ(i, z * bump);
      if (y > 0.3 && r > radius * 0.5) pos.setY(i, y + noise2(x * 0.5 + seed, z * 0.5) * 0.09);
    }
  }
  geo.computeVertexNormals();
  var nor = geo.attributes.normal;
  var colors = new Float32Array(pos.count * 3);
  var c = new THREE.Color();
  for (var j = 0; j < pos.count; j++) {
    var ny = nor.getY(j), yy = pos.getY(j);
    var n = noise2(pos.getX(j) * 0.8 + seed, pos.getZ(j) * 0.8) * 0.5 + 0.5;
    if (ny > 0.42 && yy > -0.05) c.copy(PAL.grass).lerp(PAL.grassDry, n);       /* flat -> grass */
    else if (yy > -1.15 && yy <= -0.05 && ny > 0.25) c.copy(PAL.sand);              /* shoreline */
    else c.copy(PAL.rock).lerp(PAL.rockDark, n);                                  /* steep -> rock */
    colors[j * 3] = c.r; colors[j * 3 + 1] = c.g; colors[j * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  var island = new THREE.Mesh(geo, pbr(0xffffff, repSet(TEX.ground, 9, 4),
    { vertexColors: true, flat: true, normal: 0.55 }));
  island.position.set(cx, 0, cz);
  island.castShadow = true; island.receiveShadow = true;
  scene.add(island);

  /* scatter spots for instancing (opts.y lifts floating islets' vegetation too) */
  var yOff = opts.y || 0;
  var trees = opts.trees == null ? 9 : opts.trees;
  for (var t = 0; t < trees; t++) {
    var a = rnd() * Math.PI * 2, rr = radius * (0.58 + rnd() * 0.34);
    treeSpots.push({ x: cx + Math.cos(a) * rr, y: 0.42 + yOff, z: cz + Math.sin(a) * rr, s: 0.75 + rnd() * 0.75, r: rnd() * 6.28 });
  }
  for (var g = 0; g < radius * 7; g++) {
    var a2 = rnd() * Math.PI * 2, rr2 = radius * Math.sqrt(rnd()) * 0.92;
    grassSpots.push({ x: cx + Math.cos(a2) * rr2, y: 0.5 + yOff, z: cz + Math.sin(a2) * rr2, s: 0.6 + rnd() * 0.9, r: rnd() * 6.28 });
  }
  var rocks = opts.rocks == null ? 7 : opts.rocks;
  for (var k = 0; k < rocks; k++) {
    var a3 = rnd() * Math.PI * 2, rr3 = radius * (1.02 + rnd() * 0.3);
    rockSpots.push({ x: cx + Math.cos(a3) * rr3, y: -2.15 + rnd() * 0.35, z: cz + Math.sin(a3) * rr3, s: 0.35 + rnd() * 0.8, r: rnd() * 6.28 });
  }
  return island;
}

/* path of flat stepping stones on an island */
function stonePath(cx, cz, angle, len) {
  var g = new THREE.Group();
  var sideMat = pbr(0xcfc4a8, TEX.stone, { normal: 0.7 });
  var topMat = pbr(0xffffff, TEX.cobble, { normal: 0.9 });
  for (var i = 0; i < len; i++) {
    var s = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 9), [sideMat, topMat, sideMat]);
    var d = i * 0.95;
    s.position.set(cx + Math.cos(angle) * d + (rnd() - 0.5) * 0.24, 0.56, cz + Math.sin(angle) * d + (rnd() - 0.5) * 0.24);
    s.rotation.y = rnd() * 3; s.receiveShadow = true; s.castShadow = true;
    g.add(s);
  }
  scene.add(g);
}

/* ================= procedural houses ================= */
var windowMats = [];
/* warm glass: amber gradient, mullion cross, curtain edges, sky reflection */
var glassTex = (function () {
  var c = document.createElement("canvas"); c.width = c.height = 256;
  var g = c.getContext("2d");
  var grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#ffe9bb"); grad.addColorStop(0.55, "#ffc978"); grad.addColorStop(1, "#f09a44");
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(190,90,40,0.55)";
  g.fillRect(0, 0, 34, 256); g.fillRect(222, 0, 34, 256); g.fillRect(0, 0, 256, 22);
  var refl = g.createLinearGradient(0, 0, 256, 256);
  refl.addColorStop(0.32, "rgba(255,255,255,0)");
  refl.addColorStop(0.46, "rgba(255,255,255,0.5)");
  refl.addColorStop(0.58, "rgba(255,255,255,0)");
  g.fillStyle = refl; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#4a3421";
  g.fillRect(120, 0, 16, 256); g.fillRect(0, 120, 256, 16);
  var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
})();
function makeWindow(parent, x, y, z, rotY, shutterColor) {
  var grp = new THREE.Group();
  grp.position.set(x, y, z); grp.rotation.y = rotY;
  var frame = box(0.58, 0.64, 0.07, pbr(0xf6f0dd, TEX.paint, { normal: 0.35 }), 0, 0, 0);
  frame.castShadow = false; grp.add(frame);
  var winMat = new THREE.MeshStandardMaterial({ map: glassTex, color: 0xffffff,
    emissive: 0xffa63e, emissiveMap: glassTex, emissiveIntensity: 0.22,
    roughness: 0.18, metalness: 0.25 });
  winMat.envMapIntensity = 1.0;
  windowMats.push(winMat);
  var glass = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.52), winMat);
  glass.position.z = 0.045; grp.add(glass);
  var sill = box(0.68, 0.08, 0.14, pbr(0xe8e0cc, TEX.stone, { normal: 0.5 }), 0, -0.37, 0.03);
  grp.add(sill);
  if (shutterColor) [-0.47, 0.47].forEach(function (off) {
    var sh = box(0.3, 0.62, 0.045, pbr(shutterColor, TEX.door, { normal: 0.6 }), off, 0, 0.01);
    sh.castShadow = false; grp.add(sh);
  });
  parent.add(grp);
}
function makeHouse(x, z, rotY, wallColor, roofColor, scale) {
  var g = new THREE.Group(); var s = scale || 1;
  /* wall finish varies per house: plaster / stone / brick */
  var kind = Math.abs(Math.round(x * 3 + z * 7)) % 5;
  var wallMat = kind === 3 ? pbr(0xffffff, repSet(TEX.stone, 1.4, 1), { normal: 0.85 })
              : kind === 4 ? pbr(0xf2e2d4, repSet(TEX.brick, 1.6, 1.1), { normal: 0.9 })
              : pbr(wallColor, repSet(TEX.plaster, 1, 1), { normal: 0.6 });
  var found = box(2.42, 0.34, 2.12, pbr(0xffffff, repSet(TEX.stone, 2, 0.5), { normal: 0.9 }), 0, 0.15, 0);
  g.add(found);
  var walls = box(2.2, 1.6, 1.9, wallMat, 0, 0.95, 0); g.add(walls);
  /* corner boards + eaves trim */
  var trimMat = pbr(0xf8f2e2, TEX.paint, { normal: 0.3 });
  [[-1.1, -0.95], [1.1, -0.95], [-1.1, 0.95], [1.1, 0.95]].forEach(function (p) {
    g.add(box(0.13, 1.6, 0.13, trimMat, p[0], 0.95, p[1]));
  });
  g.add(box(2.5, 0.13, 2.2, trimMat, 0, 1.78, 0));
  var roof = new THREE.Mesh(new THREE.ConeGeometry(2.02, 1.3, 4),
    pbr(roofColor, repSet(TEX.roof, 3, 1.6), { normal: 0.95 }));
  roof.position.y = 2.48; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.88);
  roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  var ridge = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10),
    pbr(0xc9974e, TEX.brass, { metal: 0.85, normal: 0.3 }));
  ridge.position.y = 3.16; ridge.castShadow = true; g.add(ridge);
  var chimney = box(0.36, 0.85, 0.36, pbr(0xffffff, repSet(TEX.brick, 0.7, 0.9), { normal: 0.9 }), 0.62, 2.62, 0.2);
  g.add(chimney);
  g.add(box(0.46, 0.1, 0.46, pbr(0xd8cdb2, TEX.stone, { normal: 0.6 }), 0.62, 3.08, 0.2));
  /* plank door with frame, brass knob, stone step */
  var doorGrp = new THREE.Group(); doorGrp.position.set(-0.42, 0, 0.96); g.add(doorGrp);
  doorGrp.add(box(0.66, 1.12, 0.07, trimMat, 0, 0.72, 0));
  var door = box(0.54, 1.02, 0.07, pbr(0xffffff, TEX.door, { normal: 0.7 }), 0, 0.68, 0.03);
  doorGrp.add(door);
  var knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10),
    pbr(0xd8a858, TEX.brass, { metal: 0.9, normal: 0.25 }));
  knob.position.set(0.18, 0.68, 0.1); doorGrp.add(knob);
  g.add(box(0.8, 0.13, 0.42, pbr(0xffffff, TEX.cobble, { normal: 0.8 }), -0.42, 0.06, 1.18));
  makeWindow(g, 0.52, 1.18, 0.96, 0, roofColor);
  makeWindow(g, -1.11, 1.18, 0.25, -Math.PI / 2, null);
  makeWindow(g, 1.11, 1.18, -0.3, Math.PI / 2, null);
  var ao = aoDisc(2.1); ao.position.y = 0.03; g.add(ao);
  g.position.set(x, 0.52, z); g.rotation.y = rotY; g.scale.setScalar(s);
  scene.add(g);
  return g;
}

/* rope bridge between two island edges */
function makeBridge(ax, az, bx, bz) {
  var g = new THREE.Group();
  var a = new THREE.Vector3(ax, 0.62, az), b = new THREE.Vector3(bx, 0.62, bz);
  var len = a.distanceTo(b), steps = Math.floor(len / 0.62);
  var plankMat = pbr(0xffffff, repSet(TEX.wood, 1, 0.4), { normal: 0.8 });
  var dir = b.clone().sub(a).normalize();
  var side = new THREE.Vector3(-dir.z, 0, dir.x);
  for (var i = 0; i <= steps; i++) {
    var t = i / steps;
    var p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 0.55;
    var plank = box(1.5, 0.11, 0.5, plankMat, p.x, p.y, p.z);
    plank.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI / 2;
    plank.rotation.z = Math.cos(t * Math.PI) * 0.1;
    g.add(plank);
  }
  [-0.72, 0.72].forEach(function (off) {
    var pts = [];
    for (var i = 0; i <= 12; i++) {
      var t = i / 12;
      var p = a.clone().lerp(b, t);
      p.y += 0.85 - Math.sin(t * Math.PI) * 0.55;
      p.add(side.clone().multiplyScalar(off));
      pts.push(p);
    }
    var rope = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 6),
      pbr(0xffffff, repSet(TEX.rope, 14, 1), { normal: 0.9 }));
    rope.castShadow = true; g.add(rope);
  });
  [a, b].forEach(function (end) {
    [-0.72, 0.72].forEach(function (off) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 7), plankMat);
      var p = end.clone().add(side.clone().multiplyScalar(off));
      post.position.set(p.x, end.y + 0.42, p.z); post.castShadow = true; g.add(post);
    });
  });
  scene.add(g);
}

/* text sign board */
function makeSign(x, z, rotY, text, accent) {
  var c = document.createElement("canvas"); c.width = 512; c.height = 160;
  var g2 = c.getContext("2d");
  g2.fillStyle = "#17304e"; roundRect(g2, 6, 6, 500, 148, 26); g2.fill();
  g2.save(); roundRect(g2, 6, 6, 500, 148, 26); g2.clip();
  for (var pl = 1; pl < 3; pl++) { g2.fillStyle = "rgba(0,0,0,0.28)"; g2.fillRect(6, pl * 53, 500, 3); }
  for (var sp2 = 0; sp2 < 500; sp2++) {
    g2.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
    g2.fillRect(Math.random() * 512, Math.random() * 160, 2, 2);
  }
  var sheen = g2.createLinearGradient(0, 0, 512, 160);
  sheen.addColorStop(0.3, "rgba(255,255,255,0)"); sheen.addColorStop(0.5, "rgba(255,255,255,0.10)");
  sheen.addColorStop(0.7, "rgba(255,255,255,0)");
  g2.fillStyle = sheen; g2.fillRect(0, 0, 512, 160); g2.restore();
  g2.strokeStyle = accent || "#ffb454"; g2.lineWidth = 7; roundRect(g2, 10, 10, 492, 140, 22); g2.stroke();
  g2.fillStyle = "#f4f1e6"; g2.font = "800 58px system-ui, sans-serif";
  g2.textAlign = "center"; g2.textBaseline = "middle";
  g2.fillText(text, 256, 84, 460);
  var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  var grp = new THREE.Group();
  var boardSide = pbr(0xffffff, repSet(TEX.wood, 1, 0.3), { normal: 0.7 });
  var board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.67, 0.09),
    [boardSide, boardSide, boardSide, boardSide,
     new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, normalMap: TEX.paint.normalMap,
       normalScale: new THREE.Vector2(0.25, 0.25) }), boardSide]);
  board.position.y = 1.28; board.castShadow = true; grp.add(board);
  [-0.8, 0.8].forEach(function (off) {
    var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.15, 7),
      pbr(0xffffff, repSet(TEX.bark, 1, 1), { normal: 0.8 }));
    post.position.set(off, 0.55, 0); post.castShadow = true; grp.add(post);
  });
  grp.position.set(x, 0.5, z); grp.rotation.y = rotY;
  scene.add(grp);
  return grp;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/* ================= districts ================= */
var floaters = [];
var petEyes = [];
var DIST = [
  { name: "Origin",     x: 0,   z: 0,   r: 7.2 },
  { name: "Backend Lab",x: 15,  z: -13, r: 6.8 },
  { name: "Projects",   x: 2,   z: -29, r: 8.6 },
  { name: "Maker Lab",  x: -13, z: -43, r: 6.8 },
  { name: "Services",   x: -1,  z: -58, r: 7.2 },
  { name: "Contact",    x: 12,  z: -71, r: 5.8 }
];
DIST.forEach(function (d, i) { makeIsland(d.x, d.z, d.r, i * 7.3 + 2, { trees: i === 2 ? 5 : 10 }); });
for (var bi = 0; bi < DIST.length - 1; bi++) {
  var A = DIST[bi], B = DIST[bi + 1];
  var dx = B.x - A.x, dz = B.z - A.z, dl = Math.hypot(dx, dz);
  makeBridge(A.x + dx / dl * (A.r - 0.4), A.z + dz / dl * (A.r - 0.4),
             B.x - dx / dl * (B.r - 0.4), B.z - dz / dl * (B.r - 0.4));
}
/* distant floating islets for depth */
[[-26, 7, -18, 2.6], [30, 9, -34, 3.2], [-30, 6, -58, 2.4], [28, 11, -66, 2.8], [-8, 13, -84, 3.6], [38, 6, -8, 2.2]]
.forEach(function (p, i) {
  var isl = makeIsland(p[0], p[2], p[3], 40 + i * 3, { trees: 4, y: p[1], rocks: 0 });
  isl.position.y = p[1];
  isl.userData.bobPhase = i * 1.7; isl.userData.baseY = p[1];
  floaters.push(isl);
});


/* --- Origin: faceted mountain + home --- */
(function () {
  var geo = new THREE.ConeGeometry(3.4, 6.4, 9, 5);
  var pos = geo.attributes.position;
  for (var i = 0; i < pos.count; i++) {
    var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    var n = noise2(x * 0.9 + 5, z * 0.9 + y * 0.5) * 0.42 * (1 - (y + 3.2) / 6.4);
    pos.setX(i, x + n); pos.setZ(i, z + n * 0.7);
  }
  geo.computeVertexNormals();
  var colors = new Float32Array(pos.count * 3); var c = new THREE.Color();
  for (var j = 0; j < pos.count; j++) {
    var y2 = pos.getY(j);
    if (y2 > 1.9) c.set(0xf6f2e8); else if (y2 > 0.6) c.set(0x9b8d7c); else c.set(0x77685a);
    colors[j * 3] = c.r; colors[j * 3 + 1] = c.g; colors[j * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  var mtn = new THREE.Mesh(geo, pbr(0xffffff, repSet(TEX.rock, 4, 2),
    { vertexColors: true, flat: true, normal: 0.8 }));
  mtn.position.set(-2.6, 3.4, -2.4); mtn.castShadow = true; mtn.receiveShadow = true;
  scene.add(mtn);
  makeHouse(2.4, 1.6, -0.5, PAL.cream, PAL.terra, 1.12);
  makeHouse(4.6, -2.2, 0.7, 0xdfe9dd, PAL.teal, 0.82);
  makeSign(0.4, 4.6, 0.25, "NANDA KISHORE");
  stonePath(0.6, 4.0, -1.15, 5);
})();

/* --- Backend Lab: server towers + skill signs --- */
var serverMats = [];
(function () {
  var cx = DIST[1].x, cz = DIST[1].z;
  function serverTexture(hue) {
    var c = document.createElement("canvas"); c.width = 256; c.height = 512;
    var g = c.getContext("2d");
    var bgGrad = g.createLinearGradient(0, 0, 256, 0);
    bgGrad.addColorStop(0, "#101f31"); bgGrad.addColorStop(0.5, "#1d344e"); bgGrad.addColorStop(1, "#0e1c2c");
    g.fillStyle = bgGrad; g.fillRect(0, 0, 256, 512);
    for (var bs = 0; bs < 500; bs++) { /* brushed metal streaks */
      g.strokeStyle = rnd() < 0.5 ? "rgba(140,170,200,0.10)" : "rgba(0,0,0,0.16)";
      var bx = rnd() * 256; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, 512); g.stroke();
    }
    for (var row = 0; row < 8; row++) {
      var ry = 22 + row * 60;
      var unit = g.createLinearGradient(0, ry, 0, ry + 46);
      unit.addColorStop(0, "#2c4a68"); unit.addColorStop(0.5, "#22384f"); unit.addColorStop(1, "#182a3e");
      g.fillStyle = unit; g.fillRect(18, ry, 220, 46);
      g.fillStyle = "rgba(190,220,250,0.28)"; g.fillRect(18, ry, 220, 3);
      g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(18, ry + 43, 220, 3);
      for (var vent = 0; vent < 6; vent++) {
        g.fillStyle = "rgba(6,12,20,0.85)"; g.fillRect(30 + vent * 13, ry + 28, 8, 12);
      }
      for (var d = 0; d < 5; d++) {
        var led = ["#7ee2a0", "#ffb454", "#8cdcff"][Math.floor(rnd() * 3)];
        g.fillStyle = led; g.shadowColor = led; g.shadowBlur = 9;
        g.beginPath(); g.arc(40 + d * 30, ry + 15, 6, 0, 6.29); g.fill(); g.shadowBlur = 0;
      }
      g.fillStyle = hue; g.fillRect(196, ry + 9, 32, 15);
      g.fillStyle = "rgba(8,16,26,0.9)"; g.fillRect(204, ry + 30, 24, 10); /* port */
      g.fillStyle = "rgba(220,235,250,0.75)"; g.font = "700 11px monospace";
      g.fillText("NODE-" + (row + 1), 118, ry + 39);
    }
    [[14, 14], [242, 14], [14, 498], [242, 498]].forEach(function (p) {
      g.fillStyle = "#8fa4b8"; g.beginPath(); g.arc(p[0], p[1], 6, 0, 6.29); g.fill();
      g.strokeStyle = "rgba(10,18,28,0.9)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(p[0] - 4, p[1]); g.lineTo(p[0] + 4, p[1]); g.stroke();
    });
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  [[-2.6, -1.4, 3.6, "#ffb454"], [0.2, -2.6, 4.6, "#8cdcff"], [2.8, -1.2, 3.1, "#7ee2a0"], [1.4, 1.8, 2.4, "#ffb454"]]
  .forEach(function (s) {
    var frontTex = serverTexture(s[3]);
    var face = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.38, metalness: 0.55,
      normalMap: TEX.metal.normalMap, normalScale: new THREE.Vector2(0.3, 0.3),
      roughnessMap: TEX.metal.roughnessMap,
      emissive: 0xffffff, emissiveMap: frontTex, emissiveIntensity: 0.3 });
    face.envMapIntensity = 0.9;
    serverMats.push(face);
    var side = pbr(0x39526e, repSet(TEX.metal, 1, 2), { metal: 0.65, normal: 0.55 });
    var tower = new THREE.Mesh(new THREE.BoxGeometry(1.7, s[2], 1.15),
      [side, side, side, side, face, side]);
    tower.position.set(cx + s[0], 0.52 + s[2] / 2, cz + s[1]);
    tower.rotation.y = (rnd() - 0.5) * 0.35;
    tower.castShadow = true; tower.receiveShadow = true;
    scene.add(tower);
    var cap = box(1.86, 0.16, 1.3, pbr(0x51779c, TEX.metal, { metal: 0.7, normal: 0.4 }), cx + s[0], 0.6 + s[2], cz + s[1]);
    var sao = aoDisc(1.55); sao.position.set(cx + s[0], 0.56, cz + s[1]); scene.add(sao);
    cap.rotation.y = tower.rotation.y; scene.add(cap);
  });
  /* glowing data pipes between towers */
  var pipeMat = pbr(0x9fd8dc, repSet(TEX.brass, 6, 1),
    { metal: 0.85, normal: 0.35, emissive: 0x1d8f9e, emissiveIntensity: 0.4 });
  [[-2.6, -1.4, 0.2, -2.6, 3.4], [0.2, -2.6, 2.8, -1.2, 2.9], [0.2, -2.6, 1.4, 1.8, 2.2]].forEach(function (p) {
    var a = new THREE.Vector3(cx + p[0], p[4], cz + p[1]);
    var b = new THREE.Vector3(cx + p[2], p[4] - 0.5, cz + p[3]);
    var mid = a.clone().lerp(b, 0.5); mid.y += 0.85;
    var pipe = new THREE.Mesh(new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([a, mid, b]), 20, 0.11, 8), pipeMat);
    pipe.castShadow = true; scene.add(pipe);
  });
  var skills = ["Spring Boot", "REST APIs", "JWT Security", "PostgreSQL", "Docker", "FastAPI"];
  skills.forEach(function (s, i) {
    var a = (i / skills.length) * Math.PI * 2 + 0.5;
    makeSign(cx + Math.cos(a) * 5.1, cz + Math.sin(a) * 5.1, -a + Math.PI / 2 + Math.PI, s, i % 2 ? "#8cdcff" : "#ffb454");
  });
  makeHouse(cx - 4.3, cz + 3.4, 0.9, 0xe8e2f2, 0x5a6fa8, 0.78);
})();

function diceMats() {
  var layouts = { 1: [[.5,.5]], 2: [[.28,.28],[.72,.72]], 3: [[.25,.25],[.5,.5],[.75,.75]],
    4: [[.28,.28],[.72,.28],[.28,.72],[.72,.72]],
    5: [[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]],
    6: [[.3,.22],[.7,.22],[.3,.5],[.7,.5],[.3,.78],[.7,.78]] };
  return [3, 4, 5, 2, 6, 1].map(function (n) {
    var c = document.createElement("canvas"); c.width = c.height = 128;
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(44, 40, 8, 64, 64, 96);
    grad.addColorStop(0, "#fffaf0"); grad.addColorStop(1, "#e3d5b8");
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(140,120,90,0.6)"; g.lineWidth = 5; g.strokeRect(4, 4, 120, 120);
    layouts[n].forEach(function (p) {
      g.fillStyle = n === 1 ? "#c9573f" : "#2a3c52";
      g.beginPath(); g.arc(p[0] * 128, p[1] * 128, n === 1 ? 17 : 12, 0, 6.29); g.fill();
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.beginPath(); g.arc(p[0] * 128 - 4, p[1] * 128 - 4, 4, 0, 6.29); g.fill();
    });
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.42,
      normalMap: TEX.detail.normalMap, normalScale: new THREE.Vector2(0.2, 0.2) });
  });
}
function tvScreenTexture() {
  var c = document.createElement("canvas"); c.width = 512; c.height = 288;
  var g = c.getContext("2d");
  var sky = g.createLinearGradient(0, 0, 0, 288);
  sky.addColorStop(0, "#7fc4e8"); sky.addColorStop(0.6, "#cfeaf2"); sky.addColorStop(1, "#f6d9a8");
  g.fillStyle = sky; g.fillRect(0, 0, 512, 288);
  g.fillStyle = "#ffdf8a"; g.shadowColor = "#ffb454"; g.shadowBlur = 34;
  g.beginPath(); g.arc(408, 66, 30, 0, 6.29); g.fill(); g.shadowBlur = 0;
  g.fillStyle = "#5a8a6a"; g.beginPath(); g.moveTo(0, 288); g.lineTo(0, 196);
  g.quadraticCurveTo(150, 128, 300, 200); g.quadraticCurveTo(420, 248, 512, 206);
  g.lineTo(512, 288); g.closePath(); g.fill();
  g.fillStyle = "#3d6b4e"; g.beginPath(); g.moveTo(0, 288); g.lineTo(0, 238);
  g.quadraticCurveTo(190, 182, 360, 240); g.quadraticCurveTo(450, 268, 512, 250);
  g.lineTo(512, 288); g.closePath(); g.fill();
  g.fillStyle = "rgba(10,24,38,0.55)"; g.beginPath(); g.arc(256, 144, 44, 0, 6.29); g.fill();
  g.fillStyle = "#ffffff"; g.beginPath();
  g.moveTo(242, 120); g.lineTo(242, 168); g.lineTo(282, 144); g.closePath(); g.fill();
  g.fillStyle = "rgba(255,255,255,0.10)";
  for (var y = 0; y < 288; y += 4) g.fillRect(0, y, 512, 1.4);
  var sheen = g.createLinearGradient(0, 0, 512, 288);
  sheen.addColorStop(0.25, "rgba(255,255,255,0)"); sheen.addColorStop(0.42, "rgba(255,255,255,0.22)");
  sheen.addColorStop(0.6, "rgba(255,255,255,0)");
  g.fillStyle = sheen; g.fillRect(0, 0, 512, 288);
  var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* --- Projects: four rebuildable structures --- */
var rebuildBlocks = [];
function regBlock(mesh, group) {
  mesh.userData.home = mesh.position.clone();
  mesh.userData.homeRot = mesh.rotation.clone();
  mesh.userData.burst = new THREE.Vector3((rnd() - 0.5) * 5.5, 1.6 + rnd() * 2.6, (rnd() - 0.5) * 5.5);
  mesh.userData.spin = new THREE.Vector3(rnd() * 3 - 1.5, rnd() * 3 - 1.5, rnd() * 3 - 1.5);
  mesh.userData.delay = rnd() * 0.35;
  group.add(mesh); rebuildBlocks.push(mesh);
  return mesh;
}
(function () {
  var cx = DIST[2].x, cz = DIST[2].z;
  var spots = [[-4.7, -2.7], [4.7, -2.9], [0, 3.7]];
  var labels = ["E-Commerce API", "Real-Time Chat", "Social API"];
  spots.forEach(function (sp, idx) {
    var g = new THREE.Group();
    g.position.set(cx + sp[0], 0.55, cz + sp[1]);
    scene.add(g);
    var plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.05, 0.4, 18),
      [pbr(0xffffff, repSet(TEX.stone, 4, 0.6), { normal: 0.85 }),
       pbr(0xffffff, TEX.cobble, { normal: 0.85 }),
       pbr(0xffffff, TEX.stone, { normal: 0.7 })]);
    plinth.position.y = 0.2; plinth.castShadow = true; plinth.receiveShadow = true; g.add(plinth);

    if (idx === 0) { /* API: stacked glowing blocks */
      var cols = [0x2e7d86, 0x3f9db0, 0xffb454, 0x2e7d86];
      for (var i = 0; i < 4; i++) {
        var b = box(1.9 - i * 0.24, 0.62, 1.5 - i * 0.16,
          pbr(cols[i], TEX.panel, { metal: 0.35, normal: 0.5,
            emissive: cols[i], emissiveIntensity: 0.14 }),
          (rnd() - 0.5) * 0.2, 0.72 + i * 0.66, (rnd() - 0.5) * 0.2);
        b.rotation.y = (rnd() - 0.5) * 0.3;
        regBlock(b, g);
      }
      var orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xffd9a3, emissive: 0xffa63e, emissiveIntensity: 1.5, roughness: 0.25 }));
      orb.position.y = 3.45; orb.castShadow = true; regBlock(orb, g);
    } else if (idx === 1) { /* Hunchle: game orb + ring + dice blocks */
      var ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.15, 12, 36),
        new THREE.MeshStandardMaterial({ color: 0x8a6fd8, roughness: 0.35, metalness: 0.4,
          emissive: 0x6a4fd8, emissiveIntensity: 0.4 }));
      ring.position.y = 1.85; ring.rotation.x = 0.5; ring.castShadow = true; regBlock(ring, g);
      var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0),
        new THREE.MeshStandardMaterial({ color: 0xb79cff, roughness: 0.3, metalness: 0.2,
          emissive: 0x7a5ae0, emissiveIntensity: 0.65, flatShading: true }));
      core.position.y = 1.85; core.castShadow = true; regBlock(core, g);
      [[-1.15, 0.75, 0.7], [1.2, 0.75, 0.55], [0.15, 0.75, 1.25]].forEach(function (p) {
        var die = box(0.72, 0.72, 0.72, diceMats(), p[0], p[1], p[2]);
        die.rotation.set(rnd() * 0.7, rnd() * 0.7, 0); regBlock(die, g);
      });
    } else { /* Social API: connected people nodes */
      var hub = new THREE.Mesh(new THREE.SphereGeometry(0.52, 22, 18),
        pbr(0xffb454, TEX.panel, { metal: 0.3, normal: 0.4, emissive: 0xff9a2e, emissiveIntensity: 0.5 }));
      hub.position.y = 1.95; hub.castShadow = true; regBlock(hub, g);
      var nodeCols = [0x2e7d86, 0x8a6fd8, 0x3f9d63, 0xc9573f, 0x5a8ac9];
      nodeCols.forEach(function (col, ni) {
        var na = ni / nodeCols.length * Math.PI * 2 + 0.4;
        var nx = Math.cos(na) * 1.3, nz = Math.sin(na) * 1.3, ny = 1.95 + Math.sin(ni * 2.1) * 0.42;
        var node = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14),
          pbr(col, TEX.panel, { metal: 0.3, normal: 0.4, emissive: col, emissiveIntensity: 0.4 }));
        node.position.set(nx, ny, nz); node.castShadow = true; regBlock(node, g);
        var linkLen = Math.hypot(nx, ny - 1.95, nz);
        var link = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, linkLen, 7),
          pbr(0xd8cdb2, TEX.brass, { metal: 0.7, normal: 0.3 }));
        link.position.set(nx / 2, (ny + 1.95) / 2, nz / 2);
        link.lookAt(new THREE.Vector3(nx, ny, nz).add(g.position));
        link.rotateX(Math.PI / 2); regBlock(link, g);
      });
      regBlock(box(0.16, 1.35, 0.16, pbr(0x2a3c52, TEX.metal, { metal: 0.6, normal: 0.4 }), 0, 0.95, 0), g);
    }
    makeSign(cx + sp[0], cz + sp[1] + (sp[1] < 0 ? -2.35 : 2.5), sp[1] < 0 ? Math.PI : 0, labels[idx]);
  });
  stonePath(cx - 1.5, cz + 5.6, -1.5, 6);
})();

/* --- Desk Pet builder (guide mascot + project mini) --- */
function buildDeskPet(s) {
  var g = new THREE.Group();
  var body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.85),
    pbr(0xf0ead8, TEX.panel, { normal: 0.4, rough: 0.62 }));
  body.position.y = 0.72; body.castShadow = true; g.add(body);
  var faceC = document.createElement("canvas"); faceC.width = 256; faceC.height = 200;
  var fg = faceC.getContext("2d");
  fg.fillStyle = "#0a1826"; roundRect(fg, 4, 4, 248, 192, 34); fg.fill();
  fg.fillStyle = "#8cdcff";
  fg.shadowColor = "#8cdcff"; fg.shadowBlur = 18;
  roundRect(fg, 58, 62, 34, 62, 17); fg.fill();
  roundRect(fg, 164, 62, 34, 62, 17); fg.fill();
  fg.shadowBlur = 10; roundRect(fg, 104, 148, 48, 13, 6); fg.fill();
  var faceTex = new THREE.CanvasTexture(faceC); faceTex.colorSpace = THREE.SRGBColorSpace;
  var face = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.78),
    new THREE.MeshStandardMaterial({ map: faceTex, emissive: 0xffffff, emissiveMap: faceTex,
      emissiveIntensity: 0.9, roughness: 0.3 }));
  face.position.set(0, 0.74, 0.435); g.add(face);
  petEyes.push(face);
  var antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 7), pbr(0xc9d2da, TEX.metal, { metal: 0.85, normal: 0.3 }));
  antenna.position.y = 1.42; g.add(antenna);
  var tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffb454, emissive: 0xff9a2e, emissiveIntensity: 1.6, roughness: 0.3 }));
  tip.position.y = 1.72; g.add(tip);
  g.userData.tip = tip;
  [-0.68, 0.68].forEach(function (x) {
    var ear = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 18), pbr(0xd88a5c, TEX.brass, { metal: 0.75, normal: 0.35 }));
    ear.rotation.z = Math.PI / 2; ear.position.set(x, 0.78, 0); ear.castShadow = true; g.add(ear);
  });
  [-0.32, 0.32].forEach(function (x) {
    var foot = box(0.34, 0.18, 0.5, pbr(0x2a3c52, TEX.detail, { normal: 0.5, rough: 1.1 }), x, 0.09, 0.05); g.add(foot);
  });
  g.scale.setScalar(s || 1);
  return g;
}
var guidePet = buildDeskPet(1.05);
scene.add(guidePet);

/* --- Maker Lab --- */
(function () {
  var cx = DIST[3].x, cz = DIST[3].z;
  makeHouse(cx - 2.8, cz - 2.2, 0.6, 0xf3e9d2, 0x8a6fd8, 0.95);
  /* workbench with glowing circuit board */
  var bench = box(3.0, 0.18, 1.5, pbr(0xffffff, repSet(TEX.wood, 1.8, 0.9), { normal: 0.8 }), cx + 2.2, 1.35, cz + 1.6);
  var bao = aoDisc(2.0); bao.position.set(cx + 2.2, 0.56, cz + 1.6); scene.add(bao);
  bench.rotation.y = -0.5; scene.add(bench);
  [[-1.3, -0.55], [1.3, -0.55], [-1.3, 0.55], [1.3, 0.55]].forEach(function (p) {
    var leg = box(0.16, 1.3, 0.16, mat(0x6e5136, 0.9),
      cx + 2.2 + p[0] * Math.cos(-0.5) - p[1] * Math.sin(-0.5), 0.68,
      cz + 1.6 + p[0] * Math.sin(-0.5) + p[1] * Math.cos(-0.5));
    scene.add(leg);
  });
  var boardC = document.createElement("canvas"); boardC.width = 256; boardC.height = 160;
  var bg = boardC.getContext("2d");
  bg.fillStyle = "#14532d"; bg.fillRect(0, 0, 256, 160);
  bg.strokeStyle = "#7ee2a0"; bg.lineWidth = 3;
  for (var i = 0; i < 14; i++) {
    bg.beginPath();
    var x = rnd() * 256, y = rnd() * 160;
    bg.moveTo(x, y); bg.lineTo(x + (rnd() - 0.5) * 130, y); bg.lineTo(x + (rnd() - 0.5) * 130, y + (rnd() - 0.5) * 80);
    bg.stroke();
    bg.fillStyle = "#ffd9a3"; bg.beginPath(); bg.arc(x, y, 5, 0, 6.29); bg.fill();
  }
  bg.fillStyle = "#111"; bg.fillRect(96, 52, 64, 56);
  bg.fillStyle = "#8cdcff"; bg.font = "800 20px monospace"; bg.textAlign = "center";
  bg.fillText("ESP32", 128, 86);
  var boardTex = new THREE.CanvasTexture(boardC); boardTex.colorSpace = THREE.SRGBColorSpace;
  var pcb = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 1.05),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5, emissive: 0xffffff,
      emissiveMap: boardTex, emissiveIntensity: 0.28, normalMap: TEX.detail.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3) }));
  pcb.position.set(cx + 2.0, 1.5, cz + 1.5); pcb.rotation.y = -0.35; pcb.castShadow = true;
  scene.add(pcb);
  var lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 7), pbr(0xc9974e, TEX.brass, { metal: 0.85, normal: 0.3 }));
  lampArm.position.set(cx + 3.3, 2.1, cz + 2.2); lampArm.rotation.z = 0.5; scene.add(lampArm);
  var lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.45, 16, 1, true),
    pbr(0xe0aa58, TEX.brass, { metal: 0.8, normal: 0.3, emissive: 0xff9a2e, emissiveIntensity: 0.55 }));
  lampHead.material.side = THREE.DoubleSide;
  lampHead.position.set(cx + 2.95, 2.75, cz + 2.05); lampHead.rotation.z = 0.7; scene.add(lampHead);
  makeSign(cx + 0.4, cz + 4.7, 0.15, "MAKER LAB", "#b79cff");
  stonePath(cx - 0.5, cz + 4.1, -1.35, 5);
})();

/* --- Services: market stalls --- */
(function () {
  var cx = DIST[4].x, cz = DIST[4].z;
  var stalls = [
    { x: -3.9, z: -1.6, rot: 0.55, color: 0xc96f4a, label: "Bug Fix" },
    { x: 0.1, z: -3.1, rot: 0.05, color: 0x2e7d86, label: "Spring Boot" },
    { x: 4.0, z: -1.5, rot: -0.55, color: 0x5a8a4f, label: "FastAPI" }
  ];
  stalls.forEach(function (st) {
    var g = new THREE.Group();
    g.position.set(cx + st.x, 0.52, cz + st.z); g.rotation.y = st.rot;
    var counter = box(2.5, 1.0, 1.25, pbr(0xffffff, repSet(TEX.wood, 1.6, 0.7), { normal: 0.8 }), 0, 0.5, 0); g.add(counter);
    var front = box(2.5, 0.72, 0.07, pbr(st.color, repSet(TEX.door, 2.4, 0.8), { normal: 0.65 }), 0, 0.62, 0.66); g.add(front);
    [[-1.15, -0.5], [1.15, -0.5], [-1.15, 0.5], [1.15, 0.5]].forEach(function (p) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.5, 7), mat(0x6e5136, 0.9));
      post.position.set(p[0], 1.25, p[1]); post.castShadow = true; g.add(post);
    });
    /* striped awning */
    var awnC = document.createElement("canvas"); awnC.width = 256; awnC.height = 64;
    var ag = awnC.getContext("2d");
    for (var i = 0; i < 8; i++) {
      ag.fillStyle = i % 2 ? "#f6f0dd" : "#" + st.color.toString(16).padStart(6, "0");
      ag.fillRect(i * 32, 0, 32, 64);
      var fold = ag.createLinearGradient(i * 32, 0, i * 32 + 32, 0);
      fold.addColorStop(0, "rgba(0,0,0,0.30)"); fold.addColorStop(0.5, "rgba(255,255,255,0.16)");
      fold.addColorStop(1, "rgba(0,0,0,0.30)");
      ag.fillStyle = fold; ag.fillRect(i * 32, 0, 32, 64);
    }
    for (var wy = 0; wy < 64; wy += 3) { /* fabric weave */
      ag.fillStyle = wy % 6 ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.07)";
      ag.fillRect(0, wy, 256, 1.4);
    }
    for (var wx = 0; wx < 256; wx += 3) {
      ag.fillStyle = "rgba(0,0,0,0.05)"; ag.fillRect(wx, 0, 1.2, 64);
    }
    var awnTex = new THREE.CanvasTexture(awnC); awnTex.colorSpace = THREE.SRGBColorSpace;
    var awnMat = new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.85,
      normalMap: TEX.detail.normalMap, normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: TEX.detail.roughnessMap });
    var awning = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.09, 1.95), awnMat);
    awning.position.set(0, 2.62, 0.12); awning.rotation.x = 0.24; awning.castShadow = true; g.add(awning);
    var valance = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.34, 0.05), awnMat);
    valance.position.set(0, 2.34, 1.04); valance.castShadow = true; g.add(valance);
    var stAo = aoDisc(2.0); stAo.position.y = 0.03; g.add(stAo);
    /* goods: glowing jars / crates */
    for (var j = 0; j < 4; j++) {
      var jar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: [0xffb454, 0x8cdcff, 0x7ee2a0, 0xff9a8a][j],
          roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.88,
          emissive: [0xffb454, 0x8cdcff, 0x7ee2a0, 0xff9a8a][j],
          emissiveIntensity: 0.4 }));
      jar.position.set(-0.85 + j * 0.56, 1.22, 0.18); jar.castShadow = true; g.add(jar);
    }
    scene.add(g);
    makeSign(cx + st.x, cz + st.z + 2.15, st.rot, st.label);
  });
  makeHouse(cx - 4.6, cz + 3.6, 0.8, PAL.cream, PAL.terra, 0.8);
  stonePath(cx - 1.2, cz + 5.2, -1.45, 5);
})();

/* --- Contact: lighthouse + volumetric beam --- */
var beamGroup, lampLight, lampCore;
(function () {
  var cx = DIST[5].x, cz = DIST[5].z;
  /* stacked tapered bands: weathered chipped paint, salt + rust weep */
  var base = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.2, 0.55, 22),
    [pbr(0xffffff, repSet(TEX.stone, 5, 0.7), { normal: 0.9 }),
     pbr(0xffffff, TEX.cobble, { normal: 0.8 }), pbr(0xffffff, TEX.stone, {})]);
  base.position.set(cx, 0.62, cz); base.castShadow = true; base.receiveShadow = true; scene.add(base);
  var bandCols = [0xc9573f, 0xf6f0dd, 0xc9573f, 0xf6f0dd, 0xc9573f];
  var bandH = 1.32, rBot = 1.5, rTop = 0.92;
  for (var bi2 = 0; bi2 < 5; bi2++) {
    var r0 = rBot + (rTop - rBot) * (bi2 / 5), r1 = rBot + (rTop - rBot) * ((bi2 + 1) / 5);
    var band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, bandH + 0.02, 36, 1, true),
      pbr(bandCols[bi2], repSet(TEX.paint, 3, 0.55), { normal: 0.55, rough: 0.92 }));
    band.position.set(cx, 0.88 + bandH * (bi2 + 0.5), cz);
    band.castShadow = true; band.receiveShadow = true; scene.add(band);
    var seam = new THREE.Mesh(new THREE.TorusGeometry(r1 + 0.015, 0.035, 8, 36),
      pbr(0x8a7a68, TEX.metal, { metal: 0.55, normal: 0.3 }));
    seam.rotation.x = Math.PI / 2;
    seam.position.set(cx, 0.88 + bandH * (bi2 + 1), cz); scene.add(seam);
  }
  var towerTopY = 0.88 + bandH * 5; /* 7.48 */
  var gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.12, 0.2, 28),
    pbr(0x3a4c60, TEX.metal, { metal: 0.7, normal: 0.45 }));
  gallery.position.set(cx, towerTopY + 0.08, cz); gallery.castShadow = true; scene.add(gallery);
  /* gallery railing */
  var railMat = pbr(0xc9974e, TEX.brass, { metal: 0.85, normal: 0.3 });
  [0.52, 0.28].forEach(function (ry) {
    var rail = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.028, 8, 40), railMat);
    rail.rotation.x = Math.PI / 2; rail.position.set(cx, towerTopY + 0.18 + ry, cz);
    scene.add(rail);
  });
  for (var rp = 0; rp < 14; rp++) {
    var ra = rp / 14 * Math.PI * 2;
    var rpost = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.55, 6), railMat);
    rpost.position.set(cx + Math.cos(ra) * 1.22, towerTopY + 0.45, cz + Math.sin(ra) * 1.22);
    scene.add(rpost);
  }
  /* lamp room: warm glass with dark mullions */
  var lampGlassC = document.createElement("canvas"); lampGlassC.width = 512; lampGlassC.height = 256;
  var lg = lampGlassC.getContext("2d");
  var lgrad = lg.createLinearGradient(0, 0, 0, 256);
  lgrad.addColorStop(0, "#fff3cf"); lgrad.addColorStop(0.5, "#ffd98f"); lgrad.addColorStop(1, "#f5a84e");
  lg.fillStyle = lgrad; lg.fillRect(0, 0, 512, 256);
  for (var lm = 0; lm < 8; lm++) { lg.fillStyle = "#2a2018"; lg.fillRect(lm * 64 - 5, 0, 10, 256); }
  lg.fillRect(0, 0, 512, 14); lg.fillRect(0, 242, 512, 14); lg.fillRect(0, 121, 512, 8);
  var lampGlassTex = new THREE.CanvasTexture(lampGlassC);
  lampGlassTex.colorSpace = THREE.SRGBColorSpace; lampGlassTex.wrapS = THREE.RepeatWrapping;
  lampCore = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 24),
    new THREE.MeshStandardMaterial({ map: lampGlassTex, emissive: 0xffb454,
      emissiveMap: lampGlassTex, emissiveIntensity: 0.55, roughness: 0.16, metalness: 0.2 }));
  lampCore.position.set(cx, towerTopY + 0.66, cz); scene.add(lampCore);
  var capRoof = new THREE.Mesh(new THREE.ConeGeometry(1.08, 0.98, 24),
    pbr(0x9a4636, repSet(TEX.roof, 4, 1.2), { normal: 0.9 }));
  capRoof.position.set(cx, towerTopY + 1.62, cz); capRoof.castShadow = true; scene.add(capRoof);
  var finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12),
    pbr(0xd8a858, TEX.brass, { metal: 0.9, normal: 0.25 }));
  finial.position.set(cx, towerTopY + 2.16, cz); scene.add(finial);
  /* small round window halfway up + plank door */
  var porthole = new THREE.Mesh(new THREE.CircleGeometry(0.21, 20),
    new THREE.MeshStandardMaterial({ map: glassTex, emissive: 0xffa63e, emissiveMap: glassTex,
      emissiveIntensity: 0.22, roughness: 0.2, metalness: 0.2 }));
  windowMats.push(porthole.material);
  porthole.position.set(cx, 4.6, cz + 1.16); scene.add(porthole);
  var portRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.04, 8, 24), railMat);
  portRing.position.set(cx, 4.6, cz + 1.16); scene.add(portRing);
  var door = box(0.62, 1.18, 0.09, pbr(0xffffff, TEX.door, { normal: 0.7 }), cx, 1.5, cz + 1.44);
  scene.add(door);
  var lhAo = aoDisc(2.6); lhAo.position.set(cx, 0.56, cz); scene.add(lhAo);
  makeHouse(cx - 3.6, cz + 2.6, 0.75, PAL.cream, 0x8a3b2e, 0.85);
  makeSign(cx + 0.6, cz + 4.4, 0.2, "LET'S TALK");
  stonePath(cx + 0.4, cz + 3.8, -1.5, 4);

  lampLight = new THREE.PointLight(0xffb454, 0, 46, 1.6);
  lampLight.position.set(cx, 8.14, cz); scene.add(lampLight);

  /* volumetric beam: additive fresnel-faded cones */
  beamGroup = new THREE.Group();
  beamGroup.position.set(cx, 8.14, cz);
  var beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uIntensity: { value: 0 } },
    vertexShader: "varying vec2 vUv; varying vec3 vN; varying vec3 vW;" +
      "void main(){ vUv = uv; vN = normalize(normalMatrix*normal);" +
      " vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz;" +
      " gl_Position = projectionMatrix*viewMatrix*wp; }",
    fragmentShader: "uniform float uIntensity; varying vec2 vUv; varying vec3 vN; varying vec3 vW;" +
      "void main(){ vec3 V = normalize(cameraPosition - vW);" +
      " float rim = abs(dot(normalize(vN), V));" +
      " float fade = pow(vUv.y, 1.7);" +
      " float a = fade * pow(rim, 1.2) * 0.8 * uIntensity;" +
      " gl_FragColor = vec4(vec3(1.0, 0.76, 0.45), a); }"
  });
  beamGroup.userData.mat = beamMat;
  [0, Math.PI].forEach(function (rot) {
    var cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 30, 24, 1, true), beamMat);
    cone.rotation.z = Math.PI / 2;
    var holder = new THREE.Group();
    cone.position.x = 15;
    holder.add(cone); holder.rotation.y = rot; holder.rotation.z = -0.045;
    beamGroup.add(holder);
  });
  var beamSpot = new THREE.SpotLight(0xffc98a, 0, 85, 0.16, 0.65, 1.1);
  beamSpot.position.set(0, 0, 0);
  beamSpot.target.position.set(42, -3.2, 0);
  beamGroup.add(beamSpot); beamGroup.add(beamSpot.target);
  beamGroup.userData.spot = beamSpot;
  scene.add(beamGroup);
})();

/* ================= GPU instancing: trees / grass / rocks ================= */
function buildInstanced(geo, material, spots, yScale, tintVar) {
  var mesh = new THREE.InstancedMesh(geo, material, spots.length);
  var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach(function (p, i) {
    e.set(0, p.r, 0); q.setFromEuler(e);
    v.set(p.x, p.y, p.z); sc.set(p.s, p.s * (yScale || 1), p.s);
    m.compose(v, q, sc); mesh.setMatrixAt(i, m);
  });
  if (tintVar) { /* per-instance colour variation so repeats don't read as clones */
    var base = new THREE.Color(material.color), cc = new THREE.Color();
    spots.forEach(function (p, i) {
      var v = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * tintVar;
      cc.copy(base).multiplyScalar(Math.abs(v) < 0.55 ? 1 : v);
      mesh.setColorAt(i, cc);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
var trunkSpots = treeSpots.map(function (p) { return { x: p.x, y: p.y + 0.34 * p.s, z: p.z, s: p.s, r: p.r }; });
buildInstanced(new THREE.CylinderGeometry(0.09, 0.14, 0.75, 7),
  pbr(0xffffff, TEX.bark, { normal: 0.9 }), trunkSpots, 1, 0.22);
var pineSpots = treeSpots.map(function (p) { return { x: p.x, y: p.y + 1.35 * p.s, z: p.z, s: p.s, r: p.r }; });
buildInstanced(new THREE.ConeGeometry(0.72, 2.1, 9),
  pbr(0x4c8a55, repSet(TEX.foliage, 2.5, 1.6), { flat: true, normal: 0.85 }), pineSpots, 1, 0.3);
var pineTopSpots = treeSpots.map(function (p) { return { x: p.x, y: p.y + 2.15 * p.s, z: p.z, s: p.s * 0.62, r: p.r }; });
buildInstanced(new THREE.ConeGeometry(0.72, 1.7, 9),
  pbr(0x5da066, repSet(TEX.foliage, 2, 1.3), { flat: true, normal: 0.85 }), pineTopSpots, 1, 0.3);
var grassMesh = buildInstanced(new THREE.ConeGeometry(0.16, 0.55, 6),
  pbr(0x84c268, repSet(TEX.foliage, 1.4, 1), { flat: true, normal: 0.7 }),
  grassSpots.map(function (p) { return { x: p.x, y: p.y + 0.2, z: p.z, s: p.s, r: p.r }; }), 1, 0.38);
grassMesh.castShadow = false;
buildInstanced(new THREE.DodecahedronGeometry(0.62, 0),
  pbr(0x9a8b76, repSet(TEX.rock, 1.6, 1.2), { flat: true, normal: 0.85 }), rockSpots, 0.75, 0.26);

/* ================= soft clouds + fog banks ================= */
var cloudGroup = new THREE.Group(); scene.add(cloudGroup);
(function () {
  var tex = softSprite("rgba(255,252,246,0.85)", "rgba(255,252,246,0)");
  for (var i = 0; i < 26; i++) {
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true,
      opacity: 0.34 + rnd() * 0.3, depthWrite: false, fog: false }));
    var cl = 9 + rnd() * 15;
    sp.scale.set(cl, cl * 0.36, 1);
    sp.position.set((rnd() - 0.5) * 150, 15 + rnd() * 17, -rnd() * 115 + 22);
    sp.userData.speed = 0.22 + rnd() * 0.4;
    cloudGroup.add(sp);
  }
  /* low fog banks hugging the water */
  for (var j = 0; j < 16; j++) {
    var fogSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true,
      opacity: 0.16 + rnd() * 0.12, depthWrite: false }));
    var s2 = 16 + rnd() * 20;
    fogSp.scale.set(s2, s2 * 0.22, 1);
    fogSp.position.set((rnd() - 0.5) * 110, -0.7 + rnd() * 1.1, -rnd() * 95 + 14);
    fogSp.userData.speed = 0.1 + rnd() * 0.18;
    cloudGroup.add(fogSp);
  }
})();

/* ================= GPU particles: sparkles + sea spray ================= */
function makeParticles(count, area, color, size, opacity) {
  var pos = new Float32Array(count * 3), seedArr = new Float32Array(count);
  for (var i = 0; i < count; i++) {
    pos[i * 3] = area.x + (rnd() - 0.5) * area.w;
    pos[i * 3 + 1] = area.y + rnd() * area.h;
    pos[i * 3 + 2] = area.z + (rnd() - 0.5) * area.d;
    seedArr[i] = rnd() * 100;
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  var points = new THREE.Points(geo, new THREE.PointsMaterial({
    color: color, size: size, transparent: true, opacity: opacity, depthWrite: false,
    map: softSprite("rgba(255,255,255,1)", "rgba(255,255,255,0)"),
    blending: THREE.AdditiveBlending }));
  points.userData = { base: pos.slice(), seeds: seedArr, area: area };
  scene.add(points);
  return points;
}
var sparkles = makeParticles(520, { x: 0, y: 0.4, z: -35, w: 64, h: 9, d: 92 }, 0xffd9a3, 0.22, 0.42);
var spray = makeParticles(340, { x: 6, y: -2.1, z: -38, w: 70, h: 1.7, d: 95 }, 0xdff4ff, 0.4, 0.5);
/* ================= content / panel ================= */
var FIVERR = window.PORTFOLIO_FIVERR;
var CONTENT = window.PORTFOLIO_CONTENT;
var panelSwap = document.getElementById("panel-swap");
var currentDistrict = -1;
function setPanel(i) {
  if (i === currentDistrict) return;
  currentDistrict = i;
  var c = CONTENT[i];
  panelSwap.classList.add("out");
  setTimeout(function () {
    document.getElementById("p-kicker").textContent = c.kicker;
    document.getElementById("p-title").textContent = c.title;
    document.getElementById("p-body").textContent = c.body;
    document.getElementById("p-extra").innerHTML = c.extra;
    document.getElementById("p-pet").textContent = c.pet;
    panelSwap.classList.remove("out");
    var rb = document.getElementById("rebuild-btn");
    if (rb) rb.addEventListener("click", startRebuild);
    var tb = document.getElementById("top-btn");
    if (tb) tb.addEventListener("click", function () { goTo(0); });
    var rsb = document.getElementById("resume-btn");
    if (rsb) rsb.addEventListener("click", openResume);
  }, reduced ? 0 : 200);
  document.querySelectorAll(".dots button").forEach(function (b, j) {
    b.classList.toggle("on", j === i);
  });
  document.getElementById("prev-btn").disabled = i === 0;
  document.getElementById("next-btn").disabled = i === DIST.length - 1;
  document.getElementById("scroll-hint").style.opacity = i === 0 ? "1" : "0";
  if (i === 2) startRebuild();
}

/* dots HUD */
var dotsEl = document.getElementById("dots");
DIST.forEach(function (d, i) {
  var b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", "Go to " + d.name);
  b.innerHTML = "<em>" + d.name + "</em><i></i>";
  b.addEventListener("click", function () { goTo(i); });
  dotsEl.appendChild(b);
});
function maxScroll() { return document.documentElement.scrollHeight - window.innerHeight; }
function goTo(i) {
  window.scrollTo({ top: (i / (DIST.length - 1)) * maxScroll(), behavior: reduced ? "auto" : "smooth" });
}
document.getElementById("prev-btn").addEventListener("click", function () { goTo(Math.max(0, currentDistrict - 1)); });
document.getElementById("next-btn").addEventListener("click", function () { goTo(Math.min(DIST.length - 1, currentDistrict + 1)); });
window.addEventListener("keydown", function (e) {
  if (e.key === "ArrowDown" || e.key === "PageDown") goTo(Math.min(DIST.length - 1, currentDistrict + 1));
  if (e.key === "ArrowUp" || e.key === "PageUp") goTo(Math.max(0, currentDistrict - 1));
});

/* list view sheet */
var sheet = document.getElementById("sheet");
document.getElementById("list-btn").addEventListener("click", function () { sheet.classList.add("open"); });
document.getElementById("sheet-close").addEventListener("click", function () { sheet.classList.remove("open"); });
sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.classList.remove("open"); });

/* resume view, generated in-page */
var resumeSheet = document.getElementById("resume-sheet");
function openResume() { resumeSheet.classList.add("open"); }
document.getElementById("resume-close").addEventListener("click", function () { resumeSheet.classList.remove("open"); });
resumeSheet.addEventListener("click", function (e) { if (e.target === resumeSheet) resumeSheet.classList.remove("open"); });
var listResumeBtn = document.getElementById("list-resume-btn");
if (listResumeBtn) listResumeBtn.addEventListener("click", function () {
  sheet.classList.remove("open"); openResume();
});
document.getElementById("resume-download").addEventListener("click", function () {
  var lines = [
    "NANDA KISHORE", "Backend Developer", "Hyderabad, India",
    "Email: nandakishore1234593@gmail.com",
    "LinkedIn: https://www.linkedin.com/in/nanda-kishore-383a16240/",
    "GitHub: https://github.com/nandu8055", "",
    "SUMMARY",
    "Backend developer building secure, production-ready REST APIs with Java / Spring Boot",
    "and Python / FastAPI - clean database design, JWT security and Docker-ready builds.", "",
    "SKILLS",
    "- Java, Spring Boot, Spring Security / JWT, REST APIs",
    "- Python, FastAPI",
    "- PostgreSQL, MySQL, Redis, JPA / Hibernate",
    "- Docker, Git, Swagger / OpenAPI", "",
    "PROJECTS",
    "- Scalable E-Commerce Backend with JWT Authentication - Java, Spring Boot,",
    "  PostgreSQL, JWT, Docker, AWS. Product/user/order APIs with RBAC.",
    "- Real-Time Chat Application (in progress) - Spring Boot, WebSockets,",
    "  PostgreSQL, Redis, JWT, Docker.",
    "- Social Media REST API - Spring, MySQL, JWT, Docker.", "",
    "EDUCATION",
    "B.Tech, Electronics & Communication Engineering - CVR College of Engineering, 2023."
  ];
  var blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Nanda-Kishore-Resume.txt";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { resumeSheet.classList.remove("open"); sheet.classList.remove("open"); }
});

/* quality toggle */
var highQuality = !isMobile;
function applyQuality(first) {
  document.getElementById("quality-label").textContent = highQuality ? "High" : "Low";
  renderer.setPixelRatio(highQuality ? Math.min(window.devicePixelRatio || 1, 1.9) : 1);
  sun.castShadow = true;
  var shadowSize = highQuality ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== shadowSize) {
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  sparkles.visible = highQuality;
  spray.visible = highQuality;
  grassMesh.visible = highQuality;
}
document.getElementById("quality-btn").addEventListener("click", function () {
  highQuality = !highQuality; applyQuality();
});

/* ================= camera path ================= */
var CAM = [
  { pos: [11.5, 7.5, 16],    look: [0, 2.0, 0] },
  { pos: [27, 7, 0.5],       look: [15, 2.2, -13] },
  { pos: [13.5, 10.5, -15],  look: [2, 1.4, -29] },
  { pos: [-25, 7, -30.5],    look: [-13, 1.8, -43] },
  { pos: [10.5, 7.5, -44.5], look: [-1, 1.8, -58] },
  { pos: [25.5, 6.5, -56],   look: [12, 4.2, -71] }
];
var camPos = new THREE.Vector3().fromArray(CAM[0].pos);
var camLook = new THREE.Vector3().fromArray(CAM[0].look);
var smoothT = 0;
function scrollProgress() {
  var m = maxScroll();
  return m > 0 ? Math.min(1, Math.max(0, window.scrollY / m)) : 0;
}
function smoother(x) { return x * x * x * (x * (x * 6 - 15) + 10); }

/* guide pet hop targets per district */
var PET_SPOTS = [
  [3.4, 0.55, 3.6], [11.6, 0.55, -8.6], [2, 0.55, -22.6],
  [-9.4, 0.55, -38.8], [3.2, 0.55, -53.6], [15.8, 0.55, -66.8]
];

/* ================= procedural destruction / rebuild ================= */
var rebuildStart = -10;
function startRebuild() { rebuildStart = clockTime; }
function updateRebuild(t) {
  var elapsed = t - rebuildStart;
  rebuildBlocks.forEach(function (b) {
    var local = elapsed - b.userData.delay;
    var k;
    if (local < 0) k = 0;
    else if (local < 0.55) k = smoother(local / 0.55);            /* burst apart */
    else if (local < 0.95) k = 1;                                  /* hang in air */
    else if (local < 1.9) k = 1 - smoother((local - 0.95) / 0.95); /* reassemble */
    else k = 0;
    b.position.copy(b.userData.home).addScaledVector(b.userData.burst, k);
    b.position.y += Math.sin(k * Math.PI) * 0.7;
    b.rotation.set(
      b.userData.homeRot.x + b.userData.spin.x * k,
      b.userData.homeRot.y + b.userData.spin.y * k,
      b.userData.homeRot.z + b.userData.spin.z * k);
  });
}

/* ================= day -> dusk grading ================= */
var fogDay = new THREE.Color(0x9fc3dd), fogDusk = new THREE.Color(0x3d3a5e);
var sunDay = new THREE.Color(0xffe3b3), sunDusk = new THREE.Color(0xff9a5c);
var hemiDay = new THREE.Color(0xcfe6ff), hemiDusk = new THREE.Color(0x66789f);
var hemiGroundDay = new THREE.Color(0x4a6b52), hemiGroundDusk = new THREE.Color(0x2e3448);
var fillDay = new THREE.Color(0x8fb8dd), fillDusk = new THREE.Color(0x5a6fa8);
function gradeWorld(t) {
  var dusk = smoother(Math.min(1, Math.max(0, (t - 0.55) / 0.45)));
  skyUniforms.uDusk.value = dusk;
  oceanUniforms.uDusk.value = dusk;
  scene.fog.color.copy(fogDay).lerp(fogDusk, dusk);
  scene.fog.density = 0.0075 + dusk * 0.0022;
  sun.color.copy(sunDay).lerp(sunDusk, dusk);
  sun.intensity = 2.9 - dusk * 1.55;
  hemi.color.copy(hemiDay).lerp(hemiDusk, dusk);
  hemi.groundColor.copy(hemiGroundDay).lerp(hemiGroundDusk, dusk);
  hemi.intensity = 0.52 - dusk * 0.14;
  fill.color.copy(fillDay).lerp(fillDusk, dusk);
  fill.intensity = 0.38 - dusk * 0.1;
  rim.intensity = 0.22 + dusk * 0.3;
  if ("environmentIntensity" in scene) scene.environmentIntensity = 0.55 - dusk * 0.2;
  renderer.toneMappingExposure = 1.08 - dusk * 0.06;
  starMat.opacity = dusk * 0.95;
  windowMats.forEach(function (m) { m.emissiveIntensity = Math.min(1.35, 0.22 + dusk * 1.15); });
  beamGroup.userData.mat.uniforms.uIntensity.value = dusk * 0.9;
  if (beamGroup.userData.spot) beamGroup.userData.spot.intensity = dusk * 900;
  lampLight.intensity = dusk * 220;
  lampCore.material.emissiveIntensity = 0.55 + dusk * 2.1;
  return dusk;
}

/* ================= main loop ================= */
var clock = new THREE.Clock();
var clockTime = 0;
var tmpPos = new THREE.Vector3(), tmpLook = new THREE.Vector3();
function animate() {
  requestAnimationFrame(animate);
  try {
    var dt = Math.min(clock.getDelta(), 0.05);
    clockTime += dt;
    var t = clockTime;

    /* scroll -> camera */
    var target = scrollProgress();
    smoothT += (target - smoothT) * (reduced ? 1 : Math.min(1, dt * 3.2));
    if (Math.abs(target - smoothT) < 0.0004) smoothT = target;
    var seg = smoothT * (DIST.length - 1);
    var idx = Math.min(DIST.length - 2, Math.floor(seg));
    var frac = smoother(seg - idx);
    var distScale = camera.aspect < 0.8 ? 1.9 : camera.aspect < 1.2 ? 1.25 : 1;
    tmpPos.fromArray(CAM[idx].pos).lerp(new THREE.Vector3().fromArray(CAM[idx + 1].pos), frac);
    tmpLook.fromArray(CAM[idx].look).lerp(new THREE.Vector3().fromArray(CAM[idx + 1].look), frac);
    tmpPos.sub(tmpLook).multiplyScalar(distScale).add(tmpLook);
    if (camera.aspect < 0.8) tmpLook.y -= 2.6;
    if (!reduced) {
      tmpPos.y += Math.sin(t * 0.5) * 0.22;
      tmpPos.x += Math.sin(t * 0.34) * 0.3;
    }
    camPos.lerp(tmpPos, Math.min(1, dt * 4.5));
    camLook.lerp(tmpLook, Math.min(1, dt * 4.5));
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    var district = Math.round(seg);
    setPanel(district);
    gradeWorld(smoothT);

    /* one sun arcs day -> dusk; tight shadow frustum follows the action */
    var duskNow = smoother(Math.min(1, Math.max(0, (smoothT - 0.55) / 0.45)));
    sun.position.copy(camLook).add(new THREE.Vector3(
      24 - duskNow * 7, 31 - duskNow * 15, 13 + duskNow * 6));
    sun.target.position.copy(camLook);
    oceanUniforms.uTime.value = t;
    oceanUniforms.uSunDir.value.set(0.55, 0.62 - smoothT * 0.4, 0.35).normalize();

    /* guide pet hops to the current district, faces camera */
    var spot = PET_SPOTS[district];
    var hop = reduced ? 0 : Math.abs(Math.sin(t * 2.6)) * 0.16;
    guidePet.position.x += (spot[0] - guidePet.position.x) * Math.min(1, dt * 2.2);
    guidePet.position.z += (spot[2] - guidePet.position.z) * Math.min(1, dt * 2.2);
    guidePet.position.y = spot[1] + hop;
    var toCam = Math.atan2(camera.position.x - guidePet.position.x,
                           camera.position.z - guidePet.position.z);
    var dy = toCam - guidePet.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    guidePet.rotation.y += dy * Math.min(1, dt * 3.5);
    guidePet.rotation.z = reduced ? 0 : Math.sin(t * 2.6) * 0.045;
    if (guidePet.userData.tip) {
      guidePet.userData.tip.material.emissiveIntensity = 1.3 + Math.sin(t * 3.2) * 0.7;
    }

    /* living details */
    floaters.forEach(function (f) {
      if (!reduced) f.position.y = f.userData.baseY + Math.sin(t * 0.55 + f.userData.bobPhase) * 0.13;
    });
    cloudGroup.children.forEach(function (sp) {
      sp.position.x += sp.userData.speed * dt * (reduced ? 0.25 : 1);
      if (sp.position.x > 85) sp.position.x = -85;
    });
    serverMats.forEach(function (m, i) {
      m.emissiveIntensity = 0.3 + (Math.sin(t * 2.4 + i * 1.7) > 0.55 ? 0.35 : 0);
    });
    beamGroup.rotation.y = t * (reduced ? 0.12 : 0.42);
    updateRebuild(t);

    /* particles drift */
    [sparkles, spray].forEach(function (pts, pi) {
      if (!pts.visible) return;
      var pos = pts.geometry.attributes.position;
      var base = pts.userData.base, seeds = pts.userData.seeds, area = pts.userData.area;
      for (var i = 0; i < seeds.length; i++) {
        var rise = ((t * (pi === 0 ? 0.32 : 0.85) + seeds[i]) % area.h);
        pos.array[i * 3] = base[i * 3] + Math.sin(t * 0.7 + seeds[i]) * 0.7;
        pos.array[i * 3 + 1] = area.y + rise;
        pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.55 + seeds[i] * 1.3) * 0.7;
      }
      pos.needsUpdate = true;
    });

    renderer.render(scene, camera);
  } catch (err) {
    var el = document.getElementById("err");
    el.style.display = "block";
    el.textContent = "3D hiccup: " + err.message + "\nTap “List view” for the simple version.";
    throw err;
  }
}

window.addEventListener("resize", function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

guidePet.position.set(PET_SPOTS[0][0], PET_SPOTS[0][1], PET_SPOTS[0][2]);
applyQuality(true);
setPanel(0);
animate();
}

/* panel collapse (mobile bottom sheet) */
var panelEl=document.querySelector(".panel"), handleBtn=document.getElementById("panel-handle");
if(handleBtn&&panelEl){handleBtn.addEventListener("click",function(){var c=panelEl.classList.toggle("collapsed");handleBtn.setAttribute("aria-expanded",String(!c));handleBtn.textContent=c?"▲ Show info":"▼ Hide";});}
setTimeout(initWorld, 40);
