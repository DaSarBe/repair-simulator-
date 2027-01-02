// 半寫實的車（Blender 製作，檔案在 cars/）。套在 buildCar 做的方塊車上：
// 螺絲、鉸鏈、點選、壞掉的樣子都照舊，只換外觀。可拆的零件五種車共用，車身、輪圈各車自己的。
// 開店前先載零件、阿踢濕和所有車的遠景版；拖吊車和其他四台在背景一台一台載，載到就把場上的方塊車換掉，載不到就繼續用方塊車。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { onCar } from './car.js';

const loader = new GLTFLoader(), none = () => {}, live = new Set();
const share = o => { o.dispose = none; return o; }; // 很多台車共用，賣掉一台不能把大家的一起清掉
let kit = null, extras = null, fine = true;
const SH = {}; // 每台車：body 車身、hood 引擎蓋、far 遠景、wheel 輪圈、own 車主的東西、cage 雞籠
// who 車主；pf、pr 前後車牌高度；rail 儀表台相對阿踢濕的 [高, 深度比例]；badge 車尾字 [文字, 副標, x0, x1, y0, y1]
const SPEC = {
  sedan: { L: 4.45, who: '小胖' },
  lux: { L: 4.8, who: '陳董', pf: .425, pr: .785, dash: [.03, 1], badge: ['S', '三百塊', .24, .60, .624, .684] },
  hatch: { L: 3.75, who: '金花姨', pf: .422, pr: .735, dash: [.02, .778], badge: ['MACHI', '1.2', .24, .56, .84, .895] },
  suv: { L: 4.4, who: '衝浪教練', pf: .461, pr: .8, dash: [.14, .733], badge: ['C-AWEI', '4x4', .24, .58, .935, .995] },
  truck: { L: 4.5, who: '阿土伯', pf: .451, pr: .7, dash: [.11, .467], badge: ['終華 零利', '', -.42, .42, .80, .955] },
  tow: { L: 4.9, who: '拖吊車', pf: .451, pr: .36, dash: [.11, .467], badge: ['什麼都拖', '', -.38, .38, .565, .70, '#1b3f8f'] },
};

const vc = (rough, metal) => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide });
const VC = { matte: vc(.72, 0), gloss: vc(.18, .05), metal: vc(.3, .8) };
const GLASS = new THREE.MeshStandardMaterial({ color: 0x24383a, transparent: true, opacity: .34, roughness: .02, metalness: 0, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
const LENS = new THREE.MeshStandardMaterial({ color: 0xeaf4f8, transparent: true, opacity: .16, roughness: .04, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
const FAR = vc(.55, .1), FARGLASS = 0x2b3a45;

const read = async b64 => { const s = atob(b64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return (await loader.parseAsync(b.buffer, '')).scene; };
// 把同一類材質的模型併成一個（顏色寫進頂點），省 draw call。split 裡的材質會換色或換大小，要單獨留著
function fuse(meshes, split = [], one = false) {
  const by = {};
  for (const o of meshes) { const m = o.material, k = split.includes(m.name) ? m.name : one ? 'matte' : m.metalness > .4 ? 'metal' : m.roughness < .2 ? 'gloss' : 'matte'; (by[k] ??= []).push(o); }
  const out = {}, v = new THREE.Vector3(), n = new THREE.Matrix3(), c = new THREE.Color();
  for (const k in by) {
    let nv = 0, ni = 0; for (const o of by[k]) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = split.includes(k) ? null : new Float32Array(nv * 3), I = new Uint32Array(ni); let a = 0, b = 0;
    for (const o of by[k]) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal; n.getNormalMatrix(o.matrixWorld); if (one && o.material.name === 'glass') c.set(FARGLASS); else c.copy(o.material.color);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(P, (a + i) * 3); if (q) v.fromBufferAttribute(q, i).applyMatrix3(n).normalize().toArray(N, (a + i) * 3); if (C) c.toArray(C, (a + i) * 3); }
      for (let i = 0; i < g.index.count; i++) I[b + i] = g.index.getX(i) + a; a += p.count; b += g.index.count;
    }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    if (one) { g = g.toNonIndexed(); g.computeVertexNormals(); } else g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out[k] = share(g);
  }
  return out;
}
const groups = (scene, name) => { const by = {}; scene.updateMatrixWorld(true); scene.traverse(o => { if (!o.isMesh) return; let q = o; while (q.parent && q.parent !== scene) q = q.parent; const k = name(q.name); (by[k] ??= []).push(o); }); return by; };
const SPLIT = { caliper: ['cal', 'alu'], rotor: ['steel'], plugtip: ['tip'], pad: ['pad'] };

export function loadCars({ touch = false } = {}) {
  fine = !touch;
  return Promise.all([import('../cars/parts.js'), import('../cars/sedan.js'), import('../cars/far.js')]).then(async ([p, s, f]) => {
    const [ps, ss] = [await read(p.default), await read(s.default)], K = {}, g = groups(ps, n => n.replace(/_[^_]*$/, ''));
    for (const k in g) K[k] = fuse(g[k], SPLIT[k]);
    for (const k of ['tire', 'spokes']) K[k + 'Far'] = lowWheel(k);
    SH.sedan = cut(ss); SH.sedan.far = distant(await read(s.far)); for (const id of Object.keys(f)) SH[id] = { far: distant(await read(f[id])) };
    extras = makeExtras(); kit = K; onCar(dress);
    rest = ['tow', 'hatch', 'truck', 'suv', 'lux'].reduce((q, id) => q.then(() => late(id)), Promise.resolve());
  });
}
export let rest = null; // 背景載入的進度（測試用）
const LATE = { hatch: () => import('../cars/hatch.js'), truck: () => import('../cars/truck.js'), suv: () => import('../cars/suv.js'), lux: () => import('../cars/lux.js'), tow: () => import('../cars/tow.js') };
async function late(id) {
  try { const sh = cut(await read((await LATE[id]()).default)); await slice(measure(sh, SPEC[id])); Object.assign(SH[id], sh); } catch (e) { return console.warn('車身載不到，先用簡單版：' + id, e); }
  for (const c of live) if (fits(c.spec) === id && !c.shell) { body(c, id); if (c.owner) personalize(c, c.owner); if (c.isFar) setFar(c, true); }
}
const fits = spec => SPEC[spec.id] && SPEC[spec.id].L === spec.L ? spec.id : null;
const distant = scene => fuse(groups(scene, () => 'all').all, ['paint', 'red', 'amber'], true);
function cut(scene) {
  const g = groups(scene, n => n.match(/^(hood|spokes|own|cage|boom1|boom2|ram1|ram2|hook)_/)?.[1] || 'body'), o = { body: fuse(g.body, ['paint', 'bay', 'glass', 'lens', 'red', 'amber']), hood: fuse(g.hood, ['paint', 'bay']) };
  if (g.spokes) o.wheel = fuse(g.spokes); if (g.own) o.own = fuse(g.own); if (g.cage) o.cage = fuse(g.cage); if (g.boom1) { o.rig = {}; for (const k of ['boom1', 'boom2', 'ram1', 'ram2', 'hook']) o.rig[k] = fuse(g[k]); } return o;
}
// 遠處的輪子：一個圓柱胎、一片輪圈
function lowWheel(k) {
  const g = k === 'tire' ? new THREE.CylinderGeometry(.31, .31, .19, 18, 1, true) : new THREE.CircleGeometry(.205, 10); if (k === 'tire') { const side = new THREE.RingGeometry(.2, .31, 18), a = [g]; for (const s of [-1, 1]) { const q = side.clone(); q.rotateX(s < 0 ? Math.PI / 2 : -Math.PI / 2); q.translate(0, s * .095, 0); a.push(q); } const n = merge(a); n.rotateZ(Math.PI / 2); return paintAll(n, 0x232427); }
  g.rotateY(Math.PI / 2); g.translate(.07, 0, 0); return paintAll(g.toNonIndexed(), 0x9aa1a7);
}
function merge(a) { const p = [], n = []; for (const g of a) { const q = g.toNonIndexed(); p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return o; }
function paintAll(g, hex) { const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return share(g); }

// ===== 套上去 =====
const child = (geo, mat, parent, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
// 原本的方塊網格換成新模型：網格本身留著（遊戲會改它的大小和顯示），其餘掛在它下面
function swap(mesh, set, own = {}) {
  mesh.geometry.dispose(); mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); let first = true;
  for (const k of Object.keys(set).sort((a, b) => (b in own) - (a in own))) { const mat = own[k] || VC[k] || VC.metal; if (first) { mesh.geometry = set[k]; mesh.material = mat; first = false; } else child(set[k], mat, mesh, mesh.castShadow).name = k; }
  return mesh;
}
const drop = (...a) => a.forEach(o => { o.removeFromParent(); o.traverse(m => m.geometry && m.geometry.dispose()); });
const ALU = new THREE.MeshStandardMaterial({ color: 0xaeb4b8, roughness: .45, metalness: .75 }), STUD = new THREE.MeshStandardMaterial({ color: 0x8e959b, roughness: .35, metalness: .9 });

function dress(car) {
  const { bits: B } = car, s = car.R / .31, lo = [];
  car.wheels.forEach((w, i) => {
    const b = B.wheel[i], k = w.side, turn = k < 0 ? Math.PI : 0;
    swap(b.tire, kit.tire); swap(b.ring, kit.spokes); swap(b.barrel, kit.barrel); drop(...b.rest); car.rims[i].stock = [b.ring];
    for (const [m, n] of [[b.tire, 'tire'], [b.ring, 'spokes']]) { const g = new THREE.Group(); /* 大小寫在外層，漏氣時的扁掉另外算 */ m.parent.add(g); g.add(m); g.scale.set(1, s, s); g.rotation.y = turn; const f = child(kit[n + 'Far'], VC.matte, m); f.visible = false; lo.push([m, f]); }
    b.barrel.scale.set(1, s, s); b.barrel.rotation.y = turn;
    const x = b.rotor.position.x; const { steel, ...disc } = kit.rotor; swap(b.rotor, disc); b.rotor.position.x = x; b.rotor.rotation.y = turn; b.rotor.scale.set(1, s, s); child(steel, STUD, b.rotor).scale.set(1, 1 / s, 1 / s); drop(b.hub);
    const cal = b.cal.material; swap(b.cal, kit.caliper, { cal, alu: ALU }); b.cal.rotation.y = turn; b.cal.scale.set(1, s, s); for (const q of b.cal.children) if (q.material === ALU) q.scale.set(1, 1 / s, 1 / s); drop(b.ear);
    const pg = new THREE.Group(); b.pad.parent.add(pg); pg.add(b.pad); b.pad.geometry.dispose(); b.pad.geometry = kit.pad.pad; b.pad.position.set(0, 0, 0); pg.scale.set(1, s, s);
  });
  drop(B.core, B.cap); swap(B.tank, kit.radiator);
  swap(B.tube, kit.hose); B.tube.scale.z = B.hoseZ / .33;
  swap(B.coil, kit.coil);
  for (const p of B.plugs) { swap(p[0], kit.plug); drop(p[1]); swap(p[2], kit.plugtip, { tip: p[2].material }); }
  swap(B.bat, kit.battery); drop(B.wood); swap(B.box, kit.air); B.leaf.position.y = .025;
  swap(B.pipe, kit.exhaust); drop(B.pipeTip);
  const st = car.wheelSpin; drop(...st.children.slice()); const hold = new THREE.Group(); st.add(hold); for (const k in kit.steer) child(kit.steer[k], VC[k], hold);
  const hands = new THREE.Group(); st.add(hands); hands.visible = false; for (const q of [1, -1]) { const h = new THREE.Group(); h.scale.x = q; hands.add(h); for (const k in kit.hand) child(kit.hand[k], VC[k], h, false); }
  car.hands = hands; car.lo = lo; car.near = [st.parent, car.charm, ...B.wheel.map(b => b.barrel)]; car.farOnly = []; car.setFar = f => setFar(car, f);
  const id = fits(car.spec); if (id) { car.old = shellOf(car); if (SH[id].body) body(car, id); else if (car.spec.farOnly) body(car, id, true); }
  const old = car.dispose; car.dispose = () => { live.delete(car); old(); }; live.add(car);
}
// 方塊車身的網格（零件、螺絲、輪子、方向盤和貨物以外的）
function shellOf(car) {
  const keep = new Set(), old = [];
  for (const p of Object.values(car.parts)) { p.group.traverse(o => keep.add(o)); keep.add(p.ghost); keep.add(p.pick); }
  for (const b of car.bolts) b.mesh.traverse(o => keep.add(o)); for (const z of car.zones) keep.add(z); for (const q of car.cargo) q.traverse(o => keep.add(o));
  for (const w of car.wheels) w.steer.traverse(o => keep.add(o)); car.charm.traverse(o => keep.add(o)); car.wheelSpin.parent.traverse(o => keep.add(o));
  car.root.traverse(o => { if (o.isMesh && !keep.has(o)) old.push(o); }); return old;
}
function body(car, id, farOnly = false) {
  const sh = SH[id], far = sh.far; drop(...car.old); car.old = [];
  const c = car.paint[0].color, paint = fine ? new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, metalness: .1, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: c, roughness: .24, metalness: .12, side: THREE.DoubleSide });
  const bay = new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide }); bay.emissive.set(0x14171a); bay.color.copy(c).multiplyScalar(.8); car.bay = bay; car.paint.push(paint);
  const own = { paint, bay, glass: GLASS, lens: LENS, red: car.brakeMat, amber: car.hazardMat = new THREE.MeshStandardMaterial({ color: 0xf0801c, emissive: 0xff7a00, emissiveIntensity: 0, roughness: .15, side: THREE.DoubleSide }) }; // 雙黃燈（tow.js）直接用 hazardMat car.brakeMat.side = THREE.DoubleSide; car.brakeMat.roughness = .12;
  if (farOnly) { const F = new THREE.Group(); car.body.add(F); F.visible = false; car.farOnly.push(F); for (const k in far) child(far[k], k === 'paint' ? car.paint[1] : own[k] || FAR, F); return; }
  const S = new THREE.Group(), H = new THREE.Group(), F = new THREE.Group(); H.position.copy(car.hood.position).negate(); car.hood.add(H); car.body.add(S, F); F.visible = false;
  for (const k in sh.body) child(sh.body[k], own[k] || VC[k], S, !/glass|lens/.test(k)); for (const k in sh.hood) child(sh.hood[k], own[k] || VC[k], H);
  for (const k in far) child(far[k], k === 'paint' ? car.paint[1] : own[k] || FAR, F);
  signs(car, car.body, S, sh, SPEC[id]); car.near.push(S, H); car.farOnly.push(F); car.shell = S;
  if (sh.wheel) for (const b of car.bits.wheel) { // 換上這台車自己的輪圈
    for (const q of b.ring.children.slice()) if (q.name) q.removeFromParent();
    Object.keys(sh.wheel).forEach((k, i) => { if (i) child(sh.wheel[k], VC[k], b.ring).name = k; else { b.ring.geometry = sh.wheel[k]; b.ring.material = VC[k]; } });
  }
  if (car.cargo.length && sh.cage) { const q = new THREE.Group(); car.body.add(q); for (const k in sh.cage) child(sh.cage[k], VC[k], q); car.cargo.forEach((c, i) => c.position.set((i % 2 - .5) * .56, .712, .68 + Math.floor(i / 2) * .52)); }
  if (sh.rig) { const use = () => car.useRig(k => { const q = new THREE.Group(); for (const m in sh.rig[k]) child(sh.rig[k][m], VC[m], q); return q; }, sh.door); if (car.useRig) use(); else car.rigLate = use; } // 拖吊車的吊臂（tow.js 擺位置）
  // 開車撞到：先擦傷，再來車牌歪掉
  const scars = (sh.hurt || extras.hurt).map(g => { if (!g) return null; const m = child(g, extras.scarM, S, false); m.visible = false; return m; });
  car.hurt = d => { scars.forEach((m, i) => { if (m) m.visible = d > (i ? 35 : 15); }); for (const p of car.plates) p.rotation.z = d > 60 ? -.3 : d > 35 ? .1 : 0; };
}

// ===== 車牌、儀表、音響 =====
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let inside = null;
const glow = map => new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .35, roughness: .4 });
function insides() {
  const badge = share(tex(512, 96, (g, w, h) => { g.fillStyle = '#c9d0d5'; g.font = 'italic 800 74px Arial,sans-serif'; g.textBaseline = 'middle'; g.fillText('ATISHI', 6, h / 2 + 4); g.font = 'italic 700 50px Arial,sans-serif'; g.fillText('1.6', 392, h / 2 + 12); }));
  const dial = share(tex(512, 192, (g, w, h) => {
    g.fillStyle = '#0c0e10'; g.fillRect(0, 0, w, h);
    const c = (x, r, n, step, val) => { g.strokeStyle = g.fillStyle = '#e9eef0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 17px Arial'; for (let i = 0; i <= n; i++) { const a = Math.PI * (.75 + 1.5 * i / n); g.lineWidth = 3; g.beginPath(); g.moveTo(x + Math.cos(a) * r, 98 + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * (r - 10), 98 + Math.sin(a) * (r - 10)); g.stroke(); g.fillText(i * step, x + Math.cos(a) * (r - 23), 98 + Math.sin(a) * (r - 23)); } const a = Math.PI * (.75 + 1.5 * val); g.strokeStyle = '#ff5a1f'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 98); g.lineTo(x + Math.cos(a) * (r - 14), 98 + Math.sin(a) * (r - 14)); g.stroke(); g.beginPath(); g.arc(x, 98, 9, 0, 7); g.fillStyle = '#22262a'; g.fill(); };
    c(165, 84, 9, 20, 0); c(347, 84, 8, 1, .1); g.fillStyle = '#ffb02e'; g.font = '700 15px Arial'; g.fillText('287416', 165, 150); g.fillText('E   F', 455, 150); g.fillText('C   H', 57, 150);
  }));
  const radio = share(tex(384, 128, (g, w, h) => { g.fillStyle = '#111416'; g.fillRect(0, 0, w, h); g.fillStyle = '#12302a'; g.fillRect(84, 16, 216, 46); g.fillStyle = '#5ff0b0'; g.font = '700 34px Arial'; g.textAlign = 'center'; g.fillText('FM 97.1', 192, 51); g.fillStyle = '#2f353a'; for (let i = 0; i < 6; i++) g.fillRect(86 + i * 36, 78, 30, 30); for (const x of [44, 340]) { g.beginPath(); g.arc(x, 64, 25, 0, 7); g.fill(); } }));
  return { badge: new THREE.MeshStandardMaterial({ map: badge, transparent: true, metalness: .7, roughness: .3 }), dial: glow(dial), radio: glow(radio), back: new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .7 }) };
}
// 字牌：貼在車尾鈑金上，跟著曲面走。發財車是後擋板的白漆大字
function* badgeOf([a, b, x0, x1, y0, y1, ink = '#f4f1e6'], stick) {
  const zh = !b, W = zh ? 1024 : 640, t = share(tex(W, Math.round(W * (y1 - y0) / (x1 - x0)), (g, w, h) => {
    g.textBaseline = 'middle'; if (zh) { g.fillStyle = ink; g.textAlign = 'center'; g.font = `900 ${h * .8 | 0}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; g.fillText(a, w / 2, h * .54, w - 20); return; }
    g.fillStyle = '#e6ebee'; g.strokeStyle = 'rgba(12,14,16,.85)'; g.lineWidth = h * .09; g.lineJoin = 'round'; const put = (...a) => { g.strokeText(...a); g.fillText(...a); }; g.font = `italic 800 ${h * .86 | 0}px Arial,"Noto Sans TC",sans-serif`; put(a, 8, h * .54); const q = g.measureText(a).width + h * .4; g.font = `italic 800 ${h * .66 | 0}px Arial,"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; put(b, q, h * .6, w - q - 8);
  }));
  const geo = yield* stick(x0, x1, y0, y1, new THREE.Vector3(0, 0, -1), 10, 3); return geo && { geo, mat: new THREE.MeshStandardMaterial({ map: t, transparent: true, metalness: 0, roughness: zh ? .7 : .35, side: THREE.DoubleSide }) };
}
// 車牌要貼多遠、撞傷貼哪裡：對著這台車的車頭車尾打射線量出來
function* measure(sh, sp) {
  const { stick, out, side } = sticker(sh); if (sp === SPEC.tow) sh.door = [yield* side(-1.20, -.36, .545, .825, 1), yield* side(-1.20, -.36, .545, .825, -1)]; sh.plate = [yield* out(sp.pf, -1), yield* out(sp.pr, 1)]; sh.badge = yield* badgeOf(sp.badge, stick);
  const n = new THREE.Vector3(0, 0, 1), y = sp.pf; sh.hurt = [yield* stick(-.72, -.40, y - .05, y + .13, n, 8, 5), yield* stick(.30, .70, y - .06, y + .14, n, 8, 5)];
}
// 打射線很花時間（一台車幾百毫秒）：背景載車時切成小段做，走路才不會一頓一頓
const drain = gen => { let r; while (!(r = gen.next()).done); return r.value; };
async function slice(gen) { let r, t = performance.now(); while (!(r = gen.next()).done) if (performance.now() - t > 5) { await new Promise(f => setTimeout(f, 16)); t = performance.now(); } return r.value; }
function signs(car, always, S, sh, sp) {
  inside ??= insides();
  const pm = new THREE.MeshStandardMaterial({ roughness: .45, metalness: .1, map: tex(512, 192, (g, w, h) => { g.fillStyle = '#f7f7f3'; g.fillRect(0, 0, w, h); g.strokeStyle = '#23262a'; g.lineWidth = 8; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 18); g.stroke(); g.fillStyle = '#17191c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 118px "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif'; g.fillText(car.spec.plate, w / 2, h / 2 + 8, w - 60); for (const x of [120, w - 120]) { g.beginPath(); g.arc(x, 26, 8, 0, 7); g.fillStyle = '#8d9398'; g.fill(); } }) });
  const flat = (w, h, m, x, y, z, rx, ry, parent) => { const p = child(new THREE.PlaneGeometry(w, h), m, parent, false); p.position.set(x, y, z); p.rotation.set(rx, ry, 0, 'YXZ'); return p; };
  car.plates = [];
  for (const [y, z, ry, rx, d] of sh.plate ? [[sp.pf, sh.plate[0] - .009, Math.PI, 0, -1], [sp.pr, sh.plate[1] + .009, 0, 0, 1]] : [[.415, car.zf - .008, Math.PI, 0, -1], [.735, car.L / 2 - .058, 0, -.04, 1]]) { const p = flat(.37, .139, pm, 0, y, z + d * .011, rx, ry, always), b = child(new THREE.BoxGeometry(.39, .155, .02), inside.back, S); b.position.set(0, y, z); b.rotation.set(rx, ry, 0, 'YXZ'); if (d < 0) car.plates.push(p, b); }
  const [up, k] = sp.dash || [0, 1], dy = sp.dash ? car.eye.y - .265 : .925; if (sh.badge) child(sh.badge.geo, sh.badge.mat, sp.badge[1] ? S : always, false); else if (!sh.plate) flat(.26, .049, inside.badge, .27, .872, car.L / 2 - .064, -.12, 0, S);
  flat(.36, .135, inside.dial, car.eye.x, dy, car.zc + .437 * k + (k < 1 ? .012 : 0), -.22, 0, S); flat(.2, .066, inside.radio, 0, .747 + up, car.zc + .494 * k + (k < 1 ? .004 : 0), 0, 0, S);
}

// 貼著車身曲面的貼紙：從後面打格子射線，落在哪就貼在哪
function sticker(shell) {
  const ms = ['paint', 'matte', 'gloss', 'glass', 'red', 'amber', 'lens'].filter(k => shell.body[k]).map(k => new THREE.Mesh(shell.body[k], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))), ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3();
  const stick = function* (x0, x1, y0, y1, dir, nx, ny) {
    const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position; d.copy(dir).normalize(); let ok = 0;
    for (let i = 0; i < p.count; i++) { const x = x0 + (p.getX(i) + .5) * (x1 - x0), y = y0 + (p.getY(i) + .5) * (y1 - y0); o.set(x, y, -d.z * 2.1).addScaledVector(d, -.8); ray.set(o, d); const h = ray.intersectObjects(ms)[0]; if (h) { ok++; h.point.addScaledVector(d, -.004); p.setXYZ(i, h.point.x, h.point.y, h.point.z); } else p.setXYZ(i, x, y, -d.z * 2.1); yield; }
    g.computeVertexNormals(); return ok === p.count ? share(g) : null;
  };
  const out = function* (y, side) { let z = null; for (const x of [-.18, 0, .18]) for (const q of [-.07, 0, .07]) { ray.set(o.set(x, y + q, side * 3), d.set(0, 0, -side)); const h = ray.intersectObjects(ms)[0]; if (h && (z === null || h.point.z * side > z * side)) z = h.point.z; yield; } return z; };
  const side = function* (z0, z1, y0, y1, k) { // k：1 右、-1 左
    const g = new THREE.PlaneGeometry(1, 1, 8, 4), p = g.attributes.position; d.set(-k, 0, 0);
    for (let i = 0; i < p.count; i++) { const z = z0 + (.5 - p.getX(i) * k) * (z1 - z0), y = y0 + (p.getY(i) + .5) * (y1 - y0); ray.set(o.set(k * 2, y, z), d); const h = ray.intersectObjects(ms)[0]; if (!h) return null; p.setXYZ(i, h.point.x + k * .005, y, z); yield; }
    g.computeVertexNormals(); return share(g);
  };
  return { stick, out, side };
}

// ===== 小胖的生活痕跡（其他車主的在各車的模型裡）=====
function makeExtras() {
  const { stick } = sticker(SH.sedan);
  const back = new THREE.Vector3(0, 0, -1), nose = new THREE.Vector3(0, 0, 1);
  const sign = share(tex(384, 200, (g, w, h) => { g.fillStyle = '#ffd83a'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); g.strokeStyle = '#17191c'; g.lineWidth = 9; g.beginPath(); g.roundRect(15, 15, w - 30, h - 30, 18); g.stroke(); g.fillStyle = '#17191c'; g.textAlign = 'center'; g.font = '900 78px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; g.fillText('新手駕駛', w / 2, 100, w - 56); g.fillStyle = '#c4261d'; g.font = '800 38px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; g.fillText('第十三年，請多包涵', w / 2, 156, w - 56); }));
  const scar = share(tex(512, 256, (g, w, h) => { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = 40 + r() * 330, y = 50 + r() * 150, l = 40 + r() * 120; g.strokeStyle = ['rgba(40,42,45,.75)', 'rgba(120,122,124,.7)', 'rgba(70,72,75,.6)', 'rgba(240,195,40,.55)'][i % 4]; g.lineWidth = 1 + r() * 4.5; g.beginPath(); g.moveTo(x, y); g.lineTo(Math.min(w - 12, x + l), y + (r() - .4) * 22); g.stroke(); } }));
  const E = { sign: drain(stick(-.62, -.34, 1.03, 1.175, back, 6, 4)) || drain(stick(-.62, -.34, .74, .885, back, 6, 4)), scar: drain(stick(.42, .76, .40, .54, back, 8, 4)), signM: new THREE.MeshStandardMaterial({ map: sign, roughness: .6, transparent: true, side: THREE.DoubleSide }), scarM: new THREE.MeshStandardMaterial({ map: scar, roughness: .9, transparent: true, side: THREE.DoubleSide, depthWrite: false }), hurt: [drain(stick(-.76, -.40, .36, .56, nose, 8, 5)), drain(stick(.30, .76, .34, .58, nose, 8, 5))] };
  // 儀表台：蛋餅盒（開著、還剩三塊）和搖頭的雞公仔
  const G = [], add = (g, hex, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); G.push(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: hex, roughness: .8 }))); };
  const box = (w, h, dd) => new THREE.BoxGeometry(w, h, dd);
  add(box(.19, .006, .13), 0xf6f1e2, 0, .004, 0); for (const k of [-1, 1]) { add(box(.19, .036, .005), 0xf6f1e2, 0, .02, k * .066); add(box(.005, .036, .13), 0xf6f1e2, k * .096, .02, 0); } add(box(.19, .13, .005), 0xf6f1e2, 0, .098, -.088, -.32); add(box(.12, .05, .006), 0xd2281f, 0, .103, -.0865, -.32);
  for (let i = 0; i < 3; i++) { const c = new THREE.CapsuleGeometry(.019, .055, 3, 10); add(c, i % 2 ? 0xe9b44e : 0xf0c364, -.058 + i * .046, .026, .0, Math.PI / 2); add(box(.012, .004, .05), 0x8a3a1c, -.058 + i * .046, .046, 0); add(box(.006, .005, .02), 0x3f8f3a, -.052 + i * .046, .047, .012); }
  add(new THREE.CylinderGeometry(.0025, .0025, .14, 6), 0xc58a3c, .05, .05, .02, 0, 0, 1.15); add(new THREE.CylinderGeometry(.0025, .0025, .14, 6), 0xc58a3c, .05, .05, .032, 0, 0, 1.15);
  const bird = []; const old = G.splice(0); const ball = (r, hex, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(sx, sy, sz); add(g, hex, x, y, z); };
  ball(.034, 0xf4efe2, 0, .034, 0, 1, .95, 1.15); add(new THREE.CylinderGeometry(.036, .04, .012, 18), 0x2a2d31, 0, .006, 0); E.birdBody = G.splice(0);
  ball(.034, 0xf4efe2, 0, .03, 0); for (const k of [-1, 1]) ball(.006, 0x17191c, k * .015, .036, .03); add(new THREE.ConeGeometry(.009, .022, 8), 0xf08a24, 0, .026, .042, Math.PI / 2); for (const [x, y] of [[0, .066], [0, .062]]) ball(.011, 0xd2281f, x, y, y === .062 ? .014 : -.004, .6, 1.2, 1); E.birdHead = G.splice(0);
  const pack = a => { a.forEach(m => { if (!m.geometry.index) { const n = m.geometry.attributes.position.count; m.geometry.setIndex([...Array(n).keys()]); } m.updateMatrixWorld(); }); return fuse(a).matte; };
  E.box = pack(old); E.birdBody = pack(E.birdBody); E.birdHead = pack(E.birdHead); return E;
}
export function personalize(car, who) {
  car.owner = who; const id = fits(car.spec); if (!car.shell || !id || who !== SPEC[id].who || car.mine) return; const g = car.mine = new THREE.Group(); car.body.add(g);
  if (id !== 'sedan') { const o = SH[id].own; for (const k in o) child(o[k], VC[k], g); if (id === 'lux' || id === 'hatch') car.near.push(g); return; } // 車外看得到的（衝浪板、鳳梨）遠遠也要在
  car.near.push(g);
  const b = child(extras.box, VC.matte, g, false); b.position.set(.36, .922, car.zc + .24); b.rotation.y = -.25;
  const t = new THREE.Group(); t.position.set(.03, .922, car.zc + .27); t.rotation.y = -.35; g.add(t); child(extras.birdBody, VC.matte, t, false); const h = child(extras.birdHead, VC.matte, t, false); h.position.y = .062; car.toy = h;
  if (extras.sign) child(extras.sign, extras.signM, g, false); if (extras.scar) child(extras.scar, extras.scarM, g, false);
}

// ===== 賽車：同一批車身拿去當賽車的殼（racecar.js 再加寬體、尾翼、貼紙）=====
// 回傳 null 表示這台的模型還沒載到，用方塊車身。far 只要遠景（幽靈車）
const CAST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // 只負責影子
export function raceSkin(car, far = false, lead = true) {
  const id = kit && fits({ id: car.spec.id, L: car.L }), sh = id && SH[id]; if (!sh || !far && !sh.body) return null;
  const c = car.paint[0].color.clone(), paint = fine ? new THREE.MeshPhysicalMaterial({ color: c, roughness: .35, metalness: .1, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: c, roughness: .24, metalness: .12, side: THREE.DoubleSide });
  const amber = new THREE.MeshStandardMaterial({ color: 0xf0801c, roughness: .2, side: THREE.DoubleSide }), own = { paint, glass: GLASS, lens: LENS, red: car.brakeMat, amber, bay: paint }, s = car.R / .31, mats = [paint, amber];
  const lod = (a, b) => { if (far) return b; const l = new THREE.LOD(); l.addLevel(a, 0); l.addLevel(b, fine ? (lead ? 16 : 9) : lead ? 10 : 4, .1); return l; };
  const A = new THREE.Group(), B = new THREE.Group();
  if (!far) { for (const g of [sh.body, sh.hood]) for (const k in g) child(g[k], own[k] || VC[k], A, false); for (const k of ['paint', 'glass']) if (sh.far[k]) child(sh.far[k], CAST, A).receiveShadow = false; inside ??= insides(); const sp = SPEC[id], k = (sp.dash || [0, 1])[1], d = child(new THREE.PlaneGeometry(.36, .135), inside.dial, A, false); d.position.set(car.eye.x, sp.dash ? car.eye.y - .265 : .925, car.zc + .437 * k + (k < 1 ? .012 : 0)); d.rotation.x = -.22; }
  const ghost = far ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) : null; if (ghost) mats.push(ghost); for (const k in sh.far) child(sh.far[k], own[k] || ghost || FAR, B);
  const wheel = w => { const g = new THREE.Group(), n = new THREE.Group(), f = new THREE.Group(); if (!far) { for (const k in kit.tire) child(kit.tire[k], VC[k], n, k === 'matte'); const q = sh.wheel || kit.spokes; for (const k in q) child(q[k], VC[k], n, false); for (const k in kit.barrel) child(kit.barrel[k], VC[k], n, false); } child(kit.tireFar, ghost || VC.matte, f); child(kit.spokesFar, ghost || VC.matte, f, false); g.add(lod(n, f)); g.scale.set(1, s, s); g.rotation.y = w.side < 0 ? Math.PI : 0; return g; };
  const steer = () => { const g = new THREE.Group(); for (const k in kit.steer) child(kit.steer[k], VC[k], g, false); const h = new THREE.Group(); g.add(h); h.visible = false; for (const q of [1, -1]) { const e = new THREE.Group(); e.scale.x = q; h.add(e); for (const k in kit.hand) child(kit.hand[k], VC[k], e, false); } car.hands = h; return g; };
  return { id, paint, mats, body: lod(A, B), wheel, steer, trace: far ? null : trace(id, sh) };
}
// 貼紙要順著鈑金走：沿座標軸打線量距離。先把三角形照 8 公分方格分好，只找那一格，才不會每台車算好幾秒
const TR = {}, CELL = .08;
function trace(id, sh) {
  return TR[id] ??= (() => {
    const T = []; for (const g of [sh.body, sh.hood]) for (const k of ['paint', 'matte', 'gloss', 'glass', 'red', 'amber']) { const q = g[k]; if (!q) continue; const p = q.attributes.position.array, x = q.index.array; for (let i = 0; i < x.length; i++) T.push(p[x[i] * 3], p[x[i] * 3 + 1], p[x[i] * 3 + 2]); }
    const maps = [], key = (a, b) => (Math.floor(a / CELL) + 99) * 512 + Math.floor(b / CELL) + 99;
    const grid = ax => maps[ax] ??= (() => { const u = (ax + 1) % 3, v = (ax + 2) % 3, M = new Map(); for (let i = 0; i < T.length; i += 9) { const a = [T[i + u], T[i + 3 + u], T[i + 6 + u]], b = [T[i + v], T[i + 3 + v], T[i + 6 + v]], a1 = Math.max(...a), b1 = Math.max(...b); for (let p = Math.floor(Math.min(...a) / CELL) * CELL + CELL / 2; p - CELL / 2 <= a1; p += CELL) for (let q = Math.floor(Math.min(...b) / CELL) * CELL + CELL / 2; q - CELL / 2 <= b1; q += CELL) { const k = key(p, q); (M.get(k) || M.set(k, []).get(k)).push(i); } } return M; })();
    return (o, d, far = 1.2) => { // d 一定是六個方向之一
      const O = o.toArray(), D = d.toArray(), ax = D.findIndex(n => Math.abs(n) > .9), u = (ax + 1) % 3, v = (ax + 2) % 3, x = O[u], y = O[v], sg = Math.sign(D[ax]); let best = null;
      for (const i of grid(ax).get(key(x, y)) || []) { const ax0 = T[i + u], ay0 = T[i + v], bx = T[i + 3 + u] - ax0, by = T[i + 3 + v] - ay0, cx = T[i + 6 + u] - ax0, cy = T[i + 6 + v] - ay0, det = bx * cy - by * cx; if (Math.abs(det) < 1e-12) continue; const s = ((x - ax0) * cy - (y - ay0) * cx) / det, t = (bx * (y - ay0) - by * (x - ax0)) / det; if (s < -1e-4 || t < -1e-4 || s + t > 1.0002) continue; const h = (T[i + ax] + s * (T[i + 3 + ax] - T[i + ax]) + t * (T[i + 6 + ax] - T[i + ax]) - O[ax]) * sg; if (h >= 0 && h <= far && (best === null || h < best)) best = h; }
      return best;
    };
  })();
}

// ===== 每一格：遠的車換簡單版，只有自己在開的車看得到手 =====
const wp = new THREE.Vector3();
function setFar(c, f) {
  c.isFar = f; for (const o of c.near) o.visible = !f; for (const o of c.farOnly) o.visible = f;
  c.bits.wheel.forEach((b, i) => { b.rotor.visible = !f || !c.parts['wheel' + i].group.visible; });
  for (const [m, l] of c.lo) { m.traverse(q => q.layers.set(f ? 31 : 0)); l.layers.set(0); l.visible = f; } // 用圖層藏：改裝輪框自己會切 visible
}
export function tickCars(cam, driven, t) {
  const near = fine ? 13 : 9;
  for (const c of live) {
    if (!c.root.parent) continue;
    const d = c.root.getWorldPosition(wp).distanceTo(cam.position), f = c !== driven && Math.abs(c.hood.rotation.x) < .05 && d > (c.isFar ? near - 1 : near);
    c.hands.visible = c === driven;
    if (f !== !!c.isFar) setFar(c, f);
    if (c.toy && !f) { const w = c === driven ? .16 : .05; c.toy.rotation.set(Math.sin(t * 5.1) * w, 0, Math.sin(t * 3.7) * w); }
  }
}
