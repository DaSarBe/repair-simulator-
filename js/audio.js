// 全部音效都用程式合成，不需要素材檔
let ac, master, fx, env, eng, musicOn = false, timer;
const SKEY = 'fix-anything-sound', VOL = [0, .35, .7, 1]; export const VOLS = ['關', '小', '中', '大']; // 音效（動作、引擎）和環境音（街上、蟲鳴、海浪、收音機）分開調
const pref = { mute: false, fx: 3, env: 2, always: false }; try { const o = JSON.parse(localStorage.getItem(SKEY)); if (o) { pref.mute = o.mute === true; pref.always = o.always === true; for (const k of ['fx', 'env']) if (VOL[o[k]] != null) pref[k] = o[k]; } } catch {}
// iPhone 的靜音鍵：預設照它的意思；玩家自己開「靜音時也要有聲音」才改（瀏覽器支援 audioSession 才有）
const session = () => { try { if (navigator.audioSession) navigator.audioSession.type = pref.always ? 'playback' : 'ambient'; } catch {} };
export const always = () => navigator.audioSession ? pref.always : null;
export function toggleAlways() { pref.always = !pref.always; session(); keep(); wake(); return pref.always; }
export function init() {
  session(); if (ac) return wake();
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 10; lim.attack.value = .004; lim.release.value = .18; lim.connect(ac.destination); // 很多聲音一起響時不破音
  master = ac.createGain(); master.gain.value = pref.mute ? 0 : .5; master.connect(lim);
  fx = ac.createGain(); fx.gain.value = VOL[pref.fx]; fx.connect(master); env = ac.createGain(); env.gain.value = VOL[pref.env]; env.connect(master);
  // 接電話、切到別的 App 再回來，手機會把聲音停掉：碰一下畫面就接回來
  for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend?.().catch(() => {}) : wake()); wake();
}
function wake() { if (ac && ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); }
const keep = () => { try { localStorage.setItem(SKEY, JSON.stringify(pref)); } catch {} };
export const isMuted = () => pref.mute, volume = k => pref[k];
export function toggleMute() { pref.mute = !pref.mute; if (master) master.gain.value = pref.mute ? 0 : .5; keep(); return pref.mute; }
export function setVolume(k, i) { pref[k] = i; const g = k === 'fx' ? fx : env; if (g) g.gain.setTargetAtTime(VOL[i], ac.currentTime, .05); keep(); }
function tone(f, d, type = 'square', v = .15, f2 = f, at = 0, to = fx) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(to); o.start(t); o.stop(t + d);
}
let nb;
function noise(d, v = .2, freq = 1500, q = 1, at = 0, to = fx) {
  if (!ac) return;
  if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(f).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + d);
}
export const sfx = {
  click: () => tone(700, .04, 'square', .06),
  ratchet: () => { noise(.03, .25, 3200, 3); tone(1800, .02, 'square', .04); },
  pitch: g => tone(240 * 2 ** (g * 1.6), .07, 'triangle', .12),
  gun: () => { noise(.05, .22, 900, 2); tone(140, .05, 'sawtooth', .12); },
  pop: () => { tone(1300, .08, 'triangle', .2, 2400); noise(.03, .1, 4000); },
  good: () => { tone(880, .1, 'triangle', .22); tone(1320, .16, 'triangle', .22, 1320, .08); },
  snap: () => { noise(.12, .5, 2200, 1); tone(300, .2, 'sawtooth', .15, 60); },
  clank: () => { tone(420, .25, 'triangle', .25, 380); tone(1130, .18, 'sine', .15); noise(.05, .3, 2500); },
  hood: () => { noise(.25, .3, 400, 1); tone(120, .2, 'sine', .3, 70); },
  lift: () => { sfx.clunk(); noise(1.25, .13, 420, 1.5, .05); tone(96, 1.2, 'sawtooth', .07, 128, .05); tone(193, 1.2, 'triangle', .06, 257, .05); tone(1180, 1.1, 'sine', .012, 1420, .1); noise(.3, .16, 3600, .8, 1.15); }, // 油壓頂車機：馬達、油壓聲、最後洩壓
  clunk: () => { tone(110, .09, 'square', .12, 62); noise(.05, .3, 1100, 1.2); },
  doorOpen: () => { noise(.025, .3, 3000, 2); tone(310, .04, 'square', .05, 220); noise(.22, .07, 700, 1, .05); tone(170, .18, 'triangle', .03, 260, .06); },
  doorShut: () => { noise(.1, .1, 800, 1); tone(92, .16, 'sine', .5, 48, .08); noise(.07, .5, 420, .9, .08); noise(.03, .2, 2600, 2, .1); },
  carIn: () => { noise(2.2, .2, 260, .8); tone(74, 1.3, 'sawtooth', .09, 52); tone(52, 1.1, 'sawtooth', .08, 40, 1.2); noise(.7, .09, 1700, 1.5, 1.6); }, // 客人的車開進來、停下
  msg: () => { tone(784, .12, 'triangle', .17); tone(1175, .22, 'triangle', .17, 1175, .11); tone(2350, .16, 'sine', .03, 2350, .11); },
  alert: () => { for (const at of [0, .17, .34]) tone(988, .1, 'triangle', .19, 988, at); },
  arrived: () => { [[659, 0], [784, .11], [988, .22]].forEach(([f, at]) => tone(f, .2, 'triangle', .16, f, at)); },
  // 腳步：藍白拖先落地、再啪一聲打腳跟。ground：floor 車廠、road 馬路、grass 草地
  step: (ground, k = 1) => {
    const r = .85 + Math.random() * .3; if (ground === 'grass') { noise(.1, .1 * k, 1500 * r, .7); noise(.07, .07 * k, 3400 * r, .8, .04); return; }
    const hard = ground === 'floor'; noise(.045, .2 * k, (hard ? 620 : 480) * r, 1); noise(.028, (hard ? .13 : .08) * k, 2300 * r, 1.4, .075); if (hard) tone(150 * r, .04, 'sine', .06 * k, 90);
  },
  crash: () => { noise(.5, .8, 700, .6); tone(90, .3, 'square', .2, 40); },
  horn: () => { tone(420, .35, 'sawtooth', .1); tone(530, .35, 'sawtooth', .1); },
  splash: () => { for (let i = 0; i < 5; i++) noise(.22, .16, 1100 + i % 3 * 500, .8, i * .16); tone(620, .1, 'sine', .08, 380, .5); },
  coin: () => { [988, 1319, 1568].forEach((f, i) => tone(f, .18, 'square', .08, f, i * .07)); },
  sad: () => { [330, 294, 247].forEach((f, i) => tone(f, .25, 'triangle', .2, f * .96, i * .2)); },
  meow: () => { tone(520, .2, 'sawtooth', .09, 880); tone(880, .3, 'sawtooth', .08, 440, .2); },
  chicken: () => { for (let i = 0; i < 4; i++) tone(700 + i * 90, .07, 'sawtooth', .09, 1100, i * .09); },
  bang: () => { noise(.18, .8, 260, .8); tone(80, .15, 'square', .2, 40); },
  hiss: () => noise(1.1, .2, 5000, .7),
  squeal: () => { tone(2100, .5, 'sawtooth', .05, 1700); tone(2140, .5, 'square', .03, 1750); },
  crank: () => { for (let i = 0; i < 5; i++) tone(75, .1, 'sawtooth', .2, 55, i * .15); },
  talk: () => { for (let i = 0; i < 5; i++) tone(170 + Math.random() * 170, .05, 'triangle', .1, 200, i * .06); },
  spray: () => { noise(.2, .14, 6000, .8); noise(.16, .06, 2600, 1.5); },
  bark: () => { for (const at of [0, .2]) { tone(520, .11, 'sawtooth', .2, 190, at); noise(.08, .25, 900, 2, at); } },
  whistle: () => { for (const [at, d] of [[0, .14], [.2, .5]]) for (let t = 0; t < d; t += .04) tone(t / .04 % 2 < 1 ? 2900 : 2650, .05, 'triangle', .09, 2800, at + t); },
  siren: () => { tone(600, .4, 'sawtooth', .08, 1350); tone(1350, .5, 'sawtooth', .08, 550, .4); },
  alarm: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 960 : 1280, .14, 'square', .08, i % 2 ? 940 : 1260, i * .15); },
  creak: () => { tone(95, .45, 'sawtooth', .09, 210); tone(101, .45, 'square', .04, 230); noise(.3, .08, 1600, 8, .1); },
  rustle: () => { for (let i = 0; i < 7; i++) noise(.07, .1 + Math.random() * .12, 1800 + Math.random() * 3500, 1.2, i * .06 + Math.random() * .03); },
  // 以德服人對決
  clang: () => { tone(1046, .55, 'triangle', .24); tone(1568, .45, 'sine', .14); tone(2637, .25, 'sine', .07); noise(.03, .18, 5000, 2); },
  whoosh: () => { noise(.16, .16, 900, 1.2); noise(.12, .12, 1900, 1.4, .05); },
  parry: () => { tone(1760, .3, 'triangle', .2); tone(2350, .35, 'sine', .14, 2350, .04); noise(.04, .25, 6000, 1); },
  boing: () => { tone(180, .18, 'sine', .25, 620); tone(620, .25, 'sine', .18, 240, .16); },
  slap: () => { noise(.07, .7, 1700, .8); tone(240, .08, 'square', .14, 90); },
  ding: () => { tone(1319, .25, 'triangle', .2); tone(2637, .15, 'sine', .06); },
  // 比賽
  beep: go => go ? tone(1240, .6, 'square', .13, 1240) : tone(620, .22, 'square', .11, 620),
  airgun: () => { for (let i = 0; i < 3; i++) { const at = i * .2; noise(.14, .3, 2600, 1.5, at); tone(190, .13, 'sawtooth', .13, 330, at); } },
  cheer: () => { for (let i = 0; i < 14; i++) { const at = i * .09 + Math.random() * .06; noise(.55, .09 + Math.random() * .07, 700 + Math.random() * 900, .9, at); } for (let i = 0; i < 5; i++) tone(600 + Math.random() * 500, .3, 'triangle', .035, 900 + Math.random() * 600, Math.random() * 1.1); },
  intro: () => { [[392, 0, .14], [523, .15, .14], [659, .3, .14], [784, .45, .3], [659, .8, .12], [784, .95, .55]].forEach(([f, at, d]) => { tone(f, d, 'sawtooth', .07, f, at); tone(f / 2, d, 'square', .05, f / 2, at); }); noise(.5, .12, 6000, .6, .95); },
  screech: k => screech(k),
  fanfare: () => { [[523, 0], [659, .1], [784, .2], [1047, .32]].forEach(([f, at], i) => tone(f, i === 3 ? .45 : .12, 'square', .09, f, at)); tone(784, .45, 'triangle', .14, 784, .32); },
};
// 輪胎尖叫：持續音，k 0~1
let sk = null;
export function screech(k) {
  if (!ac) return; const t = ac.currentTime;
  if (!sk) {
    if (!(k > 0)) return;
    const g = ac.createGain(), f = ac.createBiquadFilter(), w = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    g.gain.value = .0001; g.connect(fx); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 3; f.connect(g); w.gain.value = .35; w.connect(f);
    const a = osc('sawtooth', w), b = osc('square', w); a.frequency.value = 870; b.frequency.value = 912; lfo.frequency.value = 17; depth.gain.value = 38; lfo.connect(depth); depth.connect(a.frequency); depth.connect(b.frequency); lfo.start();
    sk = { g, all: [a, b, lfo] };
  }
  sk.g.gain.setTargetAtTime(k > 0 ? Math.min(1, k) * .16 : .0001, t, .05);
  if (!(k > 0)) { const s = sk; sk = null; s.all.forEach(o => o.stop(t + .25)); setTimeout(() => s.g.disconnect(), 400); }
}
// 改裝排氣管的聲音：null | 'cannon' | 'twin' | 'whistle'
let exType = null, lastLoad = 0, popAt = 0;
export function exhaust(type) {
  type = type || null; if (type === exType) return; exType = type;
  if (eng) { engine(false); engine(true); }
}
function osc(type, to) { const o = ac.createOscillator(); o.type = type; o.connect(to); o.start(); return o; }
export function engine(on) {
  if (!ac) return;
  if (on && !eng) {
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .0001; f.connect(g).connect(fx);
    eng = { a: osc('sawtooth', f), b: osc('square', f), f, g, more: [], all: [] };
    // more：[振盪器, 相對引擎頻率的倍數]
    if (exType === 'cannon') eng.more = [[osc('sawtooth', f), .253], [osc('square', f), .502]];
    if (exType === 'twin') eng.more = [[osc('sawtooth', f), 1.018], [osc('square', f), .49]];
    if (exType === 'whistle') {
      const w = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain(); w.gain.value = .0001; w.connect(fx);
      const o = osc('sine', w); lfo.frequency.value = 6.5; depth.gain.value = 45; lfo.connect(depth).connect(o.frequency); lfo.start();
      eng.w = { o, g: w }; eng.all.push(o, lfo);
    }
    eng.all.push(eng.a, eng.b, ...eng.more.map(m => m[0])); lastLoad = 0;
  } else if (!on && eng) { eng.all.forEach(o => o.stop()); eng.g.disconnect(); eng.w && eng.w.g.disconnect(); eng = null; }
}
export function rev(k, load, alive) {
  if (!eng) return; const f = 38 + k * 95, t = ac.currentTime, big = exType === 'cannon';
  eng.a.frequency.setTargetAtTime(f, t, .06); eng.b.frequency.setTargetAtTime(f / 2, t, .06);
  for (const [o, r] of eng.more) o.frequency.setTargetAtTime(f * r, t, .06);
  eng.f.frequency.setTargetAtTime((220 + k * 700 + load * 260) * (big ? .7 : exType === 'twin' ? 1.25 : 1), t, .08);
  eng.g.gain.setTargetAtTime(alive ? (.13 + load * .08) * (big ? 1.35 : exType === 'twin' ? .9 : 1) : .0001, t, .1);
  if (eng.w) { eng.w.o.frequency.setTargetAtTime(750 + k * 1500, t, .09); eng.w.g.gain.setTargetAtTime(alive ? .004 + k * k * .06 : .0001, t, .08); }
  // 大砲管：放開油門放炮，催下去偶爾也來一聲
  if (big && alive && t > popAt && k > .15 && (lastLoad > .5 && load < .1 || load > .5 && Math.random() < .012)) {
    popAt = t + .5; for (let i = 0; i < 3; i++) { const at = i * .09 + Math.random() * .04; noise(.08, .55 - i * .12, 220, .9, at); tone(95, .08, 'square', .14, 45, at); }
  }
  lastLoad = load;
}
// 收音機：簡單的五聲音階小曲
const TUNE = [0, 2, 4, 7, 4, 2, 0, -3, 0, 4, 7, 9, 7, 4, 2, 2, 9, 7, 4, 7, 9, 12, 9, 7, 4, 2, 4, 7, 2, -1, 0, 0];
export function radio() {
  musicOn = !musicOn; clearInterval(timer); let i = 0;
  if (musicOn) timer = setInterval(() => {
    if (document.hidden) return;
    const n = TUNE[i % TUNE.length];
    if (i % 16 !== 15) tone(392 * 2 ** (n / 12), .3, 'triangle', .07, undefined, 0, env);
    if (i % 2 === 0) tone([98, 131, 147, 98][(i >> 3) % 4], .2, 'triangle', .11, undefined, 0, env); else noise(.03, .04, 7000, 1, 0, env);
    i++;
  }, 230);
  return musicOn;
}

// ===== 環境音：幾層持續的底噪慢慢起伏，加上偶爾一聲鳥叫、蛙鳴、狗叫 =====
let bed = null, birdT = 2, frogT = 3, dogT = 20;
function layer(type, freq, q, slow, deep) { // 濾過的雜訊，音量照 slow（每秒幾次）忽大忽小
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), w = ac.createGain(), g = ac.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; w.gain.value = 1 - deep; g.gain.value = 0;
  if (deep) { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = slow; d.gain.value = deep; l.connect(d).connect(w.gain); l.start(); }
  s.connect(f).connect(w).connect(g).connect(env); s.start(0, Math.random()); return g.gain;
}
function makeBed() {
  if (!nb) noise(.01, .001);
  bed = { town: layer('bandpass', 380, .45, .07, .25), leaf: layer('bandpass', 2600, .5, .13, .45), car: layer('bandpass', 420, .7, 0, 0), sea: layer('lowpass', 620, .4, .11, .5), foam: layer('bandpass', 2400, .5, .11, .5), pump: layer('bandpass', 1300, .8, 3.1, .4) };
  const g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), d = ac.createGain(), slow = ac.createOscillator(), e = ac.createGain(), mix = ac.createGain(); // 蟲鳴：高音快速抖動，一陣一陣
  g.gain.value = 0; am.gain.value = .5; d.gain.value = .5; lfo.type = 'square'; lfo.frequency.value = 23; lfo.connect(d).connect(am.gain); lfo.start(); mix.gain.value = .6; slow.frequency.value = .45; e.gain.value = .4; slow.connect(e).connect(mix.gain); slow.start();
  for (const [f, v] of [[4150, .6], [4480, .4]]) { const o = ac.createOscillator(), n = ac.createGain(); o.frequency.value = f; n.gain.value = v; o.connect(n).connect(am); o.start(); } am.connect(mix).connect(g).connect(env); bed.bug = g.gain;
}
// o：{ on 有沒有在玩, indoor 在車廠裡, night 0~1, sea 0~1 離海多近, farm 0~1 離魚塭多近, car 0~1 旁邊有沒有車經過, dt }
export function ambient(o) {
  if (!ac || !env || ac.state !== 'running') return; if (!bed) { if (!o.on) return; makeBed(); }
  const t = ac.currentTime, out = o.on ? o.indoor ? .4 : 1 : 0, set = (p, v, k = .5) => p.setTargetAtTime(v, t, k), n = o.night;
  set(bed.town, out * (.5 - n * .26) * (1 - o.sea * .7)); set(bed.leaf, out * (.05 + o.sea * .03)); set(bed.car, out * o.car * .7, .15); set(bed.sea, out * o.sea * 1.1); set(bed.foam, out * o.sea * .18); set(bed.pump, out * o.farm * .22); set(bed.bug, out * n * .07 * (1 - o.sea * .6));
  if (!o.on) return; const v = out * (o.quiet ? .4 : 1);
  if (n < .5 && (birdT -= o.dt) < 0) { birdT = 2.5 + Math.random() * 6; const f = 2300 + Math.random() * 1500, c = 2 + Math.random() * 4 | 0, up = Math.random() < .5 ? 1.35 : .76, far = .3 + Math.random() * .7; for (let i = 0; i < c; i++) tone(f * (1 + (i % 2) * .12), .09, 'sine', .1 * v * far, f * up, i * .14, env); }
  if (n > .5 && (frogT -= o.dt) < 0) { frogT = (o.farm > .2 ? 1 : 4) + Math.random() * 5; const f = 150 + Math.random() * 70, c = 2 + Math.random() * 3 | 0; for (let i = 0; i < c; i++) { tone(f, .13, 'sawtooth', .03 * v, f * 1.25, i * .24, env); noise(.1, .03 * v, 900, 4, i * .24, env); } }
  if (n > .5 && (dogT -= o.dt) < 0) { dogT = 25 + Math.random() * 40; for (const at of [0, .28, .9]) { tone(430, .12, 'sawtooth', .02 * v, 190, at, env); noise(.1, .03 * v, 700, 2, at, env); } }
}
