// 員警的巡邏機車：用「山頁 進站」的模型改成白底藍線，再加警用配備（擋風鏡、護桿、後箱、警示燈桿、無線電）。
// 配備全部用程式做，不必多下載一台車。進站的模型載不到時回傳 null，heist.js 就繼續用方塊車
import * as THREE from 'three';
import { bikeKit, poseRider, addHelmet } from './bike.js';
import { rbox, canvasTex, FONT } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), BLUE = 0x1a4fa8, WHITE = 0xf1f3f2, DARK = 0x1c1f23;
const BASE = ['body', 'oilcap', 'seat', 'sidecap', 'cover', 'drain', 'bars', 'fork', 'caliper', 'shoes', 'plugcap'], WHEELS = [['frontwheel'], ['rearwheel', 'reartire']];
const SKIP = /^tx_(model|sticker|wear)$/;
const keep = o => { o.dispose = () => {}; return o; }; // 每台共用
let made = null;

// 把一串 { geo, color?, rough, metal, at } 併成一個（顏色和粗糙度寫在頂點）。原本就有頂點色的沿用，螢光綠線換成警車藍
function weld(list) {
  const P = [], N = [], C = [], R = [], c = new THREE.Color(), blue = new THREE.Color(BLUE), v = V(0, 0, 0);
  for (const { geo, color, rough = .5, metal = 0, at } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, vc = color == null && g.attributes.color, rm = g.attributes.rm; if (color != null) c.set(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (at) v.add(at); P.push(v.x, v.y, v.z); N.push(n.getX(i), n.getY(i), n.getZ(i));
      if (vc) { const r = vc.getX(i), q = vc.getY(i), b = vc.getZ(i); if (q > .45 && b < q * .45 && r < q * 1.02) C.push(blue.r, blue.g, blue.b); else C.push(r, q, b); } else C.push(c.r, c.g, c.b);
      if (rm && vc) R.push(rm.getX(i), rm.getY(i)); else R.push(rough, metal);
    }
  }
  const o = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['rm', R, 2]]) o.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); o.computeBoundingSphere(); return keep(o);
}
const tube = (pts, r = .012, n = 28) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .25), n, r, 8);
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));

function gear() { // 警用配備（車身座標，車頭 -z）
  const L = [], add = (geo, color, rough, metal) => L.push({ geo, color, rough, metal }), box = (w, h, d, r, x, y, z, c, ro, me, rx, ry, rz) => add(put(rbox(w, h, d, r), x, y, z, rx, ry, rz), c, ro, me);
  const rod = (r, h, x, y, z, c, ro, me, rx, ry, rz) => add(put(new THREE.CylinderGeometry(r, r, h, 14), x, y, z, rx, ry, rz), c, ro, me);
  // 後箱：白箱、藍腰帶、黑蓋縫、鎖
  box(.42, .29, .36, .05, 0, 1.135, .76, WHITE, .3); box(.428, .075, .368, .02, 0, 1.085, .76, BLUE, .35); box(.426, .012, .366, .005, 0, 1.205, .76, DARK, .8);
  box(.05, .028, .014, .006, 0, 1.217, .945, 0xb9c0c5, .3, .8); box(.3, .035, .3, .01, 0, .975, .74, DARK, .7);
  for (const s of [-1, 1]) { add(tube([[s * .12, .97, .62], [s * .13, .93, .5], [s * .12, .86, .42]], .011, 10), 0x2a2e33, .4, .6); add(tube([[s * .12, .97, .84], [s * .12, .90, .80], [s * .1, .82, .72]], .011, 10), 0x2a2e33, .4, .6); }
  // 警示燈桿和燈座
  add(tube([[.245, .93, .83], [.25, 1.1, .9], [.245, 1.3, .92], [.245, 1.6, .92]], .0115, 16), 0xc9ced2, .25, .9); box(.05, .03, .05, .008, .225, .96, .84, DARK, .6);
  box(.30, .035, .09, .012, .12, 1.615, .92, DARK, .5); box(.018, .085, .07, .005, .12, 1.665, .92, DARK, .5);
  // 前護桿、踏板兩側的護桿
  for (const s of [-1, 1]) { add(tube([[s * .17, .35, -.36], [s * .31, .38, -.34], [s * .345, .52, -.36], [s * .32, .68, -.40], [s * .2, .72, -.44]], .013), 0xd3d9dd, .18, .95); add(tube([[s * .2, .32, .36], [s * .31, .33, .38], [s * .33, .42, .46], [s * .29, .50, .56], [s * .18, .52, .6]], .012), 0xd3d9dd, .18, .95); }
  // 前警示燈座、無線電
  for (const s of [-1, 1]) { box(.085, .03, .06, .008, s * .125, .935, -.575, DARK, .5, 0, .25); }
  box(.055, .1, .035, .008, -.15, 1.06, -.30, 0x15171a, .6, 0, -.35); box(.034, .022, .004, .002, -.15, 1.085, -.285, 0x7fd6a0, .4, 0, -.35); add(tube([[-.168, 1.1, -.32], [-.168, 1.2, -.345], [-.172, 1.27, -.36]], .004, 8), 0x15171a, .7);
  add(tube(Array.from({ length: 28 }, (_, i) => [-.15 + Math.cos(i * 1.25) * .012, 1.0 - i * .0052, -.285 + Math.sin(i * 1.25) * .012]), .0035, 120), 0x15171a, .7);
  // 擋風鏡支架
  for (const s of [-1, 1]) rod(.007, .17, s * .11, 1.13, -.425, 0xaab1b6, .3, .9, .28);
  return L;
}
function screen() { // 透明擋風鏡：往後彎的一片
  const g = new THREE.PlaneGeometry(1, 1, 14, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = p.getY(i) + .5, w = .2 * (1 - .32 * t ** 3) * (.86 + .14 * Math.sin(t * Math.PI)); p.setXYZ(i, u * w, 1.1 + t * .36 - .035 * u * u * t, -.475 + t * .13 + .085 * u * u); }
  g.computeVertexNormals(); return keep(g);
}
const dome = (x, y, z, w, h, d) => { const g = new THREE.CapsuleGeometry(.5, .35, 6, 14); g.rotateZ(Math.PI / 2); g.scale(w / 1.35, h, d); g.translate(x, y, z); return { geo: g, color: 0xffffff, rough: .2 }; };
const sign = (w, h, draw) => { const t = canvasTex(w, h, draw); t.anisotropy = 8; return keep(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); };
const words = (text, color, size, sub) => (g, w, h) => { g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${size}px ${FONT}`; g.fillText(text, w / 2, sub ? h * .36 : h * .53, w - 16); if (sub) { g.font = `700 ${size * .42 | 0}px "Noto Sans TC",sans-serif`; g.fillText(sub, w / 2, h * .82, w - 16); } };

function make() {
  const K = bikeKit('sport'); if (!K) return null; if (made) return made;
  const by = {}, move = (name, base) => { const u = K.units[name]; if (!u) return; const at = u.pos.clone(); if (base) at.sub(base); return u.list.map(e => ({ ...e, at })); };
  for (const n of BASE) for (const e of move(n) || []) if (!SKIP.test(e.k)) (by[e.k] ??= []).push(e);
  const extra = gear(), body = weld([...(by.uber || []), ...extra]), rest = [];
  for (const k in by) if (k !== 'uber') for (const e of by[k]) rest.push(e);
  // 後箱貼字、車尾「巡邏」
  const plane = (w, h, x, y, z, ry, mat) => { const g = new THREE.PlaneGeometry(w, h); put(g, x, y, z, 0, ry); return { geo: keep(g), mat }; };
  const back = sign(512, 192, words('巡邏中', '#1a4fa8', 150)), smile = sign(512, 96, words('違停請微笑', '#ffffff', 74)), side = sign(512, 128, words('大碰分局', '#1a4fa8', 104));
  const signs = [plane(.19, .071, 0, 1.162, .9425, 0, back), plane(.3, .056, 0, 1.085, .9455, 0, smile), ...[1, -1].map(k => plane(.25, .062, k * .2115, 1.162, .76, k * Math.PI / 2, side))];
  const wheels = WHEELS.map((a, i) => { const base = K.units[a[0]].pos; return { pos: base, geo: weld([...a.flatMap(n => move(n, base)).filter(e => e.k === 'uber'), ...(i || !K.tyre.front ? [] : [{ geo: K.tyre.front }])]) }; });
  const kick = move('sidestand');
  const far = weld([...K.farList.filter(e => !SKIP.test(e.k)).map(e => ({ geo: K.noStand(e.geo), color: e.k === 'uber' ? null : e.k === 'paint' ? WHITE : K.mats[e.k].color.getHex() })), ...extra]);
  const lamps = [weld([dome(.048, 1.665, .92, .125, .075, .075), dome(-.125, .965, -.577, .078, .05, .056)]), weld([dome(.192, 1.665, .92, .125, .075, .075), dome(.125, .965, -.577, .078, .05, .056)])];
  const paint = keep(K.mats.paint.clone()); paint.color.set(WHITE); paint.roughness = .26; paint.metalness = .05;
  const glass = keep(new THREE.MeshStandardMaterial({ color: 0xbfd8e2, transparent: true, opacity: .3, roughness: .05, side: THREE.DoubleSide, depthWrite: false }));
  return made = { K, plate: keep(K.plate('AOA-110')), body, rest, signs, wheels, kick, far, lamps, paint, glass, screen: screen() };
}

// 回傳 { g 車, lamps [紅, 藍], roll(公尺), park(停好沒) }
export function policeBike() {
  const M = make(); if (!M) return null; const { K } = M, g = new THREE.Group(), lean = new THREE.Group(), lod = new THREE.LOD(), near = new THREE.Group(); g.add(lean); lean.add(lod);
  const put = (geo, mat, parent, at) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; if (at) m.position.copy(at); parent.add(m); return m; };
  put(M.body, K.uber, near).castShadow = true;
  for (const { k, geo, at } of M.rest) put(geo, k === 'paint' ? M.paint : k === 'tx_plate' ? M.plate : K.mats[k], near, at);
  for (const s of M.signs) put(s.geo, s.mat, near); put(M.screen, M.glass, near);
  const wheels = M.wheels.map(w => put(w.geo, K.uber, near, w.pos)), kick = (M.kick || []).map(e => put(e.geo, e.k === 'uber' ? K.uber : K.mats[e.k], near, e.at));
  lod.addLevel(near, 0); lod.addLevel(put(M.far, K.flat(), new THREE.Group()), 30);
  const lamps = [[0xff2a1a, 0], [0x2a6bff, 1]].map(([c, i]) => put(M.lamps[i], new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .15 }), lean));
  const r = K.info.radius; return { g, lamps, roll(d) { for (const w of wheels) w.rotation.x -= d / r; }, park(on) { lean.rotation.z = on ? .13 : 0; for (const m of kick) m.visible = on; } };
}

// 員警騎車：坐好、手握把、戴安全帽；下車再還原
export function makeSeat(M, man) { // man：人物外層（turn），M：人物模型
  const rest = Object.values(M.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]), home = man.position.clone(), rot = man.rotation.clone(), { h, hats } = addHelmet(M, WHITE); let on = false;
  const wearIt = v => { h.visible = v; for (const o of hats) o.visible = !v; }; wearIt(false);
  return v => {
    if (v === on) return; on = v; wearIt(v);
    if (v) { for (const [b, q, p] of rest) { b.quaternion.copy(q); b.position.copy(p); } M.root.position.y = 0; poseRider(man.parent, { g: man, root: M.root, bones: M.bones, rest }, 'sport'); }
    else { man.position.copy(home); man.rotation.copy(rot); for (const [b, q, p] of rest) { b.quaternion.copy(q); b.position.copy(p); } }
  };
}
