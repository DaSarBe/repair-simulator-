// 動作、狀況和環境音用真實錄音（snd/，見檔頭出處）；還沒載到、載不到，或沒有合適錄音的，用程式合成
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
  document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend?.().catch(() => {}) : wake()); wake(); decode();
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
// ===== 真實錄音 =====
let files = null; const clips = {}, busyT = {}, held = {};
export const clipsReady = () => Object.keys(clips);
// 標題畫面先下載，按開始（有聲音權限）才解碼
export const preload = () => files ||= ['env', 'fx'].map(n => import(`../snd/${n}.js`).then(m => m.default).catch(() => null));
async function decode() {
  const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer; let low = null; try { low = new OfflineAudioContext(1, 1, 24000); } catch {} // 用 24000Hz 解碼，記憶體只要一半
  for (const p of preload()) await Promise.all(Object.entries(await p || {}).map(async ([k, c]) => { try {
    if (c.p) { const a = new Int16Array(bytes(c.p)), b = ac.createBuffer(1, a.length, 24000), d = b.getChannelData(0); for (let i = 0; i < a.length; i++) d[i] = a[i] / 32768; clips[k] = { b, s: c.s.map(([o, n]) => [o / 24000, n / 24000]), last: -1 }; return; }
    const go = (x, buf) => new Promise((ok, no) => { const r = x.decodeAudioData(buf, ok, no); r?.catch?.(no); });
    clips[k] = { b: await (low ? go(low, bytes(c.m)).catch(() => go(ac, bytes(c.m))) : go(ac, bytes(c.m))), l: c.l };
  } catch {} }));
  files = [];
}
function voice(c, v, rate, to) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = c.b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(to); s.onended = () => g.disconnect(); return { s, g }; }
// 播一次。v 音量、vary 高低音隨機變化、gap 幾秒內不重播、at 幾秒後；沒有錄音就回傳 false
function play(k, { v = .5, vary = 0, gap = .04, at = 0, rate = 1, to = fx } = {}) {
  const c = clips[k]; if (!ac || !c) return false; const t = ac.currentTime; if (t < (busyT[k] || 0)) return true; busyT[k] = t + gap;
  const { s } = voice(c, v, rate * (1 + (Math.random() * 2 - 1) * vary), to); if (!c.s) { s.start(t + at); return true; }
  let i = Math.random() * c.s.length | 0; if (i === c.last) i = (i + 1) % c.s.length; c.last = i; s.start(t + at, ...c.s[i]); return true; // 同一段不連續出現兩次
}
// 一直按著的動作：每次呼叫就延長一點，停下來就淡掉
function hold(k, v, len = .24) {
  const c = clips[k]; if (!ac || !c) return false; const t = ac.currentTime; let h = held[k];
  if (!h) { h = held[k] = voice(c, v, 1, fx); h.s.loop = true; [h.s.loopStart, h.s.loopEnd] = c.l; h.s.start(t, c.l[0] + Math.random() * (c.l[1] - c.l[0])); h.t0 = t; }
  const d = Math.max(len, .4 - (t - h.t0)); h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(v, t); h.g.gain.setTargetAtTime(0, t + d, .03);
  clearTimeout(h.timer); h.timer = setTimeout(() => { if (held[k] === h) delete held[k]; try { h.s.stop(); } catch {} }, (d + .2) * 1000); return true;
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
  boot: () => { tone(1568, .55, 'square', .05); tone(784, .55, 'sine', .08); }, // 電動車開機的「嗶——」
  plug: () => { noise(.03, .2, 2400, 3); tone(520, .07, 'square', .06); tone(392, .5, 'sine', .07, 784, .2); }, // 插上充電線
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
  pour: () => { noise(.2, .14, 6000, .8); noise(.16, .06, 2600, 1.5); }, // 倒冷卻水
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
// 有錄音的換成錄音，載不到就照舊用合成的
const REAL = { clank: { v: .32, vary: .05 }, lift: { v: .5, gap: .6 }, hiss: { v: .24, gap: .5 }, crank: { v: .34, gap: 1.1 }, doorOpen: { v: .3 }, doorShut: { v: .5 }, horn: { v: .24, gap: .3 }, crash: { v: .7, vary: .06, gap: .15 }, coin: { v: .26, gap: .2 }, sad: { v: .36, gap: 1 }, slap: { v: .6, vary: .06 }, clang: { v: .5, vary: .08 }, meow: { v: .22, vary: .06, gap: .3 }, siren: { v: .3, gap: 3 } };
for (const [k, o] of Object.entries(REAL)) { const old = sfx[k]; sfx[k] = () => play(k, o) || old(); }
for (const [k, clip, v] of [['ratchet', 'bolt', .24], ['gun', 'gun', .26], ['spray', 'spray', .2]]) { const old = sfx[k]; sfx[k] = () => hold(clip, v) || old(); }
{ const old = sfx.step; sfx.step = (ground, k = 1) => play(ground === 'floor' ? 'stepFloor' : ground === 'grass' ? 'stepGrass' : 'stepRoad', { v: .13 * k, vary: .06 }) || old(ground, k); }
{ const old = sfx.bark; sfx.bark = () => play('dog', { v: .35, vary: .05, gap: 2.5 }) || old(); }
sfx.start = () => play('start', { v: .32, gap: 1, at: .25 }) || sfx.crank(); // 發動成功
// 早上開店拉鐵捲門。遊戲剛開始時檔案可能還在解碼，等它一下
sfx.shutter = (wait = 12) => { if (ac && !play('shutter', { v: .4, gap: 5 }) && wait) setTimeout(() => sfx.shutter(wait - 1), 250); };
// 輪胎尖叫：持續音，k 0~1
let sk = null;
export function screech(k) {
  if (!ac) return; const t = ac.currentTime;
  if (!sk) {
    if (!(k > 0)) return;
    if (clips.screech) { const c = clips.screech, h = voice(c, .0001, 1, fx); h.s.loop = true; [h.s.loopStart, h.s.loopEnd] = c.l; h.s.start(t, c.l[0] + Math.random()); sk = { g: h.g, all: [h.s], v: .2 }; } else {
    const g = ac.createGain(), f = ac.createBiquadFilter(), w = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    g.gain.value = .0001; g.connect(fx); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 3; f.connect(g); w.gain.value = .35; w.connect(f);
    const a = osc('sawtooth', w), b = osc('square', w); a.frequency.value = 870; b.frequency.value = 912; lfo.frequency.value = 17; depth.gain.value = 38; lfo.connect(depth); depth.connect(a.frequency); depth.connect(b.frequency); lfo.start();
    sk = { g, all: [a, b, lfo], v: .16 }; }
  }
  sk.g.gain.setTargetAtTime(k > 0 ? Math.min(1, k) * sk.v : .0001, t, .05);
  if (!(k > 0)) { const s = sk; sk = null; s.all.forEach(o => o.stop(t + .25)); setTimeout(() => s.g.disconnect(), 400); }
}
// 改裝排氣管的聲音：null | 'cannon' | 'twin' | 'whistle'
let exType = null, lastLoad = 0, popAt = 0;
export function exhaust(type) {
  type = type || null; if (type === exType) return; exType = type;
  if (eng) { const b = eng.flags; engine(false); engine(true, b); }
}
function osc(type, to) { const o = ac.createOscillator(); o.type = type; o.connect(to); o.start(); return o; }
// ===== 機車引擎（單缸，全部用程式合成）：怠速是一顆一顆的「噗噗噗」，催下去接成「噗————」 =====
const FIRE = 13; // 怠速每秒爆幾下
let pops = {};
function popLoop(miss) { // 一段 8 下爆發聲的迴圈；miss：火星塞壞掉，漏掉其中幾下
  return pops[miss] ??= (() => {
    const sr = ac.sampleRate, one = sr / FIRE, b = ac.createBuffer(1, Math.round(one * 8), sr), d = b.getChannelData(0); let seed = 7, low = 0;
    for (let i = 0; i < d.length; i++) {
      const n = Math.floor(i / one), t = (i - n * one) / sr, k = miss && (n === 2 || n === 5 || n === 6) ? .06 : [1, .86, .95, .82, 1, .9, .84, .93][n % 8];
      seed = (seed * 16807) % 2147483647; low += (seed / 1073741823.5 - 1 - low) * .16;
      d[i] = k * Math.min(1, t / .002) * Math.exp(-t / .016) * (Math.sin(6.2832 * (165 * t - 750 * t * t)) * .75 + low * 1.5);
    }
    return b;
  })();
}
// flags：{ plug 火星塞（漏拍）、slip 皮帶或普利珠（轉速高車不快）、oil 沒機油（金屬摩擦）、sport 進站（低沉有力）、
//          electric 電動車（改用馬達聲）、jerk 控制器壞（頓挫）、cut 接點壞（斷續）}
// 電動車：安靜、隨速度升高的「嗡」，沒有爆發聲
function motorVoice(flags) {
  const out = ac.createGain(), cut = ac.createGain(); out.gain.value = .0001; cut.connect(out).connect(fx); const all = [], made = o => (all.push(o), o);
  const part = (type, k, v) => { const g = ac.createGain(), o = made(osc(type, g)); g.gain.value = v; g.connect(cut); o.frequency.value = 110 * k; return [o.frequency, k]; };
  const tones = [part('sine', 1, 1), part('triangle', 2.01, .22), part('sine', 6.02, .07)];
  let next = 0;
  return { out, all, flags,
    set(rpm, load, t, level = 1) {
      const f = 110 + rpm * 430 + load * 40;
      for (const [q, k] of tones) q.setTargetAtTime(f * k, t, .09);
      out.gain.setTargetAtTime(level ? BIKE_VOL * .6 * (.12 + Math.min(1, rpm * 1.8) * .3 + load * .08) * level : .0001, t, .1);
      if (rpm > .06 && t >= next) {
        if (flags.jerk) { next = t + .28 + Math.random() * .12; cut.gain.setValueAtTime(.05, t); cut.gain.setValueAtTime(1, t + .13); }
        else if (flags.cut) { next = t + .8 + Math.random() * 1.2; cut.gain.setValueAtTime(0, t); cut.gain.setValueAtTime(1, t + .25 + Math.random() * .35); }
      }
    } };
}
function bikeVoice(flags) {
  if (flags.electric) return motorVoice(flags);
  const deep = flags.sport ? .8 : 1, loud = flags.sport ? 1.3 : 1; /* 進站：比老速克達低沉有力一點。老速克達兩個都是 1，聲音不變 */
  const out = ac.createGain(), cut = ac.createGain(); out.gain.value = .0001; cut.connect(out).connect(fx); const all = [], made = o => (all.push(o), o);
  if (!nb) noise(.01, .001);
  const pop = made(ac.createBufferSource()), pg = ac.createGain(); pop.buffer = popLoop(!!flags.plug); pop.loop = true; pop.connect(pg).connect(cut); pop.start();
  const f = ac.createBiquadFilter(), tg = ac.createGain(), am = ac.createGain(), depth = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 1.2; tg.gain.value = .0001; am.gain.value = .7; depth.gain.value = .3; f.connect(am).connect(tg).connect(cut);
  const a = made(osc('sawtooth', f)), b = made(osc('square', f)), lfo = made(osc('square', depth)); depth.connect(am.gain); a.frequency.value = FIRE * 3; b.frequency.value = FIRE * 2; lfo.frequency.value = FIRE;
  let metal = null;
  if (flags.oil) { const s = made(ac.createBufferSource()), q = ac.createBiquadFilter(), m = ac.createGain(), d = ac.createGain(), l = made(osc('sawtooth', d)); metal = { g: ac.createGain(), l }; s.buffer = nb; s.loop = true; q.type = 'bandpass'; q.frequency.value = 3100; q.Q.value = 7; m.gain.value = .5; d.gain.value = .5; d.connect(m.gain); l.frequency.value = FIRE; metal.g.gain.value = .0001; s.connect(q).connect(m).connect(metal.g).connect(cut); s.start(0, Math.random()); }
  let missAt = 0;
  return { out, all, flags,
    // rpm 0（怠速）～1（催到底）；load 油門；t 幾點做到；level 音量倍數
    set(rpm, load, t, level = 1) {
      const fire = (FIRE + rpm * 47) * deep, on = Math.min(1, rpm * 2.2);
      pop.playbackRate.setTargetAtTime(Math.min(2.6, fire / FIRE), t, .06); pg.gain.setTargetAtTime(1 - on * .72, t, .06);
      a.frequency.setTargetAtTime(fire * 3, t, .06); b.frequency.setTargetAtTime(fire * 2.01, t, .06); lfo.frequency.setTargetAtTime(fire, t, .06);
      f.frequency.setTargetAtTime((420 + rpm * 1100 + load * 300) * deep, t, .08); tg.gain.setTargetAtTime(on * (.34 + load * .16), t, .06);
      if (metal) { metal.g.gain.setTargetAtTime(.55 + rpm * .35, t, .08); metal.l.frequency.setTargetAtTime(fire, t, .06); }
      out.gain.setTargetAtTime(level ? BIKE_VOL * loud * (.85 + load * .15) * level : .0001, t, .08);
      if (flags.plug && rpm > .12 && t >= missAt) { missAt = t + .16 + Math.random() * .32; cut.gain.setValueAtTime(.08, t); cut.gain.setValueAtTime(1, t + .05 + Math.random() * .06); }
    } };
}
const BIKE_VOL = .15;
// 客人騎車進出、試發動時的短短一段。kind：'in' 進來（催一下再回怠速）、'out' 騎走（越催越遠）、'test' 發動試聽
let blip = null;
export function bikeBlip(flags = {}, kind = 'test', vol = 1) {
  if (!ac || !(vol > 0)) return; blip?.(); if (flags.electric && kind === 'test') sfx.boot(); const v = bikeVoice(flags), t = ac.currentTime, dur = kind === 'test' ? 2.4 : 2.9;
  const plan = kind === 'in' ? [[0, .45, .6], [1.1, .3, .2], [2, 0, 0]] : kind === 'out' ? [[0, 0, 0], [.35, .55, 1], [1.5, .75, .8]] : [[0, 0, 0], [.8, .8, 1], [1.5, 0, 0]];
  plan.forEach(([at, rpm, load], i) => { const end = plan[i + 1]?.[0] ?? dur - .35; for (let s = at; s < end; s += .1) v.set(rpm, load, t + s, vol); });
  v.out.gain.setTargetAtTime(.0001, t + dur - .35, .09); v.all.forEach(o => o.stop(t + dur + .2));
  const stop = blip = () => { v.all.forEach(o => { try { o.stop(); } catch {} }); v.out.disconnect(); if (blip === stop) blip = null; };
  v.all[0].onended = stop;
}
export function engine(on, bike) {
  if (!ac) return;
  if (on && !eng && bike) { blip?.(); const v = bikeVoice(bike); eng = { bike: v, flags: bike, all: v.all, g: v.out }; }
  else if (on && !eng) {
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
  if (!eng) return;
  if (eng.bike) { const o = eng.flags, rpm = o.slip ? Math.min(1, Math.max(k * 1.7, load * .92)) : Math.min(1, k * .78 + load * .22); return eng.bike.set(rpm, load, ac.currentTime, alive ? 1 : 0); }
  const f = 38 + k * 95, t = ac.currentTime, big = exType === 'cannon';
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
let bed = null, birdT = 2, frogT = 3, dogT = 20, passT = 0, wasCar = 0, templeT = 1, bapuT = -1;
// 錄音的底噪：同一段用兩種速度疊著放，聽不出在重複
function real(k) { const c = clips[k]; if (!c) return null; const g = ac.createGain(); g.gain.value = 0; g.connect(env); for (const r of [1, .87]) { const h = voice(c, .6, r, g); h.s.loop = true; [h.s.loopStart, h.s.loopEnd] = c.l; h.s.start(0, c.l[0] + Math.random() * 2); } return g.gain; }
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
// o：{ hour 幾點, temple 0~1 離廟多近, sc 經過的是不是機車, on 有沒有在玩, indoor 在車廠裡, night 0~1, sea 0~1 離海多近, farm 0~1 離魚塭多近, car 0~1 旁邊有沒有車經過, dt }
export function ambient(o) {
  if (!ac || !env || ac.state !== 'running') return; if (!bed) { if (!o.on) return; makeBed(); }
  const t = ac.currentTime, out = o.on ? o.indoor ? .4 : 1 : 0, set = (p, v, k = .5) => p.setTargetAtTime(v, t, k), n = o.night;
  for (const k of ['cricket', 'sea', 'pond']) bed['r' + k] ||= real(k);
  const on = (k, v) => bed['r' + k] && set(bed['r' + k], v), R = clips;
  set(bed.town, out * (R.bird ? .34 : .5) * (1 - n * .5) * (1 - o.sea * .7)); set(bed.leaf, out * (.05 + o.sea * .03)); set(bed.car, out * o.car * (R.car ? .25 : .7), .15); set(bed.sea, out * o.sea * (R.sea ? .4 : 1.1)); set(bed.foam, out * o.sea * (R.sea ? .03 : .18)); set(bed.pump, out * o.farm * (R.pond ? 0 : .22)); set(bed.bug, R.cricket ? 0 : out * n * .07 * (1 - o.sea * .6));
  on('cricket', out * n * .1 * (1 - o.sea * .6)); on('sea', out * o.sea * .5); on('pond', out * o.farm * .35);
  passT -= o.dt; const near = o.car > .12 && wasCar <= .12; wasCar = o.car; if (!o.on) return;
  const v = out * (o.quiet ? .4 : 1), say = (k, vol, vary = .06) => play(k, { v: vol * v, vary, to: env });
  if (near && passT < 0 && say(o.sc ? 'scooter' : 'car', .4)) passT = 4;
  if (n < .5 && (birdT -= o.dt) < 0) {
    if (say('bird', .05 + Math.random() * .07, .05)) birdT = 8 + Math.random() * 14;
    else { birdT = 2.5 + Math.random() * 6; const f = 2300 + Math.random() * 1500, c = 2 + Math.random() * 4 | 0, up = Math.random() < .5 ? 1.35 : .76, far = .3 + Math.random() * .7; for (let i = 0; i < c; i++) tone(f * (1 + (i % 2) * .12), .09, 'sine', .1 * v * far, f * up, i * .14, env); }
  }
  if (n > .5 && (frogT -= o.dt) < 0) {
    const close = o.farm > .2; if (say('frog', close ? .2 : .07, .08)) frogT = (close ? 3.2 : 6) + Math.random() * 6;
    else { frogT = (close ? 1 : 4) + Math.random() * 5; const f = 150 + Math.random() * 70, c = 2 + Math.random() * 3 | 0; for (let i = 0; i < c; i++) { tone(f, .13, 'sawtooth', .03 * v, f * 1.25, i * .24, env); noise(.1, .03 * v, 900, 4, i * .24, env); } }
  }
  if (n > .5 && (dogT -= o.dt) < 0) { dogT = 25 + Math.random() * 40; if (!say('dog', .1)) for (const at of [0, .28, .9]) { tone(430, .12, 'sawtooth', .02 * v, 190, at, env); noise(.1, .03 * v, 700, 2, at, env); } }
  // 台灣味：廟口的鑼鼓走近才聽得到；叭噗車一個下午經過一次
  if (o.temple > .05 && o.hour > 8 && o.hour < 21 && (templeT -= o.dt) < 0) { templeT = 14 + Math.random() * 16; say('temple', .35 * o.temple, .02); }
  if (o.hour < 13) bapuT = -1; else if (o.hour < 17 && !o.sea) { if (bapuT === -1) bapuT = 5 + Math.random() * 150; else if (bapuT > 0 && (bapuT -= o.dt) <= 0) { bapuT = 0; say('bapu', .4, 0); } }
}
