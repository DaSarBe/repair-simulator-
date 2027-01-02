// 機車的台詞和數值（散羊 弟覺）。想改價錢、台詞改這個檔就好
export const BIKE_RATE = .2; // 沒有固定車的客人騎機車來的機率。另外兩台機車做好後調到約 1/3
export const SCOOTER = { id: 'scooter', name: '散羊 弟覺', bike: true, body: 'scooter', L: 1.75, W: .66, color: 0x6e1e2b, plate: 'SYD-385' };
export const BIKE_OWNER = '里長嬸'; // 固定騎它來，車上有生活痕跡
// 車牌照人名算，同一個人永遠同一面（不用存檔）。不用 I O Q、不用 4、避開難聽的字母組合
const PLATE_A = 'ABCDEFGHJKLMNPRSTUVWXYZ', PLATE_N = '012356789', PLATE_NO = /^(SB|BJ|FK|FU|GG|JB)|(SB|BJ|FK|JB)$|^(GHB|ASS|SEX|DIE|GAY|DEA|BAD|SUK|SUX|FAP|CUM|TNT|KKK|WTF|TMD|CNM|NMB|SMD|KMN|PEE|JJB|LJ.|.LJ|GPP)$/;
export function plateOf(who) {
  if (who === BIKE_OWNER) return 'SYD-385';
  let n = [...String(who)].reduce((a, c) => (a * 131 + c.codePointAt(0)) >>> 0, 2027);
  const roll = s => { n = (Math.imul(n ^ (n >>> 15), 2246822519) + 374761393) >>> 0; return s[(n >>> 8) % s.length]; };
  for (;;) { const a = roll(PLATE_A) + roll(PLATE_A) + roll(PLATE_A), d = roll(PLATE_N) + roll(PLATE_N) + roll(PLATE_N); if (!PLATE_NO.test(a) && a !== 'SYD') return `${a}-${d}`; }
}
export const NO_CAR = ['阿香', '石斑哥', '補習班老師', '夜市大哥', '鳳梨妹', '退休船長']; // 沒有固定車的客人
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
};
export const BIKE_FAULT = { belt: ['belt'], roller: ['rollers'], oil: ['drain'], shoe: ['shoes'], bikeTire: ['frontwheel', 'rearwheel'], bikePlug: ['plug'] };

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

export const BIKE_ZONES = { cvt: '左邊傳動箱', plug: '右邊檢修蓋', front: '前輪', rear: '後輪', oil: '引擎底下', seat: '坐墊' };
export const FALL_SAY = ['摔車了！幸好只有面子受傷', '安全帽：我先走一步', '喔喔喔——轉了三圈半，裁判給八分', '人沒事！蔥也沒事！', '剛剛那招叫做「里長式甩尾」'];
