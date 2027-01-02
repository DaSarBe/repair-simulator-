// 小弟：前半是純邏輯（徵人、等級、修車結果、薪水、台詞），後半是場景裡的人物
import * as THREE from 'three';
import { KINDS } from './data.js';
import { MAT } from './car.js';
import { wear, seedOf } from './people.js';
import { mesh, std, rbox, canvasTex, fitText, FONT, TAU } from './util.js';

export const AD_COST = 300;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const at = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
const r50 = n => Math.round(n / 50) * 50;

// ---------- 資料 ----------
// speed：手腳快慢；care：細心（越高越少出包）；drive：開車交車（越高越快、越不會撞）
export const QUIRKS = [
  { id: 'chat', name: '手很快但愛聊天', text: '轉螺絲像在打鼓，嘴巴轉得比螺絲還快。', speed: 1.15, care: .85, drive: 1 },
  { id: 'cat', name: '很細心但怕貓', text: '每顆螺絲都檢查兩次，看到貓就整個人僵住。', speed: .92, care: 1.35, drive: 1 },
  { id: 'pocket', name: '螺絲都放口袋', text: '走路叮叮噹噹，洗衣機已經壞兩台。', speed: 1.06, care: .8, drive: 1 },
  { id: 'phone', name: '一直滑手機', text: '修車是副業，主業是看短影片。', speed: .85, care: .9, drive: .95 },
  { id: 'strong', name: '力氣太大', text: '鎖螺絲鎖到螺絲求饒，開車門像在拔蘿蔔。', speed: 1.18, care: .75, drive: .9 },
  { id: 'luck', name: '迷信要看時辰', text: '吉時不到不拆輪子，吉時一到手腳很穩。', speed: .9, care: 1.15, drive: 1 },
  { id: 'nap', name: '午睡一定要睡', text: '中午天塌下來也要瞇一下，睡飽了很清醒。', speed: .93, care: 1.15, drive: 1 },
  { id: 'sing', name: '愛唱歌', text: '邊修邊飆高音，飆到忘記剛剛拆到哪。', speed: 1.04, care: .92, drive: 1 },
  { id: 'clean', name: '超愛乾淨', text: '引擎室要擦到能照鏡子，客人很感動，時間很不感動。', speed: .83, care: 1.3, drive: .95 },
  { id: 'lost', name: '方向感很差', text: '車修得不錯，開去還的時候常常先環島。', speed: 1.02, care: 1.05, drive: .6 },
  { id: 'racer', name: '以前跑過外送', text: '巷子比里長還熟，交車快得像送熱湯。', speed: 1, care: .93, drive: 1.35 },
  { id: 'slow', name: '慢工出細活', text: '做一台車像在雕佛像。', speed: .82, care: 1.4, drive: .9 },
];
const NATURES = ['honest', 'greedy', 'naughty'];
const HINTS = {
  honest: ['講話的時候眼睛直直看著你', '路上撿到十塊錢還問是誰的', '連自己遲到三分鐘都要自首'],
  greedy: ['面試一直偷瞄收銀機', '第一句話是問有沒有年終', '算零錢的速度快得很可疑'],
  naughty: ['笑起來嘴角歪一邊', '剛坐下就把你的椅子調低了', '問昨天在幹嘛，只回「沒有啊」'],
};
// [綽號, 長髮]：原創，不跟客人撞名
const NAMES = [['阿明'], ['扳手哥'], ['阿弟仔'], ['小黑'], ['阿財'], ['螺絲妹', 1], ['阿雄'], ['大頭'], ['阿珠', 1], ['小馬'], ['阿義'], ['肉圓'], ['阿霞', 1], ['機油仔'], ['阿豪'], ['菜頭'], ['阿琴', 1], ['番薯'], ['阿旺'], ['小鳳', 1], ['黑輪'], ['阿國'], ['米血'], ['阿芬', 1], ['竹竿'], ['阿坤'], ['布丁', 1], ['阿德'], ['貢丸'], ['阿梅', 1], ['柚子姐', 1], ['阿龍'], ['西瓜皮'], ['阿樂'], ['小辣椒', 1], ['阿源'], ['粉圓'], ['鐵牛'], ['阿雯', 1], ['花生'], ['阿忠'], ['九層塔']];
const HELLO = {
  chat: '老闆好！我手很快，順便跟你講，我昨天那個鄰居喔，講到哪了？',
  cat: '我做事很仔細。請問……你們店裡有沒有養貓？',
  pocket: '履歷我有帶，等一下，被螺絲卡在口袋裡了。',
  phone: '你好你好，等我一下，這支影片剩十秒。',
  strong: '我力氣很大喔。啊，你的門把借我的時候就這樣了。',
  luck: '我翻過農民曆，今天宜面試、忌殺價。',
  nap: '什麼都可以配合，只有中午那一覺不行。',
  sing: '老闆，面試可以用唱的嗎？啊～～我想上班～～',
  clean: '你這張桌子，我可以先擦一下再坐嗎？',
  lost: '不好意思遲到了，我從隔壁走過來，走了四十分鐘。',
  racer: '你說地址，我閉著眼睛都到。開車當然是睜開的啦。',
  slow: '我、做、事，比較，實在。',
};
const SHIRTS = [0xd9483b, 0x3b78c4, 0xf6c927, 0x37b3a5, 0xe9418b, 0xf1f1ec, 0x6b57a8, 0xf0642c];
const PANTS = [0x3b4a63, 0x33363c, 0x5b3f75, 0x35506e];
const HAIRS = [0x1b1512, 0x2a1712, 0x4a2a22, 0x9a6a2a];

// ---------- 徵人 ----------
export function rollApplicants(day, { rnd = Math.random, taken = [], n } = {}) {
  n ??= 1 + (rnd() < .5 ? 1 : 0);
  const used = new Set(taken), out = [];
  for (let i = 0; i < n; i++) {
    let pool = NAMES.filter(a => !used.has(a[0]));
    if (!pool.length) pool = NAMES.map(a => [a[0] + day + '號', a[1]]).filter(a => !used.has(a[0]));
    if (!pool.length) break;
    const [name, long] = at(pool, rnd), q = at(QUIRKS, rnd), skill = Math.round((.9 + rnd() * .22) * 100) / 100;
    used.add(name);
    const score = (q.speed * q.care * skill + (q.drive - 1) * .3 - .78) / .55;
    out.push({
      id: `c${day}-${i}-${Math.floor(rnd() * 1e6).toString(36)}`, name, day, exp: 0, mood: 1, bay: null, doing: '', learn: {}, skill,
      look: { shirt: at(SHIRTS, rnd), pants: at(PANTS, rnd), hair: at(HAIRS, rnd), ...(long ? { long: 1 } : rnd() < .2 ? { perm: 1 } : {}), ...(rnd() < .25 ? { hat: at(SHIRTS, rnd) } : {}) },
      quirk: { ...q }, nature: at(NATURES, rnd), wage: cl(r50(400 + cl(score, 0, 1) * 950 + rnd() * 150), 400, 1500), hello: HELLO[q.id],
    });
  }
  return out;
}
// 個性只給模糊的暗示，同一個人每次看到的一樣
export function hintOf(m) {
  const h = HINTS[m.nature] || HINTS.honest;
  return h[[...String(m.id) + m.name].reduce((s, c) => s + c.charCodeAt(0), 0) % h.length];
}

// ---------- 等級 ----------
const LV = [[0, '學徒'], [40, '半桶師'], [100, '二手'], [190, '師傅'], [320, '廠長候選']];
export function levelOf(exp = 0) {
  let i = LV.length - 1;
  while (i > 0 && exp < LV[i][0]) i--;
  return { lv: i + 1, name: LV[i][1], from: LV[i][0], next: LV[i + 1]?.[0] ?? null };
}

// 日薪隨等級漲：Lv5 是剛進來的兩倍
export const wageOf = m => r50(m.wage * (1 + .25 * (levelOf(m.exp).lv - 1)));

// ---------- 修一台車 ----------
const BASE = [80, 66, 52, 40, 31], ERR = [.45, .29, .17, .09, .04];
const WEIGHT = { loose: .35, wrong: .2, used: .2, dent: .25 };
const ENGINE = ['plug', 'battery', 'radiator', 'hose', 'air'];
const kindOf = id => id.replace(/\d+$/, '').replace(/^wheel$/, 'tire');

// 回傳 { time 秒, mistakes, gain }。犯過的錯會記在 member.learn（下次機率下降）；經驗請呼叫端 member.exp += gain
export function plan(member, job = {}, up = {}, rnd = Math.random) {
  const faults = job.faults || [], kinds = job.kinds || faults.map(kindOf), q = member.quirk || {};
  const i = levelOf(member.exp).lv - 1, mood = cl(member.mood ?? 1, .15, 1.2), sour = mood < .4, skill = member.skill ?? 1, has = k => kinds.includes(k), engine = kinds.some(k => ENGINE.includes(k));
  let time = BASE[i] * (1 + .12 * Math.max(0, faults.length - 1)) / ((q.speed || 1) * skill * (.7 + .3 * mood)) * (.93 + rnd() * .14);
  if (up.gun) time *= .9;
  if (up.comp) time *= .95;
  if (up.changer && has('tire')) time *= .88;
  if (up.crane && engine) time *= .88;
  time = Math.round(Math.max(18, time * (sour ? 1.35 : 1)));

  const careful = (q.care || 1) * skill * (.55 + .45 * Math.min(1, mood));
  const learn = member.learn ||= {};
  const weights = {
    loose: WEIGHT.loose * (up.torque ? .7 : 1),
    wrong: faults.length ? WEIGHT.wrong * (up.scan ? .5 : 1) : 0,
    used: faults.length ? WEIGHT.used : 0,
    dent: job.wait ? 0 : WEIGHT.dent / (q.drive || 1),
  };
  const full = Object.values(WEIGHT).reduce((a, b) => a + b);
  for (const t in weights) weights[t] *= .75 ** Math.min(4, learn[t] || 0);
  const mistakes = [];
  const draw = p => {
    const types = Object.keys(weights).filter(t => weights[t] && !mistakes.some(m => m.type === t)), sum = types.reduce((s, t) => s + weights[t], 0);
    if (!sum || rnd() >= Math.min(.8, p * sum / full)) return false;
    let x = rnd() * sum;
    const type = types.find(t => (x -= weights[t]) <= 0) || types[types.length - 1];
    mistakes.push(type === 'dent' ? { type, amount: Math.round(8 + rnd() * 20 / (q.drive || 1)) } : { type, part: faults.length ? at(faults, rnd) : null });
    return true;
  };
  const p = ERR[i] / careful * (sour ? 1.8 : 1);
  if (draw(p)) draw(p * .25);
  for (const m of mistakes) learn[m.type] = (learn[m.type] || 0) + 1;
  return { time, mistakes, gain: 10 + 5 * Math.max(0, faults.length - 1) };
}

// ---------- 錢 ----------
export const overtime = m => r50(wageOf(m) * .5);   // 晚上把風的加班費
export const hushFee = m => r50(wageOf(m) * .4);    // 貪心小弟要的封口費

// 每天早上發薪。不扣錢，扣款由呼叫端照 paid 處理；心情直接改在 member 上
// paid 是今天該發的總額（含付不出來的，呼叫端用 cash() 扣，不夠的自動記欠款）；debt 是牆上還欠多少
export function pay(crew, money, debt = 0) {
  let paid = 0;
  const unpaid = [], events = [];
  for (const m of crew) {
    const mood = m.mood ?? 1, wage = wageOf(m);
    paid += wage;
    if (money >= paid && !(m.owed && debt > 0)) {
      m.owed = false;
      m.mood = Math.max(mood, Math.round(Math.min(1, mood + .3) * 100) / 100);
      if (mood < .65) events.push({ id: m.id, text: `${m.name}領到薪水，臉終於不臭了。` });
    } else {
      m.owed = true; // 欠薪：發清以前心情回不來
      m.mood = Math.round(Math.max(.15, mood - .3) * 100) / 100;
      unpaid.push(m.id);
      events.push({ id: m.id, text: `${m.name}今天沒領到薪水，臉臭得像沒洗的抹布。` });
    }
  }
  return { paid, unpaid, events };
}

// 廢料箱：壞零件當廢鐵賣
export const scrapPrice = (kind, up = {}) => Math.round((KINDS[kind]?.cost || 0) * (kind === 'tire' && up.changer ? .2 : .12));
export const scrapValue = (scrap, up) => Object.entries(scrap || {}).reduce((s, [k, n]) => s + scrapPrice(k, up) * n, 0);

// ---------- 台詞 ----------
const LINES = {
  greet: ['歡迎光臨！車子哪裡不舒服？', '來喔來喔，坐一下，我幫你看。', '你好，老闆在忙，我也很厲害啦。', '哎呀這台車，我一看就知道它有心事。'],
  start: ['收到！這台交給我。', '好，開工。扳手，我們走。', '我先拜一下引擎，再開始拆。', '看我的，一下子就好。大概啦。'],
  work: ['這顆螺絲跟我有仇。', '左鬆右緊、左鬆右緊……啊我的左邊在哪？', '裡面怎麼有一顆滷蛋？', '快好了快好了，剛剛也是這樣講。', '誰把十號套筒拿走的？喔，在我手上。'],
  done: ['老闆！修好了，來驗收一下！', '這台好了，你看一下，不看我等等就開走囉。', '完工！快來稱讚我。', '老闆，請驗收。我手都不敢放開。'],
  auto: ['等不到你，我自己開去交了喔。', '老闆你很忙齁，車我先還人家了。', '客人一直看手錶，我就先交車啦。'],
  praise: ['嘿嘿，老闆你講話很中聽。', '再多講一點，我今天可以多修一台。', '我要把這句話錄下來給我媽聽。'],
  scold: ['好啦，我下次注意。', '是螺絲先動手的。', '我有在反省了，你看我的眼神。', '老闆你小聲一點，客人以為你在唱戲。'],
  late: ['老闆，薪水是不是迷路了？', '我的肚子說它有看到今天沒發薪。', '沒關係，我喝空氣就飽了。（臉很臭）'],
  sour: ['薪水沒看到，事情倒是很多。', '修啦修啦，反正是做功德。', '老闆，你的良心是不是也送修了？', '我動作慢，因為我的薪水也很慢。', '車自己修自己啦，它又沒欠我錢。'],
  swapHonest: ['老闆，你剛剛拆人家的零件，我有看到喔。', '這樣不行啦！我阿嬤知道會拿藤條。', '我眼睛很乾淨，看不得這種事。裝回去好不好？'],
  swapGreedy: ['我什麼都沒看到。不過失憶很貴喔，{fee} 塊。', '老闆，這種事是不是應該分紅？{fee} 就好。', '我的嘴巴有投幣孔，投 {fee} 塊就關起來。'],
  swapNaughty: ['老闆好手法，下次教我。', '嘿嘿，我幫你看著門口，客人的事我不知道。', '換得好，那顆舊的還可以拿來墊桌腳。'],
  lookout: ['你專心弄，有人我就打暗號。', '左邊沒人，右邊沒人，上面有一隻壁虎。', '加班費有算齁？那我眼睛睜大一點。', '我假裝在等垃圾車。'],
  meow: ['喵！喵嗚！（老闆快躲啦）', '喵～喵～（有人來了喔）', '喵喵喵！（我學貓很像吧）'],
  runaway: ['老闆保重！我先閃！', '我突然想到瓦斯沒關！', '我不認識這個人！（邊跑邊喊）'],
  sorry: ['老闆歹勢啦，昨天腳自己跑走的。蛋餅給你。', '這份飯糰加蛋，請收下我的愧疚。', '下次我一定陪你到最後，大概陪到倒數第二。'],
  cheer: ['老闆加油！物理學站在你這邊！', '砍下去！啊不是，敲下去！', '你是最棒的！輸了薪水還是要發喔！', '左邊！左邊！你的左邊啦！'],
  umbrella: ['老闆接住！啊，拿到雨傘了。', '劍來了！喔這是掃把，先擋著用。', '我幫你拿了傘，打贏順便遮太陽。'],
};
const QWORK = {
  chat: '我跟你講，隔壁早餐店的貓昨天……', cat: '剛剛那是貓叫嗎？不要嚇我。', pocket: '奇怪，少一顆。（口袋噹啷）', phone: '再看一支就修，真的。', strong: '我只是輕輕轉，它自己斷的。', luck: '等一下，吉時還有三分鐘。',
  nap: '中午快到了沒？枕頭在呼喚我。', sing: '螺～絲～啊～你別走～', clean: '這裡有灰塵，我受不了。', lost: '這台要開去哪？東邊是哪邊？', racer: '修快一點，我想出去兜風。', slow: '急什麼，螺絲也需要感情。',
};
export function lines(member, kind, rnd = Math.random, electric = false) {
  let list = (member?.mood ?? 1) < .4 && ['greet', 'start', 'work', 'done'].includes(kind) ? LINES.sour : LINES[kind];
  if (electric && list) list = list.filter(t => !/引擎|機油|火星塞|排氣/.test(t)); /* 電動車 */
  if (!list) return '';
  const own = kind === 'work' && QWORK[member?.quirk?.id];
  return at(own ? [...list, own, own] : list, rnd).replace('{fee}', hushFee(member?.wage ? member : { wage: 600 }));
}

// ---------- 場景人物 ----------
const SUITS = [0x2a5f9e, 0x3f6b52, 0x8a4a2a, 0x4b5563, 0x7a3350];
const KEEP = new Set(Object.values(MAT)); // 共用材質不能丟

function makeSign() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const mat = new THREE.SpriteMaterial({ transparent: true, toneMapped: false, depthWrite: false, fog: false }), s = new THREE.Sprite(mat);
  s.center.set(.5, 0); s.visible = false; s.renderOrder = 9;
  return {
    s,
    draw(name, text) {
      const size = 40, font = `800 ${size}px "Noto Sans TC",${FONT}`, max = 440;
      g.font = font;
      const rows = [''];
      for (const ch of text) {
        const last = rows.length - 1;
        // 標點不放行首
        if (g.measureText(rows[last] + ch).width > max && !'，。！？、…）」～'.includes(ch)) rows.push(ch); else rows[last] += ch;
      }
      const w = Math.ceil(Math.max(150, ...rows.map(r => g.measureText(r).width))) + 56, h = rows.length * 50 + 70;
      c.width = w; c.height = h + 22;
      g.fillStyle = '#fff'; g.strokeStyle = '#16202c'; g.lineWidth = 6; g.lineJoin = 'round';
      g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 20); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(w / 2 - 16, h - 7); g.lineTo(w / 2, h + 17); g.lineTo(w / 2 + 16, h - 7); g.fill(); g.stroke();
      g.fillRect(w / 2 - 13, h - 11, 26, 5);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#1556a6'; g.font = `800 28px "Noto Sans TC",${FONT}`; g.fillText(name, w / 2, 32);
      g.fillStyle = '#16202c'; g.font = font; rows.forEach((r, i) => g.fillText(r, w / 2, 76 + i * 50));
      mat.map?.dispose();
      mat.map = new THREE.CanvasTexture(c); mat.map.colorSpace = THREE.SRGBColorSpace; mat.needsUpdate = true;
      s.scale.set(c.width * .0032, c.height * .0032, 1);
    },
    dispose() { mat.map?.dispose(); mat.dispose(); },
  };
}

export function makeWorker({ scene, makePerson, member }) {
  const pid = seedOf(member.crewId || member.id), seed = [...String(member.id)].reduce((s, c) => s + c.charCodeAt(0), 0), suit = SUITS[seed % SUITS.length];
  const look = { ...member.look, shirt: suit, pants: suit }, man = makePerson(look), f = look.fat ? 1.35 : 1;
  const root = new THREE.Group(), body = man.g; root.add(body);

  // makePerson 的腿沒有膝蓋，蹲不下去：藏起來換成兩節的
  const kids = [...body.children], oldLegs = kids.filter(o => o.isGroup && Math.abs(o.position.y - .78) < .01), arms = kids.filter(o => o.isGroup && Math.abs(o.position.y - 1.28) < .01);
  const cloth = std(suit, .9), shoe = std(0x1b1c1e, .7), yel = std(0xffd83a, .6), metal = std(0xc7ced4, .35, .7), dark = std(0x20242b, .5);
  const legs = [-1, 1].map(s => {
    const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(s * .1 * f, .78, 0); knee.position.y = -.37; hip.add(knee);
    mesh(rbox(.15 * f, .42, .17, .05), cloth, 0, -.185, 0, hip);
    mesh(rbox(.14 * f, .39, .16, .05), cloth, 0, -.175, 0, knee); mesh(rbox(.15, .09, .27, .03), shoe, 0, -.365, .05, knee);
    return { hip, knee };
  });
  oldLegs.forEach(l => l.visible = false);
  // 上半身整組掛在腰上，才能彎腰
  const upper = new THREE.Group(); upper.position.y = .78;
  for (const o of kids) if (!oldLegs.includes(o)) { o.position.y -= .78; upper.add(o); }
  body.add(upper, ...legs.map(l => l.hip));

  // 連身服：腰帶、拉鍊、反光條、胸前名牌
  const front = .125 * f + .006;
  mesh(rbox(.43 * f, .07, .26 * f, .02), dark, 0, .02, 0, upper);
  mesh(rbox(.022, .5, .012, .004), metal, 0, .3, front, upper);
  mesh(rbox(.425 * f, .035, .255 * f, .012), yel, 0, .2, 0, upper);
  const tagTex = canvasTex(128, 56, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#d2281f'; g.fillRect(0, 0, w, 9);
    g.fillStyle = '#16202c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, member.name, w / 2, 33, w - 10, 40, 800);
  });
  const tagMat = new THREE.MeshBasicMaterial({ map: tagTex }), tag = new THREE.Mesh(new THREE.PlaneGeometry(.16, .07), tagMat);
  tag.position.set(.1 * f, .39, front + .004); upper.add(tag);

  wear(man, null, { look, seed: pid, at: root }); // 半寫實模型，載不到就維持方塊人

  // 道具（人物面向 +z，arms[0] 是右手）
  const hand = arm => { const g = new THREE.Group(); g.position.y = -.56; arm.add(g); g.visible = false; return g; };
  const wrench = hand(arms[0]);
  mesh(rbox(.035, .3, .025, .008), metal, 0, -.1, 0, wrench); mesh(rbox(.1, .08, .03, .015), metal, 0, -.27, 0, wrench);
  const phone = hand(arms[0]);
  mesh(rbox(.09, .16, .016, .008), dark, .03, -.03, .03, phone);
  const screen = new THREE.MeshBasicMaterial({ color: 0x9fe0ff });
  mesh(rbox(.074, .13, .004, .002), screen, .03, -.03, .019, phone);
  const stick = std(0xa8743a, .9), straw = std(0xd9b26a, 1), box = std(0xd2281f, .8);
  man.ready?.then(M => { // 工具改拿在模型手上，名牌別到胸前
    if (!M) return; for (const o of [wrench, phone]) { M.bones.hand_r.add(o); o.position.set(0, .09, 0); o.rotation.set(Math.PI, 0, 0); }
    root.updateMatrixWorld(true); const chest = M.bones.spine_03, p = body.worldToLocal(chest.getWorldPosition(new THREE.Vector3())); tag.position.set(p.x + .085, p.y + .07, p.z + .2); tag.rotation.set(0, 0, 0); body.add(tag); tag.visible = true; body.updateMatrixWorld(true); chest.attach(tag); api.M = M;
  });
  const broom = new THREE.Group(); root.add(broom); broom.visible = false;
  mesh(rbox(.035, 1.15, .035, .012), stick, 0, .62, 0, broom); mesh(rbox(.36, .14, .1, .02), straw, 0, .07, 0, broom);
  const crate = new THREE.Group(); root.add(crate); crate.visible = false;
  mesh(rbox(.4, .34, .32, .02), box, 0, .17, -.02, crate); mesh(rbox(.42, .04, .34, .01), yel, 0, .2, -.02, crate);

  const bub = makeSign(), zs = makeSign(); root.add(bub.s, zs.s);
  zs.draw('呼', 'Z z z'); zs.s.scale.multiplyScalar(.7);

  root.position.set(0, .07, 0); scene.add(root);
  let path = [], done = null, job = null, left = 0, clock = seed % 7;

  const api = {
    member, g: root, pos: root.position,
    get moving() { return path.length > 0; },
    get job() { return job; },
    // points：[{x,z}]，照順序走直線；到了呼叫 done。再呼叫一次會蓋掉舊路徑和舊 done
    goTo(points, cb) {
      path = [...(Array.isArray(points) ? points : [points])]; done = cb || null;
      if (!path.length) { const d = done; done = null; d?.(); }
    },
    // yaw 就是 rotation.y：面向 (sin yaw, cos yaw)。要看某點：face(Math.atan2(x - pos.x, z - pos.z))
    face(yaw) { root.rotation.y = yaw; },
    work(kind = null) { job = kind; },
    bubble(text, sec = 3) {
      left = text ? sec : 0; bub.s.visible = !!text;
      if (text) bub.draw(member.name, text);
    },
    tick(dt, t = (clock += dt)) {
      let moving = false;
      if (path.length) {
        const p = path[0], dx = p.x - root.position.x, dz = p.z - root.position.z, d = Math.hypot(dx, dz), step = 1.9 * (.7 + .3 * cl(member.mood ?? 1, .15, 1.2)) * ((member.mood ?? 1) < .4 ? .7 : 1) * dt;
        if (d <= step) {
          root.position.x = p.x; root.position.z = p.z; path.shift();
          if (!path.length) { const cb = done; done = null; cb?.(); }
        } else {
          root.position.x += dx / d * step; root.position.z += dz / d * step;
          const e = ((Math.atan2(dx, dz) - root.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI;
          root.rotation.y += e * Math.min(1, dt * 12);
        }
        moving = true;
      }
      if (left > 0 && (left -= dt) <= 0) bub.s.visible = false;
      const pose = moving ? null : job, talking = left > 0;
      man.tick(t, moving, talking && !pose);

      // 每格從站姿開始算
      let hipY = .78, lean = 0, twist = 0, side = 0, headX = 0, headY = 0, thigh = null, shin = 0;
      const set = (i, x, z) => { arms[i].rotation.x = x; if (z !== undefined) arms[i].rotation.z = z; };
      set(0, arms[0].rotation.x, -.1); set(1, arms[1].rotation.x, .1);
      if (pose === 'wrench') {
        hipY = .42; thigh = -1.5; shin = .45; lean = .32; headX = .15;
        set(0, -1.45 + Math.sin(t * 9) * .3, .15); set(1, -1.05, -.15);
      } else if (pose === 'engine') {
        lean = .72 + Math.sin(t * 1.4) * .08; headX = -.25; headY = Math.sin(t * .9) * .35;
        set(0, -1.25 + Math.sin(t * 5) * .18, .1); set(1, -.95, .05);
      } else if (pose === 'phone') {
        headX = .42; set(0, -1.05 + Math.sin(t * 6) * .03, .3); set(1, -.85, -.35);
      } else if (pose === 'sleep') {
        hipY = .42; thigh = -1.55; shin = 0; lean = .1; headX = .45 + Math.sin(t * 1.7) * .15; side = .08;
        set(0, -.55, .05); set(1, -.55, -.05); man.head.rotation.z = .22;
      } else if (pose === 'clean') {
        lean = .22; twist = Math.sin(t * 3.2) * .3; headX = .25; set(0, -.85, .35); set(1, -.6, -.4);
      } else if (pose === 'lookout') {
        headY = Math.sin(t * 2.1) * .9; twist = Math.sin(t * 2.1 - .5) * .25; set(1, -2.5, -.55);
      } else if (pose === 'cheer') {
        const k = Math.abs(Math.sin(t * 7)); hipY = .78 + k * .07; set(0, -2.9 + k * .4, -.35); set(1, -2.9 + k * .4, .35); headX = -.15;
      }
      upper.position.y = hipY + (moving ? Math.abs(Math.sin(t * 9)) * .02 : 0);
      upper.rotation.set(lean, twist, side); man.head.rotation.x = headX; man.head.rotation.y = headY;
      legs.forEach((l, i) => {
        l.hip.position.y = hipY;
        l.hip.rotation.x = thigh ?? oldLegs[i].rotation.x;
        l.knee.rotation.x = thigh === null ? (moving ? Math.max(0, Math.sin(t * 9 + i * Math.PI)) * .5 : 0) : shin - thigh;
      });
      if (pose && api.M) man.strike({ lean, twist, side, head: [headX, headY, pose === 'sleep' ? .22 : 0], ...(thigh === null ? {} : { thigh, shin: pose === 'wrench' ? .3 : 0, spread: pose === 'wrench' ? .45 : .2 }), arms: [0, 1].map(i => [arms[i].rotation.x, arms[i].rotation.z, pose === 'phone' ? .9 : pose === 'wrench' || pose === 'engine' ? .25 : 0]) });
      wrench.visible = pose === 'wrench'; phone.visible = pose === 'phone';
      broom.visible = pose === 'clean'; if (broom.visible) { broom.position.set(Math.sin(t * 3.2) * .28, 0, .55); broom.rotation.x = -.3; }
      crate.visible = pose === 'sleep';
      bub.s.position.y = hipY + 1.2;
      zs.s.visible = pose === 'sleep' && !talking;
      zs.s.position.set(.25, 1.6 + Math.sin(t * 1.7) * .06, .2);
    },
    dispose() {
      root.removeFromParent();
      const mats = new Set([cloth, shoe, yel, metal, dark, screen, stick, straw, box, tagMat]);
      root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (!KEEP.has(o.material)) mats.add(o.material); } });
      mats.forEach(m => m.dispose());
      tagTex.dispose(); bub.dispose(); zs.dispose();
    },
  };
  api.tick(0, 0);
  return api;
}
