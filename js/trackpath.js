// 大碰灣國際賽道：中心線（照空照圖描的，順時針）。純數學，不碰畫面
export const TC = { x: 2000, z: 0 }, TS = .36; // 賽道放在離小鎮很遠的地方；一像素 .36 公尺
const RAW = [[374,820],[368,700],[356,560],[345,440],[328,350],[285,290],[240,225],[225,165],[243,105],[290,68],[350,62],[410,80],[540,125],[660,165],[745,200],[800,245],[828,300],[818,360],[775,405],[710,428],[640,430],[580,408],[520,365],[465,320],[430,312],[413,345],[414,430],[416,540],[418,660],[436,718],[490,745],[600,747],[705,745],[738,768],[728,802],[680,810],[560,813],[490,820],[465,848],[485,882],[535,915],[556,970],[558,1060],[562,1140],[588,1200],[650,1228],[740,1232],[828,1229],[876,1200],[886,1150],[862,1108],[815,1098],[770,1122],[735,1160],[695,1172],[650,1148],[628,1105],[640,1062],[690,1042],[790,1040],[880,1036],[920,1066],[950,1125],[962,1185],[950,1252],[892,1296],[800,1302],[690,1292],[570,1278],[450,1268],[402,1248],[386,1190],[382,1090],[378,950]];
export const toWorld = (px, py) => ({ x: TC.x + (px - 600) * TS, z: TC.z + (py - 660) * TS }); // 空照圖像素 → 世界座標
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const mod = (v, n) => ((v % n) + n) % n, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// 等距取樣：每點 { x, z, yaw, k（曲率，正＝左彎）, w（路寬）, s }
export const STEP = 2;
export const PATH = (() => {
  const n = RAW.length, f = []; for (let i = 0; i < n; i++) for (let k = 0; k < 24; k++) { const [a, b, c, d] = [-1, 0, 1, 2].map(o => RAW[mod(i + o, n)]); f.push(toWorld(cr(a[0], b[0], c[0], d[0], k / 24), cr(a[1], b[1], c[1], d[1], k / 24))); }
  const acc = [0]; for (let i = 1; i <= f.length; i++) { const p = f[i - 1], q = f[i % f.length]; acc.push(acc[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); }
  const L = acc[f.length], m = Math.round(L / STEP), out = []; let j = 0;
  for (let i = 0; i < m; i++) { const s = i * L / m; while (acc[j + 1] < s) j++; const p = f[j], q = f[(j + 1) % f.length], t = (s - acc[j]) / (acc[j + 1] - acc[j]); out.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, s }); }
  out.forEach((p, i) => { const a = out[mod(i - 1, m)], b = out[(i + 1) % m]; p.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)); });
  out.forEach((p, i) => { p.k0 = wrap(out[mod(i + 3, m)].yaw - out[mod(i - 3, m)].yaw) / (6 * L / m); p.w = p.x < TC.x - 62 && Math.abs(p.yaw) < .2 && p.x < TC.x - 66 ? 13 : 11; });
  out.forEach((p, i) => { let k = 0, w = 0; for (let o = -4; o <= 4; o++) { const q = out[mod(i + o, m)]; k += q.k0; w += q.w; } p.k = k / 9; p.wide = w / 9; }); out.forEach(p => { p.w = p.wide; delete p.wide; delete p.k0; });
  out.len = L; return out;
})();
export const LEN = PATH.len;
export function at(s) { // 任意里程（公尺，可超圈）→ { x, z, yaw, w, k }
  const m = PATH.length, u = mod(s, LEN) / LEN * m, i = Math.floor(u) % m, t = u - Math.floor(u), a = PATH[i], b = PATH[(i + 1) % m];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + wrap(b.yaw - a.yaw) * t, w: a.w, k: a.k + (b.k - a.k) * t };
}
export function project(x, z, hint) { // 最近的里程；off 正＝在中心線右邊。給 hint 只找前後 60 公尺
  const m = PATH.length; let bi = 0, bd = 1e9; const c = hint == null ? 0 : Math.round(mod(hint, LEN) / LEN * m), r = hint == null ? m / 2 : 30;
  for (let o = -Math.floor(r); o < r; o++) { const i = mod(c + o, m), p = PATH[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  const p = PATH[bi], fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), al = (x - p.x) * fx + (z - p.z) * fz, off = (x - p.x) * -fz + (z - p.z) * fx;
  return { s: mod(p.s + al, LEN), off, d: Math.sqrt(bd), w: p.w, yaw: p.yaw, k: p.k };
}
