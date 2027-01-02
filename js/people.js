// 半寫實的人物模型（Blender 製作，檔案在 people/）。套在 makePerson 做的方塊人外面：
// 遊戲其他地方照舊用 man.g、man.tick；模型用到才載入，載不到就繼續用方塊人。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp } from './util.js';

const WHO = { 老闆: 'boss', 阿土伯: 'atu', 金花姨: 'jinhua', 陳董: 'chen', 小胖: 'pang', 阿香: 'xiang', 石斑哥: 'shiban', 補習班老師: 'teacher', 里長嬸: 'lizhang', 衝浪教練: 'surf', 夜市大哥: 'yeshi', 鳳梨妹: 'fengli', 退休船長: 'captain', 員警: 'cop', 路燈哥: 'lamp', 阿迅: 'courier' };
const STRIDE = 1.26, WAIT = 3; // 走路動畫原速（公尺／秒）；等模型最多幾秒，過了先露出方塊人
const loader = new GLTFLoader();
loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-textures' }; }); // 貼圖改用 <img> 載入，有些網站不准 fetch(blob:)
const cache = {}, sphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35), none = () => {};
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler();

// 手機記憶體有限：貼圖縮小（臉留大一點，凹凸貼圖看不太出來可以更小）。電腦維持原畫質
export const SIZE = { face: 512, color: 384, normal: 256 };
const isSmall = () => document.body.classList.contains('touch') || matchMedia('(pointer:coarse)').matches;
function shrink(root) {
  const want = new Map(); // 同一張圖可能好幾個材質在用，取最大的需求
  root.traverse(o => { if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap']) { const t = o.material[k]; if (!t) continue; const n = k !== 'map' ? SIZE.normal : o.material.name === 'skin' ? SIZE.face : SIZE.color, w = want.get(t.source); want.set(t.source, { n: Math.max(n, w?.n || 0), t: [...(w?.t || []), t] }); } });
  for (const [source, { n, t }] of want) {
    const img = source.data, k = n / Math.max(img.width, img.height); if (!(k < 1)) continue;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    source.data = c; for (const x of t) x.needsUpdate = true;
  }
}

// 很久沒出現的人物把顯示卡裡的貼圖和模型放掉（下次出現 three 會自己再傳一次）；
// 場上一個都不剩的連快取也丟掉，下次用到再重新載入
const used = new Map(), FREE = 45, FORGET = 120, SEEN = 90, wp = new THREE.Vector3(); let clock = 0, next = 0;
const track = (id, g, root) => { let u = used.get(id); u || used.set(id, u = { men: new Map(), seen: clock, freed: false }); u.men.set(g, { root, on: clock }); };
function release(root) { root.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) o.material[k]?.dispose(); o.skeleton?.dispose(); }); }
export function sweepPeople(cam, scene, dt) {
  clock += dt; if (clock < next) return; next = clock + 3;
  for (const [id, u] of used) {
    let any = false;
    for (const [g, m] of u.men) {
      let o = g, shown = true; for (; o.parent; o = o.parent) shown &&= o.visible;
      if (o === scene) { any = true; m.on = clock; if (shown && g.getWorldPosition(wp).distanceTo(cam.position) < SEEN) { u.seen = clock; u.freed = false; } }
      else if (clock - m.on > FORGET) u.men.delete(g);
    }
    if (!u.freed && clock - u.seen > FREE) { u.freed = true; for (const m of u.men.values()) release(m.root); }
    if (!any && clock - u.seen > FORGET && cache[id]) { const p = cache[id]; delete cache[id]; used.delete(id); p.then(src => release(src.scene), none); }
  }
}

// 模型第一次上場前先編好著色器、貼圖一張一張送進顯示卡，免得畫面卡一下
let warm = async () => {};
export function warmWith(renderer, scene) {
  const rest = () => new Promise(r => setTimeout(r, 30));
  warm = async root => {
    const maps = new Set(); root.traverse(o => { if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) maps.add(o.material[k]); });
    for (const m of maps) { renderer.initTexture(m); await rest(); }
    // 放到地底下畫兩格：連影子用的著色器也一起編好
    root.position.y = -9; scene.add(root); await rest(); await new Promise(r => { let n = 0; const f = () => ++n > 2 ? r() : requestAnimationFrame(f); requestAnimationFrame(f); setTimeout(r, 600); }); scene.remove(root); root.position.y = 0;
  };
}

// 小弟、車手、路人：四個共用的身體，衣服、髮型、膚色照各自的 look 搭。同一個 seed 每次都長一樣
const SKINS = [0xffffff, 0xf6e6da, 0xe9d2c0, 0xfff4ea, 0xd8bda8], HAIRS = { g1: 2, g2: 2, f1: 3, f2: 1 };
export const seedOf = s => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
function bodyOf(look, seed) { return look.long ? (look.perm || seed % 4 === 0 ? 'f2' : 'f1') : look.fat || look.perm || seed % 5 < 2 ? 'g2' : 'g1'; }
function dress(root, id, look, seed) {
  const own = {}, n = HAIRS[id], hair = id === 'g2' ? (look.perm ? 1 : 0) : (seed >> 3) % n, k = .97 + (seed >> 5) % 7 * .01; root.scale.setScalar(k);
  root.traverse(o => {
    if (!o.isMesh) return; const m = o.material, h = /^hair(\d)/.exec(m.name), cap = /^cap/.test(m.name);
    if (h) o.visible = +h[1] === hair && !(look.hat && id === 'g2' && hair); if (cap) o.visible = !!look.hat;
    const c = m.name === 'shirt' ? look.shirt : m.name === 'pants' ? look.pants : cap ? look.hat : h ? look.hair : m.name === 'skin' ? SKINS[(seed >> 2) % 5] : null; if (c == null) return;
    o.material = own[m.name] ||= m.clone(); if (h) own[m.name].color.set(c).multiplyScalar(2.2); else own[m.name].color.multiply(tint.set(c));
  });
}
const tint = new THREE.Color();

// 越修越髒：直接在貼圖上疊油污，不用多載圖。uniform 0～1
const GRIME = { glove: 1.5, suit: 1, towel: .9, skin: .3, cap: .6 };
function grime(m, uni) {
  const k = GRIME[m.name]; if (!k || !m.map) return; m.customProgramCacheKey = () => 'grime' + k;
  m.onBeforeCompile = sh => {
    sh.uniforms.uDirt = uni;
    sh.fragmentShader = `uniform float uDirt;
float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { float d = min(1., uDirt * ${k.toFixed(2)}), n = gn(vMapUv * 11.) * .55 + gn(vMapUv * 27. + 4.) * .3 + gn(vMapUv * 90.) * .15;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030, .024, .018), smoothstep(.78 - d * .40, .92 - d * .30, n) * .86 * step(.001, d)); }`);
  };
}

export function loadPerson(name) {
  const id = WHO[name] || (name in HAIRS ? name : null); if (!id) return Promise.reject(new Error('沒有模型'));
  return cache[id] ??= import(`../people/${id}.js`).then(m => {
    const s = atob(m.default), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return loader.parseAsync(b.buffer, '');
  }).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const m = o.material; m.side = THREE.DoubleSide; if (m.transparent) { m.transparent = false; m.alphaTest = .35; m.depthWrite = true; } } });
    if (isSmall()) try { shrink(g.scene); } catch (e) { console.warn('貼圖縮不了，用原本的', e); }
    return warm(g.scene).catch(none).then(() => g);
  }).catch(err => { delete cache[id]; throw err; });
}

// opt：own 材質各自一份，puppet 由對決程式擺手腳，look／seed 隨機搭配，at 實際在移動的物件，dirt 會變髒
export function wear(man, name, opt = {}) {
  if (!WHO[name] && opt.look) name = bodyOf(opt.look, opt.seed || 0);
  if (!WHO[name] && !(name in HAIRS)) return man;
  const blocks = [], g = man.g, old = man.tick; g.traverse(o => { if (o.isMesh) blocks.push(o); }); for (const b of blocks) b.visible = false; // 只藏畫面，點選還是點得到
  let M = null, lastT = null, waveT = 0, px = 0, pz = 0, speed = 0;
  const showBlocks = on => { for (const b of blocks) b.visible = on; };
  const timer = setTimeout(() => { if (!M) showBlocks(true); }, WAIT * 1000);
  const phase = Math.random() * 3.7, mover = opt.at || g, uni = { value: 0 }, posed = []; let smileT = 0, smile = 0;
  man.ready = loadPerson(name).then(src => {
    const root = clone(src.scene), mix = new THREE.AnimationMixer(root), acts = {}, faces = [], bones = {}, skels = new Set();
    root.traverse(o => { if (o.isBone) bones[o.name] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.raycast = none; o.boundingSphere = sphere; o.frustumCulled = true; if (o.skeleton) skels.add(o.skeleton); if (opt.own) o.material = o.material.clone(); if (o.morphTargetDictionary && 'blink' in o.morphTargetDictionary) faces.push(o); });
    if (name in HAIRS) dress(root, name, opt.look || {}, opt.seed || 0);
    if (opt.dirt) root.traverse(o => { if (o.isMesh && GRIME[o.material.name]) { o.material = o.material.clone(); grime(o.material, uni); } });
    if (opt.glow) root.traverse(o => { if (!o.isMesh || !o.material.map) return; const m = o.material = o.material.clone(); m.emissive.setHex(opt.glow); m.emissiveMap = m.map; }); // 晚上才看得清楚
    if (name === '阿迅') root.traverse(o => { if (o.isMesh && /^cap/.test(o.material.name)) o.visible = false; }); // 走路時不戴安全帽
    for (const a of src.animations) acts[a.name] = mix.clipAction(a);
    clearTimeout(timer); showBlocks(false); g.add(root); track(WHO[name] || name, g, root); M = { root, mix, acts, faces, bones, cur: null }; play(opt.puppet ? 'Mad' : 'Idle', 0); mix.update(opt.puppet ? 0 : phase);
    const free = () => skels.forEach(s => s.dispose()); g.addEventListener('removed', free); man.model = M; return M;
  }).catch(() => { clearTimeout(timer); showBlocks(true); return null; });

  function play(k, fade = .22) { const n = M.acts[k] || M.acts.Idle; if (M.cur === n) return; n.reset().play(); if (fade && M.cur) n.crossFadeFrom(M.cur, fade); else if (M.cur) M.cur.stop(); M.cur = n; }
  function mouth(t, open) { const c = (t + phase) % 3.7, b = c < .18 ? Math.sin(c / .18 * Math.PI) : 0; for (const o of M.faces) { const d = o.morphTargetDictionary, f = o.morphTargetInfluences; f[d.blink] = b; f[d.talk] = open; if ('smile' in d) f[d.smile] = smile; } }

  man.wave = (sec = 2) => { waveT = sec; };
  man.grin = (sec = 4) => { smileT = sec; };
  man.dirty = k => { uni.value = k; };
  man.tick = (t, moving, talking) => {
    if (!M) { old(t, moving, talking); return; }
    const dt = lastT === null ? 0 : clamp(t - lastT, 0, .1); lastT = t; if (dt) { const s = Math.hypot(mover.position.x - px, mover.position.z - pz) / dt; speed += (Math.min(s, 6) - speed) * .2; } px = mover.position.x; pz = mover.position.z;
    if (waveT > 0) waveT -= dt; if (smileT > 0) smileT -= dt; smile += ((smileT > 0 ? 1 : 0) - smile) * Math.min(1, dt * 6); unpose();
    play(moving ? 'Walk' : waveT > 0 ? 'Wave' : man.mad && !talking ? 'Mad' : 'Idle'); M.acts.Walk.timeScale = clamp(speed / STRIDE, .75, 2.4);
    if (g.visible) M.mix.update(dt); mouth(t, talking ? .55 * Math.max(0, .4 + .4 * Math.sin(t * 13) + .3 * Math.sin(t * 31)) : 0);
  };

  // 坐、蹲、彎腰：動作播完再把骨頭擺到指定方向，下一格先還原
  function unpose() { for (const [b, k] of posed) b.quaternion.copy(k); if (posed.length) M.root.position.y = 0; posed.length = 0; }
  const keep = (...l) => { for (const b of l) if (b && !posed.some(p => p[0] === b)) posed.push([b, b.quaternion.clone()]); };
  // o：lean/twist/side 腰、head [x,y,z]、thigh/shin 角度（負的往前抬）、spread 膝蓋張開、arms [[x,z,手肘彎], …] 先右後左、drop 直接指定往下幾公尺
  man.strike = o => {
    if (!M || !g.visible) return; const B = M.bones; unpose(); g.updateMatrixWorld(true); const d = new THREE.Vector3(), up = new THREE.Euler(o.lean || 0, o.twist || 0, o.side || 0);
    if (o.lean || o.twist || o.side) { keep(B.spine_01, B.spine_02); e.set((o.lean || 0) / 2, (o.twist || 0) / 2, (o.side || 0) / 2); local(B.spine_01, e); local(B.spine_02, e); }
    let low = 0;
    if (o.thigh != null) for (const s of ['r', 'l']) {
      const t = B['thigh_' + s], c = B['calf_' + s], f = B['foot_' + s], k = (s === 'r' ? -1 : 1) * (o.spread ?? .16); keep(t, c, f); t.getWorldPosition(v); c.getWorldPosition(w); const a = v.distanceTo(w); f.getWorldPosition(v); const b = v.distanceTo(w);
      aim(t, c, d.set(k, -Math.cos(o.thigh), -Math.sin(o.thigh)).normalize()); aim(c, f, d.set(k * .2, -Math.cos(o.shin), -Math.sin(o.shin)).normalize()); aim(f, B['ball_' + s] || f.children[0], d.set(k * .5, -.45, 1).normalize());
      low = a * (1 - Math.cos(o.thigh)) + b * (1 - Math.cos(o.shin));
    }
    M.root.position.y = -(o.drop ?? low);
    if (o.arms) ['r', 'l'].forEach((s, i) => {
      if (!o.arms[i]) return; const [x, z, bend = 0] = o.arms[i], U = B['upperarm_' + s], L = B['lowerarm_' + s], H = B['hand_' + s]; keep(U, L, H);
      aim(U, L, d.set(0, -1, 0).applyEuler(e.set(x, 0, z)).applyEuler(up)); d.set(0, -1, 0).applyEuler(e.set(x - bend, 0, z * (bend ? .3 : 1))).applyEuler(up); aim(L, H, d); aim(H, B['middle_01_' + s], d);
    });
    if (o.head) { keep(B.head); local(B.head, e.set(...o.head)); }
  };

  // 對決用：方塊人的手腳照舊由對決程式擺，這裡把骨頭轉到同樣的方向
  function aim(bone, tip, dir) { // dir 是人物自己的座標
    bone.getWorldPosition(v); tip.getWorldPosition(w); w.sub(v).normalize(); g.getWorldQuaternion(q2); v.copy(dir).applyQuaternion(q2); q.setFromUnitVectors(w, v); turn(bone, q);
  }
  function turn(bone, rot) { bone.parent.getWorldQuaternion(q2); bone.quaternion.premultiply(q2.clone().invert().multiply(rot).multiply(q2)); bone.updateMatrixWorld(true); }
  function local(bone, eu) { g.getWorldQuaternion(q2); q.setFromEuler(eu); q.copy(q2.clone().multiply(q).multiply(q2.clone().invert())); turn(bone, q); }
  man.puppet = t => {
    if (!M) return; const B = M.bones, dt = lastT === null ? 0 : clamp(t - lastT, 0, .1); lastT = t; M.mix.update(dt * .6);
    M.base ||= ['upperarm_', 'lowerarm_', 'hand_', 'thigh_'].flatMap(n => [B[n + 'l'], B[n + 'r']]).concat(B.head).map(b => [b, b.quaternion.clone()]); for (const [b, k] of M.base) b.quaternion.copy(k); // 每格從同一個姿勢開始，角度才不會累加
    const sit = clamp(Math.abs(man.legs[0].rotation.x) / 1.5, 0, 1); M.root.position.y = -.10 * sit; g.updateMatrixWorld(true);
    [['r', 0], ['l', 1]].forEach(([s, i]) => {
      const dir = new THREE.Vector3(0, -1, 0).applyEuler(man.arms[i].rotation), up = B['upperarm_' + s], low = B['lowerarm_' + s], hand = B['hand_' + s];
      dir.x += (i ? 1 : -1) * .1; dir.normalize(); aim(up, low, dir); aim(low, hand, dir); aim(hand, B['middle_01_' + s], dir);
      if (man.legs[i].rotation.x || man.legs[i].rotation.z) local(B['thigh_' + s], e.copy(man.legs[i].rotation));
    });
    if (man.head.rotation.x || man.head.rotation.z) local(B.head, e.copy(man.head.rotation));
    mouth(t, clamp((man.mouth.scale.y - 1) / 2.6, 0, 1) * .55);
  };
  return man;
}
