// 夜間潛行：路邊停車、車主作息、員警巡邏、視線、噪音、追逐、躲藏。音效由 game.js 依 tick() 回傳的事件處理
import { policeBike, makeSeat } from './police.js';
import * as THREE from 'three';
import { Batch, std, canvasTex, clamp, TAU, FONT, pick } from './util.js';
import { RX, RZ, RW, NODES, LINKS, DEST, lane } from './world.js';
import { CARS, PLACES } from './data.js';
import { MAT } from './car.js';
import { wear } from './people.js';

const hyp = Math.hypot, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // 前進向量 (-sin, -cos)
const RANGE = 15, HALF = 28 * Math.PI / 180, PARK = 3.75;
const GX = -150, GZ = -14, NX = 300, NZ = 232; // 尋路格子（1m）

const OWNERS = ['賣衣服的老闆', '愛唱卡拉OK的里民', '早睡早起的阿伯', '養三隻狗的大姐', '剛中兩百塊的大哥', '做滷味的阿姨', '自稱股神的鄰居', '每天洗車的先生', '種盆栽的阿嬤', '半夜吃泡麵的大學生', '很會碎念的房東', '開檳榔攤的叔叔', '練肌肉的教練', '收集公仔的上班族', '賣臭豆腐的頭家', '愛澆花的退休老師', '打麻將從不贏的舅公', '每天遛鵝的阿叔'];
const PAINT = { 1: [0xd8dde0, 0xef6a4c, 0x2f6fc4, 0xf2c230, 0x8d99a3, 0xf1f1ec, 0xe2417f, 0x6b57a8], 2: [0x2f8f6b, 0xc8201c, 0x1c63c4, 0xa8693a, 0xf2f0e6, 0x37b3a5], 3: [0x17191d, 0x3b0f16, 0xc9a44a, 0x10233f] };
const ROADX = ['魚塭路', '車廠直路', '農場路'], ROADZ = ['鐵門大街', '豆花街', '鳳梨大道'];
const HIDES = [ // [路的軸向, 路座標, 沿路位置, 哪一側, 種類]
  ['x', 18, -58, 1, 'bin'], ['x', 18, 44, -1, 'box'], ['x', 88, -20, 1, 'bush'], ['x', 88, 58, -1, 'stall'], ['x', 158, -28, -1, 'shrine'],
  ['x', 158, 22, -1, 'bin'], ['z', 0, 58, 1, 'box'], ['z', 0, 132, -1, 'bush'], ['z', -80, 68, 1, 'recycle'], ['z', 80, 40, -1, 'shrine'], ['z', -80, 140, 1, 'box'], ['z', 80, 140, -1, 'bin'],
];
const HIDE = {
  bin: ['子母車後面', '味道很重，但很安全。'], box: ['變電箱旁邊', '假裝自己也是一顆變壓器。'], bush: ['大樹叢裡', '葉子插到鼻孔了，忍住。'],
  stall: ['豆花攤布簾後面', '好香，不要偷吃。'], shrine: ['土地公小廟後面', '土地公：我什麼都沒看到。'], recycle: ['資源回收箱中間', '你現在屬於可回收。'],
};
const SAY = {
  warn: ['汪汪！汪汪汪！', '二樓的燈亮了一下。', '有人在窗邊問：「誰啦？」', '巷口的狗開始碎念。'],
  alarm: ['車主大喊：「警察伯伯！有老鼠，很大隻！」', '鄰居打電話了，員警正在趕來，快躲！', '「我的車在唉唉叫！」員警出動了。'],
  chase: ['員警：「那個拿扳手的！站住！」', '員警：「不要跑！我跑不動！」', '員警：「少年欸，你很可疑喔！」'],
  lost: ['員警：「奇怪，人咧……算了去吃宵夜。」', '甩掉了！員警喘到在路邊坐下。', '員警：「一定是我眼花。」'],
  caught: ['員警：「抓到了，走，泡茶。」', '員警一把拎住你的領子。'],
  spot: ['有手電筒照過來了！', '員警好像看到什麼，瞇起眼睛。'],
};

export function makeHeist({ scene, W, CARS: cars = CARS, PEOPLE, buildCar, makePerson, touch }) {
  const list = [], hides = [], root = new THREE.Group(), ev = [], shapes = [];
  root.name = 'heist'; scene.add(root);
  let limit = 0, day = 0, noise = 0, detect = 0, state = 'calm', hideIn = 0, warn = null, T = 0, frame = 0, locked = false, spotted = false, last = { x: 0, z: 0 }, hidden = false, carsCache = null, carsDirty = true;
  const say = type => ev.push({ type, text: pick(SAY[type]) });

  // ===== 碰撞、視線、尋路 =====
  const colliders = []; // 自己加進 W.col 的躲藏物
  const grid = new Uint8Array(NX * NZ), base = new Uint8Array(NX * NZ);
  const cell = (x, z) => clamp(Math.floor(z - GZ), 0, NZ - 1) * NX + clamp(Math.floor(x - GX), 0, NX - 1);
  const stamp = (g, x0, x1, z0, z1) => { for (let i = Math.max(0, Math.ceil(z0 - GZ - .5)); i <= Math.min(NZ - 1, Math.floor(z1 - GZ - .5)); i++) for (let k = Math.max(0, Math.ceil(x0 - GX - .5)); k <= Math.min(NX - 1, Math.floor(x1 - GX - .5)); k++) g[i * NX + k] = 1; };
  const carRect = e => { const c = Math.abs(Math.cos(e.yaw)), s = Math.abs(Math.sin(e.yaw)), hx = c * e.spec.W / 2 + s * e.spec.L / 2, hz = s * e.spec.W / 2 + c * e.spec.L / 2; return { x0: e.x - hx, x1: e.x + hx, z0: e.z - hz, z1: e.z + hz }; };
  let carBoxes = [];
  function restamp() {
    carsDirty = true; carBoxes = list.filter(e => !e.gone).map(carRect);
    grid.set(base); for (const b of carBoxes) stamp(grid, b.x0 - .35, b.x1 + .35, b.z0 - .35, b.z1 + .35);
  }
  // 線段是否撞到方塊（pad：往外加寬）
  function hits(b, x0, z0, dx, dz, pad) {
    let a = 0, c = 1;
    if (dx) { let t0 = (b.x0 - pad - x0) / dx, t1 = (b.x1 + pad - x0) / dx; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > a) a = t0; if (t1 < c) c = t1; } else if (x0 < b.x0 - pad || x0 > b.x1 + pad) return 2;
    if (dz) { let t0 = (b.z0 - pad - z0) / dz, t1 = (b.z1 + pad - z0) / dz; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > a) a = t0; if (t1 < c) c = t1; } else if (z0 < b.z0 - pad || z0 > b.z1 + pad) return 2;
    return a <= c ? a : 2;
  }
  function clear(x0, z0, x1, z1, pad = 0, withCars = true) {
    const dx = x1 - x0, dz = z1 - z0, lx = Math.min(x0, x1) - pad, hx = Math.max(x0, x1) + pad, lz = Math.min(z0, z1) - pad, hz = Math.max(z0, z1) + pad;
    for (const l of withCars ? [W.col, carBoxes] : [W.col]) for (const b of l) { if (b.x1 < lx || b.x0 > hx || b.z1 < lz || b.z0 > hz) continue; if (hits(b, x0, z0, dx, dz, pad) <= 1) return false; }
    return true;
  }
  function push(p, r) {
    for (const l of [W.col, carBoxes]) for (const c of l) {
      if (p.x < c.x0 - r || p.x > c.x1 + r || p.z < c.z0 - r || p.z > c.z1 + r) continue;
      const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1), dx = p.x - cx, dz = p.z - cz, d = hyp(dx, dz);
      if (d >= r) continue;
      if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { const a = [[p.x - c.x0, -1, 0], [c.x1 - p.x, 1, 0], [p.z - c.z0, 0, -1], [c.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += a[1] * (a[0] + r); p.z += a[2] * (a[0] + r); }
    }
  }
  const onRoad = (x, z) => RZ.some(r => Math.abs(z - r) < RW && Math.abs(x) < 84.6) || RX.some(r => Math.abs(x - r) < RW && z > 13.4 && z < 162.6);
  const road = new Uint8Array(NX * NZ); for (let i = 0; i < NZ; i++) for (let k = 0; k < NX; k++) road[i * NX + k] = onRoad(GX + k + .5, GZ + i + .5) ? 1 : 0;
  // A*：偏好走馬路
  const gs = new Float32Array(NX * NZ), from = new Int32Array(NX * NZ), seen = new Uint32Array(NX * NZ), heap = []; let stampN = 0;
  const up = (f, n) => { let i = heap.length; heap.push([f, n]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, n]; };
  const down = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return top[1]; };
  function freeCell(n) {
    if (!grid[n]) return n; const x = n % NX, z = (n - x) / NX;
    for (let r = 1; r < 8; r++) { let best = -1, bd = 1e9; for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) { const a = x + k, b = z + i; if (a < 0 || b < 0 || a >= NX || b >= NZ || grid[b * NX + a]) continue; const d = k * k + i * i; if (d < bd) { bd = d; best = b * NX + a; } } if (best >= 0) return best; }
    return n;
  }
  const pt = n => ({ x: GX + n % NX + .5, z: GZ + Math.floor(n / NX) + .5 });
  function path(x0, z0, x1, z1) {
    const s = freeCell(cell(x0, z0)), t = freeCell(cell(x1, z1)), tx = t % NX, tz = (t - tx) / NX;
    const h = n => { const dx = Math.abs(n % NX - tx), dz = Math.abs(Math.floor(n / NX) - tz); return (Math.max(dx, dz) + .414 * Math.min(dx, dz)) * 1.25; };
    stampN++; heap.length = 0; gs[s] = 0; seen[s] = stampN; from[s] = -1; up(h(s), s);
    let best = s, bh = h(s), left = 30000;
    while (heap.length && left--) {
      const n = down(); if (n === t) { best = t; break; }
      const hn = h(n); if (hn < bh) { bh = hn; best = n; }
      const x = n % NX, z = (n - x) / NX;
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
        if (!i && !k) continue; const a = x + k, b = z + i; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const m = b * NX + a; if (grid[m] || (i && k && (grid[z * NX + a] || grid[b * NX + x]))) continue;
        const g = gs[n] + (i && k ? 1.414 : 1) * (road[m] ? 1 : 1.35);
        if (seen[m] !== stampN || g < gs[m]) { seen[m] = stampN; gs[m] = g; from[m] = n; up(g + h(m), m); }
      }
    }
    const out = []; for (let n = best; n >= 0 && n !== s; n = from[n]) out.push(pt(n)); out.reverse();
    if (best === t && !grid[cell(x1, z1)]) out.push({ x: x1, z: z1 });
    return out;
  }

  // ===== 躲藏點 =====
  const prop = new Batch();
  const draw = {
    bin: B => { B.box(1.6, .95, .85, 0, .65, 0, 0x2f7d52); B.box(1.7, .08, .95, 0, 1.17, 0, 0x1f5c3b, .08); for (const x of [-.6, .6]) B.cyl(.12, .1, x, .14, .38, 0x222222, 8, Math.PI / 2); B.box(.5, .25, .03, 0, .75, .44, 0xf2f0e6); },
    box: B => { B.box(1.3, 1.35, .7, 0, .75, 0, 0x8f9a92); B.box(1.45, .08, .82, 0, 1.46, 0, 0x6d766f); B.box(.03, 1.15, .02, 0, .75, .36, 0x555c57); B.box(.3, .3, .02, -.33, 1, .36, 0xf2c230); B.box(.05, .16, .03, -.33, 1.01, .37, 0x222222); },
    bush: B => { for (const [x, y, r] of [[-.55, .55, .55], [.45, .6, .6], [0, .95, .62], [-.15, .4, .5], [.75, .35, .38]]) B.ball(r, x, y, -.05, x > 0 ? 0x4c8a3b : 0x5f9f45, .95); },
    stall: B => { for (const x of [-.75, .75]) B.box(.07, 1.9, .07, x, .95, .2, 0x9aa1a7); B.box(1.75, .08, .95, 0, 1.92, 0, 0xd8392c, .12); for (let i = 0; i < 6; i++) B.box(.25, .95, .04, -.66 + i * .265, 1.05, .34, i % 2 ? 0x1556a6 : 0xf2f0e6); B.box(1.3, .7, .6, 0, .42, -.05, 0xc9b59a); B.cyl(.24, .3, -.25, .93, -.05, 0xb9c0c6, 10); B.box(.7, .26, .03, 0, 2.14, .3, 0xffd83a); },
    shrine: B => { B.box(1.3, .5, .85, 0, .33, 0, 0xc9b9a5); B.box(1.05, .85, .65, 0, 1, -.05, 0xb8332a); B.box(.5, .55, .02, 0, .92, .29, 0x4a1a14); B.ball(.14, 0, .85, .3, 0xf0d9b0); for (const s of [-1, 1]) { B.box(.85, .1, .9, s * .36, 1.6, -.05, 0xe0862c, 0, 0, -s * .4); B.cyl(.07, .12, s * .45, 1.3, .36, 0xe23a2a, 8); } B.box(.2, .12, .12, 0, 1.82, -.05, 0xf6c927); },
    recycle: B => { for (const [x, c] of [[-.55, 0x1c63c4], [0, 0xf2c230], [.55, 0x2f9a4a]]) { B.box(.48, .9, .6, x, .53, 0, c); B.box(.52, .07, .65, x, 1.01, 0, 0x33373c); B.box(.24, .24, .02, x, .62, .31, 0xf2f0e6); } },
  };
  for (const [axis, r, u0, side, kind] of HIDES) {
    for (let i = 0; i < 24; i++) {
      const u = u0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5, o = r + side * 7.02, x = axis === 'x' ? u : o, z = axis === 'x' ? o : u;
      const hx = axis === 'x' ? .85 : .48, hz = axis === 'x' ? .48 : .85;
      if (W.col.some(b => b.x1 > x - hx - .05 && b.x0 < x + hx + .05 && b.z1 > z - hz - .05 && b.z0 < z + hz + .05) || (W.walkers || []).some(w => hyp(w.x - x, w.z - z) < 2.5) || Object.values(DEST).some(d => hyp(d.man.x - x, d.man.z - z) < 4)) continue;
      const yaw = axis === 'x' ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2); // 正面朝馬路
      prop.base.makeRotationY(yaw).setPosition(x, .08, z); draw[kind](prop);
      const c = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, tag: 'hide' }; W.col.push(c); colliders.push(c);
      // 站位：躲藏物旁邊
      hides.push({ x: axis === 'x' ? x + 1.2 : x - side * .1, z: axis === 'x' ? z - side * .1 : z + 1.2, name: HIDE[kind][0], line: HIDE[kind][1], yaw, ox: x, oz: z });
      break;
    }
  }
  const propMesh = prop.build(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x151515 })); propMesh.castShadow = false; root.add(propMesh);
  for (const b of W.col) stamp(base, b.x0 - .35, b.x1 + .35, b.z0 - .35, b.z1 + .35);
  grid.set(base);

  // ===== 停著的車：代理網格與完整車 =====
  const tpl = {}, proxyMat = std(0xffffff, .6, 0, { vertexColors: true, side: THREE.DoubleSide }), paints = {};
  const paintMat = c => paints[c] ||= std(c, .25, .15, { side: THREE.DoubleSide });
  function template(body, mask) {
    const key = body + ':' + mask; if (tpl[key]) return tpl[key];
    const src = cars.find(c => c.body === body) || cars[0], car = buildCar({ ...src, color: 0xff00ff, cage: false, farOnly: true }); if (car.setFar) car.setFar(true);
    const skip = new Set(), drop = o => o.traverse(m => skip.add(m));
    for (const p of Object.values(car.parts)) {
      const w = p.kind === 'tire' ? +p.id.slice(5) : p.kind === 'brake' ? +p.id.slice(5) : -1;
      if (p.zone === 'engine' || (p.kind === 'tire' && mask & 1 << w) || (p.kind === 'brake' && !(mask & 1 << w))) drop(p.group);
    }
    car.bolts.forEach(b => drop(b.mesh)); car.zones.forEach(drop); drop(car.wheelSpin);
    car.root.updateMatrixWorld(true);
    const A = new Batch(), B = new Batch();
    car.root.traverseVisible(o => {
      if (!o.isMesh || skip.has(o) || o.layers.mask !== 1) return; const m = o.material;
      if (m === MAT.seat || m === MAT.cream) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < .05) return;
      if (m.color.getHex() === 0xff00ff) A.add(o.geometry, 0xffffff, o.matrixWorld);
      else B.add(o.geometry, m === MAT.glass ? new THREE.Color(0x2b3a45) : m.vertexColors ? null : m.map ? new THREE.Color(0xeeeeea) : m.color, o.matrixWorld);
    });
    const geo = b => { const m = b.build(proxyMat), g = m.geometry; g.computeBoundingSphere(); return g; };
    tpl[key] = { paint: geo(A), rest: geo(B) }; freeCar(car); return tpl[key];
  }
  const mask = e => [0, 1, 2, 3].reduce((m, i) => m | (e.taken.includes('wheel' + i) ? 1 << i : 0), 0);
  function setProxy(e) {
    const g = e.holder; g.clear();
    const t = template(e.spec.body, mask(e));
    g.add(new THREE.Mesh(t.paint, paintMat(e.spec.color)), new THREE.Mesh(t.rest, proxyMat));
  }
  function freeCar(car) {
    car.root.traverse(o => { if (o.material && o.material.map) o.material.map.dispose(); });
    car.dispose();
  }
  function hidePart(car, id) {
    const p = car.parts[id]; if (!p) return;
    p.installed = false; p.taken = true; p.group.visible = false; p.ghost.visible = false;
    for (const b of p.bolts) { b.state = 'out'; b.tight = 0; b.mesh.visible = false; }
  }
  function full(e) {
    if (e.car || e.gone) return e.car;
    const car = buildCar(e.spec); car.root.position.set(e.x, 0, e.z); car.root.rotation.y = e.yaw; e.taken.forEach(id => hidePart(car, id));
    // 路邊車不投影（陰影那一輪的 draw call 省一半）；開走時再打開
    const cast = []; car.root.traverse(o => { if (o.castShadow) { cast.push(o); o.castShadow = false; } }); car.root.userData.cast = cast;
    root.add(car.root); e.holder.visible = false; e.car = car; carsDirty = true; return car;
  }
  function unfull(e) { if (!e.car) return; freeCar(e.car); e.car = null; e.holder.visible = !e.gone; carsDirty = true; }
  function lod(x, z) {
    let want = null, wd = 20;
    for (const e of list) { if (e.gone) continue; const d = hyp(e.x - x, e.z - z); if (e.car && d > 32) unfull(e); else if (!e.car && d < wd) { wd = d; want = e; } }
    if (want) full(want); // 一次只建一台，避免頓一下
  }

  // ===== Zzz 標記 =====
  let zmat = null;
  const zzz = () => zmat ||= new THREE.SpriteMaterial({ map: canvasTex(128, 64, (g, w, h) => { g.font = `44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#10213f'; g.strokeText('Zzz', w / 2, h / 2); g.fillStyle = '#ffd83a'; g.fillText('Zzz', w / 2, h / 2); }), transparent: true, depthWrite: false });

  function addEntry(d) {
    const e = { ...d, spec: { ...d.spec }, taken: [...d.taken], car: null };
    const holder = new THREE.Group(); holder.position.set(e.x, 0, e.z); holder.rotation.y = e.yaw; root.add(holder); holder.visible = !e.gone;
    const z = new THREE.Sprite(zzz()); z.scale.set(1.3, .65, 1); z.visible = false; const hz = Math.abs(Math.sin(e.yaw)) > .5; // 停在東西向道路
    const rc = hz ? RZ.reduce((a, b) => Math.abs(b - e.z) < Math.abs(a - e.z) ? b : a) : RX.reduce((a, b) => Math.abs(b - e.x) < Math.abs(a - e.x) ? b : a);
    z.position.set(hz ? e.x : rc + Math.sign(e.x - rc) * 6.6, 2.7, hz ? rc + Math.sign(e.z - rc) * 6.6 : e.z); root.add(z);
    Object.defineProperties(e, { holder: { value: holder }, z3: { value: z }, box: { value: { get root() { return e.car ? e.car.root : holder; }, W: e.spec.W, L: e.spec.L, entry: e } } });
    if (!e.gone) setProxy(e);
    list.push(e); return e;
  }
  function clearList() { for (const e of list) { unfull(e); e.holder.removeFromParent(); e.z3.removeFromParent(); } list.length = 0; }

  function placeName(x, z) {
    let best = null, bd = 28; for (const [k, d] of Object.entries(DEST)) { const n = hyp(d.x - x, d.z - z); if (n < bd) { bd = n; best = k; } }
    if (best) return PLACES[best] + '附近';
    const i = RZ.findIndex(r => Math.abs(z - r) < 5), j = RX.findIndex(r => Math.abs(x - r) < 5);
    if (i >= 0) return `${ROADZ[i]}靠${ROADX[RX.indexOf(RX.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a))]}口附近`;
    return `${ROADX[Math.max(0, j)]}靠${ROADZ[RZ.indexOf(RZ.reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a))]}口附近`;
  }
  function candidates(avoid) {
    const out = [], ok = (x, z, hx, hz) => hyp(x, z) >= 35 && !avoid.some(a => hyp(a.x - x, a.z - z) < 12) && !Object.values(DEST).some(d => hyp(d.stop.x - x, d.stop.z - z) < 8)
      && !W.col.some(b => b.x1 > x - hx && b.x0 < x + hx && b.z1 > z - hz && b.z0 < z + hz) && !hides.some(h => hyp(h.ox - x, h.oz - z) < 3.5);
    for (const r of RZ) for (const s of [-1, 1]) for (let x = -70; x <= 70; x++) { const z = r + s * PARK; if (RX.every(q => Math.abs(x - q) >= 10) && ok(x, z, 2.6, 1.05)) out.push({ x, z, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2 }); }
    for (const r of RX) for (const s of [-1, 1]) for (let z = 28; z <= 148; z++) { const x = r + s * PARK; if (RZ.every(q => Math.abs(z - q) >= 10) && ok(x, z, 1.05, 2.6)) out.push({ x, z, yaw: -s > 0 ? Math.PI : 0 }); }
    return out;
  }
  function newDay(d, { avoid = [], rnd = Math.random } = {}) {
    clearList(); day = d; clearChase();
    const c = candidates(avoid), n = touch ? 6 : 8, spots = [], R = a => a[Math.floor(rnd() * a.length)];
    for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
    for (const s of c) { if (spots.length >= n) break; if (spots.every(o => hyp(o.x - s.x, o.z - s.z) >= 14)) spots.push(s); }
    const owners = [...OWNERS], vip = Math.floor(rnd() * spots.length);
    spots.forEach((s, i) => {
      const k = rnd(), value = i === vip || k < .07 ? 3 : k < .32 ? 2 : 1;
      const src = value === 3 ? cars.find(c => c.body === 'lux') : R(cars.filter(c => value === 2 ? c.body === 'suv' || c.body === 'sedan' : c.body === 'sedan' || c.body === 'hatch' || c.body === 'truck'));
      const L = () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(rnd() * 23)], plate = `${L()}${L()}${L()}-${String(Math.floor(rnd() * 10000)).padStart(4, '0')}`;
      addEntry({ id: `d${d}-${i}`, x: s.x, z: s.z, yaw: s.yaw, spec: { ...src, color: R(PAINT[value]), plate, cage: false }, value, owner: owners.splice(Math.floor(rnd() * owners.length), 1)[0], sleepAt: Math.round(1290 + rnd() * 180), place: placeName(s.x, s.z), taken: [], gone: false });
    });
    restamp();
  }

  // ===== 員警 =====
  const cops = [];
  function bake(objs, mat) { const B = new Batch(); for (const o of objs) { o.updateMatrixWorld(true); o.traverse(m => m.isMesh && B.add(m.geometry, m.material.color, m.matrixWorld)); } const m = B.build(mat); m.castShadow = false; return m; }
  const copMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x161616 });
  let parts = null;
  function copParts() {
    if (parts) return parts;
    const p = makePerson({ shirt: 0x3565b0, pants: 0x1f2a44, hair: 0x1b1512, fat: 1 }), kids = [...p.g.children], legs = kids.filter(o => Math.abs(o.position.y - .78) < .01), arms = kids.filter(o => Math.abs(o.position.y - 1.28) < .01);
    arms[1].rotation.x = -1.35;
    const body = kids.filter(o => !legs.includes(o));
    const extra = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c)); m.position.set(x, y, z); body.push(m); };
    extra(.6, .07, .36, 0, 1.02, 0, 0xd9ff4a); extra(.6, .05, .36, 0, .9, 0, 0xe8edf0); extra(.36, .17, .34, 0, 1.73, -.01, 0xf2f0e6); extra(.3, .04, .12, 0, 1.66, .19, 0x1b2a55); extra(.07, .07, .2, .36, 1.2, .5, 0x222222); extra(.09, .09, .04, .36, 1.2, .61, 0xfff3b0);
    const leg = new THREE.Group(); legs[1].position.set(0, 0, 0); leg.add(legs[1]);
    const sc = new Batch(), c = 0xf2f0e6;
    sc.box(.42, .34, .85, 0, .55, .32, c); sc.box(.44, .6, .13, 0, .66, -.45, c, .2); sc.box(.44, .08, .55, 0, .3, -.1, 0x33373c); sc.box(.66, .05, .05, 0, 1.08, -.52, 0x222222); sc.box(.3, .1, .62, 0, .76, .32, 0x222222); sc.box(.43, .08, .86, 0, .5, .32, 0x1c63c4); sc.box(.12, .1, .06, 0, .9, -.55, 0xfff3b0);
    for (const z of [-.62, .62]) sc.cyl(.25, .14, 0, .25, z, 0x1b1c1e, 12, 0, 0, Math.PI / 2);
    sc.box(.54, .05, .1, 0, 1.04, .66, 0x33373c); sc.box(.06, .34, .06, 0, .87, .66, 0x33373c); // 警示燈架
    const bang = new Batch(); bang.box(.14, .42, .14, 0, .18, 0, 0xffffff); bang.box(.14, .14, .14, 0, -.17, 0, 0xffffff);
    return parts = { body: bake(body, copMat).geometry, leg: bake([leg], copMat).geometry, scooter: sc.build(copMat).geometry, bang: bang.build().geometry, lamp: new THREE.BoxGeometry(.11, .1, .11) };
  }
  const RAYS = 14;
  function makeCop() {
    const p = copParts(), g = new THREE.Group(), man = new THREE.Group(), bike = new THREE.Group(), turn = new THREE.Group(); root.add(g, bike);
    g.add(man); man.add(turn); turn.rotation.y = Math.PI; turn.add(new THREE.Mesh(p.body, copMat));
    const legs = [-1, 1].map(s => { const l = new THREE.Mesh(p.leg, copMat); l.position.set(s * .14, .78, 0); turn.add(l); return l; });
    bike.add(new THREE.Mesh(p.scooter, copMat));
    const who = wear({ g: turn, tick() {} }, '員警', { at: g, glow: 0x3a3a3a }); who.ready.then(M => { // 手電筒拿在右手
      if (!M) return; const t = new THREE.Group(), k = new THREE.Mesh(new THREE.CylinderGeometry(.022, .018, .2, 10), MAT.black), l = new THREE.Mesh(new THREE.CylinderGeometry(.03, .024, .04, 10), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
      l.position.y = .12; t.add(k, l); t.position.set(0, .09, .035); t.rotation.x = .25; M.bones.hand_r.add(t);
    });
    const lamps = [[-.22, 0xff2a1a], [.22, 0x2a6bff]].map(([x, c]) => { const m = new THREE.Mesh(p.lamp, new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .15 })); m.position.set(x, 1.12, .66); bike.add(m); return m; });
    const bang = new THREE.Mesh(p.bang, new THREE.MeshBasicMaterial({ color: 0xffd83a })); bang.position.y = 2.4; bang.visible = false; g.add(bang);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 3), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 4), 4));
    const col = fg.attributes.color; for (let i = 0; i <= RAYS; i++) col.setXYZW(i, 1, 1, 1, i ? .12 : .75);
    fg.setIndex([...Array(RAYS - 1).keys()].flatMap(i => [0, i + 2, i + 1]));
    const fan = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffe9a0, vertexColors: true, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); fan.frustumCulled = false; fan.renderOrder = 3; root.add(fan);
    const c = { g, man, turn, who, legs, bike, lamps, bang, fan, x: 0, z: 0, yaw: 0, look: 0, a: 0, b: 1, mode: 'patrol', leg: 0, path: [], rt: 0, t: 0, walk: 0, seed: cops.length * 2.1, stuck: 0, px: 0, pz: 0, wait: 0, sees: false, riding: true, ph: cops.length };
    cops.push(c); return c;
  }
  // 巡邏機車換成新模型（進站的模型在背景載，載到才換；載不到就留著方塊車）
  function dressBike(c) {
    const B = policeBike(); if (!B) return; c.B = B; for (const o of [...c.bike.children]) o.removeFromParent(); for (const l of c.lamps) l.material.dispose();
    c.bike.add(B.g); c.lamps = B.lamps; B.park(!c.riding);
  }
  const visibleToPlayer = (x, z) => { const d = hyp(x - last.x, z - last.z); return d < 18 || (d < 65 && clear(last.x, last.z, x, z, 0, false)); };
  function spawn(c) {
    let opts = NODES.map((n, i) => i).filter(i => !visibleToPlayer(NODES[i].x, NODES[i].z) && !cops.some(o => o !== c && hyp(o.x - NODES[i].x, o.z - NODES[i].z) < 30));
    if (!opts.length) opts = [NODES.reduce((a, n, i) => hyp(n.x - last.x, n.z - last.z) > hyp(NODES[a].x - last.x, NODES[a].z - last.z) ? i : a, 0)];
    c.a = pick(opts); c.b = pick(LINKS[c.a]); const p = lane(c.a, c.b, .12); c.x = p.x; c.z = p.z; c.yaw = p.yaw; toPatrol(c, true);
  }
  function toPatrol(c, here) {
    c.mode = 'patrol'; c.path = []; c.riding = true; c.wait = 0; c.leg = 0;
    if (!here) { // 找最近的路口接回巡邏
      c.a = NODES.reduce((a, n, i) => hyp(n.x - c.x, n.z - c.z) < hyp(NODES[a].x - c.x, NODES[a].z - c.z) ? i : a, 0); c.b = pick(LINKS[c.a]); c.rt = 0;
    }
  }
  // 朝目標走（直線走得通就直走，否則照尋路結果）
  function moveTo(c, x, z, speed, dt) {
    const d = hyp(x - c.x, z - c.z); if (d < .35) return true;
    c.rt -= dt;
    if (c.rt <= 0 || (!c.direct && !c.path.length)) {
      c.rt = .5 + d * .006;
      c.direct = d < 45 && clear(c.x, c.z, x, z, .34);
      c.path = c.direct ? [] : path(c.x, c.z, x, z);
    }
    let tx = x, tz = z;
    if (!c.direct) {
      while (c.path.length > 1 && (hyp(c.path[0].x - c.x, c.path[0].z - c.z) < .5 || (c.path.length > 1 && clear(c.x, c.z, c.path[1].x, c.path[1].z, .34)))) c.path.shift();
      if (c.path.length) { tx = c.path[0].x; tz = c.path[0].z; if (hyp(tx - c.x, tz - c.z) < .35) { c.path.shift(); return false; } }
    }
    const dx = tx - c.x, dz = tz - c.z, n = hyp(dx, dz) || 1, s = Math.min(n, speed * dt);
    c.x += dx / n * s; c.z += dz / n * s; c.yaw += wrap(yawTo(dx, dz) - c.yaw) * Math.min(1, dt * 9);
    push(c, .3);
    // 卡住脫困：重算路徑，再不行就挪到最近的空格
    c.st = (c.st || 0) + dt;
    if (c.st > 1) { if (hyp(c.x - c.px, c.z - c.pz) < speed * .2) { c.stuck++; c.rt = 0; c.direct = false; c.path = []; if (c.stuck > 1) { const p = pt(freeCell(cell(c.x, c.z))); c.x = p.x; c.z = p.z; } } else c.stuck = 0; c.st = 0; c.px = c.x; c.pz = c.z; }
    return false;
  }
  function patrol(c, dt) {
    const t = lane(c.a, c.b, c.leg ? 1 - 7.5 / span(c) : 7.5 / span(c));
    if (c.wait > 0) { c.wait -= dt; return; }
    if (moveTo(c, t.x, t.z, 3.5, dt) || hyp(t.x - c.x, t.z - c.z) < 1) {
      if (c.leg === 1) { const o = LINKS[c.b].filter(n => n !== c.a); c.a = c.b; c.b = pick(o); c.leg = 0; if (Math.random() < .2) c.wait = 2; }
      else c.leg = 1;
    }
  }
  const span = c => hyp(NODES[c.a].x - NODES[c.b].x, NODES[c.a].z - NODES[c.b].z);
  // 員警看不看得到玩家；fov 為 false 時四面八方
  function canSee(c, s, range, fov) {
    const dx = s.x - c.x, dz = s.z - c.z, d = hyp(dx, dz);
    if (d > range) return false;
    if (fov && d > 2.2 && Math.abs(wrap(yawTo(dx, dz) - c.look)) > HALF) return false;
    return clear(c.x, c.z, s.x, s.z, 0, s.mode !== 'drive' && s.y < 1.45);
  }
  function startChase(c, s) {
    const fresh = state !== 'chase';
    for (const o of cops) if (o === c || o.live && hyp(o.x - s.x, o.z - s.z) < 25) if (o.mode !== 'chase') { o.mode = 'chase'; o.wait = o === c ? 1.3 : 2; o.unseen = 0; o.age = 0; o.lx = s.x; o.lz = s.z; o.hx = 0; o.hz = 0; o.rt = 0; o.near = 0; o.knows = false; }
    if (fresh) { state = 'chase'; detect = 1; hideIn = 0; say('chase'); }
  }
  function endChase() {
    for (const c of cops) if (c.mode === 'chase') { c.mode = 'search'; c.t = 6; c.cx = c.lx; c.cz = c.lz; c.cool = 3; c.riding = false; c.rt = 0; c.sp = null; }
    detect = 0; state = 'alert'; say('lost');
  }
  function alarm(s, e) {
    say('alarm'); if (!active(s)) return;
    const tx = e ? e.x : s.x, tz = e ? e.z : s.z;
    let c = cops.filter(o => o.live).reduce((a, o) => !a || hyp(o.x - tx, o.z - tz) < hyp(a.x - tx, a.z - tz) ? o : a, null); if (!c) return;
    const d = hyp(c.x - tx, c.z - tz);
    if (d > 45 && !visibleToPlayer(c.x, c.z)) { // 太遠：改從看不到的路邊趕來
      let best = null, bs = 1e9;
      for (let a = 0; a < NODES.length; a++) for (const b of LINKS[a]) for (const k of [.2, .35, .5, .65, .8]) { const p = lane(a, b, k), n = hyp(p.x - tx, p.z - tz); if (n < 26 || Math.abs(n - 36) > bs || visibleToPlayer(p.x, p.z)) continue; bs = Math.abs(n - 36); best = p; }
      if (best) { c.x = best.x; c.z = best.z; c.yaw = best.yaw; }
    }
    hideIn = 6; state = 'alert';
    // 繞著車子看：停在車旁
    const ox = e ? e.x : s.x, oz = e ? e.z : s.z;
    c.mode = 'respond'; c.cx = ox; c.cz = oz; c.rt = 0; c.riding = true; c.wait = 0; c.sp = null;
    c.speed = clamp((path(c.x, c.z, ox, oz).length + 2) / 6, 3.5, 13);
  }
  // 已經有人報警、員警在找的時候又弄出聲音：最近的那位掉頭過來，搜索時間重算
  function lure(e) {
    const c = cops.filter(o => o.live && o.mode !== 'guard').reduce((a, o) => !a || hyp(o.x - e.x, o.z - e.z) < hyp(a.x - e.x, a.z - e.z) ? o : a, null); if (!c) return;
    c.mode = 'respond'; c.cx = e.x; c.cz = e.z; c.rt = 0; c.riding = true; c.wait = 0; c.sp = null; c.speed = clamp((path(c.x, c.z, e.x, e.z).length + 2) / 6, 3.5, 13); hideIn = 6; state = 'alert'; ev.push({ type: 'again', text: '員警聽到聲音了，往這邊繞回來！' });
  }
  // 逃進車廠：一位員警站在門口守著；走出去就接著追。剛讀檔時路上還沒有員警，要先生一位
  function post(x, z) {
    const c = cops.find(c => c.live && c.mode === 'guard') || cops.find(c => c.live) || cops[0] || makeCop(); c.live = true; showCop(c, true);
    c.mode = 'guard'; c.x = x; c.z = z; c.yaw = 0; c.riding = false; c.path = []; c.wait = 0; c.unseen = 0; c.bike.visible = false; return c;
  }
  function guard(x, z) { clearChase(); post(x, z); state = 'alert'; }
  function resume(s, x, z) {
    const c = cops.find(c => c.live && c.mode === 'guard') || post(x, z); c.mode = 'patrol'; c.cool = 0; state = 'alert'; startChase(c, s);
  }
  function searchPoint(c) {
    for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, r = 2.5 + Math.random() * 4, x = c.cx + Math.sin(a) * r, z = c.cz + Math.cos(a) * r; if (!grid[cell(x, z)]) return { x, z }; }
    return { x: c.x, z: c.z };
  }
  const active = s => { const t = s.time % 1440; return t >= 1140 || t < 300; };

  function thresholdOf(s) {
    const e = s.target || near({ x: s.x, z: s.z }, 8); if (!e) return null;
    return { e, thr: (s.time >= e.sleepAt || s.time % 1440 < 300 ? .72 : .45) - (e.value === 3 ? .07 : e.value === 2 ? .03 : 0) };
  }
  function tickNoise(dt, s) {
    const n = thresholdOf(s), over = n && noise >= n.thr && s.mode !== 'safe' && s.mode !== 'hide';
    limit = n ? n.thr : 0;
    if (!warn) { if (over) { warn = { t: 0, low: 0 }; say('warn'); } }
    else {
      warn.t += dt; warn.low = over ? 0 : warn.low + dt;
      if (warn.low > .45) warn = null;
      else if (warn.t >= 1.2 && over) { warn = null; if (state === 'calm') { noise = 0; alarm(s, n.e); } else if (state === 'alert') { noise = 0; lure(n.e); } }
    }
    noise = Math.max(0, noise - dt * .55);
  }

  function copTick(c, s, dt) {
    const dist = hyp(s.x - c.x, s.z - c.z);
    c.cool = Math.max(0, (c.cool || 0) - dt);
    if (c.mode === 'guard') return; // 站在車廠門口等你出來
    if (c.mode === 'chase') {
      c.age += dt;
      const driving = s.mode === 'drive';
      let sees = s.mode !== 'safe' && (s.mode !== 'hide' || c.knows) && (canSee(c, s, 32, false) || dist < 3 && s.mode !== 'hide');
      c.sees = sees;
      if (sees) { c.hx = s.x - c.lx; c.hz = s.z - c.lz; const n = hyp(c.hx, c.hz); if (n > 0) { c.hx /= n; c.hz /= n; } c.lx = s.x; c.lz = s.z; c.unseen = 0; }
      else c.unseen += dt;
      c.riding = driving;
      if (c.wait > 0) { c.wait -= dt; c.yaw += wrap(yawTo(s.x - c.x, s.z - c.z) - c.yaw) * Math.min(1, dt * 6); }
      else {
        // 看不到就追到最後看到的地方，再往那個方向找一下
        const tx = c.knows ? s.x : sees ? s.x : c.unseen < 1.2 ? c.lx : c.lx + c.hx * 5, tz = c.knows ? s.z : sees ? s.z : c.unseen < 1.2 ? c.lz : c.lz + c.hz * 5;
        moveTo(c, tx, tz, driving ? 13 : 5 * (c.age > 15 ? .84 : 1), dt);
      }
      const d = hyp(s.x - c.x, s.z - c.z);
      if (driving) { c.near = Math.abs(s.speed) < 2 && d < 4 ? c.near + dt : 0; if (c.near >= 1.5) return 'caught'; }
      else if (d < 1.3 && s.mode !== 'safe' && (s.mode !== 'hide' || c.knows) && c.wait <= 0 && clear(c.x, c.z, s.x, s.z, 0, false)) return 'caught';
      return;
    }
    // 是否起疑
    const sus = s.mode === 'steal' ? 1 : s.mode === 'drive' && s.hotCar ? .9 : s.mode === 'walk' && state === 'alert' && dist < 10 ? .8 : s.mode === 'walk' && s.carrying > 0 && dist < 6 ? .8 : 0; // 剛有人報警時，站在附近也可疑
    c.sees = !!sus && !c.cool && canSee(c, s, RANGE, true);
    if (c.sees) {
      detect = Math.min(1, detect + dt * (.5 + .8 * (1 - dist / RANGE)) * sus * (1 + s.heat / 250));
      if (detect >= 1) return startChase(c, s);
      if (detect > .25) { // 停下來盯著看
        if (!spotted) { spotted = true; ev.push({ type: 'warn', text: pick(SAY.spot) }); }
        c.yaw += wrap(yawTo(s.x - c.x, s.z - c.z) - c.yaw) * Math.min(1, dt * 3); return;
      }
    }
    if (c.mode === 'respond') {
      if (moveTo(c, c.cx, c.cz, c.speed, dt) || hyp(c.x - c.cx, c.z - c.cz) < 3.6) { c.mode = 'search'; c.t = 9; c.riding = false; c.sp = null; }
    } else if (c.mode === 'search') {
      c.t -= dt;
      if (!c.sp || moveTo(c, c.sp.x, c.sp.z, 2, dt)) { c.sp = searchPoint(c); c.rt = 0; c.look_ = 1.2; }
      if (c.t <= 0) toPatrol(c);
    } else patrol(c, dt);
  }

  function drawCop(c, dt, s) {
    const moved = hyp(c.x - c.g.position.x, c.z - c.g.position.z), moving = moved > dt * .5 && moved < 2;
    c.g.position.set(c.x, c.riding ? .06 : .02, c.z); c.g.rotation.y = c.yaw;
    c.walk += dt * (moving && !c.riding ? 9 : 0);
    const sw = moving && !c.riding ? Math.sin(c.walk) * .6 : 0;
    c.legs[0].rotation.x = c.riding ? -1.25 : sw; c.legs[1].rotation.x = c.riding ? -1.25 : -sw;
    // 剛下車：車子往旁邊停，人才不會卡在車裡
    if (c.rode && !c.riding) { c.bike.position.x += Math.cos(c.yaw) * .75; c.bike.position.z -= Math.sin(c.yaw) * .75; }
    c.rode = c.riding;
    if (!c.B) dressBike(c);
    const seated = c.riding && c.B && c.who.model; if (c.B) { if (c.riding && moved < 2) c.B.roll(moved); if (c.parked !== !c.riding) c.B.park(c.parked = !c.riding); }
    if (c.B && c.who.model) { c.seat ??= makeSeat(c.who.model, c.turn); if (seated) { c.g.position.y = 0; c.man.position.set(0, 0, 0); c.g.updateMatrixWorld(true); } c.seat(seated); }
    if (!seated) c.man.position.set(0, c.riding ? .06 : Math.abs(sw) * .06, c.riding ? .2 : 0);
    if (c.who.model && !seated) {
      c.man.position.y = c.riding ? .03 : .05; c.who.tick(T, moving && !c.riding, false);
      if (c.riding) c.who.strike({ lean: .12, thigh: -1.22, shin: -.12, spread: .2, drop: .03, arms: [[-.95, -.12, .25], [-.95, .12, .25]] });
      else if (c.mode !== 'chase') c.who.strike({ arms: [[-.75, 0, .55], null] });
    }
    // 下車時機車停在原地
    if (c.riding) { c.bike.position.set(c.x, 0, c.z); c.bike.rotation.y = c.yaw; }
    else if (c.bike.visible && hyp(c.bike.position.x - c.x, c.bike.position.z - c.z) > 45) c.bike.visible = false;
    if (c.riding) c.bike.visible = true;
    const chasing = c.mode === 'chase';
    c.bang.visible = chasing || (c.sees && detect > .25); c.bang.material.color.setHex(chasing ? 0xff3020 : 0xffd83a); c.bang.rotation.y = -c.yaw; c.bang.scale.setScalar(1 + Math.sin(T * 10) * .12);
    c.lamps.forEach((l, i) => { l.material.emissiveIntensity = chasing || c.mode === 'respond' ? (Math.sin(T * 12 + i * Math.PI) > 0 ? 2.2 : .1) : .15; });
    // 手電筒：左右掃，照不穿牆
    c.look = c.yaw + (chasing || c.sees ? 0 : Math.sin(T * 1.4 + c.seed) * (c.mode === 'search' ? .7 : .26));
    c.fan.material.color.setHex(chasing ? 0xff7050 : 0xffe9a0);
    if ((frame + c.ph) % 3 && moved < 2) return;
    const P = c.fan.geometry.attributes.position, near = W.col.filter(b => b.x1 > c.x - RANGE && b.x0 < c.x + RANGE && b.z1 > c.z - RANGE && b.z0 < c.z + RANGE).concat(carBoxes.filter(b => hyp((b.x0 + b.x1) / 2 - c.x, (b.z0 + b.z1) / 2 - c.z) < RANGE + 3));
    P.setXYZ(0, c.x, .15, c.z);
    for (let i = 0; i < RAYS; i++) {
      const a = c.look - HALF + 2 * HALF * i / (RAYS - 1), dx = -Math.sin(a) * RANGE, dz = -Math.cos(a) * RANGE; let t = 1;
      for (const b of near) { const h = hits(b, c.x, c.z, dx, dz, 0); if (h < t) t = h; }
      P.setXYZ(i + 1, c.x + dx * t, .15, c.z + dz * t);
    }
    P.needsUpdate = true;
  }
  const showCop = (c, on) => { c.g.visible = c.fan.visible = on; c.bike.visible = on && c.bike.visible; };

  // ===== 主迴圈 =====
  function tick(dt, s) {
    ev.length = 0; frame++;
    lod(s.x, s.z);
    for (const e of list) {
      const asleep = !e.gone && active(s) && (s.time >= e.sleepAt || s.time % 1440 < 300), d = hyp(e.x - s.x, e.z - s.z), told = s.known && s.known[e.id] >= 2;
      e.z3.visible = asleep && told && d < 45;
      if (asleep && !told && d < 4.5 && !s.paused && !e.snored) { e.snored = true; ev.push({ type: 'snore', text: '好像聽到打呼聲……車主睡了？' }); } else if (d > 9) e.snored = false;
    }
    if (s.paused) return [];
    T += dt; const prev = last; last = { x: s.x, z: s.z };
    const on = active(s), want = on ? (s.heat < 30 ? 1 : s.heat < 65 ? 2 : 3) : 0;
    if (!on && state === 'chase') endChase();
    while (cops.filter(c => c.live).length < want) { const c = cops.find(c => !c.live) || makeCop(); c.live = true; c.x = 1e4; spawn(c); c.bike.visible = true; showCop(c, true); }
    for (const c of cops) if (c.live && cops.filter(c => c.live).length > want && (!on || (c.mode === 'patrol' && !visibleToPlayer(c.x, c.z)))) { c.live = false; showCop(c, false); }
    // 剛躲進去的那一刻：被看著就躲不掉
    const isHide = s.mode === 'hide';
    if (isHide && !hidden) for (const c of cops) if (c.live && c.mode === 'chase') c.knows = c.unseen < .25 && hyp(c.x - prev.x, c.z - prev.z) < 9;
    if (!isHide) for (const c of cops) c.knows = false;
    hidden = isHide;
    if (locked) { for (const c of cops) if (c.live) drawCop(c, dt, s); return []; }
    tickNoise(dt, s);
    if (hideIn > 0) hideIn = Math.max(0, hideIn - dt);
    let caught = false;
    for (const c of cops) if (c.live) { if (copTick(c, s, dt) === 'caught') caught = true; drawCop(c, dt, s); }
    const chasing = cops.filter(c => c.live && c.mode === 'chase');
    if (caught) { locked = true; say('caught'); hideIn = 0; detect = 0; }
    else if (chasing.length) {
      state = 'chase'; detect = 1;
      const best = Math.min(...chasing.map(c => c.unseen)), far = Math.min(...chasing.map(c => hyp(c.x - s.x, c.z - s.z))), age = Math.max(...chasing.map(c => c.age));
      if (best > 6 || far > 55 || (s.mode === 'safe' && best > 1.5) || age > 34) endChase();
    } else {
      if (!cops.some(c => c.live && c.sees)) detect = Math.max(0, detect - dt * .5);
      if (!detect) spotted = false;
      state = hideIn > 0 || cops.some(c => c.live && ['respond', 'search', 'guard'].includes(c.mode)) ? 'alert' : 'calm';
    }
    return ev.slice();
  }

  function clearChase() {
    locked = false; noise = detect = hideIn = 0; warn = null; spotted = false; state = 'calm';
    for (const c of cops) if (c.live) { c.unseen = 0; c.sees = false; c.cool = 3; spawn(c); c.bike.visible = true; }
  }
  const near = (p, r = Infinity) => { let best = null; for (const e of list) { if (e.gone) continue; const d = hyp(e.x - p.x, e.z - p.z); if (d <= r) { r = d; best = e; } } return best; };
  function take(e, id) {
    if (!e.taken.includes(id)) e.taken.push(id);
    if (e.car) hidePart(e.car, id);
    if (!e.gone) setProxy(e);
  }
  function remove(e) { e.gone = true; unfull(e); e.holder.visible = false; e.z3.visible = false; restamp(); }
  function release(e) { // 整台開走：把完整車交給呼叫者（之後由呼叫者 dispose）
    const car = full(e); if (!car) return null; car.root.userData.cast.forEach(o => o.castShadow = true); scene.add(car.root); e.car = null; e.gone = true; e.holder.visible = false; e.z3.visible = false; restamp(); return car;
  }
  const save = () => ({ day, list: list.map(e => ({ id: e.id, x: e.x, z: e.z, yaw: e.yaw, spec: { ...e.spec }, value: e.value, owner: e.owner, sleepAt: e.sleepAt, place: e.place, taken: [...e.taken], gone: e.gone })) });
  function load(data, d) {
    if (!data || data.day !== d || !Array.isArray(data.list)) return false;
    clearList(); day = d; data.list.forEach(addEntry); restamp(); clearChase(); return true;
  }
  function dispose() {
    clearList(); root.removeFromParent();
    root.traverse(o => o.geometry && !o.isSprite && o.geometry.dispose()); Object.values(tpl).forEach(t => { t.paint.dispose(); t.rest.dispose(); });
    for (const c of colliders) { const i = W.col.indexOf(c); if (i >= 0) W.col.splice(i, 1); }
    cops.length = 0;
  }
  return {
    newDay, list, near, take, remove, release, save, load, hides, tick, clearChase, dispose,
    remap() { base.fill(0); for (const b of W.col) stamp(base, b.x0 - .35, b.x1 + .35, b.z0 - .35, b.z1 + .35); restamp(); },
    full: e => full(e),
    cars() { if (carsDirty) { carsCache = list.filter(e => !e.gone).map(e => e.box); carsDirty = false; } return carsCache; },
    addNoise: n => { noise = clamp(noise + n, 0, 1); }, guard, resume,
    get limit() { return limit; },
    get noise() { return noise; }, get state() { return state; }, get detect() { return detect; }, get hideIn() { return hideIn; },
    get cops() { return cops.filter(c => c.live).map(c => ({ x: c.x, z: c.z, yaw: c.look, chasing: c.mode === 'chase' })); },
    _t: { cops, path, clear, push, candidates, carRect, grid, cell },
  };
}
