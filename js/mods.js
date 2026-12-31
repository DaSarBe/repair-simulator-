// 外觀改裝：輪框、尾翼、排氣管、烤漆。原廠件只是藏起來，切回原廠就原封不動
import * as THREE from 'three';
import { rbox, std, Batch, TAU } from './util.js';
import { MODS } from './data.js';
import { MAT } from './car.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), SIDE = new THREE.Matrix4();
// 同一款改裝件用頂點顏色合併成一個模型，省 draw call
const rimM = std(0xffffff, .34, .25, { vertexColors: true }), metalM = std(0xffffff, .24, .6, { vertexColors: true });

const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
function put(b, geo, color, m = SIDE) { b.add(geo, color, m); geo.dispose(); }
const box = (b, c, w, h, d, x, y, z, rx, ry, rz) => put(b, new THREE.BoxGeometry(w, h, d), c, at(x, y, z, rx, ry, rz));
const round = (b, c, w, h, d, r, x, y, z, rx, ry, rz) => put(b, rbox(w, h, d, r), c, at(x, y, z, rx, ry, rz));
// 圓柱：axis = 'x' | 'y' | 'z'，r1 是正方向那一端
function cyl(b, c, r1, r2, len, x, y, z, axis = 'y', seg = 16, open = false) {
  const g = new THREE.CylinderGeometry(r1, r2, len, seg, 1, open);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2);
  put(b, g, c, at(x, y, z));
}
// 兩點之間的圓管
function rod(b, c, p, q, r, seg = 8) {
  const d = q.clone().sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), seg), m = new THREE.Matrix4();
  m.compose(p.clone().addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1)); put(b, g, c, m);
}
// 輪面上的環（朝 x 軸）
const hoop = (b, c, r, t, x, seg = 32) => { const g = new THREE.TorusGeometry(r, t, 6, seg); g.rotateY(Math.PI / 2); put(b, g, c, at(x, 0, 0)); };
// 尾管口的環（朝後）
const lipZ = (b, c, r, t, x, y, z) => put(b, new THREE.TorusGeometry(r, t, 8, 24), c, at(x, y, z));
// 輪面上的擠出形狀：shape 的 x→車寬方向的切面，擠出厚度在 x0..x1（朝外）
function plate(b, color, pts, x0, x1, k, rot = 0) {
  const s = new THREE.Shape(pts.map(([r, t]) => new THREE.Vector2(Math.sin(t + rot) * r, Math.cos(t + rot) * r)));
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x0, 0, 0);
  if (k < 0) g.rotateY(Math.PI); put(b, g, color);
}
const polar = (r, t, x) => V(x, Math.cos(t) * r, Math.sin(t) * r);

// ===== 輪框：k = 左右側（外側 x 方向），r = 輪胎半徑。螺絲圈（半徑 .095 以內）不可超過 x = .074 =====
const RIMS = {
  star(b, k, r) { // 金黃五芒星
    const o = r * .655, pts = [];
    for (let i = 0; i < 10; i++) pts.push([i % 2 ? .108 : o, i / 10 * TAU]);
    plate(b, 0xffc61a, pts, .05, .072, k);
    plate(b, 0xd2281f, pts.map(([q, t]) => [q === o ? o * .8 : .1, t]), .066, .078, k);
    cyl(b, 0x24282d, .106, .106, .03, k * .06, 0, 0, 'x', 24);
    hoop(b, 0xffc61a, r * .66, .02, k * .08);
    for (let i = 0; i < 5; i++) { const p = polar(r * .66, i / 5 * TAU, k * .092); put(b, new THREE.IcosahedronGeometry(.022, 1), 0xfff3b0, at(p.x, p.y, p.z)); }
  },
  mesh(b, k, r) { // 蜘蛛網＋一隻蜘蛛
    const o = r * .65, n = 12, white = 0xf4f6f2;
    for (let i = 0; i < n; i++) { const t = i / n * TAU; rod(b, white, polar(.1, t, k * .07), polar(o, t, k * .082), .0075, 6); }
    for (const f of [.3, .66]) { const q = .11 + (o - .11) * f, x = k * (.072 + f * .01); for (let i = 0; i < n; i++) rod(b, white, polar(q, i / n * TAU, x), polar(q, (i + 1) / n * TAU, x), .0065, 5); }
    cyl(b, 0x24282d, .106, .106, .03, k * .06, 0, 0, 'x', 24);
    hoop(b, 0xd2281f, r * .66, .019, k * .08);
    const s = polar(o * .76, TAU * .09, k * .097);
    put(b, new THREE.IcosahedronGeometry(.03, 1), 0x0b0b0c, at(s.x, s.y, s.z)); put(b, new THREE.IcosahedronGeometry(.018, 1), 0xd2281f, at(s.x, s.y + .032, s.z));
    for (const q of [-1, 1]) for (let i = 0; i < 4; i++) rod(b, 0x0b0b0c, s, V(s.x - k * .008, s.y + .038 - i * .028, s.z + q * .056), .0045, 5);
  },
  fan(b, k, r) { // 阿嬤家那台電風扇：三片藍葉片加鐵網罩
    const o = r * .63, wire = 0xe9eef0;
    for (let i = 0; i < 3; i++) plate(b, 0x6fe3ff, [[.095, -.35], [o * .7, -.34], [o * .95, -.08], [o, .3], [o * .93, .68], [o * .66, .9], [.095, .5]], .06, .074, k, i / 3 * TAU);
    cyl(b, 0x12333d, .104, .104, .03, k * .06, 0, 0, 'x', 24);
    hoop(b, wire, r * .42, .0035, k * .097, 28);
    for (let i = 0; i < 8; i++) { const t = (i + .5) / 8 * TAU; rod(b, wire, polar(.108, t, k * .097), polar(r * .66, t, k * .092), .0035, 5); }
    hoop(b, wire, .108, .006, k * .095, 24);
    hoop(b, 0xf4f6f2, r * .66, .019, k * .082);
  },
};
function rimMesh(id, k, r) { const b = new Batch(); RIMS[id](b, k, r); cyl(b, 0x1c1f23, .03, .03, .03, k * .08, 0, 0, 'x'); return b.build(rimM); }

// ===== 尾翼：原點在安裝面中央，底座與螺絲在 z = .125，其他造型一律不超過 z = .07 才不會擋到 =====
const WINGS = {
  duck(b, w, p) { // 翹屁股鴨尾
    round(p, 0xffffff, w - .12, .05, .2, .022, 0, .045, -.05, .1);
    round(p, 0xffffff, w - .16, .045, .15, .02, 0, .112, .0, -.62);
    box(b, 0x141416, w - .2, .018, .03, 0, .157, .055, -.62);
    for (const k of [-1, 1]) round(b, 0x141416, .03, .09, .18, .012, k * (w / 2 - .075), .085, -.035);
  },
  gt(b, w, p) { // 曬衣架：高腳大翼面，上面晾著毛巾跟四角褲
    for (const k of [-1, 1]) {
      rod(b, 0xc9ced3, V(k * .41, .01, .04), V(k * .41, .4, -.06), .022, 10);
      round(b, 0xd2281f, .035, .2, .3, .012, k * (w / 2 + .07), .42, -.075);
      box(b, 0xffd83a, .042, .035, .24, k * (w / 2 + .07), .43, -.075);
    }
    round(p, 0xffffff, w + .12, .035, .22, .015, 0, .42, -.08, .14);
    rod(b, 0xc9ced3, V(-w / 2, .47, .045), V(w / 2, .47, .045), .008);
    for (const k of [-1, 1]) rod(b, 0xc9ced3, V(k * w / 2, .41, .025), V(k * w / 2, .47, .045), .008);
    box(b, 0xf3f1e8, .2, .17, .012, -.26, .39, .058); box(b, 0x1556a6, .2, .022, .016, -.26, .345, .058);
    box(b, 0xe2417f, .19, .06, .012, .22, .448, .058); for (const k of [-1, 1]) box(b, 0xe2417f, .08, .09, .012, .22 + k * .055, .376, .058);
    for (const x of [-.33, -.19, .15, .29]) box(b, 0xffd83a, .022, .045, .03, x, .48, .048);
  },
  double(b, w, p) { // 雙層便當：兩片翼面夾著菜色
    const half = w / 2 - .03;
    for (const k of [-1, 1]) { round(b, 0xc9ced3, .03, .4, .09, .012, k * half, .22, -.05); round(b, 0xc9ced3, .08, .016, .07, .006, k * (half - .03), .03, -.02); }
    for (const y of [.17, .35]) { round(p, 0xffffff, w, .032, .2, .014, 0, y, -.06, .1); box(b, 0xc9ced3, w, .016, .016, 0, y + .02, .045); }
    rod(b, 0xc9ced3, V(-half, .42, -.05), V(half, .42, -.05), .014);
    // 上層放飯
    const rice = new THREE.SphereGeometry(.1, 16, 8, 0, TAU, 0, Math.PI / 2); rice.scale(1.3, .75, .9); put(b, rice, 0xfffdf2, at(-.24, .366, -.06));
    put(b, new THREE.IcosahedronGeometry(.024, 1), 0xc8201c, at(-.24, .448, -.06));
    round(b, 0xb26a24, .22, .045, .12, .02, .2, .392, -.06, 0, .35); box(b, 0xf4e2b8, .22, .012, .035, .2, .418, -.06, 0, .35);
    // 下層放菜
    cyl(b, 0xc58a3c, .055, .055, .035, -.28, .205, -.05); cyl(b, 0xffd83a, .02, .02, .038, -.28, .207, -.05);
    for (let i = 0; i < 6; i++) put(b, new THREE.IcosahedronGeometry(.034, 0), i % 2 ? 0x2f9a4a : 0x57b84a, at(-.06 + i * .032, .212, -.05 + (i % 3 - 1) * .035));
    for (let i = 0; i < 3; i++) box(b, 0xf08a24, .09, .025, .025, .26, .2 + i * .006, -.09 + i * .04, 0, .3);
  },
};
// ===== 排氣管：原點在原廠管位置，吊架與螺絲在上方 y >= .07，管子都要壓在下面 =====
const PIPES = {
  cannon(b) { // 大砲管
    cyl(b, 0x3a3f45, .05, .05, .14, 0, -.01, -.06, 'z');
    cyl(b, 0x50575f, .095, .075, .34, 0, -.04, .12, 'z', 24, true);
    cyl(b, 0x0b0b0c, .07, .07, .01, 0, -.04, .22, 'z', 24);
    lipZ(b, 0xe8edf0, .097, .017, 0, -.04, .29);
    for (const [z, r] of [[-.03, .08], [.1, .088]]) lipZ(b, 0xffc61a, r, .012, 0, -.04, z);
  },
  twin(b) { // 雙出：兩支燒藍的斜口管
    round(b, 0x50575f, .27, .09, .14, .04, 0, -.03, -.05);
    for (const k of [-1, 1]) {
      const x = k * .085;
      cyl(b, 0xe8edf0, .062, .062, .2, x, -.03, .1, 'z', 20, true);
      cyl(b, 0x3b6fd4, .068, .064, .08, x, -.03, .22, 'z', 20, true);
      cyl(b, 0x0b0b0c, .05, .05, .008, x, -.03, .2, 'z', 20);
      lipZ(b, 0x8fc4ff, .065, .009, x, -.03, .26); lipZ(b, 0xc9853a, .065, .007, x, -.03, .18);
    }
  },
  whistle(b) { // 笛音管：一支塞在車尾的直笛
    const y = -.035, ivory = 0xf6ecd2;
    cyl(b, 0x50575f, .034, .034, .1, 0, -.01, -.03, 'z');
    cyl(b, ivory, .04, .04, .38, 0, y, .2, 'z', 20);
    cyl(b, ivory, .074, .04, .09, 0, y, .435, 'z', 24, true); lipZ(b, 0x8a4b2a, .074, .009, 0, y, .48);
    cyl(b, 0x0b0b0c, .034, .034, .006, 0, y, .4, 'z', 20);
    for (const z of [.05, .34]) cyl(b, 0x8a4b2a, .048, .048, .028, 0, y, z, 'z', 20);
    for (let i = 0; i < 6; i++) cyl(b, 0x141416, .013, .013, .008, 0, y + .04, .09 + i * .042);
  },
};

// 產生改裝件（wing 會有隨車色的部分，paintM 沒給就用紅色展示）
function build(slot, id, w, paintM) {
  const g = new THREE.Group(), b = new Batch(), p = new Batch();
  if (slot === 'wing') WINGS[id](b, w, p); else PIPES[id](b);
  g.add(b.build(metalM));
  if (p.p.length) { const m = p.build(paintM || std(0xc8201c, .25, .15)); m.geometry.deleteAttribute('color'); g.add(m); }
  return g;
}
const free = o => { o.removeFromParent(); o.traverse(m => m.geometry && m.geometry.dispose()); };
const has = (slot, id) => !!(id && MODS[slot].items[id]);

// 點擊範圍與黃框跟著新造型調整（用零件自己的座標算，拆下來放著也不會算錯）
function refit(p) {
  const bb = new THREE.Box3(), tmp = new THREE.Box3();
  const walk = (o, m) => {
    for (const c of o.children) { if (!c.visible) continue; c.updateMatrix(); const cm = m.clone().multiply(c.matrix); if (c.geometry) { c.geometry.computeBoundingBox(); bb.union(tmp.copy(c.geometry.boundingBox).applyMatrix4(cm)); } walk(c, cm); }
  };
  walk(p.group, new THREE.Matrix4());
  const s = bb.getSize(V(0, 0, 0)), c = bb.getCenter(V(0, 0, 0)).add(p.home.p), g = new THREE.BoxGeometry(s.x, s.y, s.z);
  p.pick.geometry.dispose(); p.pick.geometry = g; p.ghost.geometry.dispose(); p.ghost.geometry = new THREE.EdgesGeometry(g);
  p.pick.position.copy(c); p.ghost.position.copy(c);
}

export function applyMods(car, mods = {}) {
  const now = car.mods || (car.mods = { rim: null, wing: null, pipe: null, paint: null }), id = s => has(s, mods && mods[s]) ? mods[s] : null;
  const added = car.modded || (car.modded = { rim: [], wing: null, pipe: null });
  if (id('rim') !== now.rim) {
    added.rim.forEach(free); added.rim = [];
    car.rims.forEach(w => {
      w.stock.forEach(m => m.visible = !id('rim'));
      if (id('rim')) { const m = rimMesh(id('rim'), w.side, w.r); w.group.add(m); added.rim.push(m); }
    });
  }
  for (const s of ['wing', 'pipe']) {
    if (id(s) === now[s]) continue;
    const p = car.parts[s]; if (added[s]) free(added[s]); added[s] = null;
    for (const m of p.group.children) if (!m.userData.base) m.visible = !id(s);
    if (id(s)) p.group.add(added[s] = build(s, id(s), car.W - .34, car.paint[0]));
    refit(p);
  }
  paintCar(car, id('paint') ? MODS.paint.items[id('paint')].color : car.spec.color);
  for (const s in now) now[s] = id(s);
}

// 烤漆換色：可以每一格呼叫做漸變（hex 也可傳 THREE.Color）
export function paintCar(car, hex) { car.paint.forEach(m => m.color.set(hex)); if (car.bay) car.bay.color.set(hex).multiplyScalar(.8); }

// 單獨展示用（電腦商店、手上拿著）：原點在零件安裝處；烤漆沒有模型，回傳 null
export function modGroup(slot, id) {
  if (!has(slot, id) || slot === 'paint') return null;
  if (slot !== 'rim') return build(slot, id, 1.35);
  const r = .31, g = new THREE.Group(), tire = new THREE.Mesh(new THREE.TorusGeometry(r * .83, r * .17, 10, 28), MAT.rubber);
  tire.rotation.y = Math.PI / 2; g.add(tire, rimMesh(id, 1, r)); return g;
}
