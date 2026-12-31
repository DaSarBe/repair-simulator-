// 共用工具：材質、低多邊形合併、文字貼圖、補間動畫
import * as THREE from 'three';
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const rand = (a, b) => a + Math.random() * (b - a);
export function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
export const FONT = '"WDXL Lubrifont TC","Noto Sans TC","PingFang TC","Microsoft JhengHei","WenQuanYi Zen Hei",sans-serif';

export const std = (color, rough = .6, metal = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

// 圓角方塊
export function rbox(w, h, d, r = .03) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 2 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return g;
}
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// 兩點之間的樑（A 柱、管線）
export function beam(a, b, t, mat, parent, t2 = t) {
  const v = new THREE.Vector3().subVectors(b, a), m = mesh(new THREE.BoxGeometry(t, t2, v.length()), mat);
  m.position.copy(a).addScaledVector(v, .5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.normalize());
  if (parent) parent.add(m);
  return m;
}
export function quad(a, b, c, d, mat, parent) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap(p => [p.x, p.y, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); if (parent) parent.add(m); return m;
}

// 把大量靜態方塊合併成單一模型
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.base = new THREE.Matrix4(); this.cache = {}; }
  add(geo, color, m) {
    const g = geo.index ? geo.toNonIndexed() : geo, M = new THREE.Matrix4().multiplyMatrices(this.base, m),
      N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), c = new THREE.Color(color),
      P = g.attributes.position, Q = g.attributes.normal, K = color === null && g.attributes.color; // 沒給顏色就用模型自己的頂點顏色
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z);
      if (K) c.fromBufferAttribute(K, i); this.c.push(c.r, c.g, c.b);
    }
  }
  geo(k, f) { return this.cache[k] ||= f(); }
  put(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    this.add(geo, color, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  }
  box(w, h, d, x, y, z, color, rx, ry, rz) { this.put(this.geo('b', () => new THREE.BoxGeometry(1, 1, 1).toNonIndexed()), color, x, y, z, w, h, d, rx, ry, rz); }
  cyl(r, h, x, y, z, color, seg = 8, rx, ry, rz, top = 1) { this.put(this.geo('c' + seg + top, () => new THREE.CylinderGeometry(top, 1, 1, seg).toNonIndexed()), color, x, y, z, r, h, r, rx, ry, rz); }
  ball(r, x, y, z, color, sy = 1) { this.put(this.geo('s', () => new THREE.IcosahedronGeometry(1, 1)), color, x, y, z, r, r * sy, r); }
  build(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat || new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.castShadow = m.receiveShadow = true; return m;
  }
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function fitText(g, text, x, y, maxW, size, weight = 400) {
  do { g.font = `${weight} ${size}px ${FONT}`; size -= 2; } while (g.measureText(text).width > maxW && size > 8);
  g.fillText(text, x, y);
}

// 招牌圖集：所有招牌共用一張貼圖
export class Signs {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = this.c.height = 2048;
    this.g = this.c.getContext('2d'); this.h = 0; this.v = 0; this.done = {}; this.geo = { p: [], uv: [], n: [] };
  }
  // 同樣的字只畫一次（橫式、直式各最多 32 格）
  cell(text, bg, fg, vert) { return this.done[text] ||= this.draw(text, bg, fg, vert); }
  draw(text, bg, fg, vert) {
    const g = this.g; let x, y, w, h;
    if (vert) { w = 128; h = 512; const i = this.v++; x = 1024 + (i % 8) * 128; y = Math.floor(i / 8) * 512; }
    else { w = 512; h = 128; const i = this.h++; x = (i % 2) * 512; y = Math.floor(i / 2) * 128; }
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, w - 18, h - 18);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vert) { const ch = [...text], s = Math.min(100, 460 / ch.length); g.font = `${s * .95}px ${FONT}`; ch.forEach((t, i) => g.fillText(t, x + 64, y + 256 + (i - (ch.length - 1) / 2) * s)); }
    else fitText(g, text, x + 256, y + 68, 460, 96);
    return [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];
  }
  // m：招牌中心的矩陣，正面朝 +z
  add(text, bg, fg, w, h, m, vert) {
    const [u0, v0, u1, v1] = this.cell(text, bg, fg, vert), n = new THREE.Vector3(0, 0, 1).transformDirection(m);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = new THREE.Vector3((a - .5) * w, (b - .5) * h, 0).applyMatrix4(m);
      this.geo.p.push(p.x, p.y, p.z); this.geo.uv.push(a ? u1 : u0, b ? v1 : v0); this.geo.n.push(n.x, n.y, n.z);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.geo.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.geo.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.geo.uv, 2));
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .18 }));
  }
}

// 補間
const tweens = new Set();
export function tween(sec, fn, done) { const t = { t: 0, sec, fn, done }; tweens.add(t); fn(0); return t; }
export function tickTweens(dt) {
  for (const t of [...tweens]) {
    t.t += dt; const k = Math.min(1, t.t / t.sec); t.fn(k * k * (3 - 2 * k));
    if (k >= 1) { tweens.delete(t); t.done && t.done(); }
  }
}
