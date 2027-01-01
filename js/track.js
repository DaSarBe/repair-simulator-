// 大碰灣國際賽道：路面、維修區、看台、周邊風景。靜態的全部合併，不加任何光源
import * as THREE from 'three';
import { TAU, clamp, seeded, Batch, Signs, canvasTex, fitText, FONT } from './util.js';
import { TC, PATH, LEN, at, project } from './trackpath.js';

const mod = (v, n) => ((v % n) + n) % n;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = PATH.length, DS = LEN / M;
const CURB = 1.2, LANE = 3.5; // 路緣寬、維修道半寬

// ---- 大直線座標：u＝離中心線的 x 距離（負＝西側），z 就是世界 z ----
const MAIN = PATH.filter(p => p.x < TC.x - 74 && Math.abs(p.yaw) < .35).sort((a, b) => a.z - b.z);
export const xc = z => {
  if (z <= MAIN[0].z) return MAIN[0].x;
  for (let i = 1; i < MAIN.length; i++) if (z <= MAIN[i].z) { const a = MAIN[i - 1], b = MAIN[i]; return a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z); }
  return MAIN[MAIN.length - 1].x;
};
const P = (u, z) => ({ x: xc(z) + u, z });
const Y = z => Math.atan((xc(z + 6) - xc(z - 6)) / 12); // 大直線在該處的 yaw
const smooth = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ---- 維修道：從大直線左側岔出去，走完維修站再併回來 ----
const IN_Z = 100, OUT_Z = -80;
const pitU = z => z > 62 ? -4 - 11 * smooth((IN_Z - z) / (IN_Z - 62)) : z < -40 ? -15 + 11 * smooth((-40 - z) / (-40 - OUT_Z)) : -15;
const PIT = []; for (let z = IN_Z; z > OUT_Z; z -= 3) PIT.push(P(pitU(z), z)); PIT.push(P(pitU(OUT_Z), OUT_Z));
function segDist(x, z, a, b) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); }
const pitDist = (x, z) => { let d = 1e9; for (let i = 1; i < PIT.length; i++) d = Math.min(d, segDist(x, z, PIT[i - 1], PIT[i])); return d; };

// ---- 步行範圍（u, z 矩形） ----
const BAY = [42, 30, 18, 6, -6, -18], OUR = 2; // 六間維修站中心的 z
const WALK = [
  [-66, -33, -56, 100],   // 後方廣場與停車場
  [-23.4, -11.2, -34, 60], // 維修道與站前
  [-33.4, -23, 12.3, 23.7], // 我們的車庫（前後都通）
  ...BAY.map(z => [-32.6, -23, z - 5.7, z + 5.7]),
  [-33.4, -23, 48, 60], [-33.4, -23, -34, -24], // 繞過建築兩端
  [-34, -15, 94, 108],     // 往看台的通道
  [-16.6, -11.2, 102, 196], // 看台前走道
];
const walkable = (x, z) => { const u = x - xc(z); return WALK.some(r => u >= r[0] && u <= r[1] && z >= r[2] && z <= r[3]); };

// ---- 每個取樣點左右兩側：護欄距離、路緣、沙坑 ----
const curbed = PATH.map((p, i) => { for (let o = -5; o <= 5; o++) if (Math.abs(PATH[mod(i + o, M)].k) > .011) return true; return false; });
const hard = PATH.map((p, i) => { let k = 0; for (let o = -10; o <= 6; o++) { const q = PATH[mod(i + o, M)].k; if (Math.abs(q) > Math.abs(k)) k = q; } return Math.abs(k) > .022 ? Math.sign(k) : 0; }); // 1＝左彎（外側在右）
const clear = (x, z) => { let d = 1e9, e = 1e9; for (const q of PATH) { const r = (q.x - x) ** 2 + (q.z - z) ** 2; if (r < d) d = r; if (r < e) { const v = Math.sqrt(r) - q.w / 2; if (v < e - 0) e = Math.min(e, v); } } return [Math.sqrt(d), e]; };
// wallAt[side][i]：離中心線多遠放護欄（side 0＝左、1＝右）
const wallAt = [-1, 1].map(side => PATH.map((p, i) => {
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), outer = hard[i] && hard[i] === side, min = p.w / 2 + 3.2;
  for (let d = p.w / 2 + (outer ? 13 : Math.abs(p.k) > .011 ? 5 : 4.2); d >= min - .01; d -= .5) {
    const [near, edge] = clear(p.x + rx * side * d, p.z + rz * side * d);
    if (near >= d - .35 && edge >= 3.05) return d;
  }
  return 0;
}));
const sandTo = [0, 1].map(s => PATH.map((p, i) => hard[i] && hard[i] === (s ? 1 : -1) && wallAt[s][i] > p.w / 2 + 6 ? wallAt[s][i] - .6 : 0));

function makeWalls() {
  const out = [], pts = [];
  for (let s = 0; s < 2; s++) {
    const side = s ? 1 : -1; let prev = null, first = null;
    for (let i = 0; i <= M; i += 2) {
      const j = i % M, p = PATH[j], d = wallAt[s][j];
      let q = null;
      if (d) {
        const x = p.x + Math.cos(p.yaw) * side * d, z = p.z - Math.sin(p.yaw) * side * d;
        const mainLeft = side < 0 && p.x < TC.x - 74 && Math.abs(p.yaw) < .35 && p.z > -82 && p.z < 200; // 大直線左側改手工放
        const dup = pts.some(o => Math.abs(o.i - j) > 30 && Math.hypot(o.x - x, o.z - z) < 2.4); // 兩條路中間只放一道
        if (!mainLeft && !dup && pitDist(x, z) > 4.6) q = { x, z, i: j };
      }
      if (q && prev && Math.hypot(q.x - prev.x, q.z - prev.z) < 9 && clear((q.x + prev.x) / 2, (q.z + prev.z) / 2)[1] >= 3) out.push({ x0: prev.x, z0: prev.z, x1: q.x, z1: q.z, s: p.s, side });
      if (q) pts.push(q);
      prev = q;
    }
  }
  const line = (f, z0, z1, step = 6) => { let a = null; const n = Math.ceil(Math.abs(z1 - z0) / step); for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, q = P(f(z), z); if (a) out.push({ x0: a.x, z0: a.z, x1: q.x, z1: q.z, side: -1 }); a = q; } };
  line(() => -10.4, 60, -38);                 // 維修牆
  line(() => -10.8, 101, 199);                // 看台前護欄
  line(z => pitU(z) - 4.7, 90, 62, 4);        // 進站道外側
  line(z => pitU(z) - 4.7, -40, -69, 4);      // 出站道外側
  return out;
}

export function makeTrack({ scene, touch = false } = {}) {
  const root = new THREE.Group(); root.name = 'track'; root.visible = false; scene.add(root);
  const col = [], R = seeded(77), walls = makeWalls();
  const B = new Batch(), H = new Batch(), S = new Signs(), LB = new Batch(); // B 小物、H 建築（投影子）、S 招牌、LB 夜間會亮
  // 招牌超過 32 塊：改成四欄（最多 64 格，只用橫式）
  S.draw = function (text, bg, fg) {
    const g = this.g, i = this.h++, x = (i % 4) * 512, y = Math.floor(i / 4) * 128;
    g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 494, 110);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, x + 256, y + 68, 460, 96);
    return [x / 2048, 1 - (y + 128) / 2048, (x + 512) / 2048, 1 - y / 2048];
  };
  const addMesh = (m, cast = false) => { m.castShadow = cast; m.receiveShadow = true; root.add(m); return m; };
  const box = (x0, x1, z0, z1, tag) => col.push({ x0, x1, z0, z1, tag });
  // 斜線碰撞：切成一串小方塊
  const colLine = (ax, az, bx, bz, t = .3, tag = 'wall') => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 1.2)); for (let i = 0; i < n; i++) { const x0 = ax + (bx - ax) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z0 = az + (bz - az) * i / n, z1 = az + (bz - az) * (i + 1) / n; box(Math.min(x0, x1) - t / 2, Math.max(x0, x1) + t / 2, Math.min(z0, z1) - t / 2, Math.max(z0, z1) + t / 2, tag); } };
  const uLine = (u0, z0, u1, z1, t, tag) => { const a = P(u0, z0), b = P(u1, z1); colLine(a.x, a.z, b.x, b.z, t, tag); };
  // 以大直線座標擺方塊（跟著直線斜）
  const ub = (Bt, w, h, d, u, y, z, color, turn = 0) => { const p = P(u, z); Bt.box(w, h, d, p.x, y, p.z, color, 0, Y(z) + turn, 0); };
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const sign = (text, bg, fg, w, h, x, y, z, ry, both) => { for (const a of both ? [ry, ry + Math.PI] : [ry]) S.add(text, bg, fg, w, h, Mx.compose(V(x + Math.sin(a) * .06, y, z + Math.cos(a) * .06), Q.setFromEuler(E.set(0, a, 0)), V(1, 1, 1))); };
  const usign = (text, bg, fg, w, h, u, y, z, face, both) => { const p = P(u, z); sign(text, bg, fg, w, h, p.x, y, p.z, face + Y(z), both); };
  const EAST = Math.PI / 2, WEST = -Math.PI / 2, SOUTH = 0;

  // ================= 地面與路面 =================
  const flat = () => ({ p: [], c: [] });
  const tri = (F, a, b, c, color) => { // 一律朝上
    if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) [b, c] = [c, b];
    F.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) F.c.push(color.r, color.g, color.b);
  };
  const quad = (F, a, b, c, d, color) => { tri(F, a, b, c, color); tri(F, a, c, d, color); };
  const C = h => new THREE.Color(h);
  const flatMesh = (F, layer) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(F.c, 3));
    const n = new Float32Array(F.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const m = addMesh(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 3 })));
    m.renderOrder = -10 + layer; return m;
  };
  const ground = flat(), sand = flat(), road = flat(), paint = flat();
  const SEA = TC.x - 172;
  { // 草地
    const g = [C(0x62924a), C(0x669649), C(0x5e8d45), C(0x6a964a)], W = 14;
    for (let x = SEA; x < TC.x + 330; x += W) for (let z = -430; z < 450; z += W) quad(ground, [x, -.04, z], [x + W, -.04, z], [x + W, -.04, z + W], [x, -.04, z + W], g[R() * 4 | 0]);
  }
  // 沿賽道的帶子：offset a..b（a<b，右為正）
  const at3 = (p, o, y) => [p.x + Math.cos(p.yaw) * o, y, p.z - Math.sin(p.yaw) * o];
  const strip = (F, i, j, a0, b0, a1, b1, y, color) => { const p = PATH[i % M], q = PATH[j % M]; quad(F, at3(p, a0, y), at3(p, b0, y), at3(q, b1, y), at3(q, a1, y), color); };
  const asphalt = [C(0x55585e), C(0x585b61), C(0x52555b)], white = C(0xe8e8e2), red = C(0xd2281f), tan = C(0xd9c08a), tan2 = C(0xceb37c);
  for (let i = 0; i < M; i++) {
    const p = PATH[i], q = PATH[(i + 1) % M], a = p.w / 2, b = q.w / 2;
    strip(road, i, i + 1, -a, a, -b, b, .012, asphalt[(i >> 2) % 3]);
    for (const s of [-1, 1]) {
      strip(paint, i, i + 1, s * (a - .45), s * (a - .2), s * (b - .45), s * (b - .2), .022, white);
      if (curbed[i]) strip(paint, i, i + 1, s * a, s * (a + CURB), s * b, s * (b + CURB), .03, (i & 1) ? red : white);
      const k = s > 0 ? 1 : 0, d0 = sandTo[k][i], d1 = sandTo[k][(i + 1) % M];
      if (d0 && d1) strip(sand, i, i + 1, s * (a + CURB + .1), s * d0, s * (b + CURB + .1), s * d1, -.01, (i >> 1) & 1 ? tan : tan2);
    }
  }
  // 線位膠痕
  { const rub = C(0x37383c); for (let i = 0; i < M; i++) if (curbed[i]) { const o = i => clamp(PATH[i % M].k * 90, -2.4, 2.4) * -1; strip(road, i, i + 1, o(i) - 1.2, o(i) - .5, o(i + 1) - 1.2, o(i + 1) - .5, .016, rub); strip(road, i, i + 1, o(i) + .5, o(i) + 1.2, o(i + 1) + .5, o(i + 1) + 1.2, .016, rub); } }
  // 起終點格線與起跑格
  const onS = (s, o, ds, dof, color, y = .026) => { const a = at(s), b = at(s + ds); quad(paint, at3(a, o, y), at3(a, o + dof, y), at3(b, o + dof, y), at3(b, o, y), color); };
  { const w = at(0).w, n = 14, c = w / n; for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) onS(r * .9, -w / 2 + i * c, .9, c, (i + r) & 1 ? C(0x141416) : white); }
  const grid = [];
  for (let i = 0; i < 6; i++) {
    const s = mod(-6 - i * 7.5, LEN), o = i & 1 ? 2.8 : -2.8, p = at(s);
    grid.push({ x: p.x + Math.cos(p.yaw) * o, z: p.z - Math.sin(p.yaw) * o, yaw: p.yaw, s });
    onS(s + 2.6, o - 1.4, .25, 2.8, white); onS(s + 1, o - 1.4, 1.6, .2, white); onS(s + 1, o + 1.2, 1.6, .2, white);
  }
  // 維修道、維修區水泥地、後方廣場
  const uq = (F, u0, u1, z0, z1, y, color, step = 6) => { const n = Math.ceil((z1 - z0) / step); for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n; quad(F, [xc(a) + u0, y, a], [xc(a) + u1, y, a], [xc(b) + u1, y, b], [xc(b) + u0, y, b], color); } };
  uq(ground, -70, -34, -66, 104, -.02, C(0x8d8d86)); uq(ground, -34, -19, -44, 64, -.018, C(0xb4b2a8));
  uq(ground, -34, -10.8, 94, 108, -.016, C(0xa9a69b)); uq(ground, -17, -10.8, 102, 199, -.014, C(0xa9a69b)); uq(ground, -34, -17, 108, 196, -.012, C(0x9a978e));
  for (let i = 1; i < PIT.length; i++) {
    const a = PIT[i - 1], b = PIT[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
    const band = (F, o0, o1, y, c) => quad(F, [a.x + nx * o0, y, a.z + nz * o0], [a.x + nx * o1, y, a.z + nz * o1], [b.x + nx * o1, y, b.z + nz * o1 - (dz < 0 ? .3 : 0)], [b.x + nx * o0, y, b.z + nz * o0 - (dz < 0 ? .3 : 0)], c);
    band(road, -LANE, LANE, .006, C(0x66676b));
    for (const s of [-1, 1]) band(paint, s * (LANE - .25), s * LANE, .02, C(0xffd83a));
  }
  for (const z of BAY) { // 停車格線
    const c = z === BAY[OUR] ? C(0x1556a6) : white;
    uq(paint, -19.3, -19.1, z - 3.6, z + 3.6, .022, c); uq(paint, -15.1, -14.9, z - 3.6, z + 3.6, .022, c);
    uq(paint, -19.3, -14.9, z - 3.6, z - 3.4, .022, c); uq(paint, -19.3, -14.9, z + 3.4, z + 3.6, .022, c);
    if (z === BAY[OUR]) uq(paint, -23, -19.5, z - 4, z + 4, .002, C(0x2b6cbc));
  }
  for (let z = -52; z <= -4; z += 6) for (const u of [-64, -52, -40]) uq(paint, u, u + 6, z, z + .15, .002, white);

  // ================= 護欄、輪胎牆 =================
  walls.forEach((w, i) => {
    const dx = w.x1 - w.x0, dz = w.z1 - w.z0, L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2;
    B.box(.14, .34, L + .1, x, .68, z, 0xc9cfd4, 0, ry); B.box(.1, .22, L + .1, x, .32, z, 0x9aa2a8, 0, ry);
    B.box(.12, .84, .12, w.x0, .42, w.z0, 0x6d747a, 0, ry);
  });
  const tyres = [];
  for (let i = 0; i < M; i++) for (let s = 0; s < 2; s++) if (sandTo[s][i]) {
    const p = PATH[i], d = (s ? 1 : -1) * (wallAt[s][i] - .5), x = p.x + Math.cos(p.yaw) * d, z = p.z - Math.sin(p.yaw) * d;
    if (pitDist(x, z) > 5 && !tyres.some(t => Math.hypot(t[0] - x, t[1] - z) < .95)) tyres.push([x, z, i]);
  }
  {
    const g = new THREE.CylinderGeometry(.48, .48, .8, 10), m = addMesh(new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), tyres.length)), c = new THREE.Color();
    tyres.forEach(([x, z, i], k) => { m.setMatrixAt(k, Mx.makeTranslation(x, .4, z)); m.setColorAt(k, c.set(((i >> 3) % 3) ? 0x26272a : ((i >> 3) & 1) ? 0xd2281f : 0xe8e8e2)); });
  }
  // 煞車距離牌：重彎入口前 100、50 公尺
  {
    const entries = []; let calm = 0;
    for (let i = 0; i < M * 2; i++) { const p = PATH[i % M]; if (Math.abs(p.k) < .018) calm++; else { if (calm * DS > 55 && Math.abs(p.k) > .02 && i >= M) entries.push([i % M * DS, Math.sign(p.k)]); if (Math.abs(p.k) > .02) calm = 0; } }
    for (const [s, k] of entries) for (const d of [100, 50]) {
      const i = mod(Math.round((s - d) / DS), M); if (Math.abs(PATH[i].k) > .012) continue;
      const p = PATH[i], o = k * (p.w / 2 + 2.3), x = p.x + Math.cos(p.yaw) * o, z = p.z - Math.sin(p.yaw) * o;
      if (pitDist(x, z) < 5) continue;
      B.box(.1, .9, .1, x, .45, z, 0x55595e); sign(String(d), '#ffffff', '#141416', 2.4, 1.1, x, 1.35, z, p.yaw);
    }
  }

  // ================= 維修站、控制塔、頒獎台 =================
  const teams = ['有力板金隊', '阿土伯車隊', '什麼都修車隊', '熬夜調校社', '慢郎中車隊', '很會轉扳手隊'];
  BAY.forEach((z, i) => {
    const ours = i === OUR;
    for (const e of [z - 6, z + 6]) { ub(H, 10, 4.2, .35, -28, 2.1, e, 0xe9e4d6); uLine(-33, e, -23.2, e, .3, 'garage'); }
    if (ours) { // 後門
      for (const s of [-1, 1]) { ub(H, .3, 4.2, 3.6, -32.9, 2.1, z + s * 4.2, 0xe9e4d6); uLine(-32.9, z + s * 2.4, -32.9, z + s * 6, .3, 'garage'); }
      ub(H, .3, 1.2, 4.8, -32.9, 3.6, z, 0x1556a6);
    } else { ub(H, .3, 4.2, 12, -32.9, 2.1, z, 0xdcd6c6); uLine(-32.9, z - 6, -32.9, z + 6, .3, 'garage'); }
    ub(B, 9.9, .04, 11.6, -28, .012, z, ours ? 0x3f7fc4 : 0x8b8a84);
    ub(H, .5, .7, 12, -23.2, 3.85, z, ours ? 0x1556a6 : 0x3a3d42);
    usign(`${i + 1} ${teams[i]}`, ours ? '#ffd83a' : '#ffffff', ours ? '#1556a6' : '#33363c', 7.6, 1.15, -22.85, 3.82, z, EAST);
    // 工具車、輪胎架、燈管
    ub(B, .7, 1, 1.6, -32.2, .5, z - 4.6, ours ? 0xd2281f : 0x70757c); ub(B, .8, .08, 1.7, -32.2, 1.04, z - 4.6, 0x2a2c2f);
    for (let k = 0; k < 3; k++) { const q = P(-32.2, z + 4.2 + k * .5); B.cyl(.36, .26, q.x, .36, q.z, 0x222326, 10, 0, 0, Math.PI / 2); }
    ub(LB, .2, .08, 7, -27, 4.12, z, 0xffffff);
    usign(['輪胎不要亂摸', '工具借了要還', '阿伯說慢慢來', '咖啡在後面', '今天不熄火', '螺絲剩下不關我事'][i], '#2f3b46', '#ffd83a', 4.6, .8, -32.65, 2.8, z, EAST);
  });
  for (const [z0, z1] of [[-30, -24], [48, 54]]) { ub(H, 10, 4.2, z1 - z0, -28, 2.1, (z0 + z1) / 2, 0xd9d2c0); uLine(-28, z0, -28, z1, 10, 'garage'); }
  for (let z = -24; z <= 48; z += 12) { // 二樓貴賓室與紅瓦屋頂（分段跟著直線）
    ub(H, 10.6, .35, 12.1, -28, 4.4, z - 0, 0xbdb6a4); ub(H, 8.4, 2.6, 12.1, -28.6, 5.85, z, 0xf2eee2);
    ub(LB, .1, 1.4, 10, -24.36, 5.9, z, 0x7fb4d8); ub(B, .12, 1.7, .2, -24.3, 5.9, z - 2.5, 0x2a3540); ub(B, .12, 1.7, .2, -24.3, 5.9, z + 2.5, 0x2a3540);
    ub(B, .08, .7, 12, -22.85, 4.95, z, 0x9aa2a8);
    ub(H, 10.2, .5, 12.1, -28.6, 7.4, z, 0xb8492f); ub(H, 7, .55, 11, -28.6, 7.9, z, 0xc4553a); ub(H, 3.4, .5, 10, -28.6, 8.4, z, 0xa84029);
  }
  usign('大碰灣國際賽道', '#1556a6', '#ffffff', 16, 3, -33.3, 5.9, 6, WEST);
  { // 控制塔
    const z = -37, u = -28; ub(H, 5, 15, 5, u, 7.5, z, 0xe6e1d2); ub(H, 5.3, .8, 5.3, u, 5, z, 0x1556a6); ub(H, 8, .5, 8, u, 15.2, z, 0xbdb6a4);
    ub(LB, 7, 2.4, 7, u, 16.7, z, 0x8cc3e0); for (const a of [-3.5, 0, 3.5]) { ub(B, .2, 2.6, 7.2, u + a, 16.7, z, 0x3a4450); ub(B, 7.2, 2.6, .2, u, 16.7, z + a, 0x3a4450); }
    ub(H, 8.6, .6, 8.6, u, 18.2, z, 0xb8492f); ub(H, 4, 1.2, 4, u, 19, z, 0xc4553a); ub(B, .15, 4, .15, u, 21.6, z, 0x55595e); ub(B, 1.5, .8, .06, u + .8, 23, z, 0xd2281f);
    uLine(u, z - 2.5, u, z + 2.5, 5, 'tower'); usign('控制塔', '#ffffff', '#1556a6', 4.4, 1.1, u + 2.7, 11, z, EAST);
  }
  { // 頒獎台
    const u = -42, z = 36; [[0, 1.1, '1'], [-2.2, .75, '2'], [2.2, .5, '3']].forEach(([dz, h, t]) => { ub(H, 2, h, 2.15, u, h / 2, z + dz, 0xf2eee2); ub(B, 2.04, .12, 2.19, u, h, z + dz, 0xffd83a); usign(t, '#d2281f', '#ffffff', 1.4, Math.min(.4, h - .1), u - 1.02, h / 2 - .02, z + dz, WEST); });
    ub(H, .25, 4.6, 8, u + 1.6, 2.3, z, 0x1556a6); usign('頒獎台', '#1556a6', '#ffd83a', 6, 1.4, u + 1.46, 3.6, z, WEST); uLine(u, z - 3.4, u, z + 3.4, 2.6, 'podium'); uLine(u + 1.6, z - 4, u + 1.6, z + 4, .4, 'podium');
  }
  // 維修牆上的看板（牆高一公尺）
  ['有煞車皮行', '阿不拉機油', '爆胎王補胎', '不熄火電池', '轉得動螺絲行', '沒在怕保險'].forEach((t, i) => { const z = 52 - i * 16; ub(B, .24, 1.0, 12, -10.4, .5, z, 0xd9dde0); usign(t, ['#ffd83a', '#1556a6', '#d2281f', '#ffffff'][i % 4], ['#141416', '#ffffff', '#ffffff', '#d2281f'][i % 4], 6.4, .86, -10.24, .53, z, EAST); });
  uLine(-10.4, 60, -10.4, -38, .3, 'pitwall');

  // ================= 看台與觀眾 =================
  const seats = [];
  {
    const Z0 = 112, Z1 = 192, SEG = 8;
    for (let z = Z0 + SEG / 2; z < Z1; z += SEG) for (let r = 0; r < 6; r++) {
      const u = -18.2 - r * 1.7, h = .9 + r * .62;
      ub(H, 1.7, h, SEG - .06, u, h / 2, z, r & 1 ? 0xaaa69b : 0xbab6aa); ub(B, .5, .1, SEG - .9, u - .25, h + .28, z, [0x1556a6, 0xd2281f, 0xffd83a][((z - Z0) / SEG | 0) % 3]);
      for (let k = 0; k < 9; k++) seats.push([u + .2 + (R() - .5) * .3, h, z - SEG / 2 + .7 + k * .82 + (R() - .5) * .2]);
    }
    for (let z = Z0; z <= Z1; z += 16) { ub(B, .2, 8.4, .2, -28.4, 4.2, z, 0x6d747a); ub(B, 6.4, .14, .18, -25.6, 8.3, z, 0x6d747a); }
    for (let z = Z0 + 4; z < Z1; z += 8) ub(H, 7, .16, 8.05, -25.4, 8.5, z, ((z - Z0) / 8 | 0) & 1 ? 0x1556a6 : 0xf2eee2);
    uLine(-17.3, Z0, -17.3, Z1, .3, 'stand'); uLine(-28.6, Z0, -28.6, Z1, .5, 'stand'); uLine(-28.6, Z0, -17.3, Z0, .3, 'stand'); uLine(-28.6, Z1, -17.3, Z1, .3, 'stand');
    usign('大碰灣看台', '#d2281f', '#ffffff', 10, 1.9, -17, 7, 152, EAST, true);
    for (const z of [108, 196]) { ub(B, .2, 3, .2, -16.9, 1.5, z, 0x6d747a); usign(z < 150 ? '看台入口' : '請勿跨越護欄', '#1556a6', '#ffffff', 3.4, .85, -16.8, 2.7, z, EAST); }
  }
  // 香腸攤、飲料攤
  const stall = (u, z, face, text, c) => {
    ub(B, 1.4, 1, 3, u, .5, z, 0xb08455); ub(B, 1.6, .1, 3.2, u, 1.05, z, 0xd9dde0);
    for (let k = 0; k < 9; k++) { const q = P(u, z - 1 + k * .25); B.cyl(.07, .7, q.x, 1.18, q.z, 0xb5482f, 6, 0, 0, Math.PI / 2); }
    for (const dz of [-1.5, 1.5]) ub(B, .08, 2.6, .08, u, 1.3, z + dz, 0x55595e);
    for (let k = 0; k < 8; k++) ub(B, 2.6, .12, .48, u, 2.66, z - 1.68 + k * .48, k & 1 ? 0xf2eee2 : c);
    usign(text, '#ffd83a', '#a3120c', 3.4, .72, u + Math.sin(face) * 1.34, 2.3, z, face, true); uLine(u, z - 1.6, u, z + 1.6, 1.7, 'stall');
  };
  stall(-52, 26, EAST, '輸了吃香腸，贏了也吃香腸', 0xd2281f); stall(-52, 52, EAST, '阿財冰紅茶 續攤不續杯', 0x1556a6); stall(-28, 97, SOUTH, '香腸一支十五，打贏免費沒有', 0xd2281f);
  // 報名處
  { const u = -46, z = 66; ub(B, 1, 1, 3, u, .5, z, 0x1556a6); ub(B, 1.2, .08, 3.2, u, 1.04, z, 0xf2eee2); for (const dz of [-1.8, 1.8]) for (const du of [-.6, 1.2]) ub(B, .08, 2.8, .08, u + du, 1.4, z + dz, 0x9aa2a8); ub(H, 2.4, .16, 4.2, u + .3, 2.85, z, 0x1556a6); usign('比賽報名處', '#ffffff', '#d2281f', 3.6, .8, u - .95, 2.6, z, WEST, true); ub(B, .5, .05, .7, u - .1, 1.1, z + .6, 0xffffff); uLine(u, z - 1.6, u, z + 1.6, 1.2, 'desk'); }
  // 入口拱門（廣場西側）
  { const u = -50, z = 82; for (const dz of [-7, 7]) { ub(H, 1.2, 6.4, 1.2, u, 3.2, z + dz, 0xd2281f); const q = P(u, z + dz); box(q.x - .7, q.x + .7, q.z - .7, q.z + .7, 'arch'); } ub(H, 1, 2.2, 16.4, u, 6.6, z, 0x1556a6); ub(B, 1.1, .25, 16.6, u, 7.85, z, 0xffd83a); usign('大碰灣國際賽道', '#1556a6', '#ffd83a', 12.6, 1.95, u - .52, 6.6, z, WEST); usign('碰到請找什麼都修', '#ffffff', '#1556a6', 9, 1.5, u + .52, 6.6, z, EAST); }
  // 停車場的車
  {
    const colors = [0xd9483b, 0x3b78c4, 0xf1f1ec, 0x33363c, 0xf6c927, 0x37b3a5, 0x9aa2a8];
    for (const u of [-61, -49, -37]) for (let z = -49; z <= -7; z += 6) {
      if (R() < .25 || (u === -37 && z < -30)) continue;
      const c = colors[R() * 7 | 0]; ub(B, 4, .75, 1.9, u, .72, z, c); ub(B, 2.1, .6, 1.8, u + .2, 1.38, z, c); ub(B, 1.7, .36, 1.84, u + .2, 1.42, z, 0x26333f);
      for (const a of [-1.3, 1.3]) for (const b of [-.92, .92]) { const q = P(u + a, z + b); B.cyl(.36, .24, q.x, .36, q.z, 0x1c1d20, 8, Math.PI / 2); }
      uLine(u - 1.9, z, u + 1.9, z, 1.9, 'car');
    }
    usign('賽道停車場', '#1556a6', '#ffffff', 5, 1.1, -66, 2.6, -28, EAST, true); ub(B, .15, 2.2, .15, -66, 1.1, -28, 0x6d747a);
  }
  // 廣場外圍柵欄
  for (let z = -56; z <= 100; z += 4) if (Math.abs(z - 82) > 7) { ub(B, .1, 1.3, .1, -67, .65, z, 0x6d747a); ub(B, .06, .1, 4, -67, 1.15, z + 2, 0x9aa2a8); ub(B, .06, .1, 4, -67, .6, z + 2, 0x9aa2a8); }

  // 廣場熱鬧一點：旗桿、車隊帳篷
  for (let z = -52, i = 0; z <= 98; z += 10, i++) if (Math.abs(z - 82) > 9) { const c = [0xd2281f, 0xffd83a, 0x1556a6, 0xf2eee2][i % 4]; ub(B, .12, 6, .12, -65.6, 3, z, 0x9aa2a8); ub(B, .05, 1, 1.7, -65.6, 5.4, z + .9, c); }
  [[-61, 8, 0xd2281f], [-61, 40, 0x1556a6], [-61, 62, 0xffd83a], [-44, 14, 0xf2eee2], [-52, 96, 0x1556a6]].forEach(([u, z, c]) => {
    for (const a of [-2, 2]) for (const b of [-2, 2]) ub(B, .1, 2.5, .1, u + a, 1.25, z + b, 0x9aa2a8);
    const p = P(u, z); H.cyl(3.2, 1.3, p.x, 3.1, p.z, c, 4, 0, Math.PI / 4 + Y(z), 0, .08); ub(B, 3, .08, 1.1, u, .85, z, 0xf2eee2); ub(B, .7, .8, .7, u - .9, .4, z + 1.2, 0x33363c);
    uLine(u - 2, z, u + 2, z, 3.4, 'tent');
  });

  // ================= 起跑燈架 =================
  const lampFaces = [];
  {
    const p = at(4), h = p.w / 2 + 3.4, ry = p.yaw, rx = Math.cos(ry), rz = -Math.sin(ry);
    for (const s of [-1, 1]) B.box(.4, 6.4, .4, p.x + rx * s * h, 3.2, p.z + rz * s * h, 0x3a4450, 0, ry);
    B.box(h * 2 + .4, .5, .5, p.x, 6.3, p.z, 0x3a4450, 0, ry); B.box(4.4, 1.1, .35, p.x, 5.45, p.z, 0x141416, 0, ry);
    for (let i = 0; i < 5; i++) { const g = new THREE.CircleGeometry(.3, 14).toNonIndexed(); g.rotateY(ry); g.translate(p.x + rx * (i - 2) * .82 + Math.sin(ry) * .2, 5.45, p.z + rz * (i - 2) * .82 + Math.cos(ry) * .2); lampFaces.push(g); }
    sign('大碰灣', '#1556a6', '#ffd83a', 5, .9, p.x, 7, p.z, ry, true);
  }
  const lg = new THREE.BufferGeometry(), lv = lampFaces[0].attributes.position.count;
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lampFaces.flatMap(g => [...g.attributes.position.array]), 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(lv * 15), 3));
  addMesh(new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
  function lights(n) {
    const c = new THREE.Color(), a = lg.attributes.color;
    for (let i = 0; i < 5; i++) { c.set(n >= 6 ? 0x22ff55 : i < n ? 0xff1c10 : 0x3a1a18); for (let k = 0; k < lv; k++) a.setXYZ(i * lv + k, c.r, c.g, c.b); }
    a.needsUpdate = true;
  }
  lights(0);

  // ================= 成績看板 =================
  const bc = document.createElement('canvas'); bc.width = 512; bc.height = 320;
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 4;
  let boardLines = [];
  function board(lines) {
    boardLines = lines || [];
    const g = bc.getContext('2d'); g.fillStyle = '#0c1622'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#1556a6'; g.fillRect(0, 0, 512, 56);
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#ffd83a'; fitText(g, '大碰灣 成績看板', 256, 30, 480, 40);
    const list = boardLines.length ? boardLines.slice(0, 7) : ['今日尚無成績', '歡迎來碰一下'];
    g.textAlign = 'left'; list.forEach((t, i) => { g.fillStyle = i ? '#ffffff' : '#ffd83a'; fitText(g, String(t), 24, 78 + i * 36, 464, 32); });
    bt.needsUpdate = true;
  }
  board([]);
  {
    const u = -42, z = -42, p = P(u, z), q = P(u, z + 4);
    for (const d of [-3.4, 3.4]) ub(B, .3, 3, .3, u + d, 1.5, z, 0x3a4450);
    ub(H, 8.4, 5.3, .4, u, 5, z, 0x22303e);
    const m = addMesh(new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshBasicMaterial({ map: bt, toneMapped: false }))); m.position.set(p.x + Math.sin(Y(z)) * .22, 5, p.z + Math.cos(Y(z)) * .22); m.rotation.y = Y(z);
    uLine(u - 3.6, z, u + 3.6, z, .5, 'board');
    var boardSpot = { x: q.x, z: q.z + 2 };
  }

  // ================= 風景 =================
  const blockers = []; // 擋轉播視線的大東西 { x0,x1,z0,z1,h }
  const block = (u0, u1, z0, z1, h) => { for (let z = z0; z < z1; z += 8) { const e = Math.min(z1, z + 8), c = xc((z + e) / 2); blockers.push({ x0: c + u0, x1: c + u1, z0: z, z1: e, h }); } };
  block(-33, -23, -30, 54, 8.8); block(-30.5, -25.5, -40, -34, 19); block(-29, -17, 112, 192, 8.6);
  // 海、碼頭、水上飛機觀景台
  const sea = flat();
  quad(sea, [TC.x - 900, -.6, -600], [SEA, -.6, -600], [SEA, -.6, 600], [TC.x - 900, -.6, 600], C(0x2b6f8f));
  for (let i = 0; i < (touch ? 90 : 220); i++) { const x = SEA - 4 - R() * R() * 260, z = -380 + R() * 760, w = 2 + R() * 5; quad(sea, [x, -.56, z], [x + .5, -.56, z], [x + .5, -.56, z + w], [x, -.56, z + w], C(0x8fc4d4)); }
  B.box(2, .9, 880, SEA + 1, -.35, 10, 0xb4b0a4);
  for (const z of [-90, -40, 40]) { B.box(34, .3, 2.6, SEA - 17, -.1, z, 0xc2bdae); for (let k = 0; k < 6; k++) B.box(.4, 1, .4, SEA - 4 - k * 6, -.45, z + 1.2, 0x6b5a45); for (let k = 0; k < 3; k++) { const x = SEA - 9 - k * 10; B.box(6, .7, 2, x, -.2, z - 3, [0xf2eee2, 0xd2281f, 0x1556a6][k]); B.box(2.2, .8, 1.5, x + .6, .5, z - 3, 0xf2eee2); B.box(.1, 3, .1, x - 1, 1.5, z - 3, 0x9aa2a8); } }
  { // 觀景台與水上飛機
    const z = 170; B.box(20, .35, 14, SEA - 9, 0, z, 0xa9825a); for (let k = 0; k <= 10; k++) for (const s of [-7, 7]) B.box(.1, 1.1, .1, SEA - 19 + k * 2, .7, z + s, 0xf2eee2); for (const s of [-7, 7]) B.box(20, .1, .1, SEA - 9, 1.25, z + s, 0xf2eee2);
    sign('水上飛機觀景台', '#ffffff', '#1556a6', 8, 1.5, SEA - 2, 3, z, EAST, true); B.box(.2, 2.4, .2, SEA - 2, 1.2, z, 0x6d747a);
    const x = SEA - 34, pz = z + 6; for (const s of [-1.5, 1.5]) B.box(6.4, .5, .7, x, -.3, pz + s, 0xf2eee2), B.box(.15, 1.2, .15, x + 1, .5, pz + s, 0x55595e), B.box(.15, 1.2, .15, x - 1, .5, pz + s, 0x55595e);
    B.box(7.6, 1.3, 1.3, x, 1.6, pz, 0xffd83a); B.box(1.7, .2, 11, x + .4, 2.4, pz, 0xf2eee2); B.box(1, .14, 3.6, x - 3.4, 2, pz, 0xf2eee2); B.box(1.1, 1.6, .14, x - 3.5, 2.6, pz, 0xd2281f); B.box(.12, 2.4, .2, x + 3.9, 1.6, pz, 0x33363c);
  }
  // 環灣道路（上方外側）
  const toW = (px, py) => ({ x: TC.x + (px - 600) * .36, z: (py - 660) * .36 });
  const ring = [[-40, -105], [150, -85], [330, -45], [520, 25], [720, 90], [900, 160], [1060, 215], [1180, 280], [1270, 370], [1300, 520], [1305, 900], [1305, 1500]].map(([a, b]) => toW(a, b));
  const ringAcc = [0]; for (let i = 1; i < ring.length; i++) ringAcc.push(ringAcc[i - 1] + Math.hypot(ring[i].x - ring[i - 1].x, ring[i].z - ring[i - 1].z));
  const ringAt = s => { let i = 1; while (i < ring.length - 1 && ringAcc[i] < s) i++; const a = ring[i - 1], b = ring[i], t = (s - ringAcc[i - 1]) / (ringAcc[i] - ringAcc[i - 1]); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) }; };
  for (let i = 1; i < ring.length; i++) { const a = ring[i - 1], b = ring[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), nx = -dz / L * 6, nz = dx / L * 6; quad(road, [a.x + nx, .004, a.z + nz], [a.x - nx, .004, a.z - nz], [b.x - nx, .004, b.z - nz], [b.x + nx, .004, b.z + nz], C(0x6a6c70)); quad(paint, [a.x + nx * .03, .016, a.z + nz * .03], [a.x - nx * .03, .016, a.z - nz * .03], [b.x - nx * .03, .016, b.z - nz * .03], [b.x + nx * .03, .016, b.z + nz * .03], C(0xffd83a)); }
  const onRing = (x, z) => ring.some((b, i) => i && segDist(x, z, ring[i - 1], b) < 9);
  // 東側小機場
  const RW = TC.x + 182;
  quad(road, [RW - 11, .002, -80], [RW + 11, .002, -80], [RW + 11, .002, 260], [RW - 11, .002, 260], C(0x5a5b5e));
  for (let z = -60; z < 215; z += 16) quad(paint, [RW - .4, .014, z], [RW + .4, .014, z], [RW + .4, .014, z + 8], [RW - .4, .014, z + 8], white);
  for (let x = -8; x <= 8; x += 2.6) if (Math.abs(x) > 1) quad(paint, [RW + x - .6, .014, 244], [RW + x + .6, .014, 244], [RW + x + .6, .014, 256], [RW + x - .6, .014, 256], white);
  { // 跑道號碼 36（從南邊看是正的）
    const seg = (cx, cz, a) => { const w = 4, h = 4; const S7 = { a: [0, -h, w, 1], g: [0, 0, w, 1], d: [0, h, w, 1], b: [w / 2, -h / 2, 1, h], c: [w / 2, h / 2, 1, h], e: [-w / 2, h / 2, 1, h], f: [-w / 2, -h / 2, 1, h] }; for (const k of a) { const [x, z, sx, sz] = S7[k]; quad(paint, [cx + x - sx / 2, .014, cz + z - sz / 2], [cx + x + sx / 2, .014, cz + z - sz / 2], [cx + x + sx / 2, .014, cz + z + sz / 2], [cx + x - sx / 2, .014, cz + z + sz / 2], white); } };
    seg(RW - 3.6, 231, 'abgcd'); seg(RW + 3.6, 231, 'afgedc');
  }
  H.box(16, 6, 22, RW + 26, 3, 40, 0xc9cfd4); H.box(17, .6, 23, RW + 26, 6.3, 40, 0x6d8aa0); B.box(.15, 6, .15, RW - 16, 3, 200, 0x6d747a); B.box(2.6, .7, .7, RW - 14.8, 5.8, 200, 0xf0642c);
  // 中間空地的房子（空照圖上的幾棟）
  for (const [px, py, w, d, c] of [[470, 182, 32, 26, 0x9aa2a8], [705, 272, 26, 13, 0x8d9298], [517, 520, 54, 12, 0x6a6560], [685, 516, 42, 11, 0xd9d2c0], [485, 940, 36, 11, 0xf2eee2], [492, 1012, 30, 12, 0xf2eee2], [882, 750, 46, 11, 0xbdb6a4], [916, 925, 46, 11, 0xd9d2c0]]) {
    const p = toW(px, py); let ok = true; for (let a = -1; a <= 1; a += .5) for (let b = -1; b <= 1; b += .5) if (clear(p.x + a * w / 2, p.z + b * d / 2)[1] < 6) ok = false;
    if (!ok) continue; H.box(w, 4.4, d, p.x, 2.2, p.z, c); H.box(w + 1, .5, d + 1, p.x, 4.6, p.z, 0x8c8f94); for (let x = -w / 2 + 3; x < w / 2 - 2; x += 4) LB.box(1.4, 1.2, .1, p.x + x, 2.4, p.z + d / 2 + .02, 0x6f9fbe);
    blockers.push({ x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - d / 2, z1: p.z + d / 2, h: 5 });
  }
  const thin = []; // 轉播鏡頭前要避開的細長物 [x, z, 半徑]
  const inBlock = (x, z, m = 2) => blockers.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  // 路邊看板（大直線以外）
  {
    const ads = ['有煞車皮行', '阿不拉機油', '爆胎王補胎', '不熄火電池', '轉得動螺絲行', '沒在怕保險', '快樂兜風輪胎', '阿嬤冰果室', '一路順風排氣管', '什麼都修車行'];
    let n = 0, last = null;
    for (const w of walls) {
      if (w.s == null) continue; const x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2;
      if (z > -90 && z < 200 && x < xc(z)) continue;
      if (last && Math.hypot(x - last[0], z - last[1]) < 62) continue;
      const p = at(w.s), dx = p.x - x, dz = p.z - z, L = Math.hypot(dx, dz), a = Math.atan2(dx, dz), bx = x - dx / L * .7, bz = z - dz / L * .7;
      if (Math.hypot(w.x1 - w.x0, w.z1 - w.z0) < 3 || clear(bx, bz)[1] < 3) continue;
      for (const s of [-2.8, 2.8]) B.box(.14, 1.2, .14, bx + Math.cos(a) * s, .6, bz - Math.sin(a) * s, 0x55595e);
      const i = n++ % ads.length; sign(ads[i], ['#ffd83a', '#1556a6', '#d2281f', '#ffffff'][i % 4], ['#141416', '#ffffff', '#ffffff', '#1556a6'][i % 4], 6.4, 1.6, bx, 1.9, bz, a); last = [x, z]; for (const s of [-2.4, 0, 2.4]) thin.push([bx + Math.cos(a) * s, bz - Math.sin(a) * s, 1.4]);
    }
  }
  // 看台正對面的大看板
  [['有煞車皮行 祝大家煞得住', '#ffd83a', '#141416', 133], ['阿不拉機油 喝的不要拿錯', '#1556a6', '#ffffff', 157]].forEach(([t, bg, fg, z]) => {
    ub(B, .3, 4, 15, 15.2, 3.6, z, 0x3a4450); for (const d of [-6, 6]) ub(B, .3, 2, .3, 15.2, 1, z + d, 0x55595e); usign(t, bg, fg, 14.4, 3.5, 15, 3.6, z, WEST); block(15, 15.4, z - 7.5, z + 7.5, 5.6);
  });
  // 椰子樹與樹叢
  {
    const palm = (x, z) => {
      thin.push([x, z, 2]);
      const h = 6 + R() * 3.5, lean = (R() - .5) * .12;
      B.cyl(.22, h, x, h / 2, z, 0x8a7258, 6, 0, 0, lean, .6); const tx = x - Math.sin(lean) * h / 2, a0 = R() * TAU;
      for (let i = 0; i < 7; i++) { const a = a0 + i * TAU / 7, c = i & 1 ? 0x3f7d36 : 0x4f9140; B.box(.9, .08, 2.1, tx + Math.sin(a) * .95, h + .15, z + Math.cos(a) * .95, c, -.12, a, 0); B.box(.55, .07, 1.6, tx + Math.sin(a) * 2.4, h - .3, z + Math.cos(a) * 2.4, c, .55, a, 0); }
      B.ball(.35, tx, h, z, 0x6b5330);
    };
    const free = (x, z) => clear(x, z)[1] > 16 && !onRing(x, z) && !inBlock(x, z, 4) && Math.abs(x - RW) > 17 && x > SEA + 3 && !(x - xc(z) < 2 && x - xc(z) > -70 && z > -70 && z < 200);
    const N = touch ? 60 : 130; for (let i = 0, k = 0; i < 3000 && k < N; i++) { const x = TC.x - 160 + R() * 420, z = -300 + R() * 600; if (free(x, z)) { palm(x, z); k++; } }
    for (let z = -100; z <= 200; z += touch ? 24 : 14) palm(xc(z) - 74, z);
    const G = touch ? 90 : 240; for (let i = 0, k = 0; i < 4000 && k < G; i++) { const x = TC.x - 140 + R() * 420, z = -290 + R() * 580; if (!free(x, z)) continue; k++; const r = 1.2 + R() * 2.2; B.ball(r, x, r * .35, z, [0x3f6e34, 0x4c7f3a, 0x35602f][k % 3], .75); }
  }

  // ================= 燈桿（夜間亮，不加光源） =================
  const poles = [];
  {
    const add = (x, z, tx, tz) => {
      const dx = tx - x, dz = tz - z, L = Math.hypot(dx, dz), a = Math.atan2(dx, dz), hx = x + dx / L * 1.6, hz = z + dz / L * 1.6;
      B.box(.22, 9, .22, x, 4.5, z, 0x7d848a); B.box(.12, .12, 1.7, x + dx / L * .8, 8.95, z + dz / L * .8, 0x7d848a, 0, a);
      B.box(1.1, .2, .6, hx, 8.95, hz, 0x3a4450, 0, a); LB.box(.95, .14, .5, hx, 8.8, hz, 0xfff4d8, 0, a); poles.push({ x: x + dx / L * 4.5, z: z + dz / L * 4.5, hx, hz });
    };
    for (let i = 0; i < M; i += 22) {
      const p = PATH[i]; if (p.x < TC.x - 74 && Math.abs(p.yaw) < .35 && p.z > -82 && p.z < 200) continue;
      const s = (hard[i] || 1) > 0 ? 1 : 0, d = wallAt[s][i]; if (!d) continue;
      const o = (s ? 1 : -1) * (d + .5), x = p.x + Math.cos(p.yaw) * o, z = p.z - Math.sin(p.yaw) * o;
      if (clear(x, z)[1] > 3 && !poles.some(q => Math.hypot(q.hx - x, q.hz - z) < 20)) add(x, z, p.x, p.z);
    }
    for (let z = -80; z <= 196; z += 28) { const a = P(-8.8, z === -52 ? -50 : z); if (pitDist(a.x, a.z) > 4) add(a.x, a.z, a.x + 9, a.z); } // 大直線
    for (let z = -20; z <= 56; z += 25) { const a = P(-22.4, z); poles.push({ x: a.x + 4, z, hx: a.x, hz: z }); }
    for (const z of [-30, 10, 46, 72]) { const a = P(-55, z); add(a.x, a.z, a.x + 9, a.z); }
  }
  const radial = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,205,1)'); r.addColorStop(.45, 'rgba(255,225,170,.45)'); r.addColorStop(1, 'rgba(255,210,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const addMat = { map: radial, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const pp = [], uv = [], hp = [];
  for (const l of poles) { for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { pp.push(l.x + (a - .5) * 22, .05, l.z + (b - .5) * 22); uv.push(a, b); } hp.push(l.hx, 8.75, l.hz); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const pools = addMesh(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ ...addMat, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -18 }))); pools.receiveShadow = false; pools.renderOrder = 1;
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  const halos = new THREE.Points(hg, new THREE.PointsMaterial({ ...addMat, size: 4.5 })); root.add(halos);

  // ================= 合併建出 =================
  flatMesh(ground, 0); flatMesh(sand, 1); const roadMesh = flatMesh(road, 2), paintMesh = flatMesh(paint, 4);
  const seaMesh = flatMesh(sea, 0); seaMesh.receiveShadow = false;
  addMesh(B.build()); addMesh(H.build(), true);
  const signs = addMesh(S.build()); signs.receiveShadow = false;
  const lamps = addMesh(LB.build(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffe2ae, emissiveIntensity: 0 })));

  // ---- 觀眾（兩個 instanced，跳動交給 shader） ----
  const clock = { value: 0 }, hop = { value: .22 };
  for (let i = seats.length; i--;) { const j = R() * (i + 1) | 0;[seats[i], seats[j]] = [seats[j], seats[i]]; }
  const NC = Math.min(seats.length, touch ? 170 : 460);
  const jumpMat = () => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = sh => { sh.uniforms.uT = clock; sh.uniforms.uJ = hop; sh.vertexShader = 'uniform float uT,uJ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z*2.9;\ntransformed.y+=max(0.,sin(uT*7.+ph))*uJ*step(.35,fract(ph*3.7));\n#endif'); };
    return m;
  };
  const torso = new Batch(); torso.box(.34, .56, .5, 0, .62, 0, 0xffffff); for (const s of [-1, 1]) torso.box(.1, .42, .1, .02, .98, s * .34, 0xffffff, s * .45); torso.box(.3, .3, .4, .1, .2, 0, 0x8a8f99);
  const head = new Batch(); head.ball(.17, 0, 1.08, 0, 0xf0c29c); head.ball(.175, -.04, 1.15, 0, 0x2a1d18, .7);
  const crowdMeshes = [torso, head].map(b => { const g = b.build(jumpMat()); const m = addMesh(new THREE.InstancedMesh(g.geometry, g.material, NC)); return m; });
  const shirts = [0xd9483b, 0x3b78c4, 0xf6c927, 0x37b3a5, 0xe9418b, 0xf1f1ec, 0x6b57a8, 0xf0642c].map(c => new THREE.Color(c));
  for (let i = 0; i < NC; i++) { const [u, y, z] = seats[i], p = P(u, z); Mx.compose(V(p.x, y, p.z), Q.setFromEuler(E.set(0, Y(z), 0)), V(1, 1, 1)); for (const m of crowdMeshes) m.setMatrixAt(i, Mx); crowdMeshes[0].setColorAt(i, shirts[R() * 8 | 0]); }
  for (const m of crowdMeshes) m.computeBoundingSphere();
  const crowd = k => { k = clamp(k, 0, 1); for (const m of crowdMeshes) { m.count = Math.round(NC * k); m.visible = m.count > 0; } };
  crowd(.6);

  // ---- 遠山：跟著鏡頭走 ----
  const HB = new Batch();
  for (let l = 0; l < 2; l++) for (let i = 0; i < 30; i++) {
    const a = i / 30 * TAU + l * .1, west = Math.sin(a) < -.55; if (west && (l || i % 3)) continue; // 西邊是海，只留幾座小島
    const r = 400 - l * 34, h = west ? 7 + R() * 7 : (l ? 14 : 34) + R() * (l ? 14 : 30);
    HB.cyl(west ? 26 : 52, h, Math.sin(a) * r, h / 2 - 6, Math.cos(a) * r, l ? 0x7fa58f : 0x90aec6, 6, 0, R() * 3, 0, .08);
  }
  const hills = HB.build(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); hills.castShadow = hills.receiveShadow = false; hills.frustumCulled = false;
  hills.onBeforeRender = (r, s, camera) => { hills.matrixWorld.makeTranslation(camera.position.x, 0, camera.position.z); };
  root.add(hills);

  // ---- 環灣道路車流剪影、輕航機 ----
  const NT = touch ? 7 : 12, tg = new Batch(); tg.box(1.8, .8, 4, 0, .75, 0, 0xffffff); tg.box(1.6, .65, 2, 0, 1.45, .2, 0xffffff); tg.box(1.9, .4, 2.8, 0, .25, 0, 0x222222);
  const traffic = addMesh(new THREE.InstancedMesh(tg.build().geometry, new THREE.MeshLambertMaterial({ vertexColors: true }), NT)); traffic.frustumCulled = false;
  const cars = Array.from({ length: NT }, (_, i) => ({ s: R() * ringAcc[ringAcc.length - 1], dir: i & 1 ? 1 : -1, v: 11 + R() * 7 }));
  for (let i = 0; i < NT; i++) traffic.setColorAt(i, new THREE.Color([0x5a6775, 0x3d4a5c, 0x8b95a0, 0x6b4a4a][i % 4]));
  const PB = new Batch(); PB.box(1, 1, 6, 0, 0, 0, 0xf2eee2); PB.box(10, .16, 1.5, 0, .6, -.6, 0xf2eee2); PB.box(3.4, .12, .9, 0, .1, 2.8, 0xd2281f); PB.box(.12, 1.5, 1, 0, .9, 2.8, 0xd2281f); PB.box(2.2, .14, .14, 0, 0, -3.1, 0x33363c); PB.box(1.05, .25, 4, 0, -.1, 0, 0x1556a6);
  const plane = PB.build(); plane.castShadow = false; root.add(plane);

  // ---- 動起來 ----
  let lamp = -1, T = 0;
  const fogC = new THREE.Color();
  function setLamp(v) {
    lamp = v; lamps.material.emissiveIntensity = v * 1.5; signs.material.emissiveIntensity = .18 + v * .45;
    roadMesh.material.emissive.setRGB(.022 * v, .022 * v, .026 * v); paintMesh.material.emissive.setRGB(.07 * v, .07 * v, .07 * v); pools.material.opacity = v * .5; halos.material.opacity = v * .9; pools.visible = halos.visible = v > .01;
    hills.material.color.setRGB(1 - .72 * v, 1 - .7 * v, 1 - .55 * v); seaMesh.material.color.setRGB(1 - .4 * v, 1 - .35 * v, 1 - .2 * v);
  }
  setLamp(0);
  function update(dt) {
    // 天色由霧的亮度判斷（night.js 每幀改它），傍晚就開燈
    if (scene.fog) { fogC.copy(scene.fog.color); const v = clamp((.55 - (fogC.r * .21 + fogC.g * .72 + fogC.b * .07)) / .3, 0, 1); if (Math.abs(v - lamp) > .01) setLamp(v); }
    const L = ringAcc[ringAcc.length - 1];
    cars.forEach((c, i) => { c.s = mod(c.s + c.v * c.dir * dt, L); const p = ringAt(c.s), o = c.dir * 2.8, yaw = c.dir > 0 ? p.yaw : p.yaw + Math.PI; traffic.setMatrixAt(i, Mx.compose(V(p.x + Math.cos(p.yaw) * o, 0, p.z - Math.sin(p.yaw) * o), Q.setFromEuler(E.set(0, yaw, 0)), V(1, 1, 1))); });
    traffic.instanceMatrix.needsUpdate = true;
    const u = (T + 6) % 55 / 38; plane.visible = u < 1; // 起飛、左轉繞一圈
    if (plane.visible) {
      const climb = smooth((u - .15) / .3), turn = smooth((u - .4) / .6);
      const z = 230 - Math.min(u, .55) / .55 * 420 + turn * 120, x = RW + turn * 130;
      plane.position.set(x, 1.3 + climb * 34 + turn * 14, z); plane.rotation.set(climb * (1 - turn) * .18, -turn * 2.4, turn * (1 - turn) * -1.4, 'YXZ');
    }
  }
  function tick(dt, t) {
    if (!root.visible) return;
    T = t == null ? T + dt : t; clock.value = T; update(dt);
  }

  // ================= 查詢 =================
  const surface = (x, z) => {
    const p = project(x, z), d = Math.abs(p.off);
    if (d <= p.w / 2) return 'road';
    const i = Math.round(p.s / DS) % M;
    if (curbed[i] && d <= p.w / 2 + CURB) return 'curb';
    const u = x - xc(z);
    if (z <= IN_Z && z >= OUT_Z && u > -50 && u < 0 && pitDist(x, z) <= LANE) return 'pit';
    if (z > -32 && z < 60 && u > -33 && u < -11) return 'pit';
    if (walkable(x, z)) return 'plaza';
    const s = sandTo[p.off > 0 ? 1 : 0][i];
    return s && d <= s ? 'sand' : 'grass';
  };

  // ---- 轉播機位：每段自動挑一個看得到、不壓在路上的位置 ----
  const sight = (c, p) => !blockers.some(b => { // 線段穿過方塊？
    let t0 = 0, t1 = 1;
    for (const [a, d, lo, hi] of [[c.x, p.x - c.x, b.x0, b.x1], [c.y, .8 - c.y, 0, b.h], [c.z, p.z - c.z, b.z0, b.z1]]) {
      if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) return false; continue; }
      let u = (lo - a) / d, v = (hi - a) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
    }
    return true;
  });
  const NCAM = 16, cams = [], near = [...thin, ...poles.map(q => [q.hx, q.hz, 1.6])];
  for (let n = 0; n < NCAM; n++) {
    const s0 = n * LEN / NCAM, s1 = (n + 1) * LEN / NCAM, mid = (s0 + s1) / 2, pts = []; for (let s = s0; s <= s1; s += 6) pts.push(at(s)); pts.push(at(s1));
    let best = null, score = -1e9;
    for (const ds of [30, 55, 0, -30, -55]) for (const side of [1, -1]) for (const off of [9, 14, 20]) for (const y of [5.5, 8, 12]) {
      const p = at(mid + ds), o = side * (p.w / 2 + off), c = { x: p.x + Math.cos(p.yaw) * o, y, z: p.z - Math.sin(p.yaw) * o };
      if (clear(c.x, c.z)[1] < 4.5 || inBlock(c.x, c.z, 1.5) || c.x < SEA) continue;
      let mess = 0; for (const s of [mid - LEN / NCAM / 3, mid, mid + LEN / NCAM / 3]) { const q = at(s); for (const [tx, tz, r] of near) if (Math.hypot(tx - c.x, tz - c.z) < 30 && segDist(tx, tz, c, q) < r) mess++; }
      let seen = 0, far = 0; for (const q of pts) { if (sight(c, q)) seen++; far = Math.max(far, Math.hypot(q.x - c.x, q.z - c.z)); }
      const v = seen / pts.length * 1000 - mess * 60 - far - y * .8 - Math.abs(ds) * .1; if (v > score) { score = v; best = c; }
    }
    if (!best) { const p = at(mid); best = { x: p.x, y: 14, z: p.z }; }
    cams.push({ ...best, s0, s1 });
  }

  // ================= 小地圖 =================
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of PATH) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  x0 = Math.min(x0, xc(0) - 20);
  const outline = new Path2D(), pitLine = new Path2D();
  PATH.forEach((p, i) => outline[i ? 'lineTo' : 'moveTo'](p.x - x0, p.z - z0)); outline.closePath();
  PIT.forEach((p, i) => pitLine[i ? 'lineTo' : 'moveTo'](p.x - x0, p.z - z0));
  function drawMap(g, w, h, dots = []) {
    const pad = 8, k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0)), ox = (w - (x1 - x0) * k) / 2, oz = (h - (z1 - z0) * k) / 2;
    g.clearRect(0, 0, w, h); g.save(); g.translate(ox, oz); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = 'rgba(12,22,34,.85)'; g.lineWidth = 8 / k; g.stroke(outline);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.4 / k; g.stroke(outline);
    g.strokeStyle = '#ffd83a'; g.lineWidth = 1.6 / k; g.stroke(pitLine);
    const s = at(0); g.fillStyle = '#d2281f'; g.fillRect(s.x - x0 - 7 / k, s.z - z0 - 1.5 / k, 14 / k, 3 / k);
    for (const d of [...dots].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))) { g.beginPath(); g.arc(d.x - x0, d.z - z0, (d.me ? 5 : 3.6) / k, 0, TAU); g.fillStyle = typeof d.color === 'number' ? '#' + d.color.toString(16).padStart(6, '0') : d.color || '#1556a6'; g.fill(); g.lineWidth = (d.me ? 2 : 1) / k; g.strokeStyle = d.me ? '#ffffff' : '#0c1622'; g.stroke(); }
    g.restore();
  }

  // ================= 點位 =================
  const spot = (u, z, yaw) => ({ ...P(u, z), yaw: yaw + Y(z) });
  const bz = BAY[OUR], boxAt = { ...P(-17.1, bz), yaw: Y(bz) };
  // 每個車庫前面一格，往車庫那邊靠，維修道才過得去
  const stalls = BAY.map(z => ({ ...P(-20.4, z), yaw: Y(z) }));
  const pit = { box: stalls[OUR], stalls, ours: OUR, path: PIT.map(p => ({ x: p.x, z: p.z })), inS: project(PIT[0].x, PIT[0].z).s, outS: project(PIT[PIT.length - 1].x, PIT[PIT.length - 1].z).s, limit: 12 };
  // crew：四輪（左前、右前、左後、右後）、車頭、車尾。yaw 同車子慣例，面向車
  const crew = [[-1.6, -1.35, -Math.PI / 2], [1.6, -1.35, Math.PI / 2], [-1.6, 1.35, -Math.PI / 2], [1.6, 1.35, Math.PI / 2], [0, -3, Math.PI], [0, 3, 0]].map(([u, dz, a]) => spot(-17.1 + u, bz + dz, a));
  const spots = {
    arrive: spot(-60, 82, -Math.PI / 2 + .35), stand: spot(-13.4, 140, -Math.PI / 2 + .5),
    signup: P(-47.6, 66), garage: spot(-28, bz, -Math.PI / 2), crew, board: boardSpot,
  };

  return {
    root, col, walls: walls.map(({ x0, z0, x1, z1 }) => ({ x0, z0, x1, z1 })), surface, grid, pit, spots, walkable, cams,
    lights, crowd, board, tick, drawMap,
    setActive(on) { root.visible = !!on; if (on) { clock.value = T; update(0); } },
    get active() { return root.visible; },
  };
}
