// 3D shapes drawn as text characters. three.js renders each model very small,
// and every pixel becomes one character. One WebGL context draws them all.
{
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const RAMP = " .:-=+xo#%8@";
const INK = [["#4d5a3c", "#8c9a78", "#e9f2d8"], ["#5c7a22", "#9cc548", "#d8fb84"], ["#ffffff"]];
const CW = 7, CH = 11;

const mat = color => new THREE.MeshStandardMaterial({ color, roughness: .5 });
const PALE = 0xe8e8e8, LIME = 0x59c800, DIM = 0x777777;
const mesh = (g, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, mat(color)); m.position.set(x, y, z); return m; };
const group = (...parts) => { const g = new THREE.Group(); if (parts.length) g.add(...parts); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r, h) => new THREE.CylinderGeometry(r, r, h, 28);
const ring = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 16, 48, arc);
const ball = r => new THREE.SphereGeometry(r, 24, 18);
const turn = (m, x, y, z) => { m.rotation.set(x, y, z); return m; };
const CANDLES = [[-3.3, -1.3, 1.5], [-2.2, -.5, 1.9], [-1.1, -1, 1.2], [0, .1, 2.3], [1.1, -.2, 1.3], [2.2, .8, 2], [3.3, 1.7, 1.9]];

const models = {
  candles() {
    return group(...CANDLES.map(([x, y, h], i) => {
      const color = i === 2 || i === 4 ? PALE : LIME;
      const c = group(mesh(box(.66, h, .66), color), mesh(rod(.09, h + 1.5), color));
      c.position.set(x, y, 0);
      return c;
    }));
  },
  laptop() {
    const lid = group(mesh(box(5, 3.2, .14), PALE, 0, 1.6), mesh(box(4.7, 2.9, .05), 0x111111, 0, 1.6, .09));
    [[-1.7, 1, .7], [-1.1, 1.4, 1], [-.5, 1.1, .7], [.1, 1.6, 1], [.7, 1.4, .6], [1.3, 2, .9], [1.8, 2.3, .7]].forEach(([x, y, h], i) => {
      lid.add(mesh(box(.3, h, .08), i % 2 ? LIME : PALE, x, y, .15), mesh(box(.07, h + .5, .06), i % 2 ? LIME : PALE, x, y, .14));
    });
    lid.position.set(0, -1.1, -1.4); lid.rotation.x = -.22;
    const g = group(mesh(box(5, .22, 3.1), PALE, 0, -1.25, .1), lid, mesh(box(1.4, .05, .7), DIM, 0, -1.12, 1.1));
    for (let r = 0; r < 4; r++) g.add(mesh(box(4.3, .05, .22), DIM, 0, -1.12, -1 + r * .4));
    return g;
  },
  account: () => group(mesh(box(4, 2.6, .35), PALE), mesh(box(4.02, .5, .4), LIME, 0, .65), mesh(box(1.2, .3, .4), 0x222222, -1, -.6)),
  chat: () => group(mesh(box(4, 2.5, .5), LIME, 0, .5), turn(mesh(new THREE.ConeGeometry(.7, 1.3, 4), LIME, -1, -1.2), Math.PI, 0, 0), ...[-1.1, 0, 1.1].map(x => mesh(box(.5, .5, .2), 0x222222, x, .5, .3))),
  link: () => group(turn(mesh(ring(1.1, .3), LIME, -.85), .4, .3, 0), turn(mesh(ring(1.1, .3), PALE, .85), 1.7, .25, 0)),
  key: () => turn(group(mesh(ring(.85, .28), LIME, -1.4), turn(mesh(rod(.22, 3), LIME, .85), 0, 0, Math.PI / 2), mesh(box(.35, .8, .35), LIME, 1.5, -.5), mesh(box(.35, .6, .35), LIME, 2.1, -.4)), 0, 0, .35),
  download: () => group(mesh(box(3.6, .4, 2), PALE, 0, -1.6), mesh(box(.4, 1, 2), PALE, -1.6, -1.1), mesh(box(.4, 1, 2), PALE, 1.6, -1.1), mesh(box(.7, 1.5, .7), LIME, 0, 1.2), turn(mesh(new THREE.ConeGeometry(1.1, 1.1, 4), LIME, 0, 0), Math.PI, Math.PI / 4, 0)),
  install: () => group(mesh(box(3.8, 2.3, .3), DIM, 0, -.5, -.6), mesh(box(1.5, .5, .3), DIM, -1.1, .8, -.6), turn(mesh(box(1.7, 1.7, .4), LIME, .4, .9), 0, 0, -.15), mesh(box(3.8, 1.4, .3), PALE, 0, -1.1, .8)),
  connect: () => group(mesh(ring(.95, .24, Math.PI), PALE, 0, .7), mesh(rod(.24, .8), PALE, -.95, .35), mesh(rod(.24, .8), PALE, .95, .35), mesh(box(3, 2.2, 1.2), LIME, 0, -.95), turn(mesh(rod(.3, .15), 0x111111, 0, -.75, .62), Math.PI / 2, 0, 0), mesh(box(.25, .7, .15), 0x111111, 0, -1.15, .62)),
  session: () => turn(mesh(new THREE.CylinderGeometry(2, 2, .8, 3), LIME), Math.PI / 2, -Math.PI / 6, 0)
};

// Characters are drawn once into a sheet, then copied, which is much faster than fillText.
function sheet(scale) {
  const c = document.createElement("canvas"), tones = INK.flat();
  c.width = Math.ceil(CW * scale) * RAMP.length; c.height = Math.ceil(CH * scale) * tones.length;
  const g = c.getContext("2d");
  g.font = `500 ${10.5 * scale}px "JetBrains Mono", Menlo, monospace`;
  g.textBaseline = "middle"; g.textAlign = "center";
  tones.forEach((tone, row) => [...RAMP].forEach((ch, i) => {
    g.fillStyle = tone;
    g.fillText(ch, (i + .5) * Math.ceil(CW * scale), (row + .5) * Math.ceil(CH * scale));
  }));
  return c;
}

function start() {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(1);
  const scale = Math.min(devicePixelRatio || 1, 2), glyphs = sheet(scale);
  const w = Math.ceil(CW * scale), h = Math.ceil(CH * scale);
  const small = document.createElement("canvas"), read = small.getContext("2d", { willReadFrequently: true });

  const canvases = [...document.querySelectorAll("canvas[data-ascii]:not([data-drawn])")];
  canvases.forEach(c => { c.dataset.drawn = ""; }); // The guide can arrive after the first pictures.
  const views = canvases.map(canvas => {
    const scene = new THREE.Scene(), model = models[canvas.dataset.ascii]();
    const sun = new THREE.DirectionalLight(0xffffff, 1.05);
    sun.position.set(-4, 5, 7);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, .38), sun, model);
    const big = canvas.dataset.ascii === "candles", live = "live" in canvas.dataset;
    const view = { canvas, scene, model, live, big, seen: !live, x: -1, y: -1, camera: new THREE.PerspectiveCamera(30, 1, .1, 60), g: canvas.getContext("2d") };
    if (live) {
      new IntersectionObserver(([e]) => { view.seen = e.isIntersecting; }).observe(canvas);
      canvas.addEventListener("pointermove", e => { const r = canvas.getBoundingClientRect(); view.x = (e.clientX - r.left) / CW; view.y = (e.clientY - r.top) / CH; });
      canvas.addEventListener("pointerleave", () => { view.x = view.y = -1; });
    }
    return view;
  });

  function draw(v, t) {
    const cw = v.canvas.clientWidth, ch = v.canvas.clientHeight;
    if (!cw) return false;
    const cols = Math.floor(cw / CW), rows = Math.floor(ch / CH);
    if (v.cols !== cols || v.rows !== rows) {
      v.cols = cols; v.rows = rows;
      v.canvas.width = cols * w; v.canvas.height = rows * h;
      v.camera.aspect = cw / ch;
      const reach = v.big ? 16 : 13, fit = Math.max(1, (v.live ? (v.big ? .8 : 1.15) : 1.1) / v.camera.aspect);
      v.camera.position.set(0, 2, reach * fit * (v.live ? 1 : .68));
      v.camera.lookAt(0, v.canvas.dataset.ascii === "laptop" ? .3 : 0, 0);
      v.camera.updateProjectionMatrix();
    }
    v.model.rotation.y = v.live ? -.45 + Math.sin(t * .55) * .5 : -.4;
    if (v.live) v.model.position.y = Math.sin(t * 1.1) * .1;
    // Each candle grows and shrinks a little, like a live price.
    if (v.big) v.model.children.forEach((c, i) => { c.scale.y = 1 + Math.sin(t * 1.4 + i * 1.7) * .16; });
    gl.setSize(cols, rows, false);
    gl.render(v.scene, v.camera);
    small.width = cols; small.height = rows;
    read.drawImage(gl.domElement, 0, 0);
    const px = read.getImageData(0, 0, cols, rows).data, g = v.g;
    g.clearRect(0, 0, v.canvas.width, v.canvas.height);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      if (px[i + 3] < 90) continue;
      const green = px[i + 1] > px[i] * 1.35 && px[i + 1] > 40;
      const level = Math.min(1, Math.max(px[i], px[i + 1]) / (green ? 205 : 235));
      const near = v.x >= 0 && (x - v.x) ** 2 + ((y - v.y) * 1.57) ** 2 < 34;
      const n = Math.max(1, Math.round((near ? 1 - level * .5 : level) * (RAMP.length - 1)));
      const tone = near ? 6 : (green ? 3 : 0) + (level > .66 ? 2 : level > .33 ? 1 : 0);
      g.drawImage(glyphs, n * w, tone * h, w, h, x * w, y * h, w, h);
    }
    return true;
  }

  const all = () => views.forEach(v => { if (!v.live || still) draw(v, 0); });
  canvases.forEach(c => new ResizeObserver(() => { const v = views.find(v => v.canvas === c); if (!v.live || still) draw(v, 0); }).observe(c));
  all();
  views.filter(v => v.live).forEach(v => draw(v, 0));
  if (still) return;
  let last = 0;
  requestAnimationFrame(function loop(time) {
    requestAnimationFrame(loop);
    if (time - last < 42) return;
    last = time;
    for (const v of views) if (v.live && v.seen) draw(v, time / 1000);
  });
}

window.startVisuals = () => {
  const font = document.fonts ? Promise.race([document.fonts.load('500 20px "JetBrains Mono"'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve();
  return font.catch(() => {}).then(() => { try { start(); } catch (error) { console.warn("3D pictures unavailable", error); } });
};
// The setup page has no pictures until its guide is unlocked.
if (document.querySelector("canvas[data-ascii]")) startVisuals();
}
