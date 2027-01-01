// 場景：車廠、小鎮街道、路人。車廠門口朝 +z，正對一條往南的路
import * as THREE from 'three';
import { Batch, Signs, rbox, mesh, std, canvasTex, fitText, seeded, TAU, FONT, pick, rand } from './util.js';
import { MAT, makeChicken } from './car.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const RX = [-80, 0, 80], RZ = [18, 88, 158], RW = 4.6;
// 車位：0、1 原本的；2、3 連鎖店加開；4、5 大型維修廠加開（擴建的牆、機械在 shop.js）
export const BAYS = [3.5, -3.3, -10.8, 10.8, -15.4, 15.4].map(x => ({ x, z: -.9 }));
export const NODES = RZ.flatMap(z => RX.map(x => ({ x, z })));
export const LINKS = NODES.map((a, i) => NODES.map((b, j) => j).filter(j => { const b = NODES[j]; return i !== j && ((a.x === b.x && Math.abs(a.z - b.z) === 70) || (a.z === b.z && Math.abs(a.x - b.x) === 80)); }));
// 交車地點：站在路邊的位置、所在道路
export const DEST = {
  breakfast: { x: -36, z: 88, side: -1, axis: 'x' }, temple: { x: 40, z: 88, side: -1, axis: 'x' }, betel: { x: -42, z: 18, side: 1, axis: 'x' },
  farm: { x: 80, z: 124, side: 1, axis: 'z' }, fish: { x: -80, z: 122, side: -1, axis: 'z' }, mansion: { x: 38, z: 158, side: 1, axis: 'x' },
};
for (const d of Object.values(DEST)) {
  d.stop = d.axis === 'x' ? { x: d.x, z: d.z + d.side * 2.5 } : { x: d.x + d.side * 2.5, z: d.z };
  d.man = d.axis === 'x' ? { x: d.x + 1.5, z: d.z + d.side * 5.7 } : { x: d.x + d.side * 5.7, z: d.z + 1.5 };
  d.face = d.axis === 'x' ? (d.side > 0 ? Math.PI : 0) : (d.side > 0 ? -Math.PI / 2 : Math.PI / 2);
}

export function buildWorld(scene) {
  const col = [], B = new Batch(), S = new Signs(), R = seeded(4242), rp = a => a[Math.floor(R() * a.length)];
  const box = (x0, x1, z0, z1, tag) => { const c = { x0, x1, z0, z1, tag }; col.push(c); return c; };
  const M4 = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  // 夜裡會亮的東西（窗、店面、燈籠、霓虹）合併成一個網格；每個頂點帶自己的發光色。用獨立亂數，不影響街景配置
  const NB = new Batch(), glows = [], R2 = seeded(977), WARM = 0xffb455, WARM2 = 0xffd184, COOL = 0xcfe4ff;
  NB.base = B.base; NB.cache = B.cache;
  const lit = (glow, draw) => { const n = NB.c.length; draw(NB); const c = new THREE.Color(glow); for (let i = n; i < NB.c.length; i += 3) glows.push(c.r, c.g, c.b); };
  const roomGlow = () => { const k = R2(); return k < .12 ? COOL : k < .55 ? WARM : WARM2; };

  // ---- 地面與道路 ----
  B.box(420, .1, 420, 0, -.12, 88, 0x7fae56);
  for (let i = 0; i < 46; i++) { const a = i % 2 ? 1 : -1, x = a * (112 + R() * 60), z = -20 + R() * 220; B.box(20 + R() * 14, .03, 16 + R() * 10, x, -.055, z, rp([0x9cc75a, 0x6e9f49, 0xb9c765, 0x8abf5e])); }
  for (const cx of [-40, 40]) for (const cz of [53, 123]) B.box(80 - RW * 2, .16, 70 - RW * 2, cx, 0, cz, 0xbfb8aa);
  for (const cx of [-40, 40]) B.box(80 - RW * 2, .16, 22, cx, 0, 18 - RW - 11, 0xbfb8aa);
  B.box(9.2, .14, 7.4, 0, -.012, 9.7, 0xb4aea2); B.box(20, .15, 13, 0, -.011, 0, 0xb4aea2);
  for (const cx of [-40, 40]) B.box(80 - RW * 2, .16, 20, cx, 0, 158 + RW + 10, 0xbfb8aa);
  const road = 0x4b4e52;
  for (const z of RZ) { B.box(160 + RW * 2, .06, RW * 2, 0, -.02, z, road); for (const s of [-1, 1]) for (const cx of [-40, 40]) B.box(80 - RW * 2 - 3, .01, .14, cx, .015, z + s * (RW - .45), 0xe9e9e4); for (const cx of [-40, 40]) for (let i = -5; i <= 5; i++) B.box(3, .01, .16, cx + i * 5.6, .015, z, 0xf2c230); }
  for (const x of RX) { B.box(RW * 2, .06, 140 + RW * 2, x, -.019, 88, road); for (const s of [-1, 1]) for (const cz of [53, 123]) B.box(.14, .01, 70 - RW * 2 - 3, x + s * (RW - .45), .016, cz, 0xe9e9e4); for (const cz of [53, 123]) for (let i = -4; i <= 4; i++) B.box(.16, .01, 3, x, .016, cz + i * 5.8, 0xf2c230); }
  for (const n of NODES) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // 斑馬線
    if (!NODES.some(m => (dx ? Math.sign(m.x - n.x) === dx && m.z === n.z : Math.sign(m.z - n.z) === dz && m.x === n.x))) continue;
    for (let i = -3; i <= 3; i++) dx ? B.box(2, .01, .55, n.x + dx * (RW + 1.6), .017, n.z + i * 1.15, 0xf1f1ec) : B.box(.55, .01, 2, n.x + i * 1.15, .017, n.z + dz * (RW + 1.6), 0xf1f1ec);
  }

  // ---- 擴廠時要收起來的東西：記下在合併網格裡的頂點範圍與碰撞箱（shop.js 使用） ----
  const hideables = [], shell = { G: [], S: [], cols: [] };
  const mark = () => [B.p.length, NB.p.length, S.geo.p.length];
  const hideable = (from, c) => { if (c.x0 < 23 && c.x1 > -23 && c.z0 > -10 && c.z1 < 14) { const to = mark(); hideables.push({ x0: c.x0, x1: c.x1, B: [from[0], to[0]], NB: [from[1], to[1]], S: [from[2], to[2]], col: c }); } };

  // ---- 透天厝 ----
  const wall = [0xe9e2d2, 0xd9c7ae, 0xcfd6d3, 0xe7c9b4, 0xb9c9cf, 0xf0ead9, 0xc9b59a, 0xd7a48f], shed = [0x3f7fb5, 0x3a9a78, 0xc65a48, 0x8d99a3];
  const shops = ['阿嬤豆花', '順天西藥房', '金玉滿堂銀樓', '大聲公KTV', '好運彩券行', '老王牛肉麵', '一剪美髮', '萬年五金', '阿明滷肉飯', '吉祥機車行', '快樂幼兒園', '水電找我', '阿珠檳榔', '鐵口直斷', '白雪洗衣', '夜貓網咖', '大胃王便當', '鮮奶茶專家', '發財地政士', '香香鹽酥雞', '通樂馬桶', '春風棉被行', '金讚眼鏡'];
  const sc = [['#c8251f', '#ffe14a'], ['#1556a6', '#ffffff'], ['#f6c927', '#b51c17'], ['#ffffff', '#c8251f'], ['#0f8a5f', '#ffffff'], ['#ff7eb0', '#ffffff'], ['#22252b', '#7dffcf']];
  let shopI = 0;
  function house(x, z, ry, w, fl, opt = {}) {
    const from = mark(), d = 9, H = 3.3 + (fl - 1) * 3, c = opt.color || rp(wall), C = Math.cos(ry), Si = Math.sin(ry);
    B.base.copy(M4(x, 0, z, ry));
    B.box(w, 3.3, d - 2.2, 0, 1.65, -d / 2 - 1.1, c); B.box(w, H - 3.1, d, 0, 3.1 + (H - 3.1) / 2, -d / 2, c);
    for (const s of [-1, 1]) B.box(.45, 3.2, .45, s * (w / 2 - .23), 1.6, -.23, 0xd6d0c4);
    // 鐵捲門
    const door = rp([0xa9b2b8, 0x8fa7b8, 0xc4c0b4, 0x7f8d94]); B.box(w - 1, 2.7, .1, 0, 1.38, -2.18, door);
    for (let i = 0; i < 6; i++) B.box(w - 1.05, .04, .06, 0, .4 + i * .42, -2.12, 0x75808a);
    if (opt.sign || R2() < .3) { const g = R2() < .25 ? COOL : WARM2; lit(g, T => T.box(w - 1.3, 2.25, .04, 0, 1.33, -2.07, 0x6f93a3)); for (const q of [-.5, -1 / 6, 1 / 6, .5]) B.box(.07, 2.35, .05, q * (w - 1.3), 1.35, -2.04, 0x4a5258); B.box(w - 1.2, .09, .05, 0, 2.48, -2.04, 0x4a5258); }
    if (R() < .5) { B.box(1.4, .8, .7, -w / 4, .45, -1.3, rp([0xd9483b, 0x3b78c4, 0xe9dfc7])); B.cyl(.16, .4, w / 4, .25, -1, 0xd3382c, 8); B.cyl(.16, .4, w / 4 - .6, .25, -1.3, 0x2c67b8, 8); }
    if (R() < .6) { B.cyl(.22, .4, w / 2 - .8, .22, .1, 0xa3583a, 8); B.ball(.38, w / 2 - .8, .75, .1, 0x4d8b3c); }
    for (let f = 1; f < fl; f++) {
      const y = 3.3 + (f - 1) * 3 + 1.45, n = w > 6 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const wx = (i - (n - 1) / 2) * (w / n), ww = w / n - 1;
        B.box(ww + .16, 1.62, .06, wx, y, .01, 0xf3efe6);
        const glass = T => { T.box(ww, 1.45, .06, wx, y, .035, 0x3f5866); T.box(ww * .4, 1.38, .02, wx - ww * .22, y, .07, 0x86a6b4); };
        R2() < .45 ? lit(roomGlow(), glass) : glass(B);
        if (R() < .65) { for (let j = 0; j <= 5; j++) B.box(.035, 1.5, .035, wx - ww / 2 + j * ww / 5, y - .05, .45, 0xc7ccd0); for (const q of [-.75, 0, .7]) B.box(ww, .035, .035, wx, y + q, .45, 0xc7ccd0); B.box(ww + .1, .05, .5, wx, y + .85, .25, rp(shed)); }
        else if (R() < .6) B.box(.8, .55, .35, wx + ww / 2 - .3, y - 1.05, .2, 0xe8ebea);
      }
      B.box(w, .14, .12, 0, y - 1.45, .05, 0xffffff);
    }
    B.box(w, .5, .15, 0, H + .25, -.08, c); B.box(w, .5, .15, 0, H + .25, -d + .08, c);
    const r = R();
    if (r < .5) { const s = rp(shed); B.box(w - .4, 2, d * .5, 0, H + 1, -d * .6, 0xb9c0c4); B.box(w, .12, d * .58, 0, H + 2.15, -d * .6, s, .07); for (let i = 0; i < 7; i++) B.box(.06, .06, d * .58, -w / 2 + .3 + i * (w - .6) / 6, H + 2.23, -d * .6, s, .07); }
    if (r > .3) { B.cyl(.6, 1.3, w * .2, H + 1.2 + (r < .5 ? 1.9 : 0), -d * .55, 0xc9d1d6, 12); B.cyl(.6, .25, w * .2, H + 1.97 + (r < .5 ? 1.9 : 0), -d * .55, 0xaab4ba, 12, 0, 0, 0, .3); }
    if (opt.sign !== null && (opt.sign || R() < .72)) { const [bg, fg] = opt.sc || rp(sc); S.add(opt.sign || shops[shopI++ % shops.length], bg, fg, Math.min(w - .4, 5.6), 1.15, M4(x, 0, z, ry).multiply(M4(0, 3.55, .1))); B.box(Math.min(w - .4, 5.6) + .1, 1.25, .08, 0, 3.55, .045, 0x3a3d42); }
    if (opt.sign !== null && fl > 2 && R() < .55) { const [bg, fg] = rp(sc), t = rp(['中醫', '補習班', '旅社', '當舖', '麵包', '腳底按摩', '牙醫', '卡拉OK']); for (const q of [0, Math.PI]) S.add(t, bg, fg, 1, 3.2, M4(x, 0, z, ry).multiply(M4(w / 2 - .5 + (q ? -.07 : .07), 6.4, .85, Math.PI / 2 + q)), true); B.box(.12, 3.3, 1.08, w / 2 - .5, 6.4, .85, 0x3a3d42); }
    B.base.identity();
    const a = [[-w / 2, 0], [w / 2, -d]].map(([u, v]) => [x + u * C + v * Si, z - u * Si + v * C]);
    hideable(from, box(Math.min(a[0][0], a[1][0]), Math.max(a[0][0], a[1][0]), Math.min(a[0][1], a[1][1]), Math.max(a[0][1], a[1][1])));
  }
  // 沿街排房子；skip 是要留給地標的區間
  function row(from, to, line, axis, side, skip = [], p = 1) {
    let u = from;
    while (u < to - 4.6) {
      const w = Math.min(to - u, 5 + R() * 2.6), hit = skip.find(s => u < s[1] && u + w > s[0]);
      if (hit) { u = hit[1]; continue; }
      if (R() < p && w > 4.4) axis === 'x' ? house(u + w / 2, line + side * 7.6, side > 0 ? Math.PI : 0, w, 2 + Math.floor(R() * 3)) : house(line + side * 7.6, u + w / 2, side > 0 ? -Math.PI / 2 : Math.PI / 2, w, 2 + Math.floor(R() * 3));
      else tree(axis === 'x' ? u + w / 2 : line + side * 11, axis === 'x' ? line + side * 11 : u + w / 2);
      u += w + (R() < .15 ? 2 : .06);
    }
  }
  function tree(x, z, k = R()) {
    const from = mark();
    if (k < .5) { const h = 6 + R() * 3; B.cyl(.12, h, x, h / 2, z, 0xa9a68c, 6); B.cyl(.14, 1, x, h + .3, z, 0x6f9e45, 6); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; B.box(.3, .05, 1.9, x + Math.sin(a) * .85, h + .75, z + Math.cos(a) * .85, i % 2 ? 0x4f8f3a : 0x62a544, .45, a); } }
    else { B.cyl(.22, 2.4, x, 1.2, z, 0x7b5b3e, 6); B.ball(1.7, x, 3.3, z, 0x4c8a3b); B.ball(1.2, x + 1, 3, z + .4, 0x5f9f45); B.ball(1.1, x - .7, 4.2, z - .3, 0x6fb04e); }
    hideable(from, box(x - .25, x + .25, z - .25, z + .25));
  }
  const g1 = [[-10.6, 10.6]];
  for (const [i, z] of RZ.entries()) for (const [a, b] of [[-72, -8], [8, 72]]) for (const s of [-1, 1]) {
    const skip = [...(i === 0 && s < 0 ? g1 : [])];
    for (const [k, d] of Object.entries(DEST)) if (d.axis === 'x' && d.z === z && d.side === s) skip.push([d.x - (k === 'temple' || k === 'mansion' ? 11 : 5), d.x + (k === 'temple' || k === 'mansion' ? 11 : 5)]);
    row(a, b, z, 'x', s, skip, s > 0 && i === 2 ? .45 : i === 0 && s < 0 ? .85 : .9);
  }
  for (const x of RX) for (const [a, b] of [[36, 70], [106, 140]]) for (const s of [-1, 1]) if (x + s * 80 >= -80 && x + s * 80 <= 80) row(a, b, x, 'z', s, [], x ? .6 : .92);
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, x = s * (93 + R() * 55), z = R() * 180 - 8; if (Math.abs(z - 123) > 26) tree(x, z, R() * .8); }
  for (const cx of [-40, 40]) for (const cz of [53, 123]) for (let i = 0; i < 6; i++) tree(cx + R() * 36 - 18, cz + R() * 20 - 10);

  // ---- 地標 ----
  { // 早餐店、檳榔攤
    const d = DEST.breakfast; house(d.x, d.z - 7.6, 0, 8, 2, { sign: '早安吃飽早餐店', sc: ['#f6c927', '#b51c17'], color: 0xf3d9a4 });
    B.box(8.4, .1, 2.6, d.x, 2.85, d.z - 6.4, 0xd8392c, .14); for (let i = 0; i < 4; i++) B.box(1.05, .11, 2.6, d.x - 3.15 + i * 2.1, 2.856, d.z - 6.4, 0xffffff, .14);
    B.box(2.6, .95, .8, d.x - 2, .55, d.z - 7.4, 0xd3dade); B.box(1, .5, .6, d.x - 2.4, 1.25, d.z - 7.5, 0xeef4f4);
    const e = DEST.betel; B.box(4.6, .5, 3, e.x, .3, e.z + 9.2, 0x5a4a7a); B.box(4.6, .3, 3.2, e.x, 3.15, e.z + 9.2, 0xe9418b); B.box(4.4, 2.6, .1, e.x, 1.8, e.z + 10.6, 0xf4d4e4);
    for (const s of [-1, 1]) for (const q of [7.8, 10.6]) B.box(.12, 2.8, .12, e.x + s * 2.2, 1.7, e.z + q, 0xe8edf0); B.box(3, .8, .5, e.x, .9, e.z + 8.4, 0xffffff);
    for (const [q, c] of [[-2.3, 0x55ffd0], [2.3, 0xff5fd0]]) lit(c, T => T.box(.08, 2.9, .08, e.x + q, 1.8, e.z + 7.65, c)); S.add('菁仔讚', '#0f8a5f', '#ffef5c', 4.4, 1.1, M4(e.x, 3.9, e.z + 7.7, Math.PI)); B.box(4.5, 1.2, .1, e.x, 3.9, e.z + 7.78, 0x222222); box(e.x - 2.4, e.x + 2.4, e.z + 7.6, e.z + 10.8);
  }
  { // 廟
    const x = DEST.temple.x, z = 88 - 16; B.box(20, .2, 11, x, .1, 78, 0xd3c3ae); B.box(13, .6, 9, x, .35, z - 1, 0xc9b9a5); B.box(11, 4, 7, x, 2.6, z - 1.6, 0xb8332a);
    for (const s of [-1, -.38, .38, 1]) { B.cyl(.28, 4, x + s * 5.6, 2.6, z + 2.6, 0xc9372c, 10); B.box(.7, .3, .7, x + s * 5.6, .8, z + 2.6, 0x9d9a92); }
    B.box(3, 3, .1, x, 2.2, z + 1.95, 0x4a1a14); for (const s of [-1, 1]) B.box(1.4, 2.8, .12, x + s * .75, 2.1, z + 2, 0xd8a72a);
    const roof = (w, y, dz) => { for (const s of [-1, 1]) B.box(w, .25, dz, x, y, z - .6 + s * dz * .43, 0xe0862c, s * .5); for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) B.box(.14, .12, dz, x - w / 2 + i * w / 14, y + .15, z - .6 + s * dz * .43, 0xc96a1c, s * .5); B.box(w + .4, .45, .45, x, y + dz * .27, z - .6, 0x2f8f6b); for (const s of [-1, 1]) { B.box(1.7, .28, .3, x + s * (w / 2 + .5), y + dz * .27 + .45, z - .6, 0xd8392c, 0, 0, s * .6); B.ball(.3, x + s * (w / 2 + 1.2), y + dz * .27 + 1, z - .6, 0xf6c927); } };
    roof(13.5, 5.4, 5.6); roof(8, 7.4, 3.6); B.ball(.5, x, 9.2, z - .6, 0xf6c927);
    S.add('福氣宮', '#7a1712', '#ffd34d', 3.6, 1, M4(x, 4.2, z + 2.9)); B.cyl(.7, .9, x, .8, z + 6, 0xc79a3a, 12); for (let i = -2; i < 3; i++) B.cyl(.02, .9, x + i * .16, 1.6, z + 6, 0xd8392c, 4);
    for (const s of [-1, 1]) { B.ball(.55, x + s * 4.4, 1.5, z + 5, 0xa9a59b); B.box(.9, .9, 1.2, x + s * 4.4, .6, z + 5, 0x8f8b82); }
    for (let i = 0; i < 9; i++) { lit(0xff5a30, T => T.ball(.28, x - 8 + i * 2, 4 + Math.abs(i - 4) * .16, 82, 0xe23a2a, .85)); B.cyl(.08, .16, x - 8 + i * 2, 3.7 + Math.abs(i - 4) * .16, 82, 0xf6c927, 6); } B.box(18, .03, .03, x, 4.6, 82, 0x333333); for (const s of [-1, 1]) B.cyl(.08, 5, x + s * 9, 2.5, 82, 0x8a8f94, 6);
    box(x - 7, x + 7, z - 6, z + 3); box(x - 9.2, x - 8.8, 81.8, 82.2); box(x + 8.8, x + 9.2, 81.8, 82.2);
  }
  { // 豪宅
    const x = 38, z = 158 + 7.6; B.box(20, 1.4, .3, x, .75, z, 0xefe8da); B.box(4, 2.6, .1, x, 1.4, z - .15, 0xc89b2e); for (let i = 0; i < 9; i++) B.box(.1, 2.7, .14, x - 1.8 + i * .45, 1.45, z - .2, 0x8d6a17);
    B.box(15, 8, 9, x, 4, z + 10, 0xf7f1e4); B.box(16, .5, 10, x, 8.2, z + 10, 0xd9b45c); for (let i = 0; i < 4; i++) { B.cyl(.45, 7.6, x - 6 + i * 4, 3.9, z + 4.6, 0xffffff, 12); B.box(1.2, .4, 1.2, x - 6 + i * 4, 7.7, z + 4.6, 0xd9b45c); }
    for (const q of [-4, 0, 4]) for (const y of [2.4, 5.8]) lit(WARM2, T => T.box(2, 2, .1, x + q, y, z + 5.46, 0x456273)); for (const s of [-1, 1]) { B.box(1.2, 1.4, 1.2, x + s * 3.2, .8, z - 1, 0xd8d2c4); B.ball(.65, x + s * 3.2, 2, z - 1, 0xd9b45c); B.ball(.36, x + s * 3.2, 2.7, z - 1.35, 0xd9b45c); }
    S.add('陳董的家（很大）', '#7a1712', '#ffd34d', 4.4, .9, M4(x + 6.6, 1.1, z - .2, Math.PI)); box(x - 10, x + 10, z - 1.7, z + 15);
  }
  { // 鳳梨田與魚塭
    const x = 80; B.box(36, .1, 40, x + 28, -.03, 124, 0x9a6a42); const pine = [];
    for (let i = 0; i < 11; i++) for (let j = 0; j < 9; j++) { const px = x + 12 + i * 2.8, pz = 107 + j * 4.2; for (let a = 0; a < 5; a++) B.box(.1, .7, .16, px + Math.sin(a * 1.26) * .22, .3, pz + Math.cos(a * 1.26) * .22, 0x5d9b52, .6, a * 1.26); B.cyl(.17, .4, px, .55, pz, 0xe9a72c, 7, 0, 0, 0, .8); B.cyl(.16, .3, px, .88, pz, 0x4d8b3c, 5, 0, 0, 0, .1); }
    B.box(5, .15, 4, x + 9.6, 3, 130.5, 0x3f7fb5, 0, 0, .1); for (const a of [-2, 2]) for (const b of [-1.6, 1.6]) B.box(.12, 3, .12, x + 9.6 + a, 1.5, 130.5 + b, 0x7b5b3e); S.add('旺來農場', '#f6c927', '#1f6b35', 4, 1, M4(x + 7, 3.4, 130.5, -Math.PI / 2)); box(x + 7.3, x + 12, 128.6, 132.4);
    for (let i = 0; i < 6; i++) B.ball(.22, x + 8.6 + (i % 3) * .5, .4 + Math.floor(i / 3) * .3, 129.6, 0xe9a72c, 1.3);
    const f = -80; for (const [dx, dz] of [[-17, 112], [-17, 133], [-36, 112], [-36, 133]]) { B.box(17, .24, 19, f + dx, .02, dz, 0x8f8168); B.box(15.6, .26, 17.6, f + dx, .025, dz, 0x4a93a5); B.box(1.6, .3, .5, f + dx, .25, dz, 0xd8392c); B.cyl(.5, .2, f + dx + 1, .35, dz, 0xffffff, 8, Math.PI / 2); }
    B.box(3.4, 2.7, 3, f - 9.6, 1.35, 124, 0xa9b2b8); B.box(3.9, .15, 3.6, f - 9.6, 2.8, 124, 0x3a9a78, 0, 0, -.08); S.add('石斑哥魚塭', '#1556a6', '#ffffff', 3.8, .95, M4(f - 7.8, 3.4, 124, Math.PI / 2)); box(f - 11.4, f - 7.8, 122.4, 125.6);
  }
  // ---- 電線桿、遠山 ----
  const wires = [];
  const pole = (x, z) => { B.cyl(.14, 8.4, x, 4.2, z, 0xa7a59c, 7); B.box(1.8, .12, .12, x, 7.8, z, 0x7e7c74); B.box(.12, .12, 1.8, x, 7.3, z, 0x7e7c74); for (let i = 0; i < 5; i++) B.cyl(.15, .12, x, .4 + i * .3, z, i % 2 ? 0x222222 : 0xf6c927, 7); if (R() < .4) B.cyl(.3, .9, x + .4, 6.4, z, 0x8f979c, 9); box(x - .16, x + .16, z - .16, z + .16, 'pole'); };
  const line = (x0, z0, x1, z1) => { for (const [o, y] of [[-.7, 7.85], [.7, 7.85], [0, 7.4]]) for (let i = 0; i < 6; i++) { const f = t => { const s = Math.abs(x1 - x0) > 1; return [x0 + (x1 - x0) * t + (s ? 0 : o), y - Math.sin(t * Math.PI) * .7, z0 + (z1 - z0) * t + (s ? o : 0)]; }; wires.push(...f(i / 6), ...f((i + 1) / 6)); } };
  for (const z of RZ) for (const [a, b] of [[-73, -9], [9, 73]]) for (let i = 0; i <= 3; i++) { const x = a + (b - a) * i / 3, s = z === 18 ? 1 : -1; pole(x, z + s * 5.2); if (i < 3) line(x, z + s * 5.2, x + (b - a) / 3, z + s * 5.2); }
  for (const x of RX) for (const [a, b] of [[28, 78], [98, 148]]) for (let i = 0; i <= 2; i++) { const z = a + (b - a) * i / 2; pole(x + 5.2, z); if (i < 2) line(x + 5.2, z, x + 5.2, z + (b - a) / 2); }
  // 路燈：掛在電線桿上伸向馬路（dx,dz 為朝向馬路的方向）
  const lamps = [], LB = new Batch();
  const lamp = (px, pz, dx, dz) => {
    const x = px + dx * 1.9, z = pz + dz * 1.9, ry = dx ? Math.PI / 2 : 0;
    B.box(.07, .07, 1.95, px + dx * .95, 6.22, pz + dz * .95, 0x6d7176, 0, ry);
    B.box(.34, .14, .62, x, 6.18, z, 0x565b61, 0, ry);
    LB.box(.26, .07, .5, x, 6.08, z, 0xffffff, 0, ry);
    lamps.push({ x, y: 6, z });
  };
  for (const z of RZ) for (const [a, b] of [[-73, -9], [9, 73]]) for (let i = 0; i <= 3; i++) { const s = z === 18 ? 1 : -1; lamp(a + (b - a) * i / 3, z + s * 5.2, 0, -s); }
  for (const x of RX) for (const [a, b] of [[28, 78], [98, 148]]) for (let i = 0; i <= 2; i++) lamp(x + 5.2, a + (b - a) * i / 2, -1, 0);
  const lampMat = new THREE.MeshLambertMaterial({ color: 0xdedacb, emissive: 0xffd59a, emissiveIntensity: 0 });
  const lens = LB.build(lampMat); lens.castShadow = lens.receiveShadow = false; scene.add(lens);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2c2f })));

  // ---- 車廠 ----
  const G = new Batch();
  const tile = 0xeef1ee, blue = 0x1d5fa8;
  // old(k, f)：f 畫的東西是小車行的外殼，擴建時拆掉
  const old = (k, f) => { const a = k === 'G' ? G.p : S.geo.p, s = a.length; f(); shell[k].push([s, a.length]); };
  G.box(18, .1, 13, 0, .02, -.5, 0x9a9d9c); G.box(18, .102, .12, 0, .021, 5.6, 0xf2c230);
  G.box(18.4, 5, .25, 0, 2.5, -7.1, tile); G.box(18, 1.3, .04, 0, .65, -6.95, blue);
  for (const s of [-1, 1]) { old('G', () => { G.box(.25, 5, 13.2, s * 9.1, 2.5, -.5, tile); G.box(.04, 1.3, 13, s * 8.95, .65, -.5, blue); G.box(.5, 5, .5, s * 8.9, 2.5, 5.9, 0xd6382c); }); shell.cols.push(box(s > 0 ? 8.9 : -9.4, s > 0 ? 9.4 : -8.9, -7.4, 6.2)); }
  box(-9.4, 9.4, -7.6, -6.95); 
  G.box(19, .16, 13.4, 0, 5.05, -.55, 0x6f98b5); for (let i = 0; i < 9; i++) G.box(.12, .22, 13, -8 + i * 2, 4.9, -.5, 0xc6533f); for (const z of [-5, -1, 3]) G.box(18, .24, .14, 0, 4.75, z, 0xc6533f);
  old('G', () => G.box(18.6, 1.7, .3, 0, 5.35, 6.35, 0x174f92));
  for (const s of [-1, 1]) for (const z of [-3.4, 1.6]) { lit(0xfff1d0, T => T.box(1.7, .08, .2, s * 3.4, 4.6, z, 0xf7f7f2)); }
  old('S', () => { S.add('什麼都修車行', '#1556a6', '#ffffff', 9.5, 1.45, M4(-1.6, 5.35, 6.52)); S.add('有輪子都來', '#f6c927', '#b51c17', 4.6, 1.3, M4(6.4, 5.35, 6.52)); });
  S.add('禁止在引擎蓋上煮麵', '#ffffff', '#c8251f', 2.6, .62, M4(-.1, 3.6, -6.93)); old('S', () => S.add('平安', '#c8251f', '#ffd34d', .8, 2.4, M4(8.62, 2.7, 5.9, -Math.PI / 2), true));
  // 工具牆
  G.box(4.6, 1.7, .06, 3.6, 2.3, -6.92, 0xc99a5b);
  for (let i = 0; i < 9; i++) { const x = 1.7 + i * .46, h = .35 + (i * 7 % 5) * .11; G.box(.05, h, .04, x, 2.7 - h / 2, -6.86, 0xc8d0d5); G.box(.13, .1, .05, x, 2.72, -6.86, 0xc8d0d5); if (i % 3 === 1) G.box(.07, .2, .06, x, 2.68 - h, -6.86, 0xd8392c); G.box(.14, .3, .05, x, 1.78, -6.86, [0xd8392c, 0xf2c230, 0x2c67b8][i % 3]); }
  // 工作桌、紅色工具車
  G.box(4.8, .1, .9, 3.6, .95, -6.45, 0xa9773f); for (const s of [-2.25, 2.25]) G.box(.1, .9, .8, 3.6 + s, .45, -6.45, 0x4a4f55); G.box(4.4, .06, .7, 3.6, .3, -6.45, 0x4a4f55); box(1.1, 6.1, -7, -5.95).h = 1.3;
  for (let i = 0; i < 5; i++) G.cyl(.09, .3, 2 + i * .26, 1.15, -6.6, [0xf2c230, 0x2c67b8, 0x3a9a78, 0xd8392c, 0xe8e8e2][i], 10); G.box(.5, .22, .3, 5.2, 1.11, -6.4, 0xd8392c); G.box(.3, .12, .2, 4.4, 1.06, -6.35, 0x3b4046);
  // 洗手台：水槽、水龍頭、黑手專用洗手粉、鏡子
  G.box(.78, .2, .5, -2.7, .86, -6.68, 0xf1f3f1); G.box(.62, .03, .36, -2.7, .955, -6.66, 0xb9c4c8); G.box(.12, .76, .12, -2.7, .38, -6.8, 0xe1e5e3); G.cyl(.018, .24, -2.7, 1.08, -6.86, 0xc8d0d5, 8); G.box(.03, .03, .2, -2.7, 1.2, -6.77, 0xc8d0d5); G.box(.1, .025, .025, -2.7, 1.13, -6.84, 0xd2281f);
  G.cyl(.06, .14, -2.42, 1.03, -6.78, 0xffd83a, 12); G.cyl(.062, .025, -2.42, 1.11, -6.78, 0x1556a6, 12); G.box(.66, .82, .03, -2.7, 1.85, -6.94, 0x1556a6); G.box(.58, .74, .02, -2.7, 1.85, -6.92, 0xcfe3ea); G.box(.3, .42, .03, -3.25, 1.35, -6.92, 0xf4f1e6); box(-3.1, -2.3, -7, -6.42).h = 1.1;
  G.box(1, 1, .55, .1, .6, -6.5, 0xd8392c); for (let i = 0; i < 4; i++) { G.box(.9, .02, .02, .1, .32 + i * .22, -6.21, 0x7c1c14); G.box(.4, .03, .03, .1, .4 + i * .22, -6.2, 0xe8edf0); } box(-.45, .65, -6.8, -6.15).h = 1.1;
  // 輪胎堆
  for (const [x, z, n] of [[8.2, -6, 5], [8.2, -5.2, 4], [7.5, -6.2, 3]]) { for (let i = 0; i < n; i++) { G.cyl(.36, .2, x, .18 + i * .22, z, 0x232527, 16); G.cyl(.2, .21, x, .18 + i * .22, z, 0x111214, 12); } } box(7.1, 9, -6.8, -4.8).h = 1.3;
  // 櫃台（型錄）
  G.box(1.9, .08, .85, -7.4, .95, -6.2, 0x8a5a34); G.box(1.8, .9, .1, -7.4, .47, -5.85, 0xe9dfc7); G.box(.55, .4, .05, -7.6, 1.28, -6.35, 0x23262b); G.box(.06, .2, .06, -7.6, 1.05, -6.38, 0x23262b); G.box(.5, .02, .18, -7.55, 1, -6.08, 0xe8e8e2);
  G.box(.34, .28, .3, -6.75, 1.13, -6.2, 0xf6c927); box(-8.9, -6.4, -7, -5.75).h = 1.4;
  // 泡茶區：靠門口左側
  const tx = -7.4, tz = 3.6; G.box(1.3, .1, .8, tx, .62, tz, 0x7a4a2a); for (const a of [-.5, .5]) G.box(.1, .55, .6, tx + a, .33, tz, 0x5b3520); G.box(.5, .04, .34, tx, .69, tz, 0x3b2618); G.ball(.1, tx, .8, tz, 0x9a4a2c); for (let i = 0; i < 4; i++) G.cyl(.035, .05, tx - .4 + i * .13, .7, tz + .24, 0xffffff, 8); box(tx - .7, tx + .7, tz - .45, tz + .45).h = .9;
  for (const [a, b, c] of [[-1.1, .1, 0xd8392c], [1.15, -.1, 0x2c67b8], [.1, 1, 0xd8392c]]) { G.box(.36, .05, .36, tx + a, .47, tz + b, c); for (const p of [-1, 1]) for (const q of [-1, 1]) G.box(.05, .45, .05, tx + a + p * .14, .25, tz + b + q * .14, c); }
  // 雜物
  for (const [x, z, c] of [[8.4, 4.4, 0x2c67b8], [8.4, 3.7, 0x3a9a78]]) { G.cyl(.3, .9, x, .5, z, c, 14); G.cyl(.31, .04, x, .65, z, 0xe8e8e2, 14); } box(8, 8.8, 3.3, 4.8).h = 1;
  for (let i = 0; i < 8; i++) G.box(.5 + R(), .003, .4 + R() * .7, R() * 14 - 7, .073, R() * 9 - 4, 0x7e817f, 0, R() * 3);
  // 升降柱
  const arms = BAYS.map((b, i) => {
    if (i < 2) for (const s of [-1, 1]) { G.box(.28, 3.2, .34, b.x + s * 1.55, 1.6, b.z + .1, 0xf2b01e); G.box(.12, 3, .1, b.x + s * 1.44, 1.6, b.z + .1, 0x2d3035); G.box(.6, .06, .7, b.x + s * 1.55, .09, b.z + .1, 0x2d3035); box(b.x + s * 1.55 - .16, b.x + s * 1.55 + .16, b.z - .08, b.z + .28); }
    if (i < 2) G.box(3.38, .14, .24, b.x, 3.25, b.z + .1, 0xf2b01e);
    const g = new THREE.Group(); g.position.set(b.x, .1, b.z); g.visible = i < 2; scene.add(g);
    for (const s of [-1, 1]) for (const q of [-1, 1]) { const m = mesh(new THREE.BoxGeometry(1, .08, .12), MAT.dark, s * 1.05, .05, .1 + q * .35, g); m.rotation.y = s * q * -.75; }
    return g;
  });
  // 二號車位封條
  const tape = new THREE.Group(); scene.add(tape);
  // 封條兩面各貼一張，從店裡看字才不會左右相反；內容跟著存款更新
  const tt = canvasTex(1024, 64, () => {}), tmat = new THREE.MeshLambertMaterial({ map: tt });
  const setTape = text => { const g = tt.image.getContext('2d'); g.fillStyle = '#f6c927'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#b51c17'; g.textBaseline = 'middle'; g.textAlign = 'center'; for (const x of [256, 768]) fitText(g, text, x, 35, 490, 46); tt.needsUpdate = true; }; setTape('存錢中　請勿停車');
  for (const z of [2.2, -3.6]) { for (const q of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .21), tmat); m.position.set(BAYS[1].x, 1, z); m.rotation.y = q; tape.add(m); } for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(.04, .12, 1.1, 8), MAT.trim, BAYS[1].x + s * 1.7, .6, z, tape); }

  const vm = new THREE.MeshLambertMaterial({ vertexColors: true });
  const signs = S.build(), signMat = signs.material;
  const townMesh = B.build(vm), garageMesh = G.build(vm);
  scene.add(townMesh, garageMesh, signs);
  const windowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });
  windowMat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 glow;varying vec3 vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow;');
    sh.fragmentShader = 'varying vec3 vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vGlow;');
  };
  const windows = NB.build(windowMat); windows.geometry.setAttribute('glow', new THREE.Float32BufferAttribute(glows, 3)); windows.castShadow = false; scene.add(windows);

  // 日曆
  const cal = canvasTex(256, 340, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8251f'; g.fillRect(0, 0, w, 70); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `40px ${FONT}`; g.fillText('農民曆', w / 2, 50); g.fillStyle = '#c8251f'; g.font = '700 140px Arial'; g.fillText('8', w / 2, 205); g.fillStyle = '#222'; g.font = `26px ${FONT}`; g.fillText('宜：修車、收錢', w / 2, 260); g.fillText('忌：漏鎖螺絲', w / 2, 300); });
  const cm = new THREE.Mesh(new THREE.PlaneGeometry(.75, 1), new THREE.MeshLambertMaterial({ map: cal })); cm.position.set(-4.6, 2.4, -6.95); scene.add(cm);
  // 電扇
  const fan = new THREE.Group(); fan.position.set(-8.6, 3, 1.4); fan.rotation.y = Math.PI / 2; scene.add(fan);
  mesh(new THREE.TorusGeometry(.42, .02, 6, 24), MAT.steel, 0, 0, .2, fan); const blades = new THREE.Group(); blades.position.z = .2; fan.add(blades); for (let i = 0; i < 4; i++) { const b = mesh(new THREE.BoxGeometry(.36, .14, .02), std(0x59a7c9), Math.cos(i * TAU / 4) * .2, Math.sin(i * TAU / 4) * .2, 0, blades); b.rotation.z = i * TAU / 4; b.rotation.x = .3; }
  // 貓紙箱
  const catBox = new THREE.Group(); catBox.position.set(-1.6, .07, -6.3); scene.add(catBox); for (const [w, d, x, z] of [[.7, .03, 0, .25], [.7, .03, 0, -.25], [.03, .5, .35, 0], [.03, .5, -.35, 0]]) mesh(new THREE.BoxGeometry(w, .3, d), MAT.wood, x, .15, z, catBox);

  // 天空、遠山、雲
  // 天空顏色（線性色彩）；夜晚模組會改這三個 uniform
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { low: { value: V(1, .86, .68) }, mid: { value: V(.55, .80, .93) }, top: { value: V(.16, .45, .78) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 low,mid,top;varying vec3 p;void main(){float h=max(p.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.22,h));c=mix(c,top,smoothstep(.15,.8,h));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' }));
  scene.add(sky);
  const HB = new Batch(); for (let l = 0; l < 2; l++) for (let i = 0; i < 26; i++) { const a = -2.1 + i * .17 + l * .08, r = 330 - l * 45, h = (l ? 26 : 58) + R() * (l ? 20 : 46); HB.cyl(46, h, Math.sin(a) * r, h / 2 - 5, 88 + Math.cos(a) * r, l ? 0x86ad9c : 0x8fb3cc, 5, 0, R() * 3, 0, .06); }
  const hills = HB.build(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })); hills.castShadow = false; scene.add(hills);
  const CB = new Batch(); for (let i = 0; i < 16; i++) { const a = R() * TAU, x = Math.sin(a) * 260, z = 88 + Math.cos(a) * 260, y = 85 + R() * 60; for (let j = 0; j < 4; j++) CB.ball(9 + R() * 9, x + j * 12 - 18, y + R() * 4, z + R() * 8, 0xffffff, .5); }
  const clouds = CB.build(new THREE.MeshBasicMaterial({ color: 0xfff6ea, fog: false, transparent: true, opacity: .9 })); clouds.castShadow = false; scene.add(clouds);

  // ---- 路邊故障車停靠點：靠右、離路中央 3.3m ----
  const park = (axis, road, u, dir) => axis === 'x' // dir：沿該軸的行車方向
    ? { x: u, z: road + dir * 3.75, yaw: dir > 0 ? -Math.PI / 2 : Math.PI / 2, axis }
    : { x: road - dir * 3.75, z: u, yaw: dir > 0 ? Math.PI : 0, axis };
  const parkSpots = [
    park('x', 18, -22, -1), park('x', 18, 25, 1), park('x', 18, 56, -1),
    park('x', 88, -60, 1), park('x', 88, 22, -1), park('x', 88, 62, 1),
    park('x', 158, -48, -1), park('x', 158, 62, 1),
    park('z', 0, 44, 1), park('z', 0, 122, -1), park('z', -80, 52, -1), park('z', 80, 56, 1),
  ];
  // ---- 路人站立點（人行道）；yaw 是模型 rotation.y，面向馬路 ----
  const walker = (x, z, fx, fz) => ({ x, z, yaw: Math.atan2(fx, fz) });
  const walkers = [
    walker(-19, 24.2, 0, -1), walker(17, 11.9, 0, 1), walker(48, 24.3, 0, -1),
    walker(-24, 81.8, 0, 1), walker(20, 94.2, 0, -1), walker(-58, 94.4, 0, -1),
    walker(6.3, 47, -1, 0), walker(-6.3, 62, 1, 0), walker(-6.3, 118, 1, 0),
    walker(27, 151.7, 0, 1), walker(73.7, 60, 1, 0), walker(-73.7, 116, -1, 0),
  ];
  const meshes = { B: townMesh, G: garageMesh, S: signs, NB: windows };
  return { setTape, col, hideables, shell, meshes, arms, tape, blades, sky, hills, clouds, catBox, lamps, lampMat, windowMat, signMat, parkSpots, walkers };
}

// ---- 人物、貓、路上車流 ----
export function makePerson(p) {
  const g = new THREE.Group(), skin = std(0xe3ab82, .8), sh = std(p.shirt, .85), pa = std(p.pants, .9), hr = std(p.hair, .9), f = p.fat ? 1.35 : 1;
  const legs = [-1, 1].map(s => { const l = new THREE.Group(); l.position.set(s * .1 * f, .78, 0); mesh(rbox(.15 * f, .74, .17, .05), pa, 0, -.37, 0, l); mesh(rbox(.15, .09, .27, .03), MAT.black, 0, -.735, .05, l); g.add(l); return l; });
  mesh(rbox(.42 * f, .6, .25 * f, .09), sh, 0, 1.05, 0, g);
  const arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * (.25 * f + .02), 1.28, 0); mesh(rbox(.12, .3, .13, .05), sh, 0, -.13, 0, a); mesh(rbox(.09, .34, .1, .04), skin, 0, -.4, 0, a); a.rotation.z = s * .1; g.add(a); return a; });
  if (p.tie) mesh(rbox(.06, .34, .02, .01), std(p.tie), 0, 1.12, .13 * f, g);
  const head = new THREE.Group(); head.position.y = 1.52; g.add(head);
  mesh(rbox(.27 * (p.fat ? 1.15 : 1), .3, .26, .1), skin, 0, .02, 0, head); mesh(rbox(.05, .06, .05, .02), skin, 0, 0, .14, head);
  for (const s of [-1, 1]) { mesh(new THREE.SphereGeometry(.018, 8, 6), MAT.black, s * .065, .045, .128, head); mesh(rbox(.06, .014, .01, .004), hr, s * .065, .09, .13, head); }
  const mouth = mesh(rbox(.08, .018, .01, .004), std(0x8c3a30), 0, -.07, .13, head);
  if (p.perm) for (let i = 0; i < 12; i++) mesh(new THREE.IcosahedronGeometry(.075, 1), hr, Math.sin(i * .55 - 3) * .13, .13 + (i % 3) * .035, Math.cos(i * .55 - 3) * .09 - .03, head);
  else mesh(rbox(.3 * (p.fat ? 1.12 : 1), .12, .29, .05), hr, 0, .15, -.02, head);
  if (p.long) mesh(rbox(.3, .42, .1, .04), hr, 0, -.03, -.13, head);
  if (p.hat) { mesh(new THREE.CylinderGeometry(.12, .15, .13, 14), std(p.hat, .9), 0, .23, 0, head); mesh(new THREE.CylinderGeometry(p.pants === 0x3b4a63 ? .29 : .17, p.pants === 0x3b4a63 ? .31 : .17, .02, 18), std(p.hat, .9), 0, .175, p.pants === 0x3b4a63 ? 0 : .07, head); }
  let walk = 0; g.userData.p = p;
  return { g, head, mouth, tick(t, moving, talking) { walk += ((moving ? 1 : 0) - walk) * .2; const s = Math.sin(t * 9) * .55 * walk; legs[0].rotation.x = s; legs[1].rotation.x = -s; arms[0].rotation.x = -s; arms[1].rotation.x = s + (talking ? Math.sin(t * 7) * .25 - .7 : 0); head.rotation.z = Math.sin(t * 1.3) * .04; mouth.scale.y = talking ? 1 + Math.abs(Math.sin(t * 16)) * 2.6 : 1; } };
}
export function makeCat() {
  const g = new THREE.Group(), o = std(0xe08a35, .95), w = MAT.white;
  mesh(rbox(.13, .13, .26, .05), o, 0, .1, 0, g); mesh(rbox(.14, .12, .12, .04), o, 0, .2, -.15, g); mesh(rbox(.07, .05, .03, .015), w, 0, .175, -.21, g);
  for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(.03, .06, 4), o, s * .045, .28, -.14, g); e.rotation.y = .78; mesh(new THREE.SphereGeometry(.012, 6, 6), MAT.black, s * .035, .215, -.212, g); for (const z of [-.08, .09]) mesh(rbox(.04, .08, .04, .015), w, s * .04, .035, z, g); }
  const t = new THREE.Group(); t.position.set(0, .14, .13); g.add(t); const m = mesh(rbox(.035, .22, .035, .015), o, 0, .09, .04, t); m.rotation.x = .4; g.userData.tail = t; return g;
}
export function makeTraffic(scene, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group(), b = new Batch(), c = pick([0xd8392c, 0x2c67b8, 0xf2c230, 0xf1f1ec, 0x3a9a78, 0x2d3035]), sc = i % 3 !== 0;
    if (sc) { // 速克達
      b.box(.32, .28, .9, 0, .55, .25, c); b.box(.34, .55, .12, 0, .6, -.42, c, .2); b.box(.4, .08, .5, 0, .32, -.12, 0x33373c); b.box(.62, .05, .05, 0, 1.02, -.48, 0x222222); b.box(.28, .1, .6, 0, .74, .3, 0x222222);
      for (const z of [-.6, .6]) b.cyl(.24, .12, 0, .24, z, 0x1b1c1e, 12, 0, 0, Math.PI / 2);
      const s = pick([0xe9e2d2, 0xe9418b, 0x37b3a5, 0x6b57a8]); b.box(.4, .58, .26, 0, 1.12, .24, s, -.1); for (const q of [-1, 1]) { b.box(.1, .1, .6, q * .24, 1.16, -.08, s, .25); b.box(.14, .14, .44, q * .13, .84, .02, 0x3b4a63); b.box(.13, .44, .14, q * .13, .55, -.16, 0x3b4a63); } b.ball(.17, 0, 1.6, .2, pick([0xffffff, 0xd8392c, 0xf6c927])); b.box(.24, .1, .06, 0, 1.58, .05, 0x222831);
      if (i % 4 === 1) b.box(.5, .4, .4, 0, 1.05, .7, 0xe9418b);
    } else {
      b.box(1.7, .55, 4.1, 0, .6, 0, c); b.box(1.45, .5, 2.1, 0, 1.12, .25, 0x2f3f4a); b.box(1.5, .07, 1.9, 0, 1.4, .25, c);
      for (const x of [-.76, .76]) for (const z of [-1.3, 1.3]) b.cyl(.31, .2, x, .31, z, 0x1b1c1e, 12, 0, 0, Math.PI / 2); for (const x of [-.6, .6]) { b.box(.35, .14, .05, x, .68, -2.06, 0xfff6d8); b.box(.3, .12, .05, x, .7, 2.06, 0xd8261c); }
    }
    const m = b.build(); g.add(m); scene.add(g);
    const a = (i * 5 + 2) % 9, nx = LINKS[a][i % LINKS[a].length], t = { g, r: sc ? .55 : 1.25, sp: sc ? rand(6.5, 8.5) : rand(5.5, 7), v: 0, a, b: nx, phase: 1, yaw: 0, hit: 0, sc, wait: 0 };
    const p = lane(a, nx, .3 + .4 * Math.random()); g.position.set(p.x, 0, p.z); t.yaw = p.yaw; g.rotation.y = t.yaw; list.push(t);
  }
  return list;
}
export function lane(a, b, k) { // 靠右行駛的車道點
  const A = NODES[a], C = NODES[b], dx = Math.sign(C.x - A.x), dz = Math.sign(C.z - A.z);
  return { x: A.x + (C.x - A.x) * k - dz * 1.95, z: A.z + (C.z - A.z) * k + dx * 1.95, yaw: Math.atan2(-dx, -dz) };
}
export function tickTraffic(list, dt, player) {
  for (const t of list) {
    const p = t.g.position, len = Math.hypot(NODES[t.a].x - NODES[t.b].x, NODES[t.a].z - NODES[t.b].z), tgt = t.phase ? lane(t.a, t.b, 1 - 7.5 / len) : lane(t.a, t.b, 7.5 / len);
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
    if (d < .9) { if (t.phase) { const o = LINKS[t.b].filter(n => n !== t.a), n = pick(o); t.a = t.b; t.b = n; t.phase = 0; } else t.phase = 1; }
    const want = Math.atan2(-dx, -dz); let e = ((want - t.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; t.yaw += e * Math.min(1, dt * 5);
    let sp = t.sp * (Math.abs(e) > .3 ? .55 : 1); const fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw);
    const ahead = (q, r) => { const ax = q.x - p.x, az = q.z - p.z, f = ax * fx + az * fz; return f > 0 && f < 6.5 + r && Math.abs(ax * fz - az * fx) < 1.1 + r * .5; };
    if (player && ahead(player, 1.5)) sp = 0; else if (list.some(o => o !== t && ahead(o.g.position, o.r) && Math.cos(o.yaw - t.yaw) > .2)) sp = 0;
    t.wait = sp ? 0 : t.wait + dt; if (t.wait > 6 && !(player && ahead(player, 1.5))) sp = 3;
    t.v += (sp - t.v) * Math.min(1, dt * 3); p.x += fx * t.v * dt; p.z += fz * t.v * dt; t.g.rotation.y = t.yaw; if (t.sc) t.g.rotation.z = Math.max(-.3, Math.min(.3, e * .4)); t.hit = Math.max(0, t.hit - dt);
  }
}
