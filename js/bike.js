// 機車（散羊 弟覺）。buildBike(spec) 回傳和 car.js 的 buildCar 同樣介面的物件，其他系統照舊使用。
// 模型在 cars/scooter.js（default 近景 glb、far 遠景 glb、info 螺絲位置），用 gt/model.sh 一行換新版；節點名稱見 bike/SPEC.md。
//
// ── 介面清單（誰在用）──
// spec root body        全部（body.rotation 是開車時的傾斜）
// parts bolts zones     game 修車／點選／存檔、crew 修車、pit（機車不會進賽車）
//   part：id kind name group parent ghost pick zone needs bolts bad installed seen isNew home setBad
//   bolt：mesh home axis part parent state tight
// hood                  game：enter／leaveFocus／crew／startDrive／draw 轉引擎蓋 → 給一個空物件
// front rear            game：hurt 轉 front、tow.js 雙黃燈（機車不拖吊）→ 空物件
// wheelSpin charm       game driveTick → 空物件、平安符
// wheels[steer spin side r z front]  game driveTick／driveIn
// wheelbase R L W zf zc eye cargo brakeMat lift paint rims
//                       game 碰撞／開車／貓、player.js 鏡頭、view.js、night.js 頭燈、mods.js（機車不改裝）
// view(zone) dispose()
// car.bike=true 另外多：tick／far／owner／rider／pose／fall／fallTick／seatOpen／item／leanTo／spin
// 不需要：mods、hands、skin、setFar（newcar.js 和比賽用；機車不進 newcar 的 live 清單）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { wear } from './people.js';
import { mesh, std, rbox, canvasTex, FONT, clamp, lerp } from './util.js';
import { stuffFor, plateOf, BIKE_OWNER, BIKE_COLORS } from './bikedata.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), UP = V(0, 1, 0);
export const LIFT = .45;
const WHEEL_Z = .625, R = .215;

// ===== 載入：把模型拆成「會動的單位」，每個單位的材質併成幾個，一台車的繪圖次數才不會太多 =====
export let bikeReady = false;
let loading = null, T = null;
const UNITS = ['body', 'sidestand', 'oilcap', 'clutch', 'variator', 'belt', 'belt_bad', 'rollers', 'rollers_bad', 'cover', 'seat', 'tape', 'sidecap', 'bucket', 'stand', 'drain', 'plug', 'plug_bad', 'plugcap', 'bars', 'amulet', 'fork', 'frontwheel', 'shoes', 'shoes_bad', 'rearwheel', 'reartire', 'tire_flat', 'nail', 'basket', 'helmet', 'scratch'];
const share = o => { o.dispose = () => {}; return o; }; // 很多台車共用，拆一台不能把大家的一起清掉

// 一般材質併成一個：顏色放頂點色，粗糙度和金屬感放另一個頂點屬性
function uber() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec2 rm;\nvarying vec2 vRm;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRm = rm;');
    s.fragmentShader = 'varying vec2 vRm;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRm.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
  };
  m.customProgramCacheKey = () => 'bike-uber';
  return share(m);
}
const own = m => /^(paint|red|lens|bag)$/.test(m.name) || /^tx_/.test(m.name) || m.map || m.transparent; // 這些要自己一個材質
function fuse(meshes, inv, mats) {
  const by = {};
  for (const o of meshes) { const k = own(o.material) ? o.material.name : 'uber'; (by[k] ??= []).push(o); if (k !== 'uber') mats[k] ??= o.material; }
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

export function loadBike() {
  return loading ??= import('../cars/scooter.js').then(async m => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-textures' }; });
    const read = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return loader.parseAsync(b.buffer, ''); };
    const [near, far] = [await read(m.default), await read(m.far)], N = {};
    near.scene.updateMatrixWorld(true); far.scene.updateMatrixWorld(true);
    near.scene.traverse(o => { if (o.name) N[o.name] ??= o; });
    for (const n of ['body', 'cover', 'belt', 'rollers', 'frontwheel', 'rearwheel', 'seat', 'plug', 'drain', 'shoes', 'sidecap', 'bars', 'stand']) if (!N[n]) throw new Error('機車模型少了 ' + n);
    const mats = {}, units = {};
    for (const name of UNITS) {
      const node = N[name]; if (!node) continue;
      const list = [], walk = o => { for (const c of o.children) { if (UNITS.includes(c.name) && c !== node) continue; if (c.isMesh) list.push(c); walk(c); } }; if (node.isMesh) list.push(node); walk(node);
      const pos = node.getWorldPosition(V()); units[name] = { pos, list: fuse(list, new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z), mats) };
    }
    const tyre = {}, flat = {};
    { const u = units.frontwheel.list.find(e => e.k === 'uber'); if (u) { const s = splitTyre(u.geo); tyre.front = s.tyre; tyre.rim = s.rim; flat.front = flatten(s.tyre); } const r = units.reartire?.list.find(e => e.k === 'uber'); if (r) flat.rear = flatten(r.geo); }
    const fl = []; far.scene.traverse(o => { if (o.isMesh) fl.push(o); }); const farList = fuse(fl, new THREE.Matrix4(), mats);
    for (const k in mats) { const t = mats[k]; share(t); t.side = THREE.DoubleSide; if (k === 'tx_wear') { t.transparent = true; t.alphaTest = .03; t.depthWrite = false; t.polygonOffset = true; t.polygonOffsetFactor = -1; t.polygonOffsetUnits = -2; t.side = THREE.FrontSide; if (t.map) t.map.anisotropy = 8; } else if (/^tx_/.test(k)) { t.transparent = false; t.alphaTest = .45; t.depthWrite = true; if (t.map) t.map.anisotropy = 8; } if (k === 'lens') { t.transparent = true; t.opacity = .2; t.depthWrite = false; } if (k === 'bag') t.depthWrite = false; if (k === 'red' || k === 'amber') { t.transparent = false; t.opacity = 1; t.depthWrite = true; } }
    const info = m.info, axis = V(...(info.steerAxis || [0, .9285, .3714])).normalize();
    T = { units, tyre, flat, farList, mats, UBER: uber(), info, axis, steer: V(...(info.steerPoint || [0, .62, -.463])), bolt: Object.fromEntries(info.bolts.map(b => [b.name, b])) };
    bikeReady = true; return true;
  }).catch(e => { console.warn('機車模型載不到，這次不出現機車', e); return false; });
}

// ===== 爆胎：輪胎往下塌、底部外擴（車軸降 SAG，貼地的地方壓平）=====
export const SAG = .045;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function flatten(geo) {
  const g = geo.clone(), P = g.attributes.position, ground = -(R - SAG);
  for (const i of new Set(g.index.array)) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const low = smooth((-y - .06) / .11), k = smooth((Math.hypot(y, z) - .14) / .045);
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
function makeNail(a, side) {
  glintTex ??= share(canvasTex(64, 64, g => {
    const q = g.createRadialGradient(32, 32, 0, 32, 32, 20); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,240,170,.8)'); q.addColorStop(1, 'rgba(255,220,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,.95)'; for (const [w, h] of [[60, 3], [3, 60]]) { g.beginPath(); g.ellipse(32, 32, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); }
  }));
  const tilt = side * .9, radial = V(0, Math.sin(a), Math.cos(a)), dir = radial.clone().multiplyScalar(Math.cos(tilt)).add(V(Math.sin(tilt), 0, 0)), base = radial.clone().multiplyScalar(.177 + .034 * Math.cos(tilt)).add(V(.044 * Math.sin(tilt), 0, 0));
  const n = new THREE.Group(); n.position.copy(base); n.quaternion.setFromUnitVectors(UP, dir);
  const steel = nailMat ??= share(new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: .22, metalness: .55, emissive: 0x6a7278 }));
  mesh(new THREE.CylinderGeometry(.0055, .0055, .036, 8), steel, 0, .012, 0, n).castShadow = false; mesh(new THREE.CylinderGeometry(.0175, .0175, .007, 16), steel, 0, .032, 0, n).castShadow = false;
  const glint = new THREE.Sprite(glintMat ??= share(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))); glint.raycast = () => {}; glint.position.set(.006, .041, 0); n.add(glint);
  glint.onBeforeRender = (r, sc, cam) => { glint.scale.setScalar(.05 + .045 * Math.max(0, Math.sin(performance.now() / 230)) ** 3); glint.updateMatrixWorld(); glint.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, glint.matrixWorld); };
  return n;
}

// ===== 車牌：照 spec.plate 畫（模型原本的貼圖固定是一組號碼）=====
function plateMat(text) {
  const map = canvasTex(440, 240, (g, w, h) => {
    g.fillStyle = '#eef0ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#17181a'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#17181a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `44px ${FONT}`; g.fillText('臺灣省', w / 2, 52);
    g.font = '700 112px "Arial Narrow",Arial,sans-serif'; g.fillText(text, w / 2, 160, w - 40);
  });
  map.flipY = false; map.anisotropy = 8; const m = T.mats.tx_plate.clone(); m.map = map; return m;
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

// ===== 騎乘姿勢（照 bike/page/app.js 的 pose()，多了依身高自動調整前傾）=====
const wp = o => o.getWorldPosition(V());
function turn(bone, q) { const p = bone.parent.getWorldQuaternion(new THREE.Quaternion()); bone.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); bone.updateMatrixWorld(true); }
function aim(bone, tip, dir) { if (!tip) return; const a = wp(tip).sub(wp(bone)).normalize(); turn(bone, new THREE.Quaternion().setFromUnitVectors(a, dir.clone().normalize())); }
function reach(a, b, c, target, pole) {
  const A = wp(a), la = A.distanceTo(wp(b)), lb = wp(b).distanceTo(wp(c)), d = target.clone().sub(A), L = Math.min(d.length(), (la + lb) * .999); d.normalize();
  const x = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - x * x)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = A.clone().addScaledVector(d, x).addScaledVector(side, h);
  aim(a, b, mid.sub(A)); aim(b, c, A.clone().addScaledVector(d, L).sub(wp(b)));
}
// model 是車身座標（車頭 -z）。hands：握把位置（跟著龍頭轉）
function ridePose(model, r, hands) {
  const { root, bones: b, rest } = r;
  for (const [bone, q, p] of rest) { bone.quaternion.copy(q); bone.position.copy(p); }
  const mq = model.getWorldQuaternion(new THREE.Quaternion()), D = (x, y, z) => V(x, y, z).applyQuaternion(mq), P = (x, y, z) => model.localToWorld(V(x, y, z)), ax = D(1, 0, 0);
  const about = (bone, a) => turn(bone, new THREE.Quaternion().setFromAxisAngle(ax, a));
  r.g.position.set(0, 0, 0); r.g.rotation.set(0, Math.PI, 0); r.g.updateMatrixWorld(true);
  const pel = model.worldToLocal(wp(b.pelvis)); r.g.position.set(-pel.x, .875 - pel.y, .27 - pel.z); r.g.updateMatrixWorld(true);
  for (const [n, a] of [['spine_01', -.17], ['spine_02', -.13], ['spine_03', -.06], ['neck_01', .12], ['head', .14]]) about(b[n], a);
  // 手短的人：再往前趴、屁股往前挪，直到搆得到握把
  const grip = model.worldToLocal(wp(hands[0]));
  for (let i = 0; i < 6; i++) {
    const s = wp(b.upperarm_r), len = s.distanceTo(wp(b.lowerarm_r)) + wp(b.lowerarm_r).distanceTo(wp(b.hand_r)), sl = model.worldToLocal(s);
    if (Math.hypot(Math.abs(sl.x) - Math.abs(grip.x), sl.y - grip.y, sl.z - grip.z) < len * .93) break;
    about(b.spine_01, -.08); about(b.head, .06); r.g.position.z -= .022; r.g.updateMatrixWorld(true);
  }
  for (const s of ['r', 'l']) {
    const k = model.worldToLocal(wp(b['thigh_' + s])).x > 0 ? 1 : -1;
    reach(b['thigh_' + s], b['calf_' + s], b['foot_' + s], P(k * .15, .375, -.185), D(k * .35, .8, -1));
    aim(b['foot_' + s], b['ball_' + s], D(k * .12, -.3, -1));
    const h = wp(hands[k > 0 ? 1 : 0]);
    reach(b['upperarm_' + s], b['lowerarm_' + s], b['hand_' + s], h, D(k, -.6, .5));
    aim(b['hand_' + s], b['middle_01_' + s], D(-k * .1, -.35, -1));
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const i of ['01', '02', '03']) { const f0 = b[`${f}_${i}_${s}`]; if (f0) about(f0, -.55); }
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
function addHelmet(M, color) {
  const hats = []; M.root.traverse(o => { if (o.isMesh && /^(cap|hair|perm)/.test(o.material.name) && o.visible) hats.push(o); });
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
const bikeGeo = color => cached['bike' + color] ??= weld(T.farList.map(({ k, geo }) => [noStand(geo), k === 'uber' ? null : k === 'paint' ? color : T.mats[k].color.getHex()]));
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
export function upgradeTraffic(list) {
  if (!T) return; flatMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  let n = 0;
  for (const t of list) {
    if (!t.sc || traffic.has(t.g)) continue; const look = n % LOOKS.length, color = BIKE_COLORS[(n + 2) % BIKE_COLORS.length]; n++;
    for (const m of [...t.g.children]) { m.geometry?.dispose(); m.removeFromParent(); }
    const model = new THREE.Group(); t.g.add(model);
    const body = new THREE.Mesh(bikeGeo(color), flatMat), doll = new THREE.Mesh(cached[`all${look}${color}`] ??= weld([[bikeGeo(color), null], [dollGeo(look), null]]), flatMat); body.castShadow = doll.castShadow = true; body.visible = false; model.add(body, doll); // doll：車加簡單版騎士併在一起；body：只有車
    const hands = [-1, 1].map(s => { const o = new THREE.Object3D(); o.position.set(s * .285, 1.015, -.235); model.add(o); return o; });
    traffic.set(t.g, { t, look, seed: 11 + n * 97, model, body, doll, hands, rider: null, ready: false, near: false });
  }
}
function makeRider(r) {
  const L = LOOKS[r.look], box = new THREE.Group(), g = new THREE.Group(); box.add(g);
  const man = wear({ g, tick() {} }, null, { look: L, seed: r.seed }); r.rider = box;
  man.ready?.then(M => {
    if (!M) return; addHelmet(M, L.helmet); M.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
    // 先掛到車上、矩陣更新好再擺姿勢
    r.model.add(box); r.t.g.updateMatrixWorld(true);
    ridePose(r.model, { g, root: M.root, bones: M.bones, rest: Object.values(M.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]) }, r.hands);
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

// ===== 造一台 =====
export function buildBike(spec) {
  const { units, info } = T, UBER = T.UBER, axis = T.axis;
  const root = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(), model = new THREE.Group(); root.add(body); body.add(pivot); pivot.add(model); pivot.position.z = -WHEEL_Z; model.position.z = WHEEL_Z;
  const paint = T.mats.paint.clone(); paint.color.set(spec.color); paint.roughness = .42;
  const brakeMat = T.mats.red.clone(); brakeMat.emissive.setHex(0xff2010); brakeMat.emissiveIntensity = .15;
  let plate = null, plateText = '';
  const matOf = k => k === 'tx_plate' ? (plate ??= plateMat(spec.plate)) : k === 'uber' ? UBER : k === 'paint' ? paint : k === 'red' ? brakeMat : T.mats[k];
  const plates = [], add = (list, parent, shadow = true) => list.map(({ k, geo }) => { const m = new THREE.Mesh(geo, matOf(k)); m.castShadow = shadow && k !== 'lens' && k !== 'bag' && k !== 'tx_wear'; m.receiveShadow = true; parent.add(m); if (k === 'tx_plate') plates.push(m); return m; });
  const steer = new THREE.Group(); steer.position.copy(T.steer); model.add(steer);
  const nearSet = [steer]; // 遠處整組換成遠景版
  // 單位：放在 parent 底下、原點照模型
  const unit = (name, parent, at = parent === steer ? T.steer : null, shadow = true) => {
    const g = new THREE.Group(), u = units[name]; parent.add(g); if (!u) return g; g.position.copy(u.pos); if (at) g.position.sub(at); add(u.list, g, shadow); return g;
  };
  const top = (name, parent = model, shadow = true) => { const g = unit(name, parent, parent === steer ? T.steer : null, shadow); if (parent === model) nearSet.push(g); return g; };
  top('body'); const sidestand = top('sidestand', model, false); top('oilcap', model, false);
  const clutch = top('clutch', model, false), variator = top('variator', model, false), bucket = top('bucket', model, false), plugcap = top('plugcap', model, false), stand = top('stand');
  top('bars', steer); top('fork', steer); const amulet = top('amulet', steer, false), basket = top('basket'), helmet = top('helmet'), scratch = top('scratch', model, false);

  // ===== 可拆零件（順序固定，存檔用螺絲順序）=====
  const parts = {}, bolts = [], boltM = std(0xd3d9dd, .3, .8), hex = new THREE.CylinderGeometry(1, 1, .02, 6), washer = new THREE.CylinderGeometry(1.35, 1.35, .006, 14);
  const bolt = (part, name, size, xo) => {
    const d = T.bolt[name]; if (!d) return;
    const parent = part.parent, p = V(...d.pos); if (xo) p.x += xo; /* 螺帽座標往外推一點才點得到（仍以 bolts.json 為準） */ if (parent === steer) p.sub(T.steer);
    const m = new THREE.Mesh(hex, boltM.clone()); m.scale.set(size, 1, size); mesh(washer, boltM, 0, -.009, 0, m).castShadow = false; m.castShadow = false;
    const ax = V(...d.dir).normalize(); m.quaternion.setFromUnitVectors(UP, ax); m.position.copy(p); parent.add(m); nearSet.push(m);
    const b = { mesh: m, home: p.clone(), axis: ax, part, parent, state: 'in', tight: 1 }; part.bolts.push(b); bolts.push(b);
  };
  const part = (id, kind, name, parent, zone, needs, nodes, setBad = () => {}, min = .09) => {
    const base = units[nodes[0]].pos, group = new THREE.Group(); group.position.copy(base); if (parent === steer) group.position.sub(T.steer); parent.add(group);
    const sub = nodes.map(n => { const g = new THREE.Group(), u = units[n]; if (u) { g.position.copy(u.pos).sub(base); add(u.list, g); } group.add(g); return g; });
    const box = new THREE.Box3(); root.updateMatrixWorld(true); box.setFromObject(sub[0]); const c = parent.worldToLocal(box.getCenter(V())), sz = box.getSize(V());
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x, sz.y, sz.z)), new THREE.LineBasicMaterial({ color: 0xffd400 })); ghost.position.copy(c); ghost.visible = false; parent.add(ghost);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(Math.max(sz.x, min), Math.max(sz.y, min), Math.max(sz.z, min))); pick.visible = false; pick.position.copy(c); parent.add(pick);
    const p = parts[id] = { id, kind, name, group, parent, ghost, pick, sub, zone, needs, bolts: [], bad: false, installed: true, seen: false, isNew: false, home: { p: group.position.clone(), q: group.quaternion.clone() }, setBad(b) { p.bad = b; setBad(b, sub); } };
    if (parent === model) nearSet.push(group); pick.userData.part = p; setBad(false, sub); return p;
  };
  const swapBad = (b, s) => { s[0].visible = !b; s[1].visible = b; };
  const cover = part('cover', null, '傳動蓋', model, 'cvt', [], ['cover']);
  const belt = part('belt', 'belt', '皮帶', model, 'cvt', ['cover'], ['belt', 'belt_bad'], swapBad);
  const rollers = part('rollers', 'roller', '普利珠', model, 'cvt', ['belt'], ['rollers', 'rollers_bad'], swapBad, .11);
  const sidecap = part('sidecap', null, '檢修蓋', model, 'plug', [], ['sidecap'], undefined, .11);
  const plug = part('plug', 'bikePlug', '火星塞', model, 'plug', ['sidecap'], ['plug', 'plug_bad'], swapBad, .11);
  // 爆胎：好胎藏起來、換成塌掉的胎。塌的那份不跟著輪子轉（貼地的地方永遠在下面），釘子跟著輪子轉
  const flatTyre = (tyre, geo, parent, wheel, a, side) => {
    const flat = new THREE.Mesh(T.flat[geo], tyre.material); flat.castShadow = flat.receiveShadow = true; parent.add(flat);
    const nail = makeNail(a, side); parent.add(nail);
    const f = { wheel: null, bad: false, set(b) { f.bad = b; tyre.visible = !b; flat.visible = nail.visible = b; } };
    flat.updateMatrixWorld = function (force) { const w = wheel(); this.rotation.x = w.installed ? -w.group.rotation.x : 0; THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
    f.set(false); return f;
  };
  let frontFlat = null, rearFlat = null;
  const frontwheel = part('frontwheel', 'bikeTire', '前輪', steer, 'front', [], ['frontwheel'], b => frontFlat?.set(b));
  { const g = frontwheel.sub[0], whole = g.children.find(m => m.material === UBER); if (whole) { const tyre = new THREE.Mesh(T.tyre.front, UBER); tyre.castShadow = tyre.receiveShadow = true; g.add(tyre); whole.geometry = T.tyre.rim; frontFlat = flatTyre(tyre, 'front', g, () => frontwheel, Math.PI + .22, .55); } }
  const shoes = part('shoes', 'shoe', '煞車皮', steer, 'front', ['frontwheel'], ['shoes', 'shoes_bad'], swapBad, .12);
  const rearwheel = part('rearwheel', 'bikeTire', '後輪', model, 'rear', [], ['rearwheel', 'reartire'], b => rearFlat?.set(b));
  { const g = rearwheel.sub[1], tyre = g.children.find(m => m.material === UBER); if (tyre) rearFlat = flatTyre(tyre, 'rear', g, () => rearwheel, -.12, -.75); }
  const drain = part('drain', 'oil', '卸油螺絲', model, 'oil', [], ['drain'], undefined, .09);
  frontwheel.big = rearwheel.big = true;
  for (const n of [1, 2, 6, 7]) bolt(cover, 'cvt_cover_' + n, .0115);
  for (const n of [3, 4, 5, 8]) { const d = T.bolt['cvt_cover_' + n]; if (!d) continue; const m = mesh(hex, std(0x767c80, .5, .7), 0, 0, 0, cover.group); m.scale.set(.007, .6, .007); m.position.fromArray(d.pos).sub(units.cover.pos); m.quaternion.setFromUnitVectors(UP, V(...d.dir)); m.castShadow = false; } // 只是裝飾，不用拆
  bolt(sidecap, 'sidecap_screw', .0115);
  bolt(plug, 'spark_plug', .014);
  bolt(frontwheel, 'front_axle_nut', .019, .023);
  bolt(shoes, 'brake_shoe_top', .01); bolt(shoes, 'brake_shoe_bottom', .01);
  bolt(rearwheel, 'rear_axle_nut', .019, .034);
  bolt(drain, 'oil_drain', .017);
  // 坐墊（不用拆螺絲，掀起來就好）
  const seat = top('seat'), tape = unit('tape', seat, units.seat.pos, false);
  // 置物箱裡的東西
  let item = null;
  // 平台：停在車位時托著車（升到 .45 公尺）
  const deck = new THREE.Group(); root.add(deck); deck.visible = false;
  const yellow = std(0xf2b01e, .5, .3), dark = std(0x33373c, .6, .5);
  mesh(rbox(.46, .045, 1.9, .012), dark, 0, -.027, 0, deck); for (const s of [-1, 1]) mesh(rbox(.035, .05, 1.9, .008), yellow, s * .23, -.025, 0, deck);
  const legs = new THREE.Group(); deck.add(legs); const col = mesh(new THREE.BoxGeometry(.16, 1, .34), dark, 0, 0, 0, legs), rod = mesh(new THREE.CylinderGeometry(.04, .04, 1, 12), std(0xc9d0d5, .25, .9), 0, 0, -.5, legs), rod2 = rod.clone(); rod2.position.z = .5; legs.add(rod2);
  const foot = mesh(rbox(.6, .04, 1.3, .01), yellow, 0, 0, 0, deck);
  // 接油盆和流下來的油
  const pan = mesh(new THREE.CylinderGeometry(.11, .09, .035, 20), std(0x22262a, .4, .4), 0, .012, .3, model), pool = mesh(new THREE.CylinderGeometry(.092, .092, .006, 20), std(0x17110a, .08, .3), 0, .028, .3, model), drip = mesh(new THREE.CylinderGeometry(.006, .009, .12, 8), pool.material, 0, .09, .3, model);
  pan.visible = pool.visible = drip.visible = false; drip.castShadow = false;
  // 遠景版
  const far = new THREE.Group(); model.add(far); add(T.farList, far, false); far.visible = false;

  // 瞄準用的隱形區塊；stand 是玩家走過去站的位置（車身座標）
  const zones = [];
  const zone = (name, w, h, d, x, y, z, stand) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.visible = false; m.position.set(x, y, z); m.userData.zone = name; m.userData.stand = stand; root.add(m); zones.push(m); };
  zone('seat', .4, .32, .55, -.3, .92, .15, [-.95, 0]);
  zone('cvt', .2, .35, .6, -.3, .28, .46, [-1.05, .58]);
  zone('plug', .2, .32, .36, .3, .38, -.03, [1.05, -.25]);
  zone('oil', .2, .2, .3, .3, .1, .46, [1.05, .68]);
  zone('front', .35, .55, .45, 0, .3, -.72, [-.8, -.95]);
  zone('rear', .35, .5, .4, 0, .3, .76, [.85, .95]);

  const dummy = () => { const o = new THREE.Object3D(); body.add(o); return o; };
  const wheels = [[frontwheel.group, -WHEEL_Z, true], [rearwheel.group, WHEEL_Z, false]].map(([g, z, front]) => ({ steer: new THREE.Object3D(), spin: g, side: 1, r: R, z, front }));
  const hands = [-1, 1].map(s => { const o = new THREE.Object3D(); o.position.set(s * .285, 1.015, -.235).sub(T.steer); steer.add(o); return o; });

  let rider = null, owner = false, fall = null, blocks = null;
  const car = {
    bike: true, spec, root, body, model, parts, bolts, zones, wheels, brakeMat, paint: [paint], rims: [], cargo: [], bits: {},
    hood: dummy(), front: dummy(), rear: dummy(), wheelSpin: dummy(), charm: amulet,
    L: spec.L, W: spec.W, R, wheelbase: 2 * WHEEL_Z, zf: -.86, zc: 0, eye: V(0, 1.42, .1), lift: 0, camH: 1.25,
    seatOpen: false, seatA: 0, riding: false, steerA: 0, parked: false, isFar: false, stuff: null,
    // 誰的車：里長嬸的車有菜籃、安全帽、刮傷、平安符、坐墊膠帶
    owner(who) {
      const text = plateOf(who); if (text !== plateText) { plateText = text; car.spec = { ...spec, plate: text }; const old = plate; plate = plateMat(text); for (const m of plates) m.material = plate; if (old) { old.map.dispose(); old.dispose(); } }
      owner = who === BIKE_OWNER; for (const g of [amulet, basket, helmet, scratch, tape]) g.visible = owner; car.stuff = stuffFor(who); if (item) item.removeFromParent(); item = makeStuff(car.stuff.id); item.position.set(0, .625, .33).sub(units.bucket.pos); item.visible = false; bucket.add(item); },
    get item() { return item; },
    // 騎士。who 是客人名字（或 '老闆'）；null 加 look 是小弟；who、look 都沒給就是下車
    rider(who, look, seed) {
      const key = who || look ? `${who}/${seed || 0}` : '';
      if (rider && rider.key === key) { rider.box.visible = true; return rider.ready; }
      if (rider) { rider.box.removeFromParent(); rider = null; }
      if (!key) return Promise.resolve();
      const box = new THREE.Group(), g = new THREE.Group(); model.add(box); box.add(g); g.rotation.y = Math.PI;
      const r = rider = { key, box, g, data: null, first: false }, man = wear({ g, tick() {} }, who, { look: look || undefined, seed: seed || 0 });
      const blocky = () => { const b = blockRider(); box.add(b); g.visible = false; };
      if (!man.ready) { blocky(); return r.ready = Promise.resolve(); }
      return r.ready = man.ready.then(M => {
        if (rider !== r) return; if (!M) return blocky();
        const bones = M.bones, { h, hats } = addHelmet(M, owner && who === BIKE_OWNER ? 0xf0a6b8 : who === '老闆' ? 0xffd83a : 0xe9e4da);
        if (who === '退休船長') { h.scale.setScalar(1.16); h.position.z = .018; } /* 帽子跟人連在一起，安全帽大一號才蓋得住 */
        r.data = { g, root: M.root, bones, helmet: h, rest: Object.values(bones).map(b => [b, b.quaternion.clone(), b.position.clone()]) };
        car.pose();
      });
    },
    off() { if (rider) rider.box.visible = false; car.riding = false; },
    pose() { if (!rider?.data || !rider.box.visible || fall) return; root.updateMatrixWorld(true); ridePose(model, rider.data, hands); if (rider.first) rider.data.bones.neck_01.scale.setScalar(.001); },
    firstPerson(on) { if (!rider?.data || rider.first === on) return; rider.first = on; rider.data.bones.neck_01.scale.setScalar(on ? .001 : 1); car.pose(); }, /* 連脖子一起縮掉，鏡頭才不會卡在裡面 */
    get riderInfo() { return rider; },
    // 摔車：車子打轉躺下、人翻出去、安全帽滾走，2 秒後回到車上
    fall(side) {
      if (fall) return false; root.updateMatrixWorld(true);
      const hat = rider?.data?.helmet, lost = hat ? hat.clone() : new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), std(0xe9e4da, .3)); lost.scale.setScalar(1); root.add(lost); lost.position.set(0, 1.5, 0); if (hat) hat.visible = false;
      if (rider) root.attach(rider.box);
      fall = { t: 0, side: side || 1, lost, hat, from: rider ? { p: rider.box.position.clone(), q: rider.box.quaternion.clone() } : null };
      return true;
    },
    get falling() { return !!fall; },
    fallTick(dt) {
      if (!fall) return false; const f = fall, t = f.t += dt, s = f.side, down = clamp(t / .45, 0, 1), up = clamp((t - 1.5) / .45, 0, 1), k = down * (1 - up);
      body.rotation.z = -s * 1.28 * k; body.position.y = .16 * k; body.rotation.y = s * Math.PI * 2 * (1 - (1 - clamp(t / 1.1, 0, 1)) ** 2);
      if (rider && f.from) { const fly = clamp(t / .9, 0, 1), back = clamp((t - 1.35) / .6, 0, 1), m = 1 - back; rider.box.position.set(f.from.p.x - s * 1.15 * fly * m, f.from.p.y + (Math.sin(fly * Math.PI) * .8 - .45 * fly) * m, f.from.p.z + .35 * fly * m); rider.box.rotation.set(-6.283 * fly * m, 0, s * 1.2 * fly * m); }
      const roll = clamp(t / 1.5, 0, 1); f.lost.position.set(s * 1.7 * roll, Math.max(.16, 1.5 - 2.4 * t * t + (t > .75 ? Math.abs(Math.sin((t - .75) * 9)) * .22 * (1 - roll) : 0)), -1.1 * roll); f.lost.rotation.set(t * 11, 0, t * 7);
      if (t >= 2) { f.lost.removeFromParent(); if (f.hat) f.hat.visible = true; if (rider) { model.attach(rider.box); rider.box.position.set(0, 0, 0); rider.box.quaternion.identity(); } body.rotation.set(0, 0, 0); body.position.y = 0; fall = null; car.pose(); return false; }
      return true;
    },
    // 每一格：看得到什麼、中柱、坐墊、龍頭、平台、遠近
    tick(dt, cam, focus) {
      if (!root.parent) return;
      const k = 1 - Math.exp(-dt * 9), d = root.getWorldPosition(V()).distanceTo(cam.position), f = !focus && !car.riding && !fall && d > (car.isFar ? 8 : 9);
      if (f !== car.isFar) { car.isFar = f; far.visible = f; for (const o of nearSet) o.visible = !f; }
      car.seatA = lerp(car.seatA, car.seatOpen ? -1.15 : 0, k); if (Math.abs(car.seatA) < .002) car.seatA = 0; seat.rotation.x = car.seatA;
      const open = car.seatA < -.15; bucket.visible = open && !f; if (item) item.visible = open;
      const shut = cover.installed; clutch.visible = !f && !shut; variator.visible = !f && !shut && belt.installed;
      belt.sub[0].parent.visible = belt.installed ? !shut : belt.group.visible; rollers.group.children.forEach((c, i) => { if (rollers.installed && (shut || belt.installed)) c.visible = false; else c.visible = rollers.bad === (i === 1); });
      plugcap.visible = !f && !sidecap.installed && plug.installed; if (plug.installed) plug.sub.forEach((c, i) => c.visible = !sidecap.installed && plug.bad === (i === 1)); else plug.sub.forEach((c, i) => c.visible = plug.bad === (i === 1));
      shoes.sub.forEach((c, i) => c.visible = (!frontwheel.installed || !shoes.installed) && shoes.bad === (i === 1));
      if (frontwheel.installed) frontwheel.sub[0].visible = true;
      // 爆胎：扁的那一頭往下掉、車身歪一點；停著的時候把輪子轉到釘子朝維修鏡頭的角度
      const sagF = frontwheel.installed && frontwheel.bad ? SAG : 0, sagR = rearwheel.installed && rearwheel.bad ? SAG : 0;
      if (car.parked && !car.riding) for (const w of [frontwheel, rearwheel]) if (w.installed && w.bad) w.group.rotation.x = 0;
      stand.rotation.x = lerp(stand.rotation.x, car.riding ? -1.3 : 0, k); pivot.rotation.x = lerp(pivot.rotation.x, (car.riding ? 0 : -.024) + (sagR - sagF) / (2 * WHEEL_Z), k); car.drop = lerp(car.drop || 0, -sagF, k); const q = root.position; pivot.position.y = car.drop + (Math.abs(q.x) < 9 && q.z > -7 && q.z < 6 ? Math.max(0, .07 - q.y) : 0); /* 車廠地板比馬路高 7 公分，沒升起來時輪子不能陷進去 */ pivot.rotation.z = lerp(pivot.rotation.z, sagF || sagR ? (sagF ? -.09 : .09) : 0, k); sidestand.rotation.x = 0;
      helmet.visible = owner && !car.riding && !f;
      basket.visible = scratch.visible = owner && !f; /* 里長嬸的東西，別人的車不能有 */
      steer.quaternion.setFromAxisAngle(axis, car.steerA);
      deck.visible = car.parked && car.lift > .02; if (deck.visible) { const h = Math.max(.02, car.lift - .06); col.scale.y = h; col.position.y = -.05 - h / 2; rod.scale.y = rod2.scale.y = h; rod.position.y = rod2.position.y = col.position.y; foot.position.y = -car.lift + .02; }
      const drained = !drain.installed || drain.bolts.every(b => b.state === 'out'); car.oilT = drained ? (car.oilT || 0) + dt : 0; pan.visible = pool.visible = drained || !!car.dry; drip.visible = drained && car.oilT < 5;
      if (car.riding && !fall && rider?.data && !f && Math.abs(car.steerA - (car.posed || 0)) > .03) { car.posed = car.steerA; car.pose(); }
    },
    view(z) {
      if (z === 'cvt') return { p: V(-1.2, .78, .12), t: V(-.08, .24, .36), fov: 46 };
      if (z === 'plug') return { p: V(1.05, .6, .35), t: V(.09, .26, .1), fov: 42 };
      if (z === 'oil') return { p: V(.45, 0, .75), t: V(0, .15, .3), fov: 44 };
      if (z === 'front') return { p: V(1.08, .62, -.98), t: V(0, .25, -.62), fov: 44 };
      if (z === 'rear') return { p: V(.5, .25, 1.55), t: V(0, .22, .62), fov: 40 };
      return { p: V(-.62, 1.52, .82), t: V(0, .66, .3), fov: 44 };
    },
    dispose() { root.removeFromParent(); if (rider) rider.box.removeFromParent(); root.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); }); if (plate) { plate.map.dispose(); plate.dispose(); } paint.dispose(); brakeMat.dispose(); },
  };
  car.owner('');
  return car;
}
