// 機車三台：scooter（散羊 弟覺）、sport（山頁 進站）、ev（夠夠肉）。
// buildBike(spec) 回傳和 car.js 的 buildCar 同樣介面的物件，其他系統照舊使用。
// 模型在 cars/<id>.js（default 近景 glb、far 遠景 glb、info 螺絲位置和車的尺寸）。
// 換模型：老速克達 gt/model.sh；進站、夠夠肉 python3 -I gt/emit.py sport|ev。節點名稱見 bike/SPEC.md。
//
// ── 介面清單（誰在用）──
// spec root body        全部（body.rotation 是開車時的傾斜）
// parts bolts zones     game 修車／點選／存檔、crew 修車、pit（機車不會進賽車）
//   part：id kind name group parent ghost pick zone needs bolts bad installed seen isNew home setBad
//   bolt：mesh home axis part parent state tight
// hood                  game：enter／leaveFocus／crew／startDrive／draw 轉引擎蓋 → 給一個空物件
// front rear            game：hurt 轉 front、tow.js 雙黃燈（機車不拖吊）→ 空物件
// wheelSpin charm       game driveTick → 空物件、平安符（電動車是那把尺）
// wheels[steer spin side r z front]  game driveTick／driveIn
// wheelbase R L W zf zc eye cargo brakeMat lift paint rims
//                       game 碰撞／開車／貓、player.js 鏡頭、view.js、night.js 頭燈、mods.js（機車不改裝）
// view(zone) dispose()
// car.bike=true 另外多：tick／far／owner／rider／pose／fall／fallTick／seatOpen／item／leanTo／spin
// 電動車另外多：electric、charge（0～1，儀表會顯示）、setCharge(v)、plugIn(on)
// 不需要：mods、hands、skin、setFar（newcar.js 和比賽用；機車不進 newcar 的 live 清單）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { wear } from './people.js';
import { mesh, std, rbox, canvasTex, FONT, clamp, lerp } from './util.js';
import * as DATA from './bikedata.js';
const { stuffFor, plateOf, BIKE_OWNER, BIKE_COLORS } = DATA;
const OWNERS = DATA.BIKE_OWNERS || { [BIKE_OWNER]: 'scooter', 阿迅: 'sport', 補習班老師: 'ev' };
const PAINTS = DATA.BIKE_PAINT || { scooter: BIKE_COLORS, sport: [0x565c63, 0x25282d, 0xdde1e3, 0x1d3a6e, 0xa3221d], ev: [[0xf2e9d2, 0x93cdba], [0xefc9c8, 0xfbf4e8], [0xa9c8dd, 0xf4f0e2], [0xeac25a, 0xf3ead6], [0x565c63, 0xe09a58]] };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), UP = V(0, 1, 0);
export const LIFT = .45;
const R0 = .215; // 老速克達的輪半徑；爆胎和釘子的尺寸以它為準
// 老速克達的尺寸（模型檔沒寫）。進站、夠夠肉寫在 cars/<id>.js 的 info
const SCOOTER_INFO = {
  wheelZ: .625, radius: R0, zf: -.86, roughness: .42, item: [0, .625, .33], drainPan: [0, 0, .3],
  seat: [0, .875, .27], grip: [[-.295, .985, -.295], [.295, .985, -.295]], gripAxis: [.963, -.066, .263], feet: [[-.15, .375, -.185], [.15, .375, -.185]],
  zones: {
    seat: { size: [.4, .32, .55], pos: [-.3, .92, .15], stand: [-.95, 0] }, cvt: { size: [.2, .35, .6], pos: [-.3, .28, .46], stand: [-1.05, .58] },
    plug: { size: [.2, .32, .36], pos: [.3, .38, -.03], stand: [1.05, -.25] }, oil: { size: [.2, .2, .3], pos: [.3, .1, .46], stand: [1.05, .68] },
    front: { size: [.35, .55, .45], pos: [0, .3, -.72], stand: [-.8, -.95] }, rear: { size: [.35, .5, .4], pos: [0, .3, .76], stand: [.85, .95] },
  },
  views: {
    cvt: { p: [-1.2, .78, .12], t: [-.08, .24, .36], fov: 46 }, plug: { p: [1.05, .6, .35], t: [.09, .26, .1], fov: 42 }, oil: { p: [.45, 0, .75], t: [0, .15, .3], fov: 44 },
    front: { p: [1.08, .62, -.98], t: [0, .25, -.62], fov: 44 }, rear: { p: [.5, .25, 1.55], t: [0, .22, .62], fov: 40 }, seat: { p: [-.62, 1.52, .82], t: [0, .66, .3], fov: 44 },
  },
};
const LEAN = [['spine_01', -.17], ['spine_02', -.13], ['spine_03', -.06], ['neck_01', .12], ['head', .14]];
export const BIKE_IDS = ['scooter', 'sport', 'ev'];

// ===== 載入：把模型拆成「會動的單位」，每個單位的材質併成幾個，一台車的繪圖次數才不會太多 =====
export let bikeReady = false; // 老速克達好了沒
const T = {}, jobs = {};
export const isBikeReady = id => !!T[id];
const UNITS = ['body', 'sidestand', 'oilcap', 'clutch', 'variator', 'belt', 'belt_bad', 'rollers', 'rollers_bad', 'cover', 'seat', 'tape', 'sidecap', 'bucket', 'stand', 'drain', 'plug', 'plug_bad', 'plugcap', 'bars', 'amulet', 'fork', 'frontwheel', 'shoes', 'shoes_bad', 'rearwheel', 'reartire', 'tire_flat', 'nail', 'basket', 'helmet', 'scratch',
  'own', 'own_bars', 'chain', 'foodbox', 'boxlid', 'batt1', 'batt2', 'contact', 'contact_bad', 'ctrl', 'ctrl_bad'];
const NEED = { scooter: ['body', 'cover', 'belt', 'rollers', 'frontwheel', 'rearwheel', 'seat', 'plug', 'drain', 'shoes', 'sidecap', 'bars', 'stand'], ev: ['body', 'batt1', 'batt2', 'contact', 'ctrl', 'frontwheel', 'rearwheel', 'seat', 'shoes', 'sidecap', 'bars', 'stand'] };
NEED.sport = NEED.scooter;
const FILES = { scooter: () => import('../cars/scooter.js'), sport: () => import('../cars/sport.js'), ev: () => import('../cars/ev.js') };
const share = o => { o.dispose = () => {}; return o; }; // 很多台車共用，拆一台不能把大家的一起清掉

// 一般材質併成一個：顏色放頂點色，粗糙度和金屬感放另一個頂點屬性
let UBER = null;
function uber() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec2 rm;\nvarying vec2 vRm;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRm = rm;');
    s.fragmentShader = 'varying vec2 vRm;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRm.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
  };
  m.customProgramCacheKey = () => 'bike-uber';
  return share(m);
}
// 這些要自己一個材質。accent 只有電動車是車身第二色；lamp、drl 要留著自己的發光
const own = (m, id) => /^(paint|red|lens|bag|lamp|drl)$/.test(m.name) || /^tx_/.test(m.name) || m.map || m.transparent || id === 'ev' && m.name === 'accent';
function fuse(meshes, inv, mats, id) {
  const by = {};
  for (const o of meshes) { const k = own(o.material, id) ? o.material.name : 'uber'; (by[k] ??= []).push(o); if (k !== 'uber') mats[k] ??= o.material; }
  const out = [], v = V(), nm = new THREE.Matrix3(), M = new THREE.Matrix4();
  for (const k in by) {
    let nv = 0, ni = 0; for (const o of by[k]) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni), C = k === 'uber' ? new Float32Array(nv * 3) : null, RM = C ? new Float32Array(nv * 2) : null, UV = C ? null : new Float32Array(nv * 2);
    let a = 0, b = 0;
    for (const o of by[k]) {
      const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, uv = g.attributes.uv, m = o.material, n = p.count; M.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(M);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, (a + i) * 3); if (q) v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3);
        if (C) { m.color.toArray(C, (a + i) * 3); RM[(a + i) * 2] = m.roughness; RM[(a + i) * 2 + 1] = m.metalness; }
        if (UV && uv) { UV[(a + i) * 2] = uv.getX(i); UV[(a + i) * 2 + 1] = uv.getY(i); }
      }
      const c = g.index ? g.index.count : n; for (let i = 0; i < c; i++) I[b + i] = (g.index ? g.index.getX(i) : i) + a; a += n; b += c;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (C) { g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('rm', new THREE.BufferAttribute(RM, 2)); } else g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); out.push({ k, geo: share(g) });
  }
  return out;
}

// 三台各自背景載入：老速克達先，另外兩台排在後面。某一台載不到就只有那台不出現
export function loadBike(id = 'scooter') {
  if (!jobs.scooter) { let last = Promise.resolve(); for (const k of BIKE_IDS) last = jobs[k] = last.then(() => load(k)); }
  return jobs[id] || Promise.resolve(false);
}
function load(id) {
  return FILES[id]().then(async m => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-textures' }; });
    const read = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return loader.parseAsync(b.buffer, ''); };
    const [near, far] = [await read(m.default), await read(m.far)], N = {};
    near.scene.updateMatrixWorld(true); far.scene.updateMatrixWorld(true);
    near.scene.traverse(o => { if (o.name) N[o.name] ??= o; });
    for (const n of NEED[id]) if (!N[n]) throw new Error('機車模型少了 ' + n);
    const info = { ...(id === 'scooter' ? SCOOTER_INFO : {}), ...m.info }, mats = {}, units = {}, tyre = {}, flat = {};
    for (const name of UNITS) {
      const node = N[name]; if (!node) continue;
      const list = [], walk = o => { for (const c of o.children) { if (UNITS.includes(c.name) && c !== node) continue; if (c.isMesh) list.push(c); walk(c); } }; if (node.isMesh) list.push(node); walk(node);
      const pos = node.getWorldPosition(V()), inv = new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z);
      // 新車的前輪：橡膠另外併，爆胎時只壓扁輪胎（老速克達照舊用半徑和顏色拆）
      const rubber = id !== 'scooter' && name === 'frontwheel' ? list.filter(o => o.material.name === 'rubber') : [];
      units[name] = { pos, list: fuse(list.filter(o => !rubber.includes(o)), inv, mats, id) };
      if (rubber.length) { tyre.front = fuse(rubber, inv, mats, id)[0].geo; }
    }
    const k = info.radius / R0;
    if (id === 'scooter') { const u = units.frontwheel.list.find(e => e.k === 'uber'); if (u) { const s = splitTyre(u.geo); tyre.front = s.tyre; tyre.rim = s.rim; } }
    if (tyre.front) flat.front = flatten(tyre.front, k);
    { const r = units.reartire?.list.find(e => e.k === 'uber'); if (r) flat.rear = flatten(r.geo, k); }
    const fl = []; far.scene.traverse(o => { if (o.isMesh) fl.push(o); }); const farList = fuse(fl, new THREE.Matrix4(), mats, id);
    for (const key in mats) { const t = mats[key]; share(t); t.side = THREE.DoubleSide; if (key === 'tx_wear') { t.transparent = true; t.alphaTest = .03; t.depthWrite = false; t.polygonOffset = true; t.polygonOffsetFactor = -1; t.polygonOffsetUnits = -2; t.side = THREE.FrontSide; if (t.map) t.map.anisotropy = 8; } else if (/^tx_/.test(key)) { t.transparent = false; t.alphaTest = .45; t.depthWrite = true; if (t.map) t.map.anisotropy = 8; } if (key === 'lens') { t.transparent = true; t.opacity = .2; t.depthWrite = false; } if (key === 'bag') t.depthWrite = false; if (key === 'red' || key === 'amber') { t.transparent = false; t.opacity = 1; t.depthWrite = true; } }
    const axis = V(...(info.steerAxis || [0, .9285, .3714])).normalize();
    T[id] = { id, units, tyre, flat, farList, mats, info, axis, steer: V(...(info.steerPoint || [0, .62, -.463])), bolt: Object.fromEntries(info.bolts.map(b => [b.name, b])) };
    UBER ??= uber(); if (id === 'scooter') bikeReady = true;
    retraffic(); return true;
  }).catch(e => { console.warn(`機車模型 ${id} 載不到，這次不出現`, e); return false; });
}

// ===== 爆胎：輪胎往下塌、底部外擴（車軸降 SAG，貼地的地方壓平）=====
export const SAG = .045;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function flatten(geo, s) { // s：輪子比老速克達大幾倍
  const g = geo.clone(), P = g.attributes.position, ground = -(R0 * s - SAG);
  for (const i of new Set(g.index.array)) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const low = smooth((-y - .06 * s) / (.11 * s)), k = smooth((Math.hypot(y, z) - .14 * s) / (.045 * s));
    x *= 1 + low * low * k; z *= 1 + .07 * low * k; if (y < ground) y = ground + (y - ground) * .04;
    P.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return share(g);
}
// 前輪的輪胎和輪框併在一起：照半徑和顏色拆成兩份（共用頂點，只分索引）
function splitTyre(geo) {
  const P = geo.attributes.position, C = geo.attributes.color, I = geo.index.array, r = i => Math.hypot(P.getY(i), P.getZ(i));
  let outer = 0; for (let i = 1; i < P.count; i++) if (r(i) > r(outer)) outer = i;
  const rubber = i => r(i) > .118 && (r(i) > .146 || Math.abs(C.getX(i) - C.getX(outer)) + Math.abs(C.getY(i) - C.getY(outer)) + Math.abs(C.getZ(i) - C.getZ(outer)) < .004);
  const tyre = [], rim = []; for (let t = 0; t < I.length; t += 3) (rubber(I[t]) && rubber(I[t + 1]) && rubber(I[t + 2]) ? tyre : rim).push(I[t], I[t + 1], I[t + 2]);
  const part = list => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(list); g.computeBoundingBox(); g.computeBoundingSphere(); return share(g); };
  return { tyre: part(tyre), rim: part(rim) };
}
// 插在胎肩的大釘子＋一閃一閃的亮點。a：釘子在輪子上的角度（車身座標，0 朝車尾、π 朝車頭），side：偏向左右哪一邊
let glintTex = null, nailMat = null, glintMat = null;
function makeNail(a, side, s) {
  glintTex ??= share(canvasTex(64, 64, g => {
    const q = g.createRadialGradient(32, 32, 0, 32, 32, 20); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,240,170,.8)'); q.addColorStop(1, 'rgba(255,220,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,.95)'; for (const [w, h] of [[60, 3], [3, 60]]) { g.beginPath(); g.ellipse(32, 32, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); }
  }));
  const tilt = side * .9, radial = V(0, Math.sin(a), Math.cos(a)), dir = radial.clone().multiplyScalar(Math.cos(tilt)).add(V(Math.sin(tilt), 0, 0)), base = radial.clone().multiplyScalar((.177 + .034 * Math.cos(tilt)) * s).add(V(.044 * s * Math.sin(tilt), 0, 0));
  const n = new THREE.Group(); n.position.copy(base); n.quaternion.setFromUnitVectors(UP, dir);
  const steel = nailMat ??= share(new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: .22, metalness: .55, emissive: 0x6a7278 }));
  mesh(new THREE.CylinderGeometry(.0055, .0055, .036, 8), steel, 0, .012, 0, n).castShadow = false; mesh(new THREE.CylinderGeometry(.0175, .0175, .007, 16), steel, 0, .032, 0, n).castShadow = false;
  const glint = new THREE.Sprite(glintMat ??= share(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))); glint.raycast = () => {}; glint.position.set(.006, .041, 0); n.add(glint);
  glint.onBeforeRender = (r, sc, cam) => { glint.scale.setScalar(.05 + .045 * Math.max(0, Math.sin(performance.now() / 230)) ** 3); glint.updateMatrixWorld(); glint.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, glint.matrixWorld); };
  return n;
}

// ===== 車牌：照 spec.plate 畫（模型原本的貼圖固定是一組號碼）=====
function plateMat(t, text) {
  const map = canvasTex(440, 240, (g, w, h) => {
    g.fillStyle = '#eef0ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#17181a'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#17181a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `44px ${FONT}`; g.fillText('臺灣省', w / 2, 52);
    g.font = '700 112px "Arial Narrow",Arial,sans-serif'; g.fillText(text, w / 2, 160, w - 40);
  });
  map.flipY = false; map.anisotropy = 8; const m = t.mats.tx_plate.clone(); m.map = map; return m;
}

// ===== 置物箱裡的東西 =====
const label = (text, bg, fg) => share(canvasTex(256, 128, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `52px ${FONT}`; g.fillText(text, w / 2, h / 2, w - 16); }));
function makeStuff(id) {
  const g = new THREE.Group(), box = (w, h, d, c, x = 0, y = 0, z = 0) => mesh(rbox(w, h, d, .005), std(c, .8), x, y, z, g);
  const tag = (text, bg, fg, w, d, y, x = 0, z = 0) => { const p = mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: label(text, bg, fg), roughness: .8 }), x, y, z, g); p.rotation.x = -Math.PI / 2; p.castShadow = false; return p; };
  if (id === 'invoice') { for (let i = 0; i < 5; i++) box(.13, .008, .09, 0xf6f1e2, (i % 2) * .008 - .004, i * .01, 0).rotation.y = (i - 2) * .12; tag('統一發票', '#f6f1e2', '#b3261e', .11, .06, .046); }
  else if (id === 'luwei') { box(.15, .06, .12, 0xf2c230, 0, .02).rotation.y = .2; box(.08, .045, .08, 0x6b3a1c, .02, .055); for (const x of [-.02, .02, .055]) mesh(new THREE.SphereGeometry(.018, 8, 6), std(0x8a4b1f, .4), x, .085, x / 3, g); tag('滷味', '#fff3d0', '#7a2b10', .07, .045, .054, -.05, .02); }
  else if (id === 'keys') { const m = std(0xd9c04a, .3, .8), ring = mesh(new THREE.TorusGeometry(.032, .005, 8, 20), m, -.03, .01, 0, g); ring.rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) { const k = box(.085, .008, .018, 0xc8ced3, .025, .012 + i * .004, (i - 1) * .022); k.rotation.y = (i - 1) * -.45; } box(.075, .012, .045, 0xd2281f, -.04, .005, .055); tag('三樓王太太', '#fff', '#222', .07, .04, .012, -.04, .055); }
  else if (id === 'cake') { box(.15, .055, .15, 0xc6211c, 0, .02); tag('囍', '#c6211c', '#ffd34d', .12, .12, .049); }
  else if (id === 'paper') { for (let i = 0; i < 4; i++) box(.14, .012, .1, 0xe8c85a, 0, i * .013); box(.06, .002, .06, 0xd8dde0, 0, .047); tag('保庇機車', '#e8c85a', '#a2201a', .12, .035, .0485, 0, .032); }
  else if (id === 'drink') { const b = mesh(new THREE.CylinderGeometry(.03, .03, .13, 16), std(0x6a3b14, .2), 0, .03, 0, g); b.rotation.z = Math.PI / 2; const l = mesh(new THREE.CylinderGeometry(.0315, .0315, .06, 16), std(0xffd83a, .6), 0, .03, 0, g); l.rotation.z = Math.PI / 2; const c = mesh(new THREE.CylinderGeometry(.015, .015, .02, 12), std(0xd2281f, .5), .074, .03, 0, g); c.rotation.z = Math.PI / 2; tag('牛很大', '#ffd83a', '#b3261e', .06, .035, .0625); }
  else if (id === 'slipper') { const s = box(.085, .02, .17, 0xf1f1ec, 0, .01); s.rotation.y = .6; for (const k of [-1, 1]) { const t = box(.012, .012, .09, 0x1c63c4, k * .018 + .012, .03, -.012); t.rotation.y = .6 + k * .45; } }
  else { box(.12, .05, .085, 0xeef2f4, 0, .018); box(.122, .012, .087, 0x2bb0d8, 0, .047); tag('阿公假牙', '#2bb0d8', '#fff', .1, .05, .0545); }
  g.scale.setScalar(1.15); return g;
}

// ===== 電動車儀表（照 ev 模型原本那張圖的版面，數字改成電量）=====
function drawDash(g, v) {
  const pct = Math.round(v * 100), col = v > .5 ? '#7be6be' : v > .15 ? '#ffc53d' : '#ff5a4a';
  g.fillStyle = '#15222b'; g.fillRect(0, 0, 320, 176); g.lineCap = 'round'; g.lineWidth = 13;
  g.strokeStyle = '#3b4c58'; g.beginPath(); g.arc(120, 108, 84, Math.PI, Math.PI * 2); g.stroke();
  if (v > 0) { g.strokeStyle = col; g.beginPath(); g.arc(120, 108, 84, Math.PI, Math.PI * (1 + v)); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = v > .15 ? '#fff' : col; g.font = '700 66px Arial,sans-serif'; g.fillText(pct + '%', 120, 102);
  g.font = '20px Arial,sans-serif'; g.fillStyle = '#b9c9d2'; g.fillText(v > 0 ? '電量' : '沒電', 120, 150); g.fillStyle = '#7be6be'; g.fillText('ECO', 38, 22); g.fillStyle = '#c8d7dd'; g.fillText('17:59', 270, 20);
  for (const y of [36, 86]) { g.strokeStyle = '#e8eef0'; g.lineWidth = 4; g.strokeRect(234, y, 68, 34); if (v > 0) { g.fillStyle = col; g.fillRect(240, y + 6, 56 * v, 22); } }
  g.font = '17px Arial,sans-serif'; g.fillStyle = '#ffd85a'; g.fillText(v > 0 ? '今日 3.2 元' : '請充電', 268, 142);
}
// 摔車時從外送箱彈出來的便當
function makeBento() {
  const g = new THREE.Group(), box = (w, h, d, c, x, y, z) => mesh(rbox(w, h, d, .008), std(c, .7), x, y, z, g);
  box(.2, .05, .15, 0x2a2d31, 0, 0, 0); box(.185, .012, .135, 0xf7f3e8, 0, .03, 0);
  mesh(new THREE.SphereGeometry(.03, 12, 8), std(0xffc21c, .5), -.045, .038, .012, g).scale.y = .5; box(.07, .022, .045, 0x8a3f16, .04, .044, -.02); box(.06, .018, .03, 0x3f8f3a, .045, .042, .035); box(.018, .01, .018, 0xd2281f, -.02, .04, -.038);
  box(.22, .008, .012, 0xe0b070, 0, .056, .045).rotation.y = .35;
  return g;
}

// ===== 騎乘姿勢（握把、手指照 bike/page2/app.js 的 pose()，多了依身高自動調整前傾）=====
const wp = o => o.getWorldPosition(V());
function turn(bone, q) { const p = bone.parent.getWorldQuaternion(new THREE.Quaternion()); bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); bone.updateMatrixWorld(true); }
function aim(bone, tip, dir) { if (!tip) return; const a = wp(tip).sub(wp(bone)).normalize(); turn(bone, new THREE.Quaternion().setFromUnitVectors(a, dir.clone().normalize())); }
function reach(a, b, c, target, pole) {
  const A = wp(a), la = A.distanceTo(wp(b)), lb = wp(b).distanceTo(wp(c)), d = target.clone().sub(A), L = Math.min(d.length(), (la + lb) * .999); d.normalize();
  const x = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - x * x)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = A.clone().addScaledVector(d, x).addScaledVector(side, h);
  aim(a, b, mid.sub(A)); aim(b, c, A.clone().addScaledVector(d, L).sub(wp(b)));
}
// model 是車身座標（車頭 -z）。t：這台車的模型資料，steerA：龍頭轉幾度（手跟著握把走）
function ridePose(model, r, t, steerA = 0) {
  const { root, bones: b, rest } = r, I = t.info;
  for (const [bone, q, p] of rest) { bone.quaternion.copy(q); bone.position.copy(p); }
  const mq = model.getWorldQuaternion(new THREE.Quaternion()), D = (x, y, z) => V(x, y, z).applyQuaternion(mq), P = (x, y, z) => model.localToWorld(V(x, y, z)), ax = D(1, 0, 0), up = D(0, 1, 0);
  const about = (bone, a) => turn(bone, new THREE.Quaternion().setFromAxisAngle(ax, a)), Q = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), a);
  r.g.position.set(0, 0, 0); r.g.rotation.set(0, Math.PI, 0); r.g.updateMatrixWorld(true);
  const pel = model.worldToLocal(wp(b.pelvis)); r.g.position.set(I.seat[0] - pel.x, I.seat[1] - pel.y, I.seat[2] - pel.z); r.g.updateMatrixWorld(true);
  for (const [n, a] of I.lean || LEAN) about(b[n], a);
  // 握把跟著龍頭轉
  const sq = Q(t.axis, steerA), grips = I.grip.map(h => V(...h).sub(t.steer).applyQuaternion(sq).add(t.steer));
  // 手短的人：再往前趴、屁股往前挪，直到搆得到握把
  const grip = V(...I.grip[1]);
  for (let i = 0; i < 8; i++) {
    const s = wp(b.upperarm_r), len = s.distanceTo(wp(b.lowerarm_r)) + wp(b.lowerarm_r).distanceTo(wp(b.hand_r)), sl = model.worldToLocal(s);
    if (Math.hypot(Math.abs(sl.x) - Math.abs(grip.x), sl.y - grip.y, sl.z - grip.z - .06) < len * .95) break;
    about(b.spine_01, -.07); about(b.head, .05); r.g.position.z -= .018; r.g.updateMatrixWorld(true);
  }
  for (const sd of ['r', 'l']) {
    const k = model.worldToLocal(wp(b['thigh_' + sd])).x > 0 ? 1 : -1, i = k > 0 ? 1 : 0;
    reach(b['thigh_' + sd], b['calf_' + sd], b['foot_' + sd], P(...I.feet[i]), D(k * .35, .8, -1));
    aim(b['foot_' + sd], b['ball_' + sd], D(k * .12, -.3, -1));
    const g = model.localToWorld(grips[i].clone()), axis = V(k * I.gripAxis[0], I.gripAxis[1], I.gripAxis[2]).applyQuaternion(sq).applyQuaternion(mq).normalize();
    const f0 = V(0, -.35, -1).applyQuaternion(sq).applyQuaternion(mq), fwd = f0.clone().addScaledVector(axis, -f0.dot(axis)).normalize(), down = fwd.clone().cross(axis).normalize(); if (down.dot(up) > 0) down.negate();
    const wrist = g.clone().addScaledVector(fwd, -.07).addScaledVector(down, -.03), hand = b['hand_' + sd];
    for (let it = 0; it < 5; it++) {
      reach(b['upperarm_' + sd], b['lowerarm_' + sd], hand, wrist, D(k, -.6, .5));
      aim(hand, b['middle_01_' + sd], fwd);
      // 扭手腕：食指到小指要沿著握把往外
      const d = wp(b['middle_01_' + sd]).sub(wp(hand)).normalize(), kn = wp(b['pinky_01_' + sd]).sub(wp(b['index_01_' + sd])); kn.addScaledVector(d, -kn.dot(d)).normalize();
      const want = axis.clone().addScaledVector(d, -axis.dot(d)).normalize();
      turn(hand, Q(d, Math.atan2(kn.clone().cross(want).dot(d), kn.dot(want))));
      // 指根要落在握把上前方
      const knuck = wp(b['index_01_' + sd]).add(wp(b['middle_01_' + sd])).add(wp(b['ring_01_' + sd])).add(wp(b['pinky_01_' + sd])).multiplyScalar(.25);
      const err = g.clone().addScaledVector(down, -.030).addScaledVector(fwd, .012).sub(knuck); err.addScaledVector(axis, -err.dot(axis) * .5); wrist.add(err);
    }
    // 手指逐節繞握把彎
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const [j, a] of [['01', 1.05], ['02', 1.35], ['03', .95]]) {
      const bone = b[`${f}_${j}_${sd}`]; if (!bone) continue;
      const cx = fwd.clone().cross(down).normalize(); if (fwd.clone().applyQuaternion(Q(cx, .2)).dot(down) < fwd.dot(down)) cx.negate();
      turn(bone, Q(cx, a));
    }
    // 拇指從握把下面包上來
    const tg = g.clone().addScaledVector(down, .032).addScaledVector(fwd, .004).addScaledVector(axis, -.035);
    for (const [j, n] of [['01', '02'], ['02', '03']]) { const t0 = b[`thumb_${j}_${sd}`], t1 = b[`thumb_${n}_${sd}`]; if (t0 && t1) aim(t0, t1, tg.clone().sub(wp(t0))); }
    const t3 = b['thumb_03_' + sd]; if (t3) aim(t3, t3.children[0], fwd);
  }
}
// 人物模型載不到：坐著的方塊人
function blockRider() {
  const g = new THREE.Group(), blue = std(0x1556a6, .85), skin = std(0xe3ab82, .8), pants = std(0x2a3550, .9);
  mesh(rbox(.34, .5, .22, .08), blue, 0, 1.16, .2, g).rotation.x = -.25; mesh(rbox(.24, .27, .24, .09), skin, 0, 1.55, .08, g);
  for (const s of [-1, 1]) { mesh(rbox(.09, .09, .5, .04), blue, s * .22, 1.16, -.05, g).rotation.x = -.25; mesh(rbox(.13, .13, .45, .05), pants, s * .13, .83, .06, g).rotation.x = .1; mesh(rbox(.11, .44, .12, .05), pants, s * .14, .6, -.17, g); }
  return g;
}

// 戴安全帽（帽子和頭髮藏起來）
export function addHelmet(M, color) {
  const hats = []; M.root.traverse(o => { if (o.isMesh && /^(cap|hair|perm|vz$|li$)/.test(o.material.name) && o.visible) hats.push(o); });
  const h = new THREE.Group(), shell = new THREE.Mesh(new THREE.SphereGeometry(.162, 20, 14, 0, Math.PI * 2, 0, 1.75), std(color, .3)), rim = new THREE.Mesh(new THREE.TorusGeometry(.155, .012, 8, 24), std(0x22252a, .6));
  rim.rotation.x = Math.PI / 2; rim.position.y = -.028; h.add(shell, rim); h.position.set(0, .095, .005); h.rotation.x = -.18; M.bones.head.add(h); for (const o of hats) o.visible = false;
  return { h, hats };
}

// ===== 路上車流的機車 =====
// 車身用遠景模型併成一個網格（一台一次繪圖）；騎士遠的時候是併好的簡單版，走近才換成有骨架的半寫實人物。
// 姿勢只擺一次，之後不算動畫。模型載不到就不呼叫這裡，維持原本的方塊機車
const LOOKS = [
  { shirt: 0x2f6fb5, pants: 0x2d3648, hair: 0x1c1a18, helmet: 0xe9e4da },
  { shirt: 0xd8576f, pants: 0x333a44, hair: 0x2a1c14, long: true, helmet: 0xf0a6b8 },
  { shirt: 0x3f8f6a, pants: 0x5a4a38, hair: 0x8a8a86, fat: true, helmet: 0xf6c927 },
  { shirt: 0xe6e0d0, pants: 0x3b4a63, hair: 0x111111, helmet: 0xd8392c },
];
const NEAR = 15, AWAY = 19; // 公尺：這麼近換成真人，離遠再換回來
function weld(parts) { // [[幾何, 顏色, 矩陣]] 併成一個頂點色網格
  const P = [], N = [], C = [], c = new THREE.Color();
  for (const [geo, color, M] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (M) g.applyMatrix4(M);
    const p = g.attributes.position, n = g.attributes.normal, vc = color == null ? g.attributes.color : null; if (color != null) c.set(color);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); if (vc) C.push(vc.getX(i), vc.getY(i), vc.getZ(i)); else C.push(c.r, c.g, c.b); }
  }
  const out = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); out.computeBoundingSphere(); return share(out);
}
const cached = {};
let flatMat = null;
const traffic = new Map(); // g → 這台的資料
const hex1 = c => Array.isArray(c) ? c[0] : c;
const bikeGeo = (id, c) => cached[`bike${id}${c}`] ??= weld(T[id].farList.map(({ k, geo }) => [noStand(geo), k === 'uber' ? null : k === 'paint' ? hex1(c) : k === 'accent' && Array.isArray(c) ? c[1] : T[id].mats[k].color.getHex()]));
// 遠景模型是立著中柱的樣子，上路要收起來：兩輪之間貼近地面的三角形拿掉
function noStand(geo) {
  const P = geo.attributes.position, I = geo.index.array, keep = [], low = i => P.getY(i) < .16 && (P.getZ(i) > -.38 && P.getZ(i) < .4 || Math.abs(P.getX(i)) > .07);
  for (let t = 0; t < I.length; t += 3) if (!(low(I[t]) || low(I[t + 1]) || low(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]);
  const g = geo.clone(); g.setIndex(keep); return g;
}
function dollGeo(n) {
  return cached['doll' + n] ??= (() => {
    const L = LOOKS[n], parts = [], skin = 0xe3ab82, M = (x, y, z, rx = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(X, rx), V(1, 1, 1));
    const box = (w, h, d, color, x, y, z, rx) => parts.push([new THREE.BoxGeometry(w, h, d), color, M(x, y, z, rx)]);
    box(L.fat ? .42 : .34, .52, .22, L.shirt, 0, 1.15, .19, -.28); box(.17, .18, .17, skin, 0, 1.47, .1);
    parts.push([new THREE.SphereGeometry(.165, 10, 7), L.helmet, M(0, 1.57, .1)]); if (L.long) box(.24, .2, .08, L.hair, 0, 1.4, .2);
    for (const s of [-1, 1]) { box(.09, .09, .3, L.shirt, s * .22, 1.24, .02, -.5); box(.075, .075, .3, skin, s * .25, 1.07, -.16, -.25); box(.13, .13, .44, L.pants, s * .13, .84, .05, .12); box(.11, .46, .12, L.pants, s * .14, .61, -.17); box(.11, .07, .22, 0x22252a, s * .14, .39, -.2); }
    return weld(parts);
  })();
}
let street = null; // 路上那些車；哪台模型後來才載到，就重新混搭一次
export function upgradeTraffic(list) { street = list; retraffic(); }
function retraffic() {
  const ids = BIKE_IDS.filter(id => T[id]); if (!street || !ids.length) return;
  flatMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  let n = 0;
  for (const t of street) {
    if (!t.sc) continue;
    const look = n % LOOKS.length, id = ids[n % ids.length], color = PAINTS[id][(n + 2) % PAINTS[id].length], seed = 11 + n * 97; n++;
    let r = traffic.get(t.g);
    if (r && r.id === id) continue;
    if (r) { r.rider?.removeFromParent(); r.model.removeFromParent(); }
    else for (const m of [...t.g.children]) { m.geometry?.dispose(); m.removeFromParent(); }
    const model = new THREE.Group(); t.g.add(model);
    const seat = T[id].info.seat, shift = new THREE.Matrix4().makeTranslation(0, seat[1] - .875, seat[2] - .27);
    const geo = bikeGeo(id, color), body = new THREE.Mesh(geo, flatMat), doll = new THREE.Mesh(cached[`all${id}${look}${color}`] ??= weld([[geo, null], [dollGeo(look), null, shift]]), flatMat);
    body.castShadow = doll.castShadow = true; body.visible = false; model.add(body, doll); // doll：車加簡單版騎士併在一起；body：只有車
    traffic.set(t.g, { t, id, look, seed, model, body, doll, rider: null, ready: false, near: false });
  }
}
function makeRider(r) {
  const L = LOOKS[r.look], box = new THREE.Group(), g = new THREE.Group(); box.add(g);
  const man = wear({ g, tick() {} }, null, { look: L, seed: r.seed }); r.rider = box;
  man.ready?.then(M => {
    if (!M) return; addHelmet(M, L.helmet); M.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
    // 先掛到車上、矩陣更新好再擺姿勢
    if (r.rider !== box) return; r.model.add(box); r.t.g.updateMatrixWorld(true);
    ridePose(r.model, { g, root: M.root, bones: M.bones, rest: Object.values(M.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]) }, T[r.id]);
    r.ready = true; r.body.visible = r.near; r.doll.visible = !r.near; if (!r.near) box.removeFromParent();
  });
}
export function tickRiders(cam, max = 9) { // max：同時最多幾台用有骨架的人（手機少一點）
  let n = 0; for (const r of traffic.values()) if (r.near) n++;
  for (const r of traffic.values()) {
    const p = r.t.g.position, d = Math.hypot(p.x - cam.position.x, p.z - cam.position.z), near = d < (r.near ? AWAY : NEAR);
    if (near === r.near || near && n >= max) continue; r.near = near; n += near ? 1 : -1;
    if (near && !r.rider) makeRider(r);
    if (r.ready) { if (near) r.model.add(r.rider); else r.rider.removeFromParent(); r.body.visible = near; r.doll.visible = !near; }
  }
  return [...traffic.values()].filter(r => r.near).length;
}

// 給 police.js：某一台的模型資料；騎乘姿勢（model 是車身座標的群組）
export const bikeKit = id => T[id] && { ...T[id], uber: UBER, noStand, plate: text => plateMat(T[id], text), flat: () => flatMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
export const poseRider = (model, r, id) => { model.updateWorldMatrix(true, true); ridePose(model, r, T[id]); };

// ===== 省繪圖次數：沒在修、沒在摔的時候，把不會互相移動的網格照材質併起來 =====
// 原本的網格只是換到第 1 層（鏡頭和影子都不畫），可見與否照舊判斷；有東西變了（看得到什麼、位置）就重併
const noRay = () => {};
function makeBatch(frames, keep) { // frames：各自會整個動的群組；keep：不能併進通用材質的（每台車自己的烤漆、煞車燈）
  const states = frames.map(f => ({ f, sig: '', out: [], hidden: [] })), stop = new Set(frames), M = new THREE.Matrix4(), v = V(), nm = new THREE.Matrix3();
  const plain = m => m === UBER || m.isMeshStandardMaterial && !m.map && !m.transparent && !keep.has(m) && !m.emissive.getHex();
  const clear = st => { for (const m of st.hidden) m.layers.set(0); for (const m of st.out) { m.removeFromParent(); m.geometry.dispose(); } st.hidden = []; st.out = []; st.sig = ''; };
  const gather = (o, mat, list) => {
    for (const c of o.children) {
      if (!c.visible || stop.has(c) || c.userData.batch) continue; c.updateMatrix(); const cm = mat.clone().multiply(c.matrix);
      if (c.isMesh && !c.userData.solo && c.material.visible) list.push([c, cm]);
      gather(c, cm, list);
    }
  };
  function build(st, list) {
    clear(st); const by = new Map();
    for (const e of list) { const m = e[0].material, k = plain(m) ? UBER : m; let a = by.get(k); a || by.set(k, a = []); a.push(e); }
    for (const [mat, items] of by) {
      if (items.length < 2) continue;
      let nv = 0, ni = 0; for (const [o] of items) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
      const u = mat === UBER, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = u ? new Float32Array(nv * 3) : null, RM = u ? new Float32Array(nv * 2) : null, UV = u ? null : new Float32Array(nv * 2), I = new Uint32Array(ni);
      let a = 0, b = 0, cast = false;
      for (const [o, cm] of items) {
        const g = o.geometry, p = g.attributes.position, q = g.attributes.normal, uv = g.attributes.uv, c = g.attributes.color, r = g.attributes.rm, m = o.material, n = p.count; nm.getNormalMatrix(cm); cast ||= o.castShadow;
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(cm).toArray(P, (a + i) * 3); if (q) v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3);
          if (u) { if (m === UBER && c) { v.fromBufferAttribute(c, i).toArray(C, (a + i) * 3); RM[(a + i) * 2] = r.getX(i); RM[(a + i) * 2 + 1] = r.getY(i); } else { m.color.toArray(C, (a + i) * 3); RM[(a + i) * 2] = m.roughness; RM[(a + i) * 2 + 1] = m.metalness; } }
          else if (uv) { UV[(a + i) * 2] = uv.getX(i); UV[(a + i) * 2 + 1] = uv.getY(i); }
        }
        const len = g.index ? g.index.count : n; for (let i = 0; i < len; i++) I[b + i] = (g.index ? g.index.getX(i) : i) + a; a += n; b += len;
        o.layers.set(1); st.hidden.push(o);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      if (u) { geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('rm', new THREE.BufferAttribute(RM, 2)); } else geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
      geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere();
      const out = new THREE.Mesh(geo, mat); out.castShadow = cast; out.receiveShadow = true; out.raycast = noRay; out.userData.batch = true; st.f.add(out); st.out.push(out);
    }
  }
  return {
    update(on) {
      for (const st of states) {
        if (!on) { if (st.sig) clear(st); continue; }
        const list = []; gather(st.f, new THREE.Matrix4(), list);
        let sig = '.'; for (const [o, m] of list) { sig += o.id + ':' + o.geometry.id + ':' + o.material.id; const e = m.elements; sig += ',' + (e[0] + e[5] * 3 + e[10] * 7 + e[12] * 11 + e[13] * 13 + e[14] * 17).toFixed(4) + ';'; }
        if (sig !== st.sig) { build(st, list); st.sig = sig; }
      }
    },
    dispose() { states.forEach(clear); },
  };
}

// ===== 造一台 =====
export function buildBike(spec) {
  const id = T[spec.id] ? spec.id : 'scooter', t = T[id], { units, info, axis } = t, sport = id === 'sport', ev = id === 'ev';
  const WZ = info.wheelZ, R = info.radius, size = R / R0;
  const root = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(), model = new THREE.Group(); root.add(body); body.add(pivot); pivot.add(model); pivot.position.z = -WZ; model.position.z = WZ;
  const paint = t.mats.paint.clone(); paint.color.set(spec.color); paint.roughness = info.roughness;
  const accent = t.mats.accent?.clone(); if (accent && spec.accent !== undefined) accent.color.set(spec.accent);
  const brakeMat = t.mats.red.clone(); brakeMat.emissive.setHex(0xff2010); brakeMat.emissiveIntensity = .15;
  let dash = null, dashMat = null;
  if (ev && t.mats.tx_dash) { dash = canvasTex(320, 176, g => drawDash(g, 1)); dash.flipY = false; dash.anisotropy = 8; dashMat = t.mats.tx_dash.clone(); dashMat.map = dash; dashMat.emissive?.setHex(0x8a8a8a); dashMat.emissiveMap = dash; }
  let plate = null, plateText = '';
  const matOf = k => k === 'tx_plate' ? (plate ??= plateMat(t, spec.plate)) : k === 'uber' ? UBER : k === 'paint' ? paint : k === 'accent' && accent ? accent : k === 'red' ? brakeMat : k === 'tx_dash' && dashMat ? dashMat : t.mats[k];
  const plates = [], add = (list, parent, shadow = true) => list.map(({ k, geo }) => { const m = new THREE.Mesh(geo, matOf(k)); m.castShadow = shadow && k !== 'lens' && k !== 'bag' && k !== 'cup' && k !== 'tx_wear'; m.receiveShadow = true; parent.add(m); if (k === 'tx_plate') plates.push(m); return m; });
  const steer = new THREE.Group(); steer.position.copy(t.steer); model.add(steer);
  const nearSet = [steer]; // 遠處整組換成遠景版
  // 單位：放在 parent 底下、原點照模型
  const unit = (name, parent, at = parent === steer ? t.steer : null, shadow = true) => {
    const g = new THREE.Group(), u = units[name]; parent.add(g); if (!u) return g; g.position.copy(u.pos); if (at) g.position.sub(at); add(u.list, g, shadow); return g;
  };
  const top = (name, parent = model, shadow = true) => { const g = unit(name, parent, parent === steer ? t.steer : null, shadow); if (parent === model) nearSet.push(g); return g; };
  top('body'); const sidestand = top('sidestand', model, false); top('oilcap', model, false);
  const clutch = top('clutch', model, false), variator = top('variator', model, false), bucket = top('bucket', model, false), plugcap = top('plugcap', model, false), stand = top('stand');
  top('bars', steer); top('fork', steer); const amulet = top('amulet', steer, false), basket = top('basket'), helmet = top('helmet'), scratch = top('scratch', model, false);
  // 進站的外送小哥的東西：手機架和飲料、鏈條鎖、束帶、外送箱。只有阿迅的車有
  const ownBars = unit('own_bars', steer, t.steer, false), stuffs = unit('own', model, null, false), chain = unit('chain', model, null, false);
  const foodbox = unit('foodbox', model, null), lid = units.boxlid ? unit('boxlid', foodbox, units.foodbox.pos) : null;
  nearSet.push(ownBars, stuffs, chain); // 外送箱很大，遠看也要在，不放進 nearSet

  // ===== 可拆零件（順序固定，存檔用螺絲順序）=====
  const parts = {}, bolts = [], boltM = std(0xd3d9dd, .3, .8), hex = new THREE.CylinderGeometry(1, 1, .02, 6), washer = new THREE.CylinderGeometry(1.35, 1.35, .006, 14);
  // 新車的螺絲和墊片併成一個（少一次繪圖）；老速克達照舊
  let fused = null;
  if (id !== 'scooter') fused = weld([[hex, 0xffffff], [washer, 0xffffff, new THREE.Matrix4().makeTranslation(0, -.009, 0)]]);
  const bolt = (part, name, size, xo) => {
    const d = t.bolt[name]; if (!d) return;
    const parent = part.parent, p = V(...d.pos); if (xo) p.x += xo; /* 螺帽座標往外推一點才點得到（仍以 bolts.json 為準） */ if (parent === steer) p.sub(t.steer);
    const m = new THREE.Mesh(fused || hex, boltM.clone()); m.scale.set(size, 1, size); if (!fused) mesh(washer, boltM, 0, -.009, 0, m).castShadow = false; m.castShadow = false;
    const ax = V(...d.dir).normalize(); m.quaternion.setFromUnitVectors(UP, ax); m.position.copy(p); parent.add(m); nearSet.push(m);
    const b = { mesh: m, home: p.clone(), axis: ax, part, parent, state: 'in', tight: 1 }; part.bolts.push(b); bolts.push(b);
  };
  const part = (id, kind, name, parent, zone, needs, nodes, setBad = () => {}, min = .09) => {
    const base = units[nodes[0]].pos, group = new THREE.Group(); group.position.copy(base); if (parent === steer) group.position.sub(t.steer); parent.add(group);
    const sub = nodes.map(n => { const g = new THREE.Group(), u = units[n]; if (u) { g.position.copy(u.pos).sub(base); add(u.list, g); } group.add(g); return g; });
    const box = new THREE.Box3(); root.updateMatrixWorld(true); box.setFromObject(sub[0]); const c = parent.worldToLocal(box.getCenter(V())), sz = box.getSize(V());
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), new THREE.LineBasicMaterial({ color: 0xffd400 })); ghost.position.copy(c); ghost.visible = false; parent.add(ghost);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(Math.max(sz.x, min), Math.max(sz.y, min), Math.max(sz.z, min))); pick.visible = false; pick.position.copy(c); parent.add(pick);
    const p = parts[id] = { id, kind, name, group, parent, ghost, pick, sub, zone, needs, bolts: [], bad: false, installed: true, seen: false, isNew: false, home: { p: group.position.clone(), q: group.quaternion.clone() }, setBad(b) { p.bad = b; setBad(b, sub); } };
    if (parent === model) nearSet.push(group); pick.userData.part = p; setBad(false, sub); return p;
  };
  const swapBad = (b, s) => { s[0].visible = !b; s[1].visible = b; };
  const flatTyre = (tyre, geo, parent, wheel, a, side) => {
    const flat = new THREE.Mesh(t.flat[geo], tyre.material); flat.userData.solo = true; flat.castShadow = flat.receiveShadow = true; parent.add(flat);
    const nail = makeNail(a, side, size); parent.add(nail);
    const f = { wheel: null, bad: false, set(b) { f.bad = b; tyre.visible = !b; flat.visible = nail.visible = b; } };
    flat.updateMatrixWorld = function (force) { const w = wheel(); this.rotation.x = w.installed ? -w.group.rotation.x : 0; THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
    f.set(false); return f;
  };
  let cover, belt, rollers, sidecap, plug, drain, ctrl, batt1, batt2, contact;
  if (ev) {
    sidecap = part('sidecap', null, '右側蓋', model, 'ctrl', [], ['sidecap'], undefined, .11);
    ctrl = part('ctrl', 'bikeCtrl', '控制器', model, 'ctrl', ['sidecap'], ['ctrl', 'ctrl_bad'], swapBad, .11);
    batt1 = part('batt1', null, '左電池', model, 'batt', [], ['batt1'], undefined, .11);
    batt2 = part('batt2', null, '右電池', model, 'batt', [], ['batt2'], undefined, .11);
    contact = part('contact', 'bikeContact', '電池接點', model, 'batt', ['batt1', 'batt2'], ['contact', 'contact_bad'], swapBad, .11);
  } else {
    cover = part('cover', null, '傳動蓋', model, 'cvt', [], ['cover']);
    belt = part('belt', 'belt', '皮帶', model, 'cvt', ['cover'], ['belt', 'belt_bad'], swapBad);
    rollers = part('rollers', 'roller', '普利珠', model, 'cvt', ['belt'], ['rollers', 'rollers_bad'], swapBad, .11);
    sidecap = part('sidecap', null, '檢修蓋', model, 'plug', [], ['sidecap'], undefined, .11);
    plug = part('plug', 'bikePlug', '火星塞', model, 'plug', ['sidecap'], ['plug', 'plug_bad'], swapBad, .11);
  }
  let frontFlat = null, rearFlat = null;
  const frontwheel = part('frontwheel', 'bikeTire', '前輪', steer, 'front', [], ['frontwheel'], b => frontFlat?.set(b));
  { const g = frontwheel.sub[0], whole = g.children.find(m => m.material === UBER); if (t.tyre.front) { const tyre = new THREE.Mesh(t.tyre.front, UBER); tyre.castShadow = tyre.receiveShadow = true; g.add(tyre); if (t.tyre.rim && whole) whole.geometry = t.tyre.rim; frontFlat = flatTyre(tyre, 'front', g, () => frontwheel, Math.PI + .22, .55); } }
  // 老速克達是鼓煞，要先拆前輪；另外兩台是碟煞，來令片夾在卡鉗上，直接拆
  const shoes = part('shoes', 'shoe', id === 'scooter' ? '煞車皮' : '來令片', steer, 'front', id === 'scooter' ? ['frontwheel'] : [], ['shoes', 'shoes_bad'], swapBad, .12);
  const rearwheel = part('rearwheel', 'bikeTire', '後輪', model, 'rear', [], ['rearwheel', 'reartire'], b => rearFlat?.set(b));
  { const g = rearwheel.sub[1], tyre = g.children.find(m => m.material === UBER); if (tyre && t.flat.rear) rearFlat = flatTyre(tyre, 'rear', g, () => rearwheel, -.12, -.75); }
  if (!ev) drain = part('drain', 'oil', '卸油螺絲', model, 'oil', [], ['drain'], undefined, .09);
  frontwheel.big = rearwheel.big = true;
  if (ev) {
    bolt(sidecap, 'sidecap_screw', .0115);
    bolt(ctrl, 'ctrl_screw_a', .0105, .012); bolt(ctrl, 'ctrl_screw_b', .0105, .012);
    bolt(contact, 'contact_screw_l', .012); bolt(contact, 'contact_screw_r', .012);
  } else {
    for (const n of [1, 2, 6, 7]) bolt(cover, 'cvt_cover_' + n, .0115);
    for (const n of [3, 4, 5, 8]) { const d = t.bolt['cvt_cover_' + n]; if (!d) continue; const m = mesh(hex, std(0x767c80, .5, .7), 0, 0, 0, cover.group); m.scale.set(.007, .6, .007); m.position.fromArray(d.pos).sub(units.cover.pos); m.quaternion.setFromUnitVectors(UP, V(...d.dir)); m.castShadow = false; } // 只是裝飾，不用拆
    bolt(sidecap, 'sidecap_screw', .0115);
    bolt(plug, 'spark_plug', .014);
  }
  // 螺帽往外推一點：老速克達和電動車照螺絲表的位置調過，進站的座標已經含外推
  bolt(frontwheel, 'front_axle_nut', .019, id === 'scooter' ? .023 : 0);
  bolt(shoes, 'brake_shoe_top', .01); bolt(shoes, 'brake_shoe_bottom', .01);
  bolt(rearwheel, 'rear_axle_nut', .019, id === 'scooter' ? .034 : 0);
  if (!ev) bolt(drain, 'oil_drain', .017);
  // 坐墊（不用拆螺絲，掀起來就好）
  const seat = top('seat'), tape = unit('tape', seat, units.seat.pos, false);
  // 置物箱裡的東西
  let item = null;
  const bento = sport ? makeBento() : null; if (bento) { bento.visible = false; bento.scale.setScalar(1.7); root.add(bento); }
  // 平台：停在車位時托著車（升到 .45 公尺）
  const deck = new THREE.Group(); root.add(deck); deck.visible = false;
  const yellow = std(0xf2b01e, .5, .3), dark = std(0x33373c, .6, .5);
  mesh(rbox(.46, .045, 1.9, .012), dark, 0, -.027, 0, deck); for (const s of [-1, 1]) mesh(rbox(.035, .05, 1.9, .008), yellow, s * .23, -.025, 0, deck);
  const legs = new THREE.Group(); deck.add(legs); const col = mesh(new THREE.BoxGeometry(.16, 1, .34), dark, 0, 0, 0, legs), rod = mesh(new THREE.CylinderGeometry(.04, .04, 1, 12), std(0xc9d0d5, .25, .9), 0, 0, -.5, legs), rod2 = rod.clone(); rod2.position.z = .5; legs.add(rod2);
  const foot = mesh(rbox(.6, .04, 1.3, .01), yellow, 0, 0, 0, deck);
  // 接油盆和流下來的油
  const dz = info.drainPan?.[2] ?? .3;
  const pan = mesh(new THREE.CylinderGeometry(.11, .09, .035, 20), std(0x22262a, .4, .4), 0, .012, dz, model), pool = mesh(new THREE.CylinderGeometry(.092, .092, .006, 20), std(0x17110a, .08, .3), 0, .028, dz, model), drip = mesh(new THREE.CylinderGeometry(.006, .009, .12, 8), pool.material, 0, .09, dz, model);
  pan.visible = pool.visible = drip.visible = false; drip.castShadow = false;
  // 遠景版
  const far = new THREE.Group(); model.add(far); add(t.farList, far, false); far.visible = false;
  let rack = null;
  if (units.foodbox) { root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(foodbox), c = b.getCenter(V()); rack = mesh(new THREE.BoxGeometry(.16, .09, (b.max.z - b.min.z) * .8), std(0x202226, .7), c.x, b.min.y - .035, c.z - .03, far); rack.castShadow = false; }

  // 瞄準用的隱形區塊；stand 是玩家走過去站的位置（車身座標）
  const zones = [];
  for (const [name, z] of Object.entries(info.zones)) { const m = new THREE.Mesh(new THREE.BoxGeometry(...z.size)); m.visible = false; m.position.set(...z.pos); m.userData.zone = name; m.userData.stand = z.stand; root.add(m); zones.push(m); }

  const dummy = () => { const o = new THREE.Object3D(); body.add(o); return o; };
  const wheels = [[frontwheel.group, -WZ, true], [rearwheel.group, WZ, false]].map(([g, z, front]) => ({ steer: new THREE.Object3D(), spin: g, side: 1, r: R, z, front }));
  // 充電線：接在左邊的充電孔，垂到地上連著充電器
  let cable = null;
  const drawCable = () => {
    if (!cable) return; const [px, py, pz] = info.port, y0 = py + pivot.position.y, floor = -car.lift + (car.lift > .02 ? 0 : .07);
    for (const m of [...cable.children]) { m.geometry.dispose(); m.removeFromParent(); }
    const dark = std(0x1f2226, .6), green = std(0x2fae6a, .5), curve = new THREE.CatmullRomCurve3([V(px - .02, y0, pz), V(px - .13, y0 - .02, pz), V(px - .22, (y0 + floor) * .45, pz + .08), V(px - .3, floor + .03, pz + .25), V(px - .42, floor + .04, pz + .36)]);
    mesh(new THREE.TubeGeometry(curve, 40, .012, 8), dark, 0, 0, 0, cable); mesh(rbox(.06, .05, .05, .012), green, px - .025, y0, pz, cable);
    mesh(rbox(.17, .085, .24, .02), dark, px - .47, floor + .043, pz + .4, cable); mesh(rbox(.035, .008, .035, .004), new THREE.MeshBasicMaterial({ color: 0x4cff8a }), px - .47, floor + .088, pz + .45, cable);
  };

  const batch = makeBatch([model, steer, amulet, frontwheel.group, rearwheel.group, deck], new Set([paint, brakeMat, accent].filter(Boolean)));
  let rider = null, owner = false, fall = null, blocks = null;
  const car = {
    bike: true, spec, root, body, model, parts, bolts, zones, wheels, brakeMat, paint: [paint], rims: [], cargo: [], bits: {},
    hood: dummy(), front: dummy(), rear: dummy(), wheelSpin: dummy(), charm: amulet,
    L: spec.L, W: spec.W, R, wheelbase: 2 * WZ, zf: info.zf ?? -(WZ + R), zc: 0, eye: V(0, 1.42, .1), lift: 0, camH: 1.25,
    electric: !!(spec.electric || ev), charge: 1,
    setCharge(v) { car.charge = clamp(v, 0, 1); if (dash) { drawDash(dash.image.getContext('2d'), car.charge); dash.needsUpdate = true; } },
    plugIn(on) { if (!info.port) return; if (cable && !on) { for (const m of [...cable.children]) { m.geometry.dispose(); m.removeFromParent(); } cable.removeFromParent(); cable = null; } else if (!cable && on) { cable = new THREE.Group(); root.add(cable); car.cableAt = car.lift; drawCable(); } },
    seatOpen: false, seatA: 0, riding: false, steerA: 0, parked: false, isFar: false, stuff: null,
    // 誰的車：車種對、人也對，才有那個人的生活痕跡
    owner(who) {
      const text = plateOf(who); if (text !== plateText) { plateText = text; car.spec = { ...spec, plate: text }; const old = plate; plate = plateMat(t, text); for (const m of plates) m.material = plate; if (old) { old.map.dispose(); old.dispose(); } }
      owner = OWNERS[who] === id; for (const g of [amulet, basket, helmet, scratch, tape, ownBars, stuffs, chain, foodbox]) g.visible = owner; car.stuff = stuffFor(who); if (item) item.removeFromParent(); item = makeStuff(car.stuff.id); item.position.set(...info.item); if (!ev) item.position.sub(units.bucket.pos); else item.scale.multiplyScalar(.85); item.visible = false; (ev ? model : bucket).add(item); },
    get item() { return item; },
    // 騎士。who 是客人名字（或 '老闆'）；null 加 look 是小弟；who、look 都沒給就是下車
    rider(who, look, seed) {
      const key = who || look ? `${who}/${seed || 0}` : '';
      if (rider && rider.key === key) { rider.box.visible = true; return rider.ready; }
      if (rider) { rider.box.removeFromParent(); rider = null; }
      if (!key) return Promise.resolve();
      const box = new THREE.Group(), g = new THREE.Group(); box.userData.batch = true; model.add(box); box.add(g); g.rotation.y = Math.PI; /* userData.batch：騎士不併網格 */
      const r = rider = { key, box, g, data: null, first: false }, man = wear({ g, tick() {} }, who, { look: look || undefined, seed: seed || 0 });
      const blocky = () => { const b = blockRider(); box.add(b); g.visible = false; };
      if (!man.ready) { blocky(); return r.ready = Promise.resolve(); }
      return r.ready = man.ready.then(M => {
        if (rider !== r) return; if (!M) return blocky();
        const bones = M.bones, caps = []; let h = null, hatColor = 0xe9e4da;
        // 阿迅戴自己那頂（模型裡材質名 cap 開頭）；其他人照舊套一頂
        if (who === '阿迅') M.root.traverse(o => { if (!o.isMesh) return; if (/^cap/.test(o.material.name)) { o.visible = true; caps.push(o); } else if (/^hair/.test(o.material.name)) o.visible = false; });
        if (!caps.length) { hatColor = owner && who === BIKE_OWNER ? 0xf0a6b8 : who === '老闆' ? 0xffd83a : 0xe9e4da; h = addHelmet(M, hatColor).h; if (who === '退休船長') { h.scale.setScalar(1.16); h.position.z = .018; } /* 帽子跟人連在一起，安全帽大一號才蓋得住 */ }
        else hatColor = 0x1d5fc4;
        r.data = { g, root: M.root, bones, helmet: h, caps, hatColor, rest: Object.values(bones).map(b => [b, b.quaternion.clone(), b.position.clone()]) };
        car.pose();
      });
    },
    off() { if (rider) rider.box.visible = false; car.riding = false; },
    pose() { if (!rider?.data || !rider.box.visible || fall) return; root.updateMatrixWorld(true); car.posed = car.steerA; ridePose(model, rider.data, t, car.steerA); if (rider.first) rider.data.bones.neck_01.scale.setScalar(.001); },
    firstPerson(on) { if (!rider?.data || rider.first === on) return; rider.first = on; rider.data.bones.neck_01.scale.setScalar(on ? .001 : 1); car.pose(); }, /* 連脖子一起縮掉，鏡頭才不會卡在裡面 */
    get riderInfo() { return rider; },
    // 摔車：車子打轉躺下、人翻出去、安全帽滾走，2 秒後回到車上
    fall(side) {
      if (fall) return false; root.updateMatrixWorld(true);
      const hat = rider?.data?.helmet, caps = rider?.data?.caps || [], lost = hat ? hat.clone() : new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), std(rider?.data?.hatColor ?? 0xe9e4da, .3)); lost.scale.setScalar(1); root.add(lost); lost.position.set(0, 1.5, 0); if (hat) hat.visible = false; for (const m of caps) m.visible = false;
      if (rider) root.attach(rider.box);
      fall = { t: 0, side: side || 1, lost, hat, caps, from: rider ? { p: rider.box.position.clone(), q: rider.box.quaternion.clone() } : null };
      return true;
    },
    get falling() { return !!fall; },
    fallTick(dt) {
      if (!fall) return false; const f = fall, t = f.t += dt, s = f.side, down = clamp(t / .45, 0, 1), up = clamp((t - 1.5) / .45, 0, 1), k = down * (1 - up);
      body.rotation.z = -s * 1.28 * k; body.position.y = .16 * k; body.rotation.y = s * Math.PI * 2 * (1 - (1 - clamp(t / 1.1, 0, 1)) ** 2);
      if (rider && f.from) { const fly = clamp(t / .9, 0, 1), back = clamp((t - 1.35) / .6, 0, 1), m = 1 - back; rider.box.position.set(f.from.p.x - s * 1.15 * fly * m, f.from.p.y + (Math.sin(fly * Math.PI) * .8 - .45 * fly) * m, f.from.p.z + .35 * fly * m); rider.box.rotation.set(-6.283 * fly * m, 0, s * 1.2 * fly * m); }
      const roll = clamp(t / 1.5, 0, 1); f.lost.position.set(s * 1.7 * roll, Math.max(.16, 1.5 - 2.4 * t * t + (t > .75 ? Math.abs(Math.sin((t - .75) * 9)) * .22 * (1 - roll) : 0)), -1.1 * roll); f.lost.rotation.set(t * 11, 0, t * 7);
      // 阿迅的外送箱：蓋子彈開、便當飛出來繞一圈又飛回去
      if (bento && lid && owner) { const out = clamp((t - .15) / .65, 0, 1), back = clamp((t - 1.25) / .55, 0, 1), m = out * (1 - back); lid.rotation.x = 1.9 * clamp(t / .15, 0, 1) * (1 - clamp((t - 1.8) / .15, 0, 1)); bento.visible = t > .15 && t < 1.82; bento.position.set(-s * .75 * m, 1.18 + Math.sin(out * Math.PI) * .55 * (1 - back) - 1.08 * m, .9 + .5 * m); bento.rotation.set(m * 6.283, t * 3 * (m < 1 ? 1 : 0), 0); }
      if (t >= 2) { f.lost.removeFromParent(); if (f.hat) f.hat.visible = true; for (const m of f.caps) m.visible = true; if (lid) lid.rotation.x = 0; if (bento) bento.visible = false; if (rider) { model.attach(rider.box); rider.box.position.set(0, 0, 0); rider.box.quaternion.identity(); } body.rotation.set(0, 0, 0); body.position.y = 0; fall = null; car.pose(); return false; }
      return true;
    },
    // 每一格：看得到什麼、中柱、坐墊、龍頭、平台、遠近
    tick(dt, cam, focus) {
      if (!root.parent) return;
      const k = 1 - Math.exp(-dt * 9), d = root.getWorldPosition(V()).distanceTo(cam.position), f = !focus && !car.riding && !fall && d > (car.isFar ? 8 : 9);
      if (f !== car.isFar) { car.isFar = f; far.visible = f; for (const o of nearSet) o.visible = !f; }
      if (!focus) car.vz = null;
      car.seatA = lerp(car.seatA, car.seatOpen || focus && car.vz === 'batt' ? -1.15 : 0, k); if (Math.abs(car.seatA) < .002) car.seatA = 0; seat.rotation.x = car.seatA;
      const open = car.seatA < -.15; bucket.visible = open && !f; if (item) item.visible = open && (!ev || batt1.installed && batt2.installed);
      if (cover) {
        const shut = cover.installed; clutch.visible = !f && !shut; variator.visible = !f && !shut && belt.installed;
        belt.sub[0].parent.visible = belt.installed ? !shut : belt.group.visible; rollers.group.children.forEach((c, i) => { if (rollers.installed && (shut || belt.installed)) c.visible = false; else c.visible = rollers.bad === (i === 1); });
        plugcap.visible = !f && !sidecap.installed && plug.installed; if (plug.installed) plug.sub.forEach((c, i) => c.visible = !sidecap.installed && plug.bad === (i === 1)); else plug.sub.forEach((c, i) => c.visible = plug.bad === (i === 1));
        if (info.capOff) { const off = plug.installed && !sidecap.installed; plugcap.position.copy(units.plugcap.pos); if (off) plugcap.position.add(V(...info.capOff)); } /* 進站的塞帽要拔開才看得到火星塞 */
        chain.visible = owner && !f && cover.installed; /* 鏈條鎖掛在傳動蓋旁邊 */
      }
      if (ev) {
        for (const p of [batt1, batt2]) p.sub[0].visible = p.installed ? open : true; // 坐墊蓋著看不到，省畫
        contact.sub.forEach((c, i) => c.visible = contact.bad === (i === 1) && (!contact.installed || open && (!batt1.installed || !batt2.installed)));
        ctrl.sub.forEach((c, i) => c.visible = ctrl.bad === (i === 1) && (!ctrl.installed || !sidecap.installed));
        for (const b of contact.bolts) if (!b.fly && b.state === 'in') b.mesh.visible = open && (!batt1.installed || !batt2.installed);
        for (const b of ctrl.bolts) if (!b.fly && b.state === 'in') b.mesh.visible = !sidecap.installed && !f;
      }
      shoes.sub.forEach((c, i) => c.visible = (id !== 'scooter' || !frontwheel.installed || !shoes.installed) && shoes.bad === (i === 1));
      if (frontwheel.installed) frontwheel.sub[0].visible = true;
      // 爆胎：扁的那一頭往下掉、車身歪一點；停著的時候把輪子轉到釘子朝維修鏡頭的角度
      const sagF = frontwheel.installed && frontwheel.bad ? SAG : 0, sagR = rearwheel.installed && rearwheel.bad ? SAG : 0;
      if (car.parked && !car.riding) for (const w of [frontwheel, rearwheel]) if (w.installed && w.bad) w.group.rotation.x = 0;
      stand.rotation.x = lerp(stand.rotation.x, car.riding ? -1.3 : 0, k); pivot.rotation.x = lerp(pivot.rotation.x, (car.riding ? 0 : -.024) + (sagR - sagF) / (2 * WZ), k); car.drop = lerp(car.drop || 0, -sagF, k); const q = root.position; pivot.position.y = car.drop + (Math.abs(q.x) < 9 && q.z > -7 && q.z < 6 ? Math.max(0, .07 - q.y) : 0); /* 車廠地板比馬路高 7 公分，沒升起來時輪子不能陷進去 */ pivot.rotation.z = lerp(pivot.rotation.z, sagF || sagR ? (sagF ? -.09 : .09) : 0, k); sidestand.rotation.x = 0;
      helmet.visible = owner && (ev || !car.riding) && !f; /* 掛著的安全帽騎車時收起來；電動車那個是保溫杯 */
      basket.visible = scratch.visible = owner && !f; /* 車主的東西，別人的車不能有 */
      foodbox.visible = owner; if (rack) rack.visible = owner;
      if (cable && Math.abs(car.lift - car.cableAt) > .004) { car.cableAt = car.lift; drawCable(); }
      steer.quaternion.setFromAxisAngle(axis, car.steerA);
      deck.visible = car.parked && car.lift > .02; if (deck.visible) { const h = Math.max(.02, car.lift - .06); col.scale.y = h; col.position.y = -.05 - h / 2; rod.scale.y = rod2.scale.y = h; rod.position.y = rod2.position.y = col.position.y; foot.position.y = -car.lift + .02; }
      const drained = !!drain && (!drain.installed || drain.bolts.every(b => b.state === 'out')); car.oilT = drained ? (car.oilT || 0) + dt : 0; pan.visible = pool.visible = drained || !!drain && !!car.dry; drip.visible = drained && car.oilT < 5;
      if (car.riding && !fall && rider?.data && !f && Math.abs(car.steerA - (car.posed || 0)) > .02) car.pose();
      batch.update(!focus && !fall);
    },
    view(z) { car.vz = z; const v = info.views[z] || info.views.seat; return { p: V(...v.p), t: V(...v.t), fov: v.fov }; },
    dispose() { batch.dispose(); root.removeFromParent(); if (rider) rider.box.removeFromParent(); root.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); }); if (plate) { plate.map.dispose(); plate.dispose(); } if (dash) { dash.dispose(); dashMat.dispose(); } accent?.dispose(); paint.dispose(); brakeMat.dispose(); },
  };
  car.owner('');
  return car;
}
