// 廠房三級與大型機械：小車行 → 連鎖店（4 車位）→ 大型維修廠（6 車位）
// 等級 1 的外殼在 world.js；這裡負責擴建部分、買來的機械、碰撞箱、室內走路
import * as THREE from 'three';
import { Batch, canvasTex, fitText, FONT, TAU } from './util.js';
import { BAYS } from './world.js';

const HW = [9.2, 13.9, 18.5];               // 各級的半寬（等級 1 即原本的室內判定）
const NBAY = [2, 4, 6];
const TILE = 0xeef1ee, BLUE = 0x1d5fa8, RED = 0xd6382c, ROOF = 0x6f98b5, RAFT = 0xc6533f, DARK = 0x2d3035, STEEL = 0xc8d0d5, BLACK = 0x1c1d20, YEL = 0xf2b01e;
// 小弟待命點：每一級都走得到
const IDLE = [[-5.9, 4.9], [-1.7, 5.3], [1.8, 5.3], [5.9, 4.9], [6.2, .3], [-6.2, .3]];

export function makeShop({ scene, W, touch }) {
  let level = 1, up = {}, lcol = [], mcol = [];
  const room = new THREE.Group(), gear = new THREE.Group(); room.name = 'shop-room'; gear.name = 'shop-gear'; scene.add(room, gear);

  // ===== 自己的招牌小圖集（第一次用到才畫） =====
  let atlas = null;
  const cells = {
    big: ['什麼都修車行', '#1556a6', '#ffffff'], chain: ['二號店也是這間', '#f6c927', '#b51c17'], wheels: ['有輪子都來', '#f6c927', '#b51c17'], four: ['連鎖店　四個車位', '#f6c927', '#b51c17'],
    mega: ['什麼都大型維修廠', '#b51c17', '#ffe14a'], mega2: ['什麼車都修　飛機再議', '#1556a6', '#ffffff'], six: ['六個車位　不用排隊', '#ffffff', '#c8251f'],
    changer: ['輪胎拆裝機', '#ffd83a', '#1556a6'], comp: ['空壓機', '#ffd83a', '#1556a6'], gun: ['電動扳手', '#ffffff', '#1556a6'], torque: ['扭力扳手', '#ffffff', '#1556a6'], tea: ['高山茶', '#0f6b45', '#ffef9a'],
    align: ['四輪定位機', '#1556a6', '#ffffff'], booth: ['烤漆房　閒人勿進', '#d2281f', '#ffffff'], crane: ['引擎吊架', '#ffd83a', '#1556a6'], scan: ['電腦診斷機', '#1556a6', '#ffffff'],
  };
  const keys = Object.keys(cells);
  function makeAtlas() {
    const t = canvasTex(1024, 1024, g => keys.forEach((k, i) => {
      const [text, bg, fg] = cells[k], x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
      g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 9, y + 9, 494, 110);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, x + 256, y + 68, 460, 92);
    }));
    return new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .18 });
  }

  // ===== 材質：室內自體微光（不加光源），夜裡跟著窗戶亮度調整 =====
  const night = () => (W.windowMat ? W.windowMat.emissiveIntensity / .95 : 0);
  const tint = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;'); }; return m; };
  const inMat = tint(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xfff2dc, emissiveIntensity: .05 }));
  const glowMat = tint(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: .9 }));
  const vm = new THREE.MeshLambertMaterial({ vertexColors: true });
  const follow = (m, mat, a, b) => { m.onBeforeRender = () => { mat.emissiveIntensity = a + night() * b; }; return m; };

  // 一批方塊＋招牌，最後各合成一個網格
  function kit() {
    const B = new Batch(), O = new Batch(), L = new Batch(), sp = [], uv = [], sn = [];
    const sign = (k, w, h, x, y, z, ry = 0) => {
      const i = keys.indexOf(k), u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / 8, u1 = u0 + .5, v0 = v1 - 1 / 8;
      const c = Math.cos(ry), s = Math.sin(ry);
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const q = (a - .5) * w; sp.push(x + q * c, y + (b - .5) * h, z - q * s); uv.push(a ? u1 : u0, b ? v1 : v0); sn.push(s, 0, c); }
    };
    const build = (group, mat) => {
      if (B.p.length) group.add(follow(B.build(mat), inMat, .05, .3));
      if (O.p.length) group.add(O.build(vm));
      if (L.p.length) { const m = L.build(glowMat); m.castShadow = false; group.add(m); }
      if (sp.length) {
        atlas ||= makeAtlas(); const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        group.add(follow(new THREE.Mesh(g, atlas), atlas, .18, .5));
      }
    };
    return { B, O, L, sign, build };
  }
  const clear = g => { for (const m of [...g.children]) { g.remove(m); m.geometry.dispose(); if (m.userData.floor) { m.material.map.dispose(); m.material.emissiveMap.dispose(); m.material.dispose(); } } };
  const addCol = (list, x0, x1, z0, z1, tag) => { const c = { x0, x1, z0, z1, tag }; list.push(c); W.col.push(c); };
  const dropCol = list => { for (const c of list) { const i = W.col.indexOf(c); if (i >= 0) W.col.splice(i, 1); } list.length = 0; };

  // ===== 收起／放回 world.js 合併網格裡的某一段 =====
  const saved = new Map();
  function cut(mesh, range, hide) {
    const [s, e] = range; if (e <= s) return;
    const a = mesh.geometry.attributes.position; let o = saved.get(a); if (!o) saved.set(a, o = a.array.slice());
    if (hide) a.array.fill(0, s, e); else a.array.set(o.subarray(s, e), s);
    a.needsUpdate = true;
  }
  function setCol(c, on) { const i = W.col.indexOf(c); if (on && i < 0) W.col.push(c); else if (!on && i >= 0) W.col.splice(i, 1); }
  function clearSite() {
    const big = level > 1, edge = HW[level - 1] + .7, M = W.meshes;
    for (const k of ['G', 'S']) for (const r of W.shell[k]) cut(M[k], r, big);
    for (const c of W.shell.cols) setCol(c, !big);
    for (const h of W.hideables) { const hide = big && h.x0 < edge && h.x1 > -edge; for (const k of ['B', 'NB', 'S']) cut(M[k], h[k], hide); setCol(h.col, !hide); }
    // 原本的兩盞廠內燈往兩邊挪、照遠一點（數量與亮度不變）；電扇跟著牆走
    for (const l of scene.children) if (l.isPointLight && Math.abs(l.position.y - 3.9) < .01) {
      const side = l.userData.side ||= Math.sign(l.position.x);
      l.position.x = level === 1 ? (side > 0 ? 3.5 : -3.3) : side * [0, 7, 9.5][level - 1]; l.distance = [14, 20, 26][level - 1];
    }
    if (W.blades) W.blades.parent.position.x = big ? -(HW[level - 1] - .45) : -8.6;
    W.arms.forEach((g, i) => g.visible = i < NBAY[level - 1]);
  }

  // ===== 擴建的房子 =====
  function floor() {
    const hw = HW[level - 1], W0 = hw * 2, D = 13.4, z0 = -7, px = 1024 / W0, pz = 512 / D;
    const X = x => (x + hw) * px, Z = z => (z - z0) * pz;
    const map = canvasTex(1024, 512, g => {
      g.fillStyle = '#a3a6a5'; g.fillRect(0, 0, 1024, 512);
      g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 2; for (let x = -hw; x < hw; x += 2.3) g.strokeRect(X(x), 0, 0, 512); for (let z = z0; z < 6.4; z += 2.6) g.strokeRect(0, Z(z), 1024, 0);
      for (let i = 0; i < NBAY[level - 1]; i++) {
        const b = BAYS[i]; g.fillStyle = 'rgba(21,86,166,.16)'; g.fillRect(X(b.x - 1.9), Z(b.z - 2.7), 3.8 * px, 5.4 * pz);
        g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.strokeRect(X(b.x - 1.9), Z(b.z - 2.7), 3.8 * px, 5.4 * pz);
        g.fillStyle = '#f7f7f2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(X(b.x), Z(b.z + 3.5)); g.scale(px / pz, 1); g.font = `24px ${FONT}`; g.fillText(`${i + 1} 號`, 0, 0); g.restore();
      }
      g.fillStyle = '#f2c230'; g.fillRect(0, Z(5.6), 1024, 5);
      for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(40,40,40,.14)'; g.beginPath(); g.ellipse((i * 397 % 101) / 101 * 1024, (i * 211 % 89) / 89 * 512, 8 + i % 5 * 5, 5 + i % 3 * 4, i, 0, TAU); g.fill(); }
    });
    // 燈管下方的光斑（自體發光貼圖，代替真的燈）
    const lm = canvasTex(256, 128, g => {
      g.fillStyle = '#555'; g.fillRect(0, 0, 256, 128);
      for (const x of lampXs()) for (const z of [-3.4, 1.6]) { const cx = (x + hw) / W0 * 256, cz = (z - z0) / D * 128, r = 4.5 / W0 * 256, q = g.createRadialGradient(cx, cz, 0, cx, cz, r); q.addColorStop(0, 'rgba(255,244,215,.8)'); q.addColorStop(1, 'rgba(255,244,215,0)'); g.fillStyle = q; g.fillRect(cx - r, cz - r, r * 2, r * 2); }
    });
    const mat = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: lm, emissiveIntensity: .02 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W0, D), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, .088, z0 + D / 2); m.receiveShadow = true; m.userData.floor = true;
    room.add(follow(m, mat, .02, .24));
  }
  const lampXs = () => level === 3 ? [-16.4, -11.4, -3.4, 3.4, 11.4, 16.4] : [-11.4, -3.4, 3.4, 11.4];

  function buildRoom() {
    clear(room); dropCol(lcol);
    if (level === 1) return;
    const hw = HW[level - 1], { B, O, L, sign, build } = kit();
    floor();
    for (const s of [-1, 1]) {
      // 側牆、踢腳、紅柱、後牆延伸
      B.box(.25, 5, 13.2, s * hw, 2.5, -.5, TILE); B.box(.04, 1.3, 13, s * (hw - .15), .65, -.5, BLUE); O.box(.5, 5, .5, s * (hw - .2), 2.5, 5.9, RED);
      addCol(lcol, s > 0 ? hw - .2 : -hw - .3, s > 0 ? hw + .3 : -hw + .2, -7.4, 6.2);
      const len = hw - 9.1, mid = s * (9.1 + len / 2);
      B.box(len, 5, .25, mid, 2.5, -7.1, TILE); B.box(len, 1.3, .04, mid, .65, -6.95, BLUE);
      addCol(lcol, s > 0 ? 9.4 : -hw - .3, s > 0 ? hw + .3 : -9.4, -7.6, -6.95);
      // 屋頂延伸
      const rl = hw + .5 - 9.5, rm = s * (9.5 + rl / 2);
      O.box(rl, .16, 13.4, rm, 5.05, -.55, ROOF); for (const z of [-5, -1, 3]) B.box(hw - 9, .24, .14, s * (9 + (hw - 9) / 2), 4.75, z, RAFT);
      for (let x = 10; x < hw; x += 2) B.box(.12, .22, 13, s * x, 4.9, -.5, RAFT);
    }
    for (const x of lampXs()) if (Math.abs(x) > 9) for (const z of [-3.4, 1.6]) L.box(1.7, .08, .2, x, 4.6, z, 0xfff6e0);
    // 新車位的升降柱
    for (let i = 2; i < NBAY[level - 1]; i++) {
      const b = BAYS[i];
      for (const s of [-1, 1]) { B.box(.28, 3.2, .34, b.x + s * 1.55, 1.6, b.z + .1, YEL); B.box(.12, 3, .1, b.x + s * 1.44, 1.6, b.z + .1, DARK); B.box(.6, .06, .7, b.x + s * 1.55, .11, b.z + .1, DARK); addCol(lcol, b.x + s * 1.55 - .16, b.x + s * 1.55 + .16, b.z - .08, b.z + .28); }
      B.box(3.38, .14, .24, b.x, 3.25, b.z + .1, YEL);
    }
    // 門楣
    O.box(hw * 2 + .4, 1.7, .3, 0, 5.35, 6.35, 0x174f92); O.box(hw * 2 + .4, .12, .36, 0, 4.48, 6.35, 0xffd83a);
    for (let x = -hw + .5; x < hw; x += 1) L.box(.14, .14, .14, x, 4.4, 6.45, 0xfff1c0);
    if (level === 2) {
      sign('big', 9.6, 1.45, -3.8, 5.35, 6.52); sign('four', 7.2, 1.3, 5.3, 5.35, 6.52);
      sign('wheels', 3.8, 1, -11.3, 5.35, 6.52); sign('wheels', 3.8, 1, 11.3, 5.35, 6.52);
      // 屋頂小燈箱
      for (const x of [-3, 3]) O.box(.16, 1.2, .16, x, 6.6, 6, DARK);
      O.box(7.4, 1.5, .3, 0, 7.6, 6, 0xffd83a); sign('chain', 7, 1.25, 0, 7.6, 6.17); sign('chain', 7, 1.25, 0, 7.6, 5.83, Math.PI);
    } else {
      sign('mega2', 11, 1.4, -10.6, 5.35, 6.52); sign('six', 11, 1.4, 10.6, 5.35, 6.52); sign('wheels', 6, 1.4, 0, 5.35, 6.52);
      // 前排中柱（不擋車道）
      for (const s of [-1, 1]) { O.box(.36, 4.5, .36, s * 13.1, 2.25, 6, RED); addCol(lcol, s * 13.1 - .18, s * 13.1 + .18, 5.82, 6.18); }
      // 屋頂大燈箱＋天窗
      for (const x of [-7.5, -2.5, 2.5, 7.5]) { O.box(.2, 1.4, .2, x, 6.8, 5.6, DARK); O.box(.1, .1, 2, x, 6.4, 4.7, DARK, -.7); }
      O.box(19.4, 3.2, .4, 0, 8.9, 5.6, 0x174f92); O.box(19.8, .2, .5, 0, 10.55, 5.6, 0xffd83a); O.box(19.8, .2, .5, 0, 7.25, 5.6, 0xffd83a);
      sign('mega', 18, 2.8, 0, 8.9, 5.82); sign('mega', 18, 2.8, 0, 8.9, 5.38, Math.PI);
      for (let x = -9.6; x <= 9.7; x += 1.2) for (const y of [7.25, 10.55]) L.box(.18, .18, .12, x, y, 5.9, 0xfff1c0);
      for (const s of [-1, 1]) { // 兩側燈塔
        O.box(1.1, 3.4, 1.1, s * (hw - .6), 6.8, 5.6, RED); L.box(.8, .8, .8, s * (hw - .6), 8.9, 5.6, 0xffd83a); O.box(1.2, .14, 1.2, s * (hw - .6), 9.4, 5.6, DARK);
        O.box(5, .5, 3.4, s * 11, 5.35, -2, ROOF); L.box(4.4, .12, 2.6, s * 11, 5.66, -2, 0xcfeaff);
      }
      // 大廠氣派：後牆料架、側牆輪胎架
      for (const s of [-1, 1]) {
        const x = s * 15.9;
        for (const q of [-2.1, 0, 2.1]) B.box(.08, 3, .7, x + q, 1.5, -6.6, BLUE);
        for (const y of [.5, 1.4, 2.3]) { B.box(4.3, .08, .72, x, y, -6.6, 0xf28c1e); for (let i = 0; i < 6; i++) B.box(.5, .34 + (i * 3 % 4) * .08, .5, x - 1.75 + i * .7, y + .22 + (i * 3 % 4) * .04, -6.6, [0xc9a06a, 0xb98d55, 0xd8392c, 0x3a9a78][(i + Math.round(y)) % 4]); }
        addCol(lcol, x - 2.2, x + 2.2, -7, -6.2);
        const wx = s * (hw - .5);
        for (const z of [-4, -2, 0]) { B.box(.1, 2.3, .1, wx, 1.15, z, DARK); }
        for (const y of [.55, 1.35, 2.15]) { B.box(.6, .06, 4.2, wx, y - .38, -2, DARK); for (let i = 0; i < 9; i++) { B.cyl(.34, .2, wx, y, -3.75 + i * .44, BLACK, 12, Math.PI / 2); B.cyl(.18, .22, wx, y, -3.75 + i * .44, STEEL, 10, Math.PI / 2); } }
        addCol(lcol, wx - .35, wx + .35, -4.2, .2);
      }
    }
    build(room, inMat);
  }

  // ===== 大型機械與工具 =====
  // 每台機械自己畫、自己放碰撞箱；lv 2 的要廠房到第二級才擺得下
  const MACH = {
    changer(B, sign, col) {
      const x = -8, z = -3.6;
      B.box(.9, .7, .8, x, .43, z, 0xd8392c); B.box(.96, .08, .86, x, .1, z, DARK); B.cyl(.46, .08, x, .83, z, STEEL, 16);
      B.cyl(.42, .24, x, 1, z, BLACK, 18); B.cyl(.22, .26, x, 1, z, STEEL, 12);
      B.box(.14, 1.5, .14, x - .36, 1.45, z - .34, DARK); B.box(.56, .12, .12, x - .14, 2.15, z - .34, 0xd8392c); B.box(.1, .12, .42, x + .08, 2.15, z - .16, 0xd8392c); B.box(.07, .8, .07, x + .08, 1.72, z, STEEL); B.box(.16, .1, .1, x + .08, 1.3, z, YEL);
      for (const q of [-.2, .2]) B.box(.14, .05, .3, x + q, .08, z + .52, DARK);
      sign('changer', .86, .22, x, .5, z + .41);
      col(x - .5, x + .5, z - .5, z + .65);
    },
    comp(B, sign, col) {
      const x = 8.15, z = -3.6;
      B.cyl(.36, 1.3, x, .55, z, 0xd8392c, 16, Math.PI / 2); for (const q of [-.65, .65]) B.ball(.35, x, .55, z + q, 0xc4261d, 1);
      for (const q of [-.45, .45]) for (const p of [-.22, .22]) B.box(.07, .3, .07, x + p, .2, z + q, DARK);
      B.box(.42, .36, .44, x, 1.08, z - .25, DARK); for (let i = 0; i < 5; i++) B.box(.5, .03, .5, x, .96 + i * .08, z - .25, 0x565b61);
      B.cyl(.19, .3, x, 1.08, z + .3, 0x2c67b8, 12, Math.PI / 2); B.cyl(.24, .05, x - .28, 1.1, z + .05, BLACK, 14, 0, 0, Math.PI / 2);
      B.cyl(.11, .06, x - .34, .8, z + .45, 0xf7f7f2, 14, 0, 0, Math.PI / 2); B.box(.02, .1, .02, x - .38, .82, z + .45, 0xd8392c);
      B.box(.04, .8, .04, x, 1.6, z - .7, DARK); B.box(.66, .22, .04, x - .1, 2.05, z - .7, DARK); sign('comp', .62, .18, x - .1, 2.05, z - .675);
      col(x - .45, x + .45, z - .95, z + .95);
    },
    gun(B, sign) {
      const x = 3.45, z = -6.28;
      B.box(.42, .18, .16, x, 1.2, z, 0xffd83a); B.cyl(.09, .08, x + .25, 1.2, z, BLACK, 10, 0, 0, Math.PI / 2); B.cyl(.035, .12, x + .34, 1.2, z, STEEL, 6, 0, 0, Math.PI / 2);
      B.box(.11, .24, .13, x - .1, 1.04, z, BLACK, 0, 0, -.25); B.box(.2, .09, .18, x - .14, .96 + .08, z, DARK);
      sign('gun', .5, .13, x, .9, -5.985);
    },
    torque(B, sign) {
      const x = 4.2, z = -6.12;
      B.cyl(.028, .66, x, 1.05, z, STEEL, 8, 0, 0, Math.PI / 2); B.cyl(.045, .24, x - .42, 1.05, z, BLACK, 10, 0, 0, Math.PI / 2); B.cyl(.085, .06, x + .38, 1.05, z, STEEL, 12); B.box(.06, .08, .06, x + .38, 1.11, z, DARK); B.cyl(.048, .06, x - .27, 1.05, z, 0xd2281f, 10, 0, 0, Math.PI / 2);
      sign('torque', .5, .13, x, .9, -5.985);
    },
    tea(B, sign) {
      const x = -7.4, z = 3.6;
      B.box(.66, .035, .44, x + .24, .715, z - .06, 0xb0773f); B.box(.62, .015, .4, x + .24, .735, z - .06, 0x5b3520);
      B.ball(.13, x + .12, .84, z - .1, 0x8a3a22, .8); B.cyl(.025, .16, x + .26, .87, z - .1, 0x8a3a22, 6, 0, 0, -.9); B.ball(.03, x + .12, .96, z - .1, 0x5b2416);
      for (let i = 0; i < 4; i++) B.cyl(.038, .06, x + .1 + i * .12, .775, z + .08, 0xf7f7f2, 8);
      B.cyl(.1, .26, x - .42, .8, z - .2, 0x0f6b45, 10); B.cyl(.105, .04, x - .42, .95, z - .2, 0xd8a72a, 10);
      B.cyl(.14, .26, x + .52, .8, z - .14, STEEL, 12); B.ball(.13, x + .52, .93, z - .14, STEEL, .5);
      B.box(.04, .2, .04, x - .42, .76, z + .28, 0x5b3520); sign('tea', .42, .2, x - .42, .9, z + .31); sign('tea', .42, .2, x - .42, .9, z + .29, Math.PI);
    },
    align(B, sign, col) {
      const x = -11.7, z = -6.1;
      B.box(.9, .95, .6, x, .55, z, BLUE); B.box(.96, .06, .66, x, 1.05, z, DARK); B.box(.8, .55, .06, x, 1.45, z - .1, BLACK); B.box(.7, .45, .02, x, 1.45, z - .06, 0x123a5c);
      for (const [a, b, w] of [[-.15, .08, .3], [-.05, -.04, .5], [.1, -.14, .34]]) B.box(w, .04, .01, x + a, 1.45 + b, z - .045, 0x6dffb0);
      for (const s of [-1, 1]) { B.box(.14, 2.4, .14, x + s * 1.2, 1.3, z - .5, DARK); B.box(.5, .08, .5, x + s * 1.2, .12, z - .5, DARK); B.box(.34, .2, .24, x + s * 1.1, 2.5, z - .46, 0xf2c230); B.cyl(.07, .05, x + s * 1.1, 2.5, z - .32, BLACK, 10, Math.PI / 2); }
      B.box(2.4, .12, .14, x, 2.5, z - .55, BLUE);
      for (const s of [-1, 1]) for (const y of [.65, 1.35]) { B.cyl(.27, .05, x + s * .82, y, z + .05, 0xf7f7f2, 18, Math.PI / 2); B.cyl(.15, .06, x + s * .82, y, z + .06, 0xd2281f, 14, Math.PI / 2); B.cyl(.06, .07, x + s * .82, y, z + .07, BLACK, 8, Math.PI / 2); }
      sign('align', 1.5, .34, x, 2.95, z - .45);
      col(x - 1.45, x + 1.45, -7, z + .35);
    },
    booth(B, sign, col, L) {
      const x0 = 9.6, x1 = 13.6, z1 = -4.6, cx = (x0 + x1) / 2, w = x1 - x0, d = z1 + 6.95;
      B.box(.1, 2.9, d, x0, 1.45, z1 - d / 2, 0xdfe5e8); B.box(.1, 2.9, d, x1, 1.45, z1 - d / 2, 0xdfe5e8); B.box(w + .1, .14, d, cx, 2.95, z1 - d / 2, 0xaab4ba);
      L.box(w - .3, 1.7, .04, cx, 1.55, -6.88, 0xffb45a);
      // 正面：兩扇大玻璃門
      for (const q of [-w / 2 + .05, 0, w / 2 - .05]) B.box(.12, 2.9, .1, cx + q, 1.45, z1, 0x1556a6);
      for (const y of [.12, .95, 2.45]) B.box(w, .12, .1, cx, y, z1, 0x1556a6);
      for (const s of [-1, 1]) { B.box(w / 2 - .12, .75, .06, cx + s * w / 4, .53, z1, 0xdfe5e8); B.box(.05, .4, .06, cx + s * .12, 1.3, z1 + .07, STEEL); B.box(.04, 1.2, .02, cx + s * w / 4 - .35, 1.7, z1, 0xbfe0f0, 0, 0, -.5); }
      // 裡面的噴槍、漆桶、抽風管
      B.box(.5, .35, .3, cx - .9, 1.2, -5.6, 0xd2281f); for (const [q, c] of [[.5, 0xd2281f], [.95, 0xf6b518], [1.4, 0x2f9a4a]]) B.cyl(.17, .36, cx + q, .3, -5.9, c, 10);
      B.cyl(.32, 2.1, x1 - .7, 4, -6.2, STEEL, 12); B.cyl(.45, .14, x1 - .7, 5.2, -6.2, DARK, 12); B.cyl(.45, .5, cx - .8, 3.25, -5.8, DARK, 12);
      sign('booth', 2.6, .42, cx, 2.68, z1 + .07);
      col(x0 - .05, x1 + .05, -7, z1 + .06);
    },
    crane(B, sign, col) {
      const x = 12.9, z = 4.15;
      for (const s of [-1, 1]) { B.box(.14, .12, 1.5, x + s * .42, .2, z - .15, 0xf26a1b); B.cyl(.09, .08, x + s * .42, .14, z - .85, BLACK, 10, 0, 0, Math.PI / 2); B.cyl(.09, .08, x + s * .42, .14, z + .55, BLACK, 10, 0, 0, Math.PI / 2); }
      B.box(.98, .14, .16, x, .22, z + .52, 0xf26a1b); B.box(.18, 2.3, .18, x, 1.3, z + .52, 0xf26a1b); B.box(.14, .14, 1.6, x, 2.5, z - .14, 0xf26a1b, -.08); B.box(.08, .08, 1, x, 1.95, z + .18, STEEL, .75);
      for (let i = 0; i < 6; i++) B.box(i % 2 ? .02 : .06, .1, i % 2 ? .06 : .02, x, 2.46 - i * .1, z - .85, DARK);
      for (const s of [-1, 1]) B.box(.02, .45, .02, x + s * .14, 1.72, z - .85, DARK, 0, 0, s * .55);
      // 吊著的引擎
      B.box(.6, .42, .48, x, 1.28, z - .85, 0x8f979c); B.box(.5, .12, .4, x, 1.55, z - .85, 0xd2281f); for (let i = 0; i < 4; i++) B.cyl(.05, .1, x - .18 + i * .12, 1.66, z - .85, BLACK, 8); B.cyl(.14, .1, x - .36, 1.28, z - .85, BLACK, 14, 0, 0, Math.PI / 2); B.box(.4, .14, .34, x, 1, z - .85, DARK);
      sign('crane', .8, .22, x, 2, z + .42, Math.PI); sign('crane', .8, .22, x, 2, z + .62);
      col(x - .55, x + .55, z - 1.15, z + .7);
    },
    scan(B, sign, col) {
      const x = -12.8, z = 3.7;
      for (const a of [-.34, .34]) for (const b of [-.24, .24]) { B.box(.05, .95, .05, x + a, .6, z + b, STEEL); B.cyl(.07, .05, x + a, .13, z + b, BLACK, 8, Math.PI / 2); }
      B.box(.8, .06, .6, x, 1.1, z, 0x1556a6); B.box(.8, .05, .6, x, .45, z, 0x1556a6); B.box(.3, .2, .34, x - .2, .58, z, 0xd2281f); B.box(.3, .14, .3, x + .2, .55, z, DARK);
      B.box(.6, .03, .34, x, 1.15, z + .08, DARK); B.box(.62, .42, .04, x, 1.38, z - .12, BLACK); B.box(.54, .34, .02, x, 1.38, z - .095, 0x0e2b22);
      for (let i = 0; i < 9; i++) B.box(.05, .03 + (i * 5 % 7) * .025, .01, x - .2 + i * .05, 1.38, z - .08, 0x6dffb0);
      B.box(.1, .06, .16, x + .28, 1.17, z + .18, YEL); B.box(.02, .6, .02, x + .38, .85, z + .24, BLACK);
      B.box(.04, .55, .04, x - .36, 1.4, z - .24, DARK); B.box(.86, .24, .03, x, 1.78, z - .24, DARK); sign('scan', .82, .21, x, 1.78, z - .22); sign('scan', .82, .21, x, 1.78, z - .26, Math.PI);
      col(x - .45, x + .45, z - .35, z + .35);
    },
  };
  const NEED2 = { align: 1, booth: 1, crane: 1, scan: 1 };
  function buildGear() {
    clear(gear); dropCol(mcol);
    const { B, L, sign, build } = kit(), col = (x0, x1, z0, z1) => addCol(mcol, x0, x1, z0, z1, 'machine');
    for (const id in MACH) if (up[id] && !(NEED2[id] && level < 2)) MACH[id](B, sign, col, L);
    build(gear, inMat);
    if (W.tape) W.tape.visible = !up.bay2 && level === 1; // 二號車位封條
  }

  // ===== 走路 =====
  const CELL = .25, PAD = .3;
  function path(ax, az, bx, bz) {
    const hw = HW[level - 1], x0 = -hw - 1, z0 = -7.5, nx = Math.ceil((hw + 1) * 2 / CELL), nz = Math.ceil(22 / CELL);
    const solid = W.col.filter(c => c.x1 > x0 && c.x0 < -x0 && c.z1 > z0 && c.z0 < z0 + 22);
    // 車位視為永遠停著車；門口停的拖吊車和自己的車也繞開
    for (let i = 0; i < NBAY[level - 1]; i++) { const b = BAYS[i]; solid.push({ x0: b.x - .95, x1: b.x + .95, z0: b.z - 2.4, z1: b.z + 2.4 }); }
    for (const x of [-7.1, 7.1]) solid.push({ x0: x - .9, x1: x + .9, z0: 7.5, z1: 12.5 });
    const grid = new Uint8Array(nx * nz);
    for (const c of solid) for (let j = Math.max(0, Math.ceil((c.z0 - PAD - z0) / CELL - .5)); j <= Math.min(nz - 1, Math.floor((c.z1 + PAD - z0) / CELL - .5)); j++)
      for (let i = Math.max(0, Math.ceil((c.x0 - PAD - x0) / CELL - .5)); i <= Math.min(nx - 1, Math.floor((c.x1 + PAD - x0) / CELL - .5)); i++) grid[j * nx + i] = 1;
    const ci = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / CELL)));
    const near = (x, z) => { // 最近的空格
      const i = ci(x, x0, nx), j = ci(z, z0, nz); if (!grid[j * nx + i]) return j * nx + i;
      let best = j * nx + i, bd = 1e9;
      for (let r = 1; r < 16 && bd === 1e9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz || grid[q * nx + p]) continue; const d = Math.hypot(x0 + (p + .5) * CELL - x, z0 + (q + .5) * CELL - z); if (d < bd) { bd = d; best = q * nx + p; } }
      return best;
    };
    const s = near(ax, az), t = near(bx, bz), tx = t % nx, tz = (t - tx) / nx;
    const h = n => { const dx = Math.abs(n % nx - tx), dz = Math.abs(Math.floor(n / nx) - tz); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    const g = new Float32Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), heap = [[h(s), s]]; g[s] = 0;
    const push = (f, n) => { let i = heap.length; heap.push([f, n]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, n]; };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return top[1]; };
    while (heap.length) {
      const n = pop(); if (n === t) break;
      const x = n % nx, z = (n - x) / nx;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const p = x + a, q = z + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue;
        const m = q * nx + p; if (grid[m] || (a && b && (grid[z * nx + p] || grid[q * nx + x]))) continue;
        const v = g[n] + (a && b ? 1.414 : 1); if (v < g[m]) { g[m] = v; from[m] = n; push(v + h(m), m); }
      }
    }
    if (from[t] < 0 && s !== t) return [[bx, bz]];
    const pts = []; for (let n = t; n >= 0; n = from[n]) pts.push([x0 + (n % nx + .5) * CELL, z0 + (Math.floor(n / nx) + .5) * CELL]); pts.reverse();
    // 拉直：看得到就直接走過去
    const see = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .1); for (let k = 1; k < n; k++) if (grid[ci(p[1] + (q[1] - p[1]) * k / n, z0, nz) * nx + ci(p[0] + (q[0] - p[0]) * k / n, x0, nx)]) return false; return true; };
    const out = []; for (let i = 0; i < pts.length - 1;) { let k = pts.length - 1; while (k > i + 1 && !see(pts[i], pts[k])) k--; out.push(pts[k]); i = k; }
    // 終點本身若在障礙裡（例如椅子邊），最後一步直接踏過去
    const last = out[out.length - 1]; if (!last || Math.hypot(last[0] - bx, last[1] - bz) > .02) { if (last && !grid[ci(bz, z0, nz) * nx + ci(bx, x0, nx)]) out.pop(); out.push([bx, bz]); }
    return out;
  }

  // 車位 i 的工作站位。yaw 是人物模型的 rotation.y（面向車）；輪子編號：0 左前、1 右前、2 左後、3 右後（車頭朝 -z）
  function spots(i) {
    const b = BAYS[i], o = {};
    for (let w = 0; w < 4; w++) { const s = w % 2 ? 1 : -1; o['wheel' + w] = { x: b.x + s * 1.5, z: b.z + (w < 2 ? -1.55 : 1.55), yaw: -s * Math.PI / 2 }; }
    o.engine = { x: b.x, z: b.z - 2.9, yaw: 0 };
    return o;
  }

  function setLevel(lv) { level = Math.max(1, Math.min(3, lv | 0 || 1)); clearSite(); buildRoom(); buildGear(); }
  function setOwned(o) { up = o || {}; buildGear(); }
  function dispose() { clear(room); clear(gear); dropCol(lcol); dropCol(mcol); level = 1; clearSite(); room.removeFromParent(); gear.removeFromParent(); atlas?.map.dispose(); atlas?.dispose(); atlas = null; for (const m of [inMat, glowMat, vm]) m.dispose(); }

  return {
    setLevel, setOwned, path, spots, dispose,
    get level() { return level; },
    indoor: (x, z) => Math.abs(x) < HW[level - 1] && z < 6.4,
    idle: IDLE.map(([x, z]) => ({ x, z })).map(p => [p.x, p.z]),
  };
}
