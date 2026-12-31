// 半寫實的人物模型（Blender 製作，檔案在 people/）。套在 makePerson 做的方塊人外面：
// 遊戲其他地方照舊用 man.g、man.tick；模型用到才載入，載不到就繼續用方塊人。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp } from './util.js';

const WHO = { 老闆: 'boss', 阿土伯: 'atu', 金花姨: 'jinhua', 陳董: 'chen', 小胖: 'pang', 阿香: 'xiang', 石斑哥: 'shiban', 補習班老師: 'teacher', 里長嬸: 'lizhang', 衝浪教練: 'surf', 夜市大哥: 'yeshi', 鳳梨妹: 'fengli', 退休船長: 'captain' };
const STRIDE = 1.26, WAIT = 3; // 走路動畫原速（公尺／秒）；等模型最多幾秒，過了先露出方塊人
const loader = new GLTFLoader();
loader.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'plain-textures' }; }); // 貼圖改用 <img> 載入，有些網站不准 fetch(blob:)
const cache = {}, sphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.35), none = () => {};
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler();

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

export function loadPerson(name) {
  const id = WHO[name]; if (!id) return Promise.reject(new Error('沒有模型'));
  return cache[id] ??= import(`../people/${id}.js`).then(m => {
    const s = atob(m.default), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return loader.parseAsync(b.buffer, '');
  }).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const m = o.material; m.side = THREE.DoubleSide; if (m.transparent) { m.transparent = false; m.alphaTest = .35; m.depthWrite = true; } } });
    return warm(g.scene).catch(none).then(() => g);
  }).catch(err => { delete cache[id]; throw err; });
}

export function wear(man, name, opt = {}) {
  if (!WHO[name]) return man;
  const blocks = [], g = man.g, old = man.tick; g.traverse(o => { if (o.isMesh) blocks.push(o); }); for (const b of blocks) b.visible = false; // 只藏畫面，點選還是點得到
  let M = null, lastT = null, waveT = 0, px = 0, pz = 0, speed = 0;
  const showBlocks = on => { for (const b of blocks) b.visible = on; };
  const timer = setTimeout(() => { if (!M) showBlocks(true); }, WAIT * 1000);
  const phase = Math.random() * 3.7;
  man.ready = loadPerson(name).then(src => {
    const root = clone(src.scene), mix = new THREE.AnimationMixer(root), acts = {}, faces = [], bones = {}, skels = new Set();
    root.traverse(o => { if (o.isBone) bones[o.name] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.raycast = none; o.boundingSphere = sphere; o.frustumCulled = true; if (o.skeleton) skels.add(o.skeleton); if (opt.own) o.material = o.material.clone(); if (o.morphTargetDictionary && 'blink' in o.morphTargetDictionary) faces.push(o); });
    for (const a of src.animations) acts[a.name] = mix.clipAction(a);
    clearTimeout(timer); showBlocks(false); g.add(root); M = { root, mix, acts, faces, bones, cur: null }; play(opt.puppet ? 'Mad' : 'Idle', 0); mix.update(opt.puppet ? 0 : phase);
    const free = () => skels.forEach(s => s.dispose()); g.addEventListener('removed', free); man.model = M; return M;
  }).catch(() => { clearTimeout(timer); showBlocks(true); return null; });

  function play(k, fade = .22) { const n = M.acts[k] || M.acts.Idle; if (M.cur === n) return; n.reset().play(); if (fade && M.cur) n.crossFadeFrom(M.cur, fade); else if (M.cur) M.cur.stop(); M.cur = n; }
  function mouth(t, open) { const c = (t + phase) % 3.7, b = c < .18 ? Math.sin(c / .18 * Math.PI) : 0; for (const o of M.faces) { const d = o.morphTargetDictionary, f = o.morphTargetInfluences; f[d.blink] = b; f[d.talk] = open; } }

  man.wave = (sec = 2) => { waveT = sec; };
  man.tick = (t, moving, talking) => {
    if (!M) { old(t, moving, talking); return; }
    const dt = lastT === null ? 0 : clamp(t - lastT, 0, .1); lastT = t; if (dt) { const s = Math.hypot(g.position.x - px, g.position.z - pz) / dt; speed += (Math.min(s, 6) - speed) * .2; } px = g.position.x; pz = g.position.z;
    if (waveT > 0) waveT -= dt;
    play(moving ? 'Walk' : waveT > 0 ? 'Wave' : man.mad && !talking ? 'Mad' : 'Idle'); M.acts.Walk.timeScale = clamp(speed / STRIDE, .75, 2.4);
    if (g.visible) M.mix.update(dt); mouth(t, talking ? .55 * Math.max(0, .4 + .4 * Math.sin(t * 13) + .3 * Math.sin(t * 31)) : 0);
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
