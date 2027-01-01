// 日夜循環：天空、霧、日月、燈光、窗戶招牌路燈、車頭燈
import * as THREE from 'three';
import { clamp, lerp, seeded, TAU } from './util.js';

const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export function makeNight({ scene, renderer, sun, hemi, W, garageLights = [], touch, cam }) {
  // ---- 關鍵影格：白天直接取目前場景的值，所以 9~16 時和原本一樣 ----
  const sk = W.sky.material.uniforms;
  const day = {
    low: sk.low.value.clone(), mid: sk.mid.value.clone(), top: sk.top.value.clone(),
    fog: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far,
    sun: sun.color.clone(), sunI: sun.intensity, dir: V(-26, 34, 40),
    hs: hemi.color.clone(), hg: hemi.groundColor.clone(), hI: hemi.intensity, env: scene.environmentIntensity,
    hill: C(0xffffff), cloud: W.clouds.material.color.clone(), cloudA: W.clouds.material.opacity,
    dark: 0, lamp: 0, star: 0, gar: 1, exp: renderer.toneMappingExposure,
  };
  const K = o => ({ ...day, ...o });
  const night = K({
    low: V(.060, .105, .235), mid: V(.022, .045, .135), top: V(.004, .010, .050),
    fog: C(0x1c2a4c), near: 60, far: 300, sun: C(0x93adf0), sunI: 1.0, dir: V(-20, 42, 32),
    hs: C(0x7686bc), hg: C(0x6e5c52), hI: 1.5, env: .26, hill: C(0x6a7cb4), cloud: C(0x26355c), cloudA: .45,
    dark: 1, lamp: 1, star: 1, gar: 1.25, exp: 1.08,
  });
  const dawn = K({
    low: V(1, .55, .36), mid: V(.55, .52, .72), top: V(.12, .24, .55),
    fog: C(0xd8bcc0), sun: C(0xffb98a), sunI: 1.7, dir: V(44, 18, 30),
    hs: C(0xc9cdf0), hg: C(0x9a8578), hI: 1.6, env: .38, hill: C(0xe6c8d0), cloud: C(0xffc7b0),
    dark: .3, lamp: .25, star: .05, gar: 1.1,
  });
  const gold = K({
    low: V(1, .64, .34), mid: V(.72, .62, .70), top: V(.16, .34, .68),
    fog: C(0xe8c9a8), sun: C(0xffb566), sunI: 2.8, dir: V(-44, 24, 30),
    hs: C(0xf2ddd8), hg: C(0xb89478), hI: 1.85, env: .48, hill: C(0xffd8c0), cloud: C(0xffd2a8), dark: .05,
  });
  const dusk = K({
    low: V(1, .30, .13), mid: V(.78, .27, .36), top: V(.10, .12, .38),
    fog: C(0xcf8a8c), sun: C(0xff7a48), sunI: 2.1, dir: V(-50, 14, 24),
    hs: C(0xc7a0cc), hg: C(0x8a6260), hI: 1.6, env: .36, hill: C(0xd59ab0), cloud: C(0xff8f82), cloudA: .85,
    dark: .4, lamp: .55, star: .08, gar: 1.1,
  });
  const late = K({ // 剛入夜：紫藍
    low: V(.34, .13, .22), mid: V(.085, .08, .24), top: V(.015, .025, .11),
    fog: C(0x46426c), near: 70, far: 310, sun: C(0x9c92d8), sunI: .9, dir: V(-30, 30, 30),
    hs: C(0x8486b8), hg: C(0x72585a), hI: 1.5, env: .28, hill: C(0x8580b4), cloud: C(0x55487a), cloudA: .6,
    dark: .8, lamp: 1, star: .6, gar: 1.2, exp: 1.06,
  });
  const keys = [[0, night], [5, night], [6.2, dawn], [7, gold], [8.2, day], [16, day], [17.2, gold], [18.1, dusk], [18.6, late], [19.3, night], [24, night]];

  // ---- 星星、月亮 ----
  const R = seeded(31), sp = [];
  for (let i = 0; i < 420; i++) { const a = R() * TAU, y = .06 + R() * .94, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 450, y * 450, Math.sin(a) * r * 450); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xe8eeff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false }));
  const tex = (draw, n = 128) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const radial = stops => tex((g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [k, c] of stops) r.addColorStop(k, c); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, '#fffdf0'], [.36, '#fff6d8'], [.40, 'rgba(190,205,255,.35)'], [1, 'rgba(120,150,255,0)']]), fog: false, transparent: true, opacity: 0, depthWrite: false }));
  moon.scale.setScalar(70);
  const moonAt = V(-.35, .42, .84).normalize().multiplyScalar(440);
  scene.add(stars, moon);

  // ---- 路燈的地面光斑與光暈（假光，整批各一個 draw call） ----
  const lamps = W.lamps, pp = [], uv = [], hp = [];
  for (const l of lamps) {
    for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { pp.push(l.x + (a - .5) * 11, .09, l.z + (b - .5) * 11); uv.push(a, b); }
    hp.push(l.x, l.y + .05, l.z);
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const add = { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending };
  const pools = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ ...add, fog: false, map: radial([[0, 'rgba(255,190,100,1)'], [.45, 'rgba(255,170,80,.45)'], [1, 'rgba(255,150,60,0)']]) }));
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  const halos = new THREE.Points(hg, new THREE.PointsMaterial({ ...add, fog: false, size: 2.4, map: radial([[0, 'rgba(255,230,180,1)'], [.3, 'rgba(255,195,110,.5)'], [1, 'rgba(255,170,80,0)']]) }));
  pools.renderOrder = 1; scene.add(pools, halos);

  // ---- 固定數量的真實光源（數量不變，shader 不會重編） ----
  const NL = touch ? 3 : 5;
  const lights = Array.from({ length: NL }, () => { const l = new THREE.PointLight(0xffc47e, 0, 24, 1.3); scene.add(l); return l; });
  const best = new Int16Array(NL + 1), bestD = new Float64Array(NL + 1);
  const spot = new THREE.SpotLight(0xfff0cf, 0, 45, .62, .65, 1.1); scene.add(spot, spot.target);
  const garI = garageLights.map(l => l.intensity);

  // 白天和在賽道時把夜燈整個關掉（燈數少，手機省很多）。燈數一變著色器要重編：
  // 轉場黑畫面時直接切；平常先一格編幾個、全部編好才切，免得頓一下
  const nightLights = [...lights, spot], show = v => { for (const l of nightLights) l.visible = v; };
  let shown = true, job = null;
  function gate(want) {
    if (want === shown) { job = null; return; }
    if (!cam || document.body.classList.contains('fading') || document.body.classList.contains('title')) { job = null; show(shown = want); return; }
    if (job?.want !== want) job = { want, list: scene.children.filter(c => !c.isLight), i: 0 };
    show(want); const t0 = performance.now();
    do { try { renderer.compile(job.list[job.i++], cam, scene); } catch {} } while (job.i < job.list.length && performance.now() - t0 < 6);
    if (job.i >= job.list.length) { job = null; shown = want; } else show(shown);
  }

  const sunDir = day.dir.clone().normalize(); // 單位向量：太陽（夜裡是月亮）的方向
  let dark = 0, car = null, front = 0;

  function moveLights(p, on) {
    best.fill(-1); bestD.fill(Infinity);
    for (let i = 0; i < lamps.length; i++) {
      const d = Math.hypot(lamps[i].x - p.x, lamps[i].z - p.z);
      let k = NL; if (d >= bestD[k]) continue;
      while (k > 0 && d < bestD[k - 1]) { bestD[k] = bestD[k - 1]; best[k] = best[k - 1]; k--; }
      bestD[k] = d; best[k] = i;
    }
    for (let i = 0; i < NL; i++) {
      const l = lights[i], a = lamps[best[i]];
      if (!a) { l.intensity = 0; continue; }
      l.position.set(a.x, a.y - .25, a.z);
      l.intensity = on * 38 * clamp((bestD[NL] - bestD[i]) / 7, 0, 1); // 快被換掉的燈先淡出，避免跳動
    }
  }
  function aim() {
    spot.intensity = car ? 90 * smooth(dark, .15, .8) : 0;
    if (!car) return;
    car.updateWorldMatrix(true, false);
    spot.position.set(0, .85, front - .05).applyMatrix4(car.matrixWorld);
    spot.target.position.set(0, -.15, front - 11).applyMatrix4(car.matrixWorld);
    spot.target.updateMatrixWorld();
  }

  function set(hour, camPos, away = false) {
    const h = ((hour % 24) + 24) % 24;
    let i = 0; while (i < keys.length - 2 && h >= keys[i + 1][0]) i++;
    const a = keys[i][1], b = keys[i + 1][1], t = smooth(h, keys[i][0], keys[i + 1][0]);
    sk.low.value.lerpVectors(a.low, b.low, t); sk.mid.value.lerpVectors(a.mid, b.mid, t); sk.top.value.lerpVectors(a.top, b.top, t);
    scene.fog.color.lerpColors(a.fog, b.fog, t); scene.fog.near = lerp(a.near, b.near, t); scene.fog.far = lerp(a.far, b.far, t);
    sun.color.lerpColors(a.sun, b.sun, t); sun.intensity = lerp(a.sunI, b.sunI, t);
    sunDir.lerpVectors(a.dir, b.dir, t).normalize();
    hemi.color.lerpColors(a.hs, b.hs, t); hemi.groundColor.lerpColors(a.hg, b.hg, t); hemi.intensity = lerp(a.hI, b.hI, t);
    scene.environmentIntensity = lerp(a.env, b.env, t); renderer.toneMappingExposure = lerp(a.exp, b.exp, t);
    W.hills.material.color.lerpColors(a.hill, b.hill, t);
    W.clouds.material.color.lerpColors(a.cloud, b.cloud, t); W.clouds.material.opacity = lerp(a.cloudA, b.cloudA, t);
    dark = lerp(a.dark, b.dark, t);
    const on = lerp(a.lamp, b.lamp, t), star = lerp(a.star, b.star, t), gar = lerp(a.gar, b.gar, t);
    W.windowMat.emissiveIntensity = on * .95; W.signMat.emissiveIntensity = .18 + on * .5; W.lampMat.emissiveIntensity = on * 2.2;
    pools.material.opacity = on * .34; halos.material.opacity = on * .9; pools.visible = halos.visible = on > .01;
    stars.material.opacity = star * .9; moon.material.opacity = star; stars.visible = moon.visible = star > .01;
    for (let k = 0; k < garageLights.length; k++) garageLights[k].intensity = garI[k] * gar;
    if (camPos) {
      stars.position.set(camPos.x, 0, camPos.z); moon.position.set(camPos.x + moonAt.x, moonAt.y, camPos.z + moonAt.z);
      moveLights(camPos, on);
    }
    gate(!away && (on > .005 || dark > .08));
    aim();
  }

  return {
    set, sunDir,
    get dark() { return dark; },
    headlights(carRoot, zf = -2) { car = carRoot || null; front = zf; aim(); },
  };
}
