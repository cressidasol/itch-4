import * as THREE from './vendor/three.module.min.js';

const canvas = document.getElementById('cake-canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(0, 3.4, 10.5);
camera.lookAt(0, 1.1, 0);

scene.add(new THREE.HemisphereLight(0xfff6ee, 0xf2cfd3, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(4, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
sun.shadow.radius = 8;
sun.shadow.bias = -0.0005;
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffd6de, 1.1);
rim.position.set(-6, 3, -4);
scene.add(rim);

const mat = (color, roughness = 0.6, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
const V2 = THREE.Vector2;

// Rounded cylinder via lathe: soft bevelled edges read as frosting instead of plastic.
function tier(R, H, b, seg = 96) {
  const p = [new V2(0, 0)];
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI / 2; p.push(new V2(R - b + Math.cos(a) * b, b + Math.sin(a) * b)); }
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; p.push(new V2(R - b + Math.cos(a) * b, H - b + Math.sin(a) * b)); }
  p.push(new V2(0, H));
  return new THREE.LatheGeometry(p, seg);
}
const mesh = (geo, m, shadow = true) => {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
};

const cake = new THREE.Group();
scene.add(cake);

// Plate
const plate = mesh(new THREE.LatheGeometry([
  new V2(0, 0), new V2(1.9, 0), new V2(2.25, 0.08), new V2(2.4, 0.2), new V2(2.34, 0.23), new V2(2.1, 0.13), new V2(0, 0.13),
], 96), mat(0xffffff, 0.25));
cake.add(plate);

// Tiers
const B = { R: 1.6, H: 1.15, y: 0.13 };
const T = { R: 1.08, H: 0.95, y: B.y + B.H };
const bottom = mesh(tier(B.R, B.H, 0.12), mat(0xf7d3d8, 0.7));
bottom.position.y = B.y;
const top = mesh(tier(T.R, T.H, 0.1), mat(0xfff3e4, 0.7));
top.position.y = T.y;
cake.add(bottom, top);

// Strawberry drip on the top tier
const dripMat = mat(0xec9aae, 0.32);
const cap = mesh(tier(T.R + 0.035, 0.09, 0.04), dripMat);
cap.position.y = T.y + T.H - 0.05;
cake.add(cap);
const N = 26;
for (let i = 0; i < N; i++) {
  const a = (i / N) * Math.PI * 2 + Math.sin(i * 7.3) * 0.05;
  const len = 0.12 + Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.42;
  const r = 0.065 + (i % 3) * 0.012;
  const d = mesh(new THREE.CapsuleGeometry(r, len, 6, 12), dripMat);
  d.position.set(Math.cos(a) * (T.R + 0.01), T.y + T.H - 0.04 - len / 2, Math.sin(a) * (T.R + 0.01));
  cake.add(d);
}

// Pearl borders (instanced)
function pearls(R, y, size, color) {
  const n = Math.floor((Math.PI * 2 * R) / (size * 2.05));
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 16, 12), mat(color, 0.22, { metalness: 0.08 }), n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; m4.setPosition(Math.cos(a) * R, y, Math.sin(a) * R); im.setMatrixAt(i, m4); }
  im.castShadow = true;
  cake.add(im);
}
pearls(B.R + 0.02, B.y + 0.07, 0.085, 0xfffdf8);
pearls(T.R + 0.02, T.y + 0.06, 0.07, 0xfffdf8);

// Piped cream kisses
const kissGeo = new THREE.LatheGeometry(
  [[0, 0], [0.17, 0.01], [0.21, 0.07], [0.19, 0.14], [0.13, 0.22], [0.07, 0.3], [0.025, 0.38], [0, 0.4]].map(([x, y]) => new V2(x, y)), 20);
const cream = mat(0xfffbf5, 0.55);
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  const k = mesh(kissGeo, cream);
  k.position.set(Math.cos(a) * (T.R - 0.22), T.y + T.H + 0.02, Math.sin(a) * (T.R - 0.22));
  k.rotation.y = a * 3;
  cake.add(k);
}
// Kisses on the lower ledge
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2 + 0.2;
  const k = mesh(kissGeo, i % 2 ? cream : mat(0xf3b5c2, 0.55));
  k.scale.setScalar(0.75);
  k.position.set(Math.cos(a) * (B.R - 0.2), B.y + B.H - 0.01, Math.sin(a) * (B.R - 0.2));
  cake.add(k);
}

// Strawberries on top
function strawberry() {
  const g = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(0.2, 24, 18);
  bodyGeo.translate(0, 0.2, 0);
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { // taper the bottom into a berry point
    const y = pos.getY(i), t = 1 - y / 0.4;
    const s = 1 - Math.max(0, t - 0.35) * 0.9;
    pos.setX(i, pos.getX(i) * s); pos.setZ(i, pos.getZ(i) * s);
    pos.setY(i, y * 1.25);
  }
  bodyGeo.computeVertexNormals();
  const body = mesh(bodyGeo, mat(0xe2566a, 0.35));
  body.position.y = -0.06;
  g.add(body);
  const leaf = mat(0x7fb27a, 0.6);
  for (let i = 0; i < 5; i++) {
    const l = mesh(new THREE.ConeGeometry(0.05, 0.2, 6), leaf);
    const a = (i / 5) * Math.PI * 2;
    l.position.set(Math.cos(a) * 0.08, 0.45, Math.sin(a) * 0.08);
    l.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3);
    g.add(l);
  }
  return g;
}
[[0.32, 0.1, 0.4], [-0.28, 0.22, -0.9], [0.02, -0.35, 2.1]].forEach(([x, z, r]) => {
  const s = strawberry();
  s.position.set(x, T.y + T.H + 0.02, z);
  s.rotation.set(0.25, r, 0.2);
  cake.add(s);
});

// Candle with striped texture + flame
const cv = document.createElement('canvas');
cv.width = 64; cv.height = 256;
const cx = cv.getContext('2d');
cx.fillStyle = '#fffaf3'; cx.fillRect(0, 0, 64, 256);
cx.fillStyle = '#f2a1b3';
for (let y = -64; y < 320; y += 40) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(64, y - 30); cx.lineTo(64, y - 14); cx.lineTo(0, y + 16); cx.fill(); }
const stripe = new THREE.CanvasTexture(cv);
stripe.colorSpace = THREE.SRGBColorSpace;
const candle = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 24), mat(0xffffff, 0.5, { map: stripe }));
candle.position.set(-0.05, T.y + T.H + 0.35, 0.05);
cake.add(candle);
const flame = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
flame.scale.set(1, 1.9, 1);
flame.position.set(-0.05, T.y + T.H + 0.82, 0.05);
const glow = new THREE.PointLight(0xffb86b, 1.2, 3, 2);
glow.position.copy(flame.position);
cake.add(flame, glow);

// Sprinkles on the lower ledge
const spColors = [0xffffff, 0x9fd3c0, 0xfce3a6, 0xb9a6e3, 0xf09bb0];
const spGeo = new THREE.CapsuleGeometry(0.018, 0.07, 3, 6);
spColors.forEach((c, ci) => {
  const n = 22, im = new THREE.InstancedMesh(spGeo, mat(c, 0.4), n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = T.R + 0.12 + Math.random() * (B.R - T.R - 0.42);
    o.position.set(Math.cos(a) * r, B.y + B.H + 0.01, Math.sin(a) * r);
    o.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI);
    o.updateMatrix(); im.setMatrixAt(i, o.matrix);
  }
  cake.add(im);
});

// Small treats orbiting slowly
function donut() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(0.32, 0.16, 20, 40), mat(0xe8b27a, 0.65)));
  const icing = mesh(new THREE.TorusGeometry(0.32, 0.165, 20, 40, Math.PI * 2), mat(0xf6b7c6, 0.35));
  icing.scale.z = 0.6; icing.position.z = 0.06;
  g.add(icing);
  return g;
}
function macaron(color) {
  const g = new THREE.Group(), m = mat(color, 0.55);
  const shell = new THREE.SphereGeometry(0.34, 28, 16);
  const a = mesh(shell, m); a.scale.set(1, 0.42, 1); a.position.y = 0.13;
  const b = mesh(shell, m); b.scale.set(1, 0.42, 1); b.position.y = -0.13;
  g.add(a, b, mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 28), mat(0xfff8ee, 0.6)));
  return g;
}
const treats = [
  { o: donut(), r: 2.7, y: 2.6, s: 0.15, p: 0 },
  { o: macaron(0xcfe6da), r: 2.7, y: 0.9, s: 0.12, p: 2.1 },
  { o: macaron(0xe7dcf6), r: 2.6, y: 1.9, s: 0.1, p: 4.2 },
];
treats.forEach((t) => scene.add(t.o));

// Gold silk: band + bow on the bottom tier, and one loose ribbon drifting around the cake
const silk = new THREE.MeshPhysicalMaterial({
  color: 0xd6a443, metalness: 0.45, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(0xfff0c0),
  sheenRoughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide,
});
// Flat strip along a path; at(u) returns [point, sideVector, width].
function ribbon(n) {
  const g = new THREE.BufferGeometry(), idx = [];
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3));
  g.fill = (at) => {
    const pos = g.attributes.position;
    for (let i = 0; i <= n; i++) {
      const [p, s, w] = at(i / n);
      pos.setXYZ(i * 2, p.x + s.x * w, p.y + s.y * w, p.z + s.z * w);
      pos.setXYZ(i * 2 + 1, p.x - s.x * w, p.y - s.y * w, p.z - s.z * w);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };
  return g;
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const band = mesh(new THREE.CylinderGeometry(B.R + 0.016, B.R + 0.016, 0.24, 96, 1, true), silk);
const bandY = B.y + 0.4;
band.position.y = bandY;
cake.add(band);
const bowG = new THREE.Group();
bowG.position.set(0, bandY, B.R + 0.03);
const Z = v3(0, 0, 1);
[-1, 1].forEach((d) => {
  // loop: teardrop in the XY plane, ribbon width along Z
  bowG.add(mesh(ribbon(60).fill((u) => {
    const a = u * Math.PI * 2;
    return [v3(d * (0.26 - 0.26 * Math.cos(a)) * 0.95, Math.sin(a) * 0.15 * (1 - Math.cos(a) * 0.4) + d * 0.02 * (1 - Math.cos(a)), 0.04 * (1 - Math.cos(a))), Z, 0.07];
  }), silk));
  // tail
  bowG.add(mesh(ribbon(30).fill((u) => {
    const tw = u * 0.6 * d;
    return [v3(d * (0.05 + u * 0.22), -u * 0.48, 0.03 + u * 0.06), v3(Math.sin(tw), 0, Math.cos(tw)), 0.065];
  }), silk));
});
const knot = mesh(new THREE.SphereGeometry(0.075, 20, 14), silk);
knot.scale.set(1.25, 1, 0.75); knot.position.z = 0.03;
bowG.add(knot);
cake.add(bowG);

const RN = 240, flowGeo = ribbon(RN);
const flow = mesh(flowGeo, silk);
scene.add(flow);
const up = v3(0, 1, 0), tmp = new THREE.Vector3();
function flowAt(t) {
  flowGeo.fill((u) => {
    const a = u * Math.PI * 2 * 1.35 + t * 0.22 + 0.6;
    const r = 2.05 + Math.sin(u * 6 + t * 0.8) * 0.18;
    const p = v3(Math.cos(a) * r, 0.55 + u * 2.6 + Math.sin(u * 9 + t) * 0.18 - 0.2, Math.sin(a) * r);
    const th = Math.sin(u * 5 + t * 0.7) * 1.1;
    tmp.set(Math.cos(a), 0, Math.sin(a));
    const side = up.clone().multiplyScalar(Math.cos(th)).addScaledVector(tmp, Math.sin(th));
    return [p, side, 0.15 * Math.pow(Math.sin(Math.PI * u), 0.4)];
  });
}
flowAt(0);

// Dappled sunlight: a warm spotlight projecting a canvas of light patches, as if through leaves
const dc = document.createElement('canvas');
dc.width = dc.height = 512;
const dx = dc.getContext('2d');
dx.fillStyle = '#2a1c10'; dx.fillRect(0, 0, 512, 512);
for (let i = 0; i < 70; i++) {
  const x = Math.random() * 512, y = Math.random() * 512, r = 14 + Math.random() * 46;
  const gr = dx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,236,200,${0.55 + Math.random() * 0.45})`); gr.addColorStop(1, 'rgba(255,236,200,0)');
  dx.fillStyle = gr; dx.beginPath(); dx.ellipse(x, y, r, r * (0.6 + Math.random() * 0.5), Math.random() * 3, 0, 7); dx.fill();
}
const dTex = new THREE.CanvasTexture(dc);
dTex.colorSpace = THREE.SRGBColorSpace;
const spot = new THREE.SpotLight(0xffd29a, 70, 40, Math.PI / 6.5, 0.5, 1.3);
spot.position.set(-4.5, 10, 5);
spot.target.position.set(0, 0.8, 0);
spot.map = dTex;
spot.castShadow = true;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0006;
scene.add(spot, spot.target);
sun.intensity = 1.4;

// Ground shadow catcher
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.07 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -1.1; ground.receiveShadow = true;
scene.add(ground);

// Ink outlines (inverted hull): every solid gets a back-face shell pushed out along its normals, drawn in ink.
function inkMat(w) {
  const m = new THREE.MeshBasicMaterial({ color: 0x3a2520, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${w.toFixed(4)};`); };
  return m;
}
const inkThick = inkMat(0.022), inkThin = inkMat(0.011);
const noInk = new Set([ground, flow, band, flame]);
const solids = [];
scene.traverse((o) => {
  if (!o.isMesh || noInk.has(o) || o.geometry === spGeo) return;
  if (o.material === silk && o !== knot) return; // flat ribbon strips have no volume to outline
  solids.push(o);
});
solids.forEach((o) => {
  if (o.isInstancedMesh) {
    const h = new THREE.InstancedMesh(o.geometry, inkThin, o.count);
    h.instanceMatrix = o.instanceMatrix;
    o.add(h);
  } else {
    const small = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
    o.add(new THREE.Mesh(o.geometry, small.radius < 0.25 ? inkThin : inkThick));
  }
});

cake.position.y = -0.2;
cake.rotation.x = 0.06;

// Pointer parallax + scroll spin
const target = { x: 0, y: 0 };
addEventListener('pointermove', (e) => {
  target.x = (e.clientX / innerWidth - 0.5) * 0.5;
  target.y = (e.clientY / innerHeight - 0.5) * 0.25;
});

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.position.z = w / h < 0.9 ? 15 : 10.5;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

let visible = true;
new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

const clock = new THREE.Clock();
const speed = reduce ? 0.25 : 1;
renderer.setAnimationLoop(() => {
  if (!visible) return;
  const t = clock.getElapsedTime() * speed;
  cake.position.y = -0.2 + Math.sin(t * 1.1) * 0.14;
  cake.rotation.y = t * 0.25 + scrollY * 0.003 + target.x;
  cake.rotation.x += (0.06 + target.y - cake.rotation.x) * 0.05;
  cake.rotation.z = Math.sin(t * 0.7) * 0.025;
  flame.scale.set(1 + Math.sin(t * 17) * 0.08, 1.9 + Math.sin(t * 23) * 0.2, 1);
  glow.intensity = 1.1 + Math.sin(t * 19) * 0.2;
  treats.forEach(({ o, r, y, s, p }) => {
    const a = t * s + p;
    o.position.set(Math.cos(a) * r, y + Math.sin(t * 1.3 + p) * 0.15, Math.sin(a) * r * 0.6 - 0.5);
    o.rotation.set(0.6 + Math.sin(t * 0.5 + p) * 0.3, Math.sin(t * 0.4 + p) * 0.7, 0.2);
  });
  flowAt(t);
  spot.position.x = -4.5 + Math.sin(t * 0.35) * 0.7; // leaves swaying
  spot.position.z = 5 + Math.cos(t * 0.27) * 0.5;
  renderer.render(scene, camera);
});
