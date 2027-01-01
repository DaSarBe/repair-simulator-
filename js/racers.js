// 車手、賽程、人氣、賽車升級：純邏輯與台詞，不碰 three
import { CARS } from './data.js';
import { levelOf } from './crew.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const at = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
const r2 = v => Math.round(v * 100) / 100;
const r100 = n => Math.round(n / 100) * 100;
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const RACER_AD = 500, MAX_RACERS = 3, HOT_COST = 6000;

// ---------- 怪癖 ----------
// pace 速度、brake 煞車、calm 冷靜、pit 進站：直接加減能力；mistake：失誤率倍率
export const RQUIRKS = [
  { id: 'show', name: '愛炫技', text: '沒人看也要甩尾，有人看甩兩次。', pace: .08, brake: 0, calm: -.04, pit: 0, mistake: 1.35 },
  { id: 'gull', name: '怕海鷗', text: '賽道在海邊，這件事他到職第一天才知道。', pace: 0, brake: .08, calm: -.14, pit: 0, mistake: 1.1 },
  { id: 'sausage', name: '賽前一定要吃香腸', text: '沒吃手會抖，吃了很穩，就是進站手滑。', pace: 0, brake: 0, calm: .14, pit: -.08, mistake: .9 },
  { id: 'mirror', name: '路感好但不看後照鏡', text: '線走得漂亮，後面有誰一概不知。', pace: .09, brake: .03, calm: -.02, pit: 0, mistake: 1.15 },
  { id: 'sing', name: '過彎會唱歌', text: '高音上得去，車子就過得去。', pace: 0, brake: -.04, calm: .12, pit: 0, mistake: .95 },
  { id: 'granny', name: '開車像阿嬤', text: '打方向燈、禮讓行人，賽道上沒有行人也讓。', pace: -.09, brake: .06, calm: .08, pit: 0, mistake: .55 },
  { id: 'late', name: '煞車只踩最後一秒', text: '他說煞車是留給沒膽的人，後來還是踩了。', pace: .03, brake: .15, calm: -.04, pit: 0, mistake: 1.3 },
  { id: 'clean', name: '愛車如命', text: '輪胎壓到草會道歉。', pace: -.04, brake: .02, calm: .03, pit: .05, mistake: .7 },
  { id: 'talk', name: '無線電講不停', text: '一圈兩分鐘，他可以講兩分半。', pace: -.02, brake: 0, calm: .06, pit: .06, mistake: 1.05 },
  { id: 'wheel', name: '進站比開車強', text: '夢想是當車手，天分在換輪胎。', pace: -.06, brake: 0, calm: 0, pit: .2, mistake: 1 },
  { id: 'pants', name: '一定要穿紅內褲', text: '他說有穿有保庇。洗了沒，不要問。', pace: .02, brake: .02, calm: .07, pit: 0, mistake: .9 },
  { id: 'delivery', name: '外送出身', text: '彎道超車很自然，進站會忍不住問幾號桌。', pace: .05, brake: .05, calm: .02, pit: -.1, mistake: 1.15 },
  { id: 'sleepy', name: '起跑前要瞇一下', text: '睡飽了心如止水，叫起床要叫三次。', pace: .02, brake: -.02, calm: .15, pit: -.1, mistake: 1 },
];
const quirkOf = id => RQUIRKS.find(q => q.id === id);

// ---------- 應徵 ----------
// [綽號, 長髮]
const NAMES = [['飆仔勝'], ['渦輪嬸', 1], ['阿吉拉'], ['彎道王'], ['油門妹', 1], ['剎車皮'], ['旋風伯'], ['甩尾珍', 1], ['阿飛'], ['排檔哥'], ['直線鳳', 1], ['胎痕仔'], ['蝦米快'], ['檔車嫂', 1], ['阿衝'], ['海口龍'], ['水箱弟'], ['閃電姨', 1], ['涼麵'], ['轉速高'], ['安全帽'], ['紅線妹', 1], ['慢半拍'], ['風切哥']];
const HELLO = {
  show: '老闆，面試前我先在門口甩一圈給你看？', gull: '我什麼都不怕。那個……賽道附近沒有鳥吧？', sausage: '面試有附香腸嗎？沒有的話我自己帶了。',
  mirror: '我開車只看前面，人生也是。', sing: '我過彎最穩了，因為要換氣。啦～～', granny: '安全第一。我從家裡開來只花了一個半小時。',
  late: '你問我什麼時候煞車？什麼是煞車？', clean: '可以先讓我看看車嗎？我帶了自己的擦車布。', talk: '老闆好，我先自我介紹，從我阿公那一代開始講。',
  wheel: '我想當車手！順便問一下，你們輪胎放哪？', pants: '今天穿紅的，你一定會錄取我。', delivery: '您好，您的車手到了，麻煩給五顆星。', sleepy: '面試……等我一下……五分鐘就好……',
};
const NATURES = ['honest', 'greedy', 'naughty'];
const SHIRTS = [0xd2281f, 0x1556a6, 0xffd83a, 0x37b3a5, 0xf0642c, 0xf1f1ec, 0x2f9a4a, 0x16202c];
const PANTS = [0x33363c, 0x35506e, 0x22262c];
const HAIRS = [0x1b1512, 0x2a1712, 0x4a2a22, 0x9a6a2a, 0xd8d4cc];

const rating = r => (r.skill.pace * 2 + r.skill.brake + r.skill.calm + r.skill.pit) / 5;

export function rollRacers(day, { rnd = Math.random, taken = [], n } = {}) {
  n ??= 1 + (rnd() < .5 ? 1 : 0);
  const used = new Set(taken), out = [];
  for (let i = 0; i < n; i++) {
    let pool = NAMES.filter(a => !used.has(a[0]));
    if (!pool.length) pool = NAMES.map(a => [a[0] + day + '號', a[1]]).filter(a => !used.has(a[0]));
    if (!pool.length) break;
    const [name, long] = at(pool, rnd), q = at(RQUIRKS, rnd), talent = rnd();
    used.add(name);
    const roll = () => r2(cl(.28 + talent * .3 + rnd() * .16, .1, .8));
    const racer = {
      id: `r${day}-${i}-${Math.floor(rnd() * 1e6).toString(36)}`, name, day,
      look: { shirt: at(SHIRTS, rnd), pants: at(PANTS, rnd), hair: at(HAIRS, rnd), ...(long ? { long: 1 } : rnd() < .2 ? { perm: 1 } : {}), ...(rnd() < .3 ? { hat: at(SHIRTS, rnd) } : {}) },
      exp: talent > .85 ? 40 : 0, skill: { pace: roll(), brake: roll(), calm: roll(), pit: roll() },
      quirk: { ...q }, nature: at(NATURES, rnd), mood: 1, races: 0, wins: 0, from: 'hire', learn: {}, hello: HELLO[q.id],
    };
    const s = cl((rating(racer) - .3) / .35);
    racer.sign = r100(2000 + s * 9000 + rnd() * 1000);
    racer.wage = r100(600 + s * 2200 + rnd() * 200);
    out.push(racer);
  }
  return out;
}

// ---------- 小弟轉行 ----------
export const canConvert = m => !!m && levelOf(m.exp).lv >= 3;
const FROM_CREW = { chat: 'talk', cat: 'gull', pocket: 'pants', phone: 'sleepy', strong: 'late', luck: 'pants', nap: 'sleepy', sing: 'sing', clean: 'clean', lost: 'mirror', racer: 'delivery', slow: 'granny' };
export function fromCrew(m) {
  if (!canConvert(m)) return null;
  const q = quirkOf(FROM_CREW[m.quirk?.id] || 'wheel'), lv = levelOf(m.exp).lv, h = hash(m.id + m.name);
  const jit = k => ((h >> k) % 11) / 100;
  return {
    id: m.id, crewId: m.id, name: m.name, look: { ...m.look }, exp: 0,
    skill: { pace: r2(.33 + jit(1)), brake: r2(.34 + jit(4)), calm: r2(cl(.3 + ((m.quirk?.care || 1) - .75) * .4 + jit(7))), pit: r2(cl(.6 + (lv - 3) * .09 + ((m.quirk?.speed || 1) - 1) * .3 + jit(10), 0, .92)) },
    quirk: { ...q }, nature: m.nature || 'honest', sign: 0, wage: r100((m.wage || 800) * .8), mood: m.mood ?? 1, races: 0, wins: 0, from: 'crew', learn: {},
    hello: '老闆，扳手我放下了。方向盤在哪一邊？',
  };
}

// ---------- 等級與能力 ----------
const LV = [[0, '紙上賽車手'], [40, '練習生'], [110, '正式車手'], [230, '一哥'], [420, '賽道傳說']];
export function racerLevel(exp = 0) {
  let i = LV.length - 1;
  while (i > 0 && exp < LV[i][0]) i--;
  return { lv: i + 1, name: LV[i][1], from: LV[i][0], next: LV[i + 1]?.[0] ?? null };
}
const MISS = [.22, .16, .11, .07, .04];
// 給比賽用：pace/brake/calm/pit 0~1；mistake = 每一圈出包的機率
export function effective(r) {
  const i = racerLevel(r.exp).lv - 1, q = quirkOf(r.quirk?.id) || r.quirk || {}, mood = cl(r.mood ?? 1, .4, 1.2);
  const out = {};
  for (const k of ['pace', 'brake', 'calm', 'pit']) out[k] = r2(cl((r.skill?.[k] ?? .4) + i * .07 + (q[k] || 0) + (mood - 1) * .15, .05, 1));
  out.mistake = Math.round(cl(MISS[i] * (q.mistake || 1) * (1.45 - out.calm * .9) * (1 + (1 - mood) * .5), .01, .45) * 1000) / 1000;
  return out;
}
const POS_EXP = [60, 48, 38, 30, 25, 22];
// pos 1~6；finished=false（沒跑完）只拿一點經驗。直接改在 racer 上
export function gainRace(r, { pos = 6, crashes = 0, finished = true } = {}) {
  const before = racerLevel(r.exp), gain = finished ? Math.max(12, (POS_EXP[pos - 1] ?? 22) - crashes * 3) : 12;
  r.exp = (r.exp || 0) + gain;
  r.races = (r.races || 0) + 1;
  const won = finished && pos === 1;
  if (won) r.wins = (r.wins || 0) + 1;
  const d = (!finished ? -.2 : pos === 1 ? .2 : pos <= 3 ? .12 : pos === 4 ? 0 : -.12) - (crashes > 2 ? .08 : 0);
  r.mood = r2(cl((r.mood ?? 1) + d, .4, 1.2));
  const after = racerLevel(r.exp);
  const head = !finished ? `${r.name}沒跑完，蹲在維修道畫圈圈。` : won ? `${r.name}拿第一！抱著獎盃不肯放。` : pos <= 3 ? `${r.name}第 ${pos} 名上台，香檳噴到自己眼睛。` : pos === 4 ? `${r.name}第 4 名，差一名就有照片可以貼。` : `${r.name}第 ${pos} 名，說是太陽太大。`;
  return `${head}經驗 +${gain}${after.lv > before.lv ? `，升上「${after.name}」！` : ''}`;
}

// ---------- 無線電 ----------
const RADIO = {
  start: ['紅燈熄了我就衝，你不要眨眼。', '收到，安全帶繫好了，尿也尿好了。', '起跑了起跑了！油門我踩到底喔！', '阿彌陀佛，出發。', '旁邊那台在瞪我，我也瞪回去。'],
  overtaken: ['他偷過！他偷過去啦！', '被超了，我剛剛在想晚餐。', '沒關係，我是讓他的。真的。', '那台是不是有加什麼料？', '可惡，我記住他車牌了。'],
  pass: ['借過借過，熱湯來了！', '超過去了！有沒有拍到？', '掰掰～後照鏡見。', '又一台！今天手氣好。', '他煞車，我沒有，就這樣。'],
  hit: ['撞到了！是他先在那裡的！', '剛剛那個聲音，是我們的還是他們的？', '保險桿還在嗎？你幫我看一下。', '親到了一下，不嚴重。大概。', '有東西飛出去了，希望不重要。'],
  tyre: ['輪胎滑得像踩到香蕉皮。', '胎快沒了，現在開起來像溜冰。', '老大，後面兩顆在哭。', '過彎一直推，輪胎說它下班了。', '抓地力剩一點點，跟我耐心差不多。'],
  boxnow: ['我要進站！準備好沒？', '進來了喔！不要在吃便當！', '下一圈進站，輪胎先拿出來。', '我轉進來了，扳手拿好！', '進站進站，順便給我一口水。'],
  loose: ['輪子怎麼在唱歌？是不是沒鎖緊！', '方向盤抖得像在打麻將洗牌。', '我覺得有一顆輪子想自己走。', '喀啦喀啦的，你剛剛有鎖吧？', '螺帽是不是還在你手上？'],
  last: ['最後一圈！油不用省了！', '剩一圈，阿嬤我要拼了。', '最後一圈，不要跟我講話，講好聽的可以。', '來了來了，最後一圈，幫我拜一下。', '這圈跑完我要吃兩碗滷肉飯。'],
  win: ['第一名！第一名啦！我媽有沒有看到！', '贏了！今晚加菜！', '我就說吧！（其實我也嚇一跳）', '獎盃可以拿來裝貢丸湯嗎？', '老闆，薪水是不是可以聊一下了？'],
  lose: ['下次一定。這次先回家。', '我覺得是風向的問題。', '至少車子是完整開回來的，大部分。', '沒贏，但過程很精彩，對吧？', '不要看我，看天空，天空很藍。'],
  push: ['收到，催下去！', '好，現在開始認真。', '油門踩到腳抽筋給你看。', '了解，衝衝衝！', '要快是吧？你坐穩。啊，你沒坐在車上。'],
  save: ['收到，溫柔開，像抱阿嬤的貓。', '好，省一點，輪胎也是錢。', '了解，我現在改散步模式。', '慢慢來比較快，你說的喔。', '收到，先養胎。'],
  pitgood: ['哇！快到我還沒抓完癢！', '漂亮！這進站可以上電視。', '謝啦！手腳比夾娃娃機還快。', '完美！回來請你喝冬瓜茶。', '神速！你以前是偷輪胎的嗎？'],
  pitbad: ['好了沒？我頭髮都長長了。', '你是在換輪胎還是在雕花？', '我在車上睡了一覺，剛剛。', '太久了啦，後面那台都回家吃完飯了。', '下次我自己下來換好了。'],
  idle: ['無線電測試，聽得到嗎？喂？', '椅子有一點癢。', '剛剛看台有人跟我揮手，是不是我二姨？', '晚上吃什麼？認真問。', '一切正常。正常到有點無聊。'],
};
// 怪癖自己的話，抽中機率加倍
const QRADIO = {
  show: { pass: ['這招有沒有帥？重播幫我存起來！'], idle: ['觀眾那麼多，我甩一下尾不過分吧？'], push: ['要快又要帥，加價喔。'], win: ['最後一彎我故意甩給你看的！'] },
  gull: { idle: ['有海鷗。牠在看我。', '那隻鳥是不是跟了我三圈？'], hit: ['是海鷗害的！我閉眼睛了！'], start: ['起跑了，拜託鳥不要下來。'] },
  sausage: { idle: ['香腸的味道！哪一攤？'], last: ['跑完有香腸吧？沒有我不跑了。'], win: ['贏了！香腸加蒜頭！'], lose: ['今天那根香腸不夠焦。'] },
  mirror: { overtaken: ['咦？他什麼時候在後面的？'], hit: ['後面有車喔？怎麼沒人講！'], pass: ['超過了。後面的事就不關我了。'] },
  sing: { push: ['催～落～去～～我的愛～'], start: ['起跑了～啦啦啦～'], last: ['最後一圈～唱副歌～'], idle: ['這彎適合抒情歌。'] },
  granny: { push: ['催？我已經催到四十了耶。'], save: ['這個我最會，我一直都在省。'], overtaken: ['讓他啦，年輕人趕時間。'] },
  late: { boxnow: ['進站！我煞車會晚一點，你閃一下。'], pass: ['晚煞車大成功！'], hit: ['煞車……忘了跟它約時間。'] },
  clean: { hit: ['刮到了！我的心也刮到了！'], tyre: ['輪胎好髒，我好難過。'], pitgood: ['又快又沒摸到烤漆，感恩。'] },
  talk: { idle: ['我跟你講，看台那個賣冰的，他姑丈是我國小同學的鄰居。', '一個人開車好寂寞，你講個故事。'], start: ['起跑了我跟你講，昨天我也是這樣起床的……'] },
  wheel: { pitbad: ['放著我來，你去開車啦。'], pitgood: ['不錯喔，有我七成功力。'] },
  pants: { win: ['紅內褲顯靈了！'], lose: ['完了，今天穿的是橘紅色。'], overtaken: ['一定是內褲褪色了。'] },
  delivery: { boxnow: ['您好，我到樓下了，麻煩下來換胎。'], pass: ['不好意思借過，這單快超時了！'], pitgood: ['五顆星！'] },
  sleepy: { start: ['……啊？開始了喔？'], idle: ['直線好長，好適合閉目養神。開玩笑的。'], last: ['最後一圈，跑完我要直接睡。'] },
};
export function radio(racer, kind, rnd = Math.random) {
  const list = RADIO[kind];
  if (!list) return '';
  const own = QRADIO[racer?.quirk?.id]?.[kind];
  return at(own ? [...list, ...own, ...own, ...own] : list, rnd);
}

// ---------- 賽程 ----------
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const dow = day => (4 + day - 1) % 7; // 第 1 天是星期四
export const weekday = day => '星期' + WEEK[dow(day)];
const SAT = ['大碰灣熱血盃', '阿萬一級方程式預賽', '蚵仔煎耐力賽', '鈴咯八小時（只跑三圈）', '全台我最彪錦標賽'];
const SUN = ['大碰灣大獎賽', '樂忙二十四分鐘耐力賽', '摸那個大獎賽', '南霸天冠軍盃', '頂級方嘈市決賽'];
// 對照報名費（週六 1500、週日 2500）：前三名有賺、第四名打平、第五六名虧一部分
const PURSE = { 6: [11000, 6500, 3500, 1500, 800, 300], 0: [16000, 9500, 5500, 2500, 1300, 500] };
export function raceDay(day, wins = 0, level = 1) { // level：以後更高級聯賽用的倍率，獎金和報名費一起放大
  const d = dow(day);
  if (d !== 6 && d !== 0) return { race: false };
  const sun = d === 0, strength = r2(cl(.28 + Math.min(.35, (day - 1) * .007) + Math.min(.25, wins * .025) + (sun ? .05 : 0), 0, .9));
  const scale = 1 + Math.max(0, strength - .3) * .9, list = sun ? SUN : SAT;
  return {
    race: true, name: list[Math.floor((day - 1) / 7) % list.length], strength,
    purse: PURSE[d].map(v => r100(v * scale * level)), fee: r100((sun ? 2500 : 1500) * scale * level),
  };
}
export function nextRace(day, wins = 0) {
  let d = day;
  while (!raceDay(d).race) d++;
  return { day: d, inDays: d - day, weekday: weekday(d), ...raceDay(d, wins) };
}

// ---------- 人氣 ----------
export const fameGain = (pos, player = false) => Math.round(([40, 26, 18, 10, 6, 4][pos - 1] ?? 4) * (player ? 1.25 : 1));
const FAME = [[0, '沒人認識'], [30, '巷口有聽過'], [90, '鄉里皆知'], [200, '廟口擲筊指名'], [380, '阿嬤都喊得出名字'], [650, '南霸天車行']];
export function fameLevel(fame = 0) {
  let i = FAME.length - 1;
  while (i > 0 && fame < FAME[i][0]) i--;
  const k = i / (FAME.length - 1);
  return { lv: i + 1, name: FAME[i][1], from: FAME[i][0], next: FAME[i + 1]?.[0] ?? null, crowd: r2(.12 + k * .88), custom: r2(1 + k * .6), tip: r2(1 + k * .3) };
}

// ---------- 賽車 ----------
export const TUNE = [
  { id: 'power', name: '引擎動力', lv: 4, cost: [6000, 10000, 16000, 24000], text: '直線更快，聲音更吵。' },
  { id: 'grip', name: '抓地力', lv: 4, cost: [5000, 8000, 13000, 20000], text: '彎道黏得住，像踩到麥芽糖。' },
  { id: 'brake', name: '煞車', lv: 4, cost: [4000, 7000, 11000, 17000], text: '晚一點踩也停得下來。' },
  { id: 'body', name: '車體強化', lv: 4, cost: [3000, 5000, 8000, 12000], text: '撞到比較不會掉東掉西。' },
];
const BASE = {
  hatch: { power: .34, grip: .48, brake: .42, body: .34 }, truck: { power: .3, grip: .24, brake: .3, body: .62 },
  sedan: { power: .45, grip: .43, brake: .43, body: .46 }, suv: { power: .5, grip: .36, brake: .4, body: .6 },
  lux: { power: .64, grip: .56, brake: .56, body: .6 },
};
const SHOPCAR = [
  ['hatch', 25000, '小小一台很靈活，便宜到老闆自己都不好意思。'],
  ['truck', 32000, '耐撞，抓地力隨緣。開出去觀眾最嗨。'],
  ['sedan', 42000, '中規中矩，像公務員。'],
  ['suv', 55000, '高高壯壯，撞誰誰讓。'],
  ['lux', 90000, '引擎大顆，修起來心也大痛。'],
];
export const RACECARS = SHOPCAR.map(([id, price, text]) => ({ id, price, text, name: CARS.find(c => c.id === id).name + ' 賽車版' }));
export const newRaceCar = (base, src = 'buy', extra = {}) => ({ base, src, tune: {}, no: 7, color: CARS.find(c => c.id === base)?.color ?? 0xd2281f, dmg: 0, ...extra });
// dmg 0~1：撞壞程度，回車廠修好歸 0
export function carStats(rc) {
  const b = BASE[rc?.base] || BASE.sedan, dmg = cl(rc?.dmg || 0), out = {};
  for (const k of ['power', 'grip', 'brake', 'body']) out[k] = r2(cl(b[k] + cl(rc?.tune?.[k] || 0, 0, 4) * .1 - dmg * (k === 'body' ? .4 : .18)));
  return out;
}
export function sellPrice(rc) {
  if (!rc) return 0;
  const car = rc.src === 'hot' ? HOT_COST : RACECARS.find(c => c.id === rc.base)?.price || 0;
  const spent = TUNE.reduce((s, t) => s + t.cost.slice(0, rc.tune?.[t.id] || 0).reduce((a, b) => a + b, 0), 0);
  return r100((car * .5 + spent * .4) * (1 - cl(rc.dmg || 0) * .3));
}
