// 機車的台詞和數值（散羊 弟覺）。想改價錢、台詞改這個檔就好
export const BIKE_RATE = .27; // 沒有固定車的客人（NO_CAR）騎機車來的機率。加上三位固定騎車的，一般單大約三分之一是機車
export const SCOOTER = { id: 'scooter', name: '散羊 弟覺', bike: true, body: 'scooter', L: 1.75, W: .66, color: 0x6e1e2b, plate: 'SYD-385' };
// 進站（外送員阿迅的）和夠夠肉（補習班老師的電動車）
export const SPORT = { id: 'sport', name: '山頁 進站', bike: true, L: 1.88, W: .72, color: 0x565c63, plate: 'JZN-916' };
export const EV = { id: 'ev', name: '夠夠肉', bike: true, electric: true, L: 1.81, W: .68, color: 0xf2e9d2, accent: 0x93cdba, plate: 'EVG-059' };
export const BIKES = [SCOOTER, SPORT, EV];
export const BIKE_OWNER = '里長嬸'; // 固定騎它來，車上有生活痕跡
export const BIKE_OWNERS = { 里長嬸: 'scooter', 阿迅: 'sport', 補習班老師: 'ev' }; // 誰固定騎哪一台
export const BIKE_ONLY = ['阿迅', '補習班老師']; // 只騎車、不開車（里長嬸晚上改車還是可以開別台）
// 車色。第一個是車主自己的色，路人客人不會拿到
export const BIKE_PAINT = {
  scooter: [0x6e1e2b, 0x1f4437, 0xdfe1dd, 0x1b3260, 0xd9c48c],
  sport: [0x565c63, 0x25282d, 0xdde1e3, 0x1d3a6e, 0xa3221d],
  ev: [[0xf2e9d2, 0x93cdba], [0xefc9c8, 0xfbf4e8], [0xa9c8dd, 0xf4f0e2], [0xeac25a, 0xf3ead6], [0x565c63, 0xe09a58]],
};
// 車牌照人名算，同一個人永遠同一面（不用存檔）。不用 I O Q、不用 4、避開難聽的字母組合
const PLATE_A = 'ABCDEFGHJKLMNPRSTUVWXYZ', PLATE_N = '012356789', PLATE_NO = /^(SB|BJ|FK|FU|GG|JB)|(SB|BJ|FK|JB)$|^(GHB|ASS|SEX|DIE|GAY|DEA|BAD|SUK|SUX|FAP|CUM|TNT|KKK|WTF|TMD|CNM|NMB|SMD|KMN|PEE|JJB|LJ.|.LJ|GPP)$/;
export function plateOf(who) {
  if (who === BIKE_OWNER) return 'SYD-385';
  let n = [...String(who)].reduce((a, c) => (a * 131 + c.codePointAt(0)) >>> 0, 2027);
  const roll = s => { n = (Math.imul(n ^ (n >>> 15), 2246822519) + 374761393) >>> 0; return s[(n >>> 8) % s.length]; };
  for (;;) { const a = roll(PLATE_A) + roll(PLATE_A) + roll(PLATE_A), d = roll(PLATE_N) + roll(PLATE_N) + roll(PLATE_N); if (!PLATE_NO.test(a) && a !== 'SYD') return `${a}-${d}`; }
}
export const NO_CAR = ['阿香', '石斑哥', '夜市大哥', '鳳梨妹', '退休船長']; // 沒有固定車的客人
export const BIKE_COLORS = [0x1f4437, 0xdfe1dd, 0x1b3260, 0xd9c48c]; // 墨綠、白、深藍、米黃（里長嬸是舊酒紅）

// 零件價、工錢大約是汽車類似項目的一半
export const BIKE_KINDS = {
  belt: { name: '傳動皮帶', cost: 450, pay: 350, bike: true, bad: '龜裂得像旱田，邊邊還留瀏海。', good: '皮帶很有彈性，沒裂。',
    test: '油門一催，引擎「嗡——」叫很大聲，車子只肯慢慢滑。', clue: '引擎很吵但車不走',
    say: ['我催到底，它叫很大聲，人沒動，很像我家那口子。', '騎起來「啪啪啪」，我以為後面有人幫我鼓掌。', '上坡的時候它說它累了，叫我自己走。'],
    fail: '還是只會叫不會走，我是用腳划回去的。' },
  roller: { name: '普利珠', cost: 200, pay: 250, bike: true, bad: '圓的磨成方的，滾起來像在擲骰子。', good: '六顆都圓滾滾的，沒磨平。',
    test: '起步「喀啦喀啦」，綠燈亮了三秒才想起來要走。', clue: '起步無力又喀啦響',
    say: ['起步很慢，後面的阿公騎腳踏車超我車。', '它裡面好像在搖珠子，我又沒有要抽獎。', '催下去要想一下才走，比我還會考慮。'],
    fail: '起步還是很有氣質，一點都不急。' },
  oil: { name: '機油', cost: 150, pay: 250, bike: true, bad: '又黑又稠，像煮過頭的仙草。', good: '顏色金黃清澈，還很新。',
    test: '引擎「喀喀喀」乾磨聲，還飄出一股燒焦味。', clue: '引擎乾磨、有燒焦味',
    say: ['機油上次換是什麼時候？好像是上上屆里長的時候。', '它騎一騎很燙，我的小腿可以煎蛋。', '引擎聲音很像在嚼冰塊。'],
    fail: '引擎還是在嚼冰塊，而且嚼得更大口了。' },
  shoe: { name: '煞車來令片', cost: 250, pay: 450, bike: true, bad: '磨到見鐵，跟鼓在互相傷害。', good: '來令片還很厚，沒事。',
    test: '捏一下煞車，前輪「嘰——」一聲，整條街回頭看。', clue: '前煞車會尖叫又煞不住',
    say: ['煞車要用腳幫忙，我的鞋底磨掉兩雙了。', '捏到底它還在滑，我只好跟路人說借過。', '每次煞車都像在殺雞，雞都跑來看。'],
    fail: '煞車還是靠鞋底，我改天找你賠鞋。' },
  bikeTire: { name: '機車輪胎', cost: 600, pay: 350, bike: true, bad: '插著一根鐵釘，扁得像被里民踩過。', good: '胎紋還在，氣也飽飽的。',
    test: '車身歪歪扭扭，輪胎「噗嘶——」地嘆氣。', clue: '有一個輪胎扁扁的',
    say: ['騎起來一蹦一蹦，我的假牙快飛出去。', '輪胎好像在哭，一路嘶嘶嘶。', '龍頭一直晃，我以為我喝醉了，可是我只喝豆漿。'],
    fail: '輪胎還是扁的，我一路推回來，順便減肥。' },
  bikePlug: { name: '機車火星塞', cost: 100, pay: 400, bike: true, bad: '積碳黑得像阿嬤的灶腳。', good: '電極乾淨，火花很漂亮。',
    test: '「噗、噗、碰！」放一聲炮，熄火。', clue: '會熄火還放炮',
    say: ['它紅燈就熄火，綠燈也不想醒。', '踩發動踩到腳抽筋，它只回我一聲「噗」。', '騎到一半放炮，廟公出來看是不是神明出巡。'],
    fail: '還是放炮熄火，我家的狗已經不敢靠近它。' },
  // 下面兩個是電動車的。一定接在最後面（行情用順序算亂數）
  bikeContact: { name: '電池接點', cost: 200, pay: 350, bike: true, bad: '接點長了一層銅綠，像放了三年的銅板。', good: '接點亮晶晶，咬得很緊。',
    test: '儀表亮一下、暗一下，像在跟你拋媚眼。', clue: '電力斷斷續續',
    say: ['騎一騎突然沒電，過一個坑又有了。它是不是在耍我？', '儀表一閃一閃，我以為它要跟我打摩斯密碼。', '壓到水溝蓋就熄掉，現在我看到水溝蓋會敬禮。'],
    fail: '還是一閃一閃的，我一路跟它玩一二三木頭人回家。' },
  bikeCtrl: { name: '控制器', cost: 1400, pay: 600, bike: true, bad: '外殼燒出一塊黑，聞起來像烤焦的電線糖。', good: '外殼乾淨，沒燒過。',
    test: '「嗡、嗡嗡、嗡——頓！」馬達像打嗝。', clue: '起步一頓一頓、馬達打嗝',
    say: ['轉把手它會頓一下，頓得我點頭跟全鎮打招呼。', '起步一抖一抖，後座的便當排骨都換位子了。', '它的個性很兩極，不是不走，就是突然衝出去。'],
    fail: '還是一頓一頓，我點頭點到脖子痠，鄰居以為我很有禮貌。' },
};
export const BIKE_FAULT = { belt: ['belt'], roller: ['rollers'], oil: ['drain'], shoe: ['shoes'], bikeTire: ['frontwheel', 'rearwheel'], bikePlug: ['plug'], bikeContact: ['contact'], bikeCtrl: ['ctrl'] };
const GAS_KINDS = ['belt', 'roller', 'oil', 'shoe', 'bikeTire', 'bikePlug'], EV_KINDS = ['shoe', 'bikeTire', 'bikeContact', 'bikeCtrl'];
export const bikeKinds = id => id === 'ev' ? [...EV_KINDS] : [...GAS_KINDS]; // 這台車會壞哪幾種
export const bikeFault = (kind, id) => bikeKinds(id).includes(kind) ? BIKE_FAULT[kind] : []; // 可能壞的零件 id

// 坐墊底下的置物箱：每位客人固定一樣，只能看不能拿
export const SEAT_STUFF = [
  { id: 'invoice', name: '過期發票一疊', say: '一整疊發票，最早的是二〇一九年。中兩百塊那張也過期了。' },
  { id: 'luwei', name: '雨衣包著的滷味', say: '雨衣裡面是一包滷味。你不想知道它在裡面住多久了。' },
  { id: 'keys', name: '別人家的鑰匙', say: '一串鑰匙，吊牌寫著「三樓王太太」。這件事你當作沒看到。' },
  { id: 'cake', name: '三年前的喜餅', say: '喜餅盒上的新人已經生第二胎了。餅還沒開。' },
  { id: 'paper', name: '一疊金紙', say: '金紙一疊，上面用原子筆寫「保庇機車不要壞」。看來沒有效。' },
  { id: 'drink', name: '半瓶提神飲料', say: '「牛很大」提神飲料，喝一半。氣早就跑光，只剩精神。' },
  { id: 'slipper', name: '一隻藍白拖', say: '只有左腳。右腳在哪裡，是本鎮最大的謎。' },
  { id: 'teeth', name: '阿公的假牙盒', say: '假牙盒裡面是空的。阿公現在不知道戴著什麼。' },
];
export const stuffFor = name => SEAT_STUFF[[...name].reduce((n, c) => n * 7 + c.charCodeAt(0), 3) % SEAT_STUFF.length];

export const BIKE_ZONES = { cvt: '左邊傳動箱', plug: '右邊檢修蓋', front: '前輪', rear: '後輪', oil: '引擎底下', seat: '坐墊', batt: '坐墊下電池艙', ctrl: '右側控制器' };
export const FALL_SAY = ['摔車了！幸好只有面子受傷', '安全帽：我先走一步', '喔喔喔——轉了三圈半，裁判給八分', '人沒事！蔥也沒事！', '剛剛那招叫做「里長式甩尾」'];
export const FALL_BIKE = { // 依車種多幾句
  scooter: ['老車：我這把年紀不適合翻滾', '菜籃變形了，菜沒事，菜最堅強'],
  sport: ['後照鏡：我看到的最後一幕是天空', '改天這招要收門票'],
  ev: ['無聲無息地摔，連路人都沒發現', '電池：嗶——（翻譯：你在幹嘛）'],
};
export const FALL_WHO = { // 依車主多幾句
  里長嬸: ['里長嬸的蔥飛出去了，快撿，那是晚餐'],
  阿迅: ['便當飛了！排骨在空中轉體兩周半', '外送便當：本人已提前抵達地面', '阿迅聽到會哭：那單是加蛋的'],
  補習班老師: ['考卷滿天飛，全班的分數曝光了', '老師的保溫杯滾走了，枸杞陣亡'],
};
export const EV_FALL = ['摔車了！幸好只有面子受傷', '安全帽：我先走一步', '喔喔喔——轉了三圈半，裁判給八分']; // 電動車用通用台詞裡沒有引擎味的

// ===== 外送員阿迅：急性子但善良。時間算遊戲裡的分鐘（交車那一刻減進門那一刻）=====
export const RUSH_FAST = 75, RUSH_OK = 150, RUSH_EXTRA = 30; // 幾分鐘內算快／普通；多一個故障多給幾分鐘
export const RUSH_TAG = '趕時間：快修小費多';
export const COURIER = {
  in: '阿迅油門一催衝進來了，人還沒停好就在看手錶', // 進門
  say: ['師傅！救命！', '師傅不好意思，我趕單，長話短說：', '師傅，平台在催我了，', '師傅我跟你講重點，'], // 接單
  wait: ['好了沒？我不是催，我是很溫柔地催。', '你慢慢來。慢慢來的意思是三分鐘內。', '我在這邊等，順便看著訂單一張一張被搶走。', '客人傳訊息問「餐呢？」，我回他「在路上」，路上是指這裡。'], // 等待
  impatient: ['阿迅抖腳抖到地板在震', '師傅，珍奶的冰都融光了！', '再不好我要用跑的送了喔！'], // 不耐煩
  leave: '阿迅：算了算了，我用跑的！',
  accept: '好好好，我在這邊等。不是催喔，只是我每隔十秒會看你一眼。',
  drop: '車先放你這！修好騎來早安吃飽給我，我邊等邊幫老闆娘包飯糰賺外快。快一點，拜託！',
  ride: ['喔！到了到了！快快快！', '你怎麼騎這麼穩，穩到我很急。', '車到了！我已經把安全帽戴好了，雖然還沒付錢。'], // 交車
  test: '阿迅：「聽到沒？它也很急。」', // 試車
  pay: ['太快了吧！小費給你加倍，我等等多跑兩單就回來了。', '神速！這單我還來得及，客人不會給我一顆星了，謝謝師傅！', '快到我感動，下次珍奶外送給你，運費我出。'], // 付錢（快）
  ok: ['好，還行，便當是溫的，客人應該不會哭。', '謝啦師傅，趕得上，闖一點黃燈……我是說我會慢慢騎。'], // 付錢（普通）
  slow: '餐點冷了算你的。……好啦，我自己吃掉，你下次快一點。', // 太慢
  gripe: ['師傅，它還是怪怪的，我一路用腳滑去送餐。', '這樣我怎麼跑單啦，客人以為我是走路工。'], // 抱怨
  chat: ['我今天跑了二十八單，屁股已經不是我的了。', '剛剛有個客人備註寫「不要按電鈴，學貓叫」，我叫了。', '下雨天單最多，我也最不想出門，這就是人生。', '我中午都不吃飯，聞別人的就飽了。', '有個阿嬤每次都多給我一顆滷蛋，我覺得那是我今年最大的成就。', '導航叫我直走，直走是魚塭。'], // 路上閒聊
};

// ===== 電動車的台詞（不能提到燒油那一套）=====
export const EV_IN = ['嗡……{who}騎電動車來了，安靜到差點沒發現', '{who}滑進來了，沒半點聲音，嚇到貓'];
export const EV_TEST_OK = '嗶——！……嗡——。安靜又順，聽起來沒問題了。';
export const EV_TEST_BOOT = '嗶——！';
export const EV_ARRIVE = ['喔！嗶一聲就到了喔？', '車回來了！電還剩幾格？我看看。', '你騎回來沒聲音，我還以為車自己回來的。'];

// ===== 特殊單：只是沒電 =====
export const NOCHARGE_RATE = .15;   // 電動車的單有幾成是「只是沒充電」（一天最多一次，教學時沒有）
export const NOCHARGE_FEE = 100;    // 老實說：檢查費
export const NOCHARGE_SCAM = 800;   // 說主機板要換：收這麼多
export const NOCHARGE_CAUGHT = .4;  // 亂收之後被發現的機率（回家發現充電線沒插）
export const NOCHARGE_BONUS = 2;    // 老實說：口碑多算幾票五顆星
export const NOCHARGE_PENALTY = 4;  // 被發現：口碑多扣幾票一顆星
export const NOCHARGE_CREW = { honest: 0, greedy: .6, naughty: .4 }; // 小弟接到這單亂收的機率
export const NOCHARGE_SAY = ['車子壞掉了啦！怎麼轉都不會動，連嗶都不嗶！', '它死了。昨天還好好的，今天像在裝睡的學生。', '完全不會動，我推它來的，推到我想請病假。'];
export const NOCHARGE_CLUE = '按了、轉了、拍了，都沒反應。儀表勉強亮一下：電量 0%。……好像只是沒電。';
export const NOCHARGE_HONEST = ['……充電？啊。昨天我改考卷改到睡著，線拿在手上沒插。這件事請不要讓學生知道。', '只是沒電喔……我教理化的耶。電從哪裡來、到哪裡去，我昨天還考過學生。', '我推了三公里來這裡，結果它只是肚子餓。我想靜靜。'];
export const NOCHARGE_BELIEVE = ['主機板喔……難怪！我就覺得它最近想很多。好啦，換。', '八百喔？那我這禮拜午餐吃白吐司。師傅你是專業的，我相信你。', '主機板壞了？它也是操勞過度啊，跟我一樣。換吧。'];
export const NOCHARGE_UNPLUG = ['師傅！我回家才發現充電線根本沒插！你說的主機板，是插座那一塊嗎？', '我兒子說車只是沒電。八百塊，我要改幾本考卷才有？你這個分數：零分。', '昨天那塊「主機板」，換下來的舊的呢？沒有吧？我查過了，它只需要插電。'];
export const NOCHARGE_RECHECK = '所以是怎樣？很嚴重嗎？我下一堂課要遲到了。';
export const CREW_NOCHARGE = { honest: '老闆，它只是沒電啦。我照實跟客人講了喔。', scam: '老闆放心，我跟客人說主機板要換。表情超嚴肅。' };
