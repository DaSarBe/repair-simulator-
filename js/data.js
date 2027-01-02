// 文字與數值都在這裡，想改台詞、車名、價錢改這個檔就好
import { SCOOTER, SPORT, EV, BIKE_KINDS } from './bikedata.js';
export const CARS = [
  { id: 'sedan', name: '瘋甜 阿踢濕', body: 'sedan', L: 4.45, W: 1.76, color: 0xd8dde0, plate: 'ATS-5168' },
  { id: 'hatch', name: '日慘 麻吃', body: 'hatch', L: 3.75, W: 1.68, color: 0xef6a4c, plate: 'MCH-0857' },
  { id: 'truck', name: '終華 零利', body: 'truck', L: 4.5, W: 1.7, color: 0x2f6fc4, plate: 'BUY-0000' },
  { id: 'suv', name: '笨甜 西阿喂', body: 'suv', L: 4.4, W: 1.82, color: 0x2f8f6b, plate: 'CRV-8787' },
  { id: 'lux', name: '冰室 S三百塊', body: 'lux', L: 4.8, W: 1.86, color: 0x17191d, plate: 'BIG-8888' },
  SCOOTER, SPORT, EV,
];
// 只有汽車：偷車、預約改車、稀有車、拖吊、自用車、賽車這些系統都用這個（機車還沒準備好進去）
export const AUTOS = CARS.filter(c => !c.bike);

// kind：part 對應車上的零件
export const KINDS = {
  tire: { name: '輪胎', cost: 1200, pay: 700, bad: '卡了一根鋼釘，胎壁軟得像麻糬。', good: '胎紋還很深，沒壞。',
    test: '車身歪一邊，某顆輪子「噗嘶——」地嘆氣。', clue: '有一顆輪胎扁扁的',
    say: ['我的車走路會跛腳，跟我膝蓋一樣。', '它一直往旁邊偏，我懷疑它想去買鹽酥雞。', '開起來叩、叩、叩，像在打木魚。'],
    fail: '輪子還是扁的，我一路歪回家。' },
  brake: { name: '煞車卡鉗', cost: 900, pay: 1000, bad: '來令片磨到剩一張紙，鐵都露出來了。', good: '來令片厚厚的，還能用。',
    test: '踩一下煞車，前輪傳來「唧咿——」的慘叫。', clue: '前輪煞車會尖叫',
    say: ['踩煞車會發出我丈母娘的聲音。', '煞車要踩到底，再唸一句阿彌陀佛才會停。', '每次停紅燈，整條街的狗都在回應它。'],
    fail: '煞車還是要靠唸經。' },
  battery: { name: '電瓶', cost: 1500, pay: 600, bad: '整顆鼓起來，樁頭還長綠毛。', good: '電壓 12.6V，精神飽滿。',
    test: '「喀、喀、喀……」燈閃了兩下，就睡著了。', clue: '發動時只有喀喀聲',
    say: ['早上叫它起床，它只回我「喀」一聲。', '是推來的，我現在手還在抖。', '它跟我兒子一樣，叫不醒。'],
    fail: '根本發不動，我是推回家的。' },
  plug: { name: '火星塞', cost: 200, pay: 800, bad: '黑得像烤過頭的香腸。', good: '電極乾乾淨淨，沒壞。',
    test: '引擎「噗、噗噗、碰！」抖得像在跳八家將。', clue: '引擎會抖，還會放炮',
    say: ['停紅燈的時候，它抖得比我去相親還厲害。', '它會放炮，上次路過廟口還被人家謝謝。', '起步一頓一頓，後座的豆花都變豆漿了。'],
    fail: '還是一直放炮，鄰居以為我家辦喜事。' },
  radiator: { name: '水箱', cost: 2200, pay: 1400, bad: '中間破了一個洞，還有人用口香糖補過。', good: '沒漏，水也是滿的。',
    test: '引擎蓋縫冒出白煙，地上滴了一灘綠水。', clue: '會冒白煙、滴綠水',
    say: ['引擎蓋會冒煙，煮麵剛剛好，但我趕時間。', '它停哪裡就尿哪裡。', '水溫針比我的血壓還高。'],
    fail: '半路又開鍋，我只好煮了兩包泡麵。' },
  hose: { name: '水管', cost: 300, pay: 600, bad: '裂開一條縫，外面纏了七圈絕緣膠帶。', good: '還很有彈性，沒裂。',
    test: '引擎室「嘶——」地噴水，像小型澆花器。', clue: '引擎室有噴水聲',
    say: ['開一開會自己灑水，但我家沒有要洗車。', '引擎蓋裡面好像有人在淋浴。'],
    fail: '還是在噴水，我的引擎現在很乾淨。' },
  air: { name: '空氣濾芯', cost: 250, pay: 500, bad: '塞滿樹葉，還有半包過期的科學麵。', good: '乾淨得可以拿來濾咖啡。',
    test: '踩油門只聽到「呼……呼……」，像在爬樓梯。', clue: '引擎喘不過氣',
    say: ['油門踩到底，被一台電動代步車超過去。', '它最近很喘，我叫它少抽一點。'],
    fail: '還是很喘，連腳踏車都在後面按鈴。' },
  ...BIKE_KINDS, /* 一定接在後面：行情用順序算亂數，舊零件的行情才不會變 */
};

export const PEOPLE = [
  { name: '阿土伯', shirt: 0xf2efe6, pants: 0x3b4a63, hat: 0xd9b26a, hair: 0xdddddd, home: 'farm', bye: '顧好喔，它比我孫子還乖。' },
  { name: '金花姨', shirt: 0xd94f8a, pants: 0x5b3f75, hair: 0x4a2a22, perm: 1, home: 'temple', bye: '順便幫我聽聽看冷氣有沒有在講我壞話。' },
  { name: '陳董', shirt: 0x1c2a4a, pants: 0x20222a, hair: 0x15151a, tie: 0xd8b23a, home: 'mansion', bye: '小心開，這台的貸款還沒繳完。' },
  { name: '小胖', shirt: 0xf5b52e, pants: 0x35506e, hair: 0x1b1512, fat: 1, home: 'breakfast', bye: '修好幫我送來，我請你吃蛋餅。' },
  { name: '阿香', shirt: 0x37b3a5, pants: 0xe9e2d2, hair: 0x2a1712, long: 1, home: 'betel', bye: '我先回去顧攤，你開到門口就看到我了。' },
  { name: '石斑哥', shirt: 0x3a74c9, pants: 0x2a2a2a, hat: 0x1f7a4a, hair: 0x1b1512, home: 'fish', bye: '我先回去餵魚，牠們比較沒耐心。' },
  { name: '補習班老師', shirt: 0xe8e4da, pants: 0x4a3b2c, hair: 0x2a2a2a, tie: 0x9b2f26, home: 'breakfast', bye: '修完我會考試，不及格要重修。' },
  { name: '里長嬸', shirt: 0xe07a2f, pants: 0x40304f, hair: 0x5a2f1c, perm: 1, home: 'temple', bye: '你修得好不好，明天全里都會知道。' },
  { name: '衝浪教練', shirt: 0x2bb0d8, pants: 0xd8c08a, hair: 0x7a4a20, long: 1, home: 'fish', bye: '我用走的回去，順便看浪。' },
  { name: '夜市大哥', shirt: 0x2b2b30, pants: 0x3a4a5a, hair: 0x111111, fat: 1, home: 'betel', bye: '晚上要出攤，沒車我只能用扛的。' },
  { name: '鳳梨妹', shirt: 0xf2d13a, pants: 0x3f7a3a, hair: 0x2a1712, long: 1, home: 'farm', bye: '後座的鳳梨不要偷吃，我有數。' },
  { name: '退休船長', shirt: 0xf4f4f0, pants: 0x1c2a4a, hat: 0xf4f4f0, hair: 0xcfcfcf, home: 'mansion', bye: '車跟船一樣，不要讓它進水。' },
  // 第 13 位一定接在最後面。25 歲外送員，固定騎「進站」；rush：耐心只有別人一半，修得快小費多
  { name: '阿迅', shirt: 0xf26a1b, pants: 0x23262c, hair: 0x1b1512, home: 'breakfast', rush: true, bye: '修好趕快騎來，我邊等邊看別人搶我的單。' },
];
export const PLACES = {
  farm: '旺來農場', temple: '福氣宮廟口', mansion: '陳董豪宅', breakfast: '早安吃飽早餐店', betel: '菁仔讚檳榔攤', fish: '石斑哥魚塭',
};
// 客人付零件錢的倍率（照一般新品價）。愛省錢的客人不吃改裝級那一套
export const PART_PAY = { used: .6, std: 1, mod: 2.2 }, THRIFTY = ['阿土伯', '金花姨', '夜市大哥'];
export const GOOD = ['車修好了，只是冷氣吹出來有滷肉飯味。', '比新車還順，我都捨不得按喇叭了。', '師傅手藝很好，臉也不錯看。', '終於不用再跟車子吵架了。', '我要介紹我全家的車給你修。'];
export const LATE = ['等到我都認識你家的貓了。', '我茶喝到第八泡，已經是開水了。'];
export const SLOW = ['你是推車過來的嗎？我都吃完兩餐了。', '這麼久，我差點去報失蹤車。'];
export const DENT = ['我的車怎麼多了幾道新花紋？', '這個凹洞不是我的，你要拿回去嗎？'];
export const LOOSE = ['路上一直有東西在唱歌，是螺絲吧？', '開回來沿路掉螺絲，我還以為你怕我迷路。'];
// lv：要在第幾級廠房買；need:false 表示不是擴廠必備
export const UPGRADES = [
  { id: 'gun', lv: 1, name: '電動扳手', cost: 2500, text: '拆螺絲快三倍，還會發出很專業的聲音。' },
  { id: 'torque', lv: 1, name: '扭力扳手', cost: 2000, text: '鎖螺絲的綠區變寬，不容易鎖壞。' },
  { id: 'tea', lv: 1, need: false, name: '高山茶組', cost: 1500, text: '現場等的客人，耐心多一半。' },
  { id: 'bay2', lv: 1, name: '第二個車位', cost: 6000, text: '可以同時收兩台車，客人變多。' },
  { id: 'changer', lv: 1, name: '輪胎拆裝機', cost: 5500, text: '拆輪子的螺絲快一倍，換下來的舊胎也賣得比較好。' },
  { id: 'comp', lv: 1, name: '空壓機', cost: 4000, text: '全廠工具更有力，吵到隔壁也更有力。' },
  { id: 'align', lv: 2, name: '四輪定位機', cost: 16000, text: '修過輪子或煞車的車，工錢多兩成。' },
  { id: 'booth', lv: 2, name: '烤漆房', cost: 20000, text: '噴漆快三倍。改裝客的工錢多一成，小費加倍。' },
  { id: 'crane', lv: 2, name: '引擎吊架', cost: 14000, text: '引擎室的螺絲拆起來快一倍，引擎室的工錢多快兩成。' },
  { id: 'scan', lv: 2, name: '電腦診斷機', cost: 18000, text: '接車就直接顯示哪裡壞，有檢測報告，每項工錢多一成。' },
];
// 廠房等級：買齊該級必備機械，再付擴建費，睡一晚完工
export const SHOP = [
  { lv: 1, name: '小車行', bays: 2, crew: 1 },
  { lv: 2, name: '連鎖店', bays: 4, crew: 3, cost: 15000 },
  { lv: 3, name: '大型維修廠', bays: 6, crew: 5, cost: 45000 },
];

// ===== 第三版：外觀改裝。庫存鍵是「slot.id」，例如 rim.star =====
export const MODS = {
  rim: { name: '輪框', items: {
    star: { name: '五芒星輪框', cost: 2400, text: '跑起來像在下咒。' },
    mesh: { name: '蜘蛛網輪框', cost: 3200, text: '洗一次車要兩小時。' },
    fan: { name: '電風扇輪框', cost: 3900, text: '不會比較涼，但看起來很涼。' } } },
  wing: { name: '尾翼', items: {
    duck: { name: '鴨尾小尾翼', cost: 1500, text: '低調，只有鄰居會問。' },
    gt: { name: '曬衣架大尾翼', cost: 3600, text: '時速五十就有下壓力，心理上的。' },
    double: { name: '雙層便當尾翼', cost: 4800, text: '上層放飯，下層放菜。' } } },
  pipe: { name: '排氣管', items: {
    cannon: { name: '大砲管', cost: 1800, text: '里長會記住你的車牌。' },
    twin: { name: '雙出尾管', cost: 2600, text: '聲音左右聲道分開。' },
    whistle: { name: '笛音管', cost: 1200, text: '路過像在吹直笛，國小三年級程度。' } } },
  paint: { name: '烤漆', items: {
    red: { name: '辣椒紅', cost: 1200, color: 0xc8201c }, yellow: { name: '芒果黃', cost: 1200, color: 0xf6b518 },
    green: { name: '檳榔綠', cost: 1200, color: 0x2f9a4a }, blue: { name: '藍白拖藍', cost: 1200, color: 0x1c63c4 },
    pink: { name: '火龍果粉', cost: 1500, color: 0xe2417f }, black: { name: '醬油黑', cost: 1500, color: 0x141416 },
    white: { name: '豆漿白', cost: 1200, color: 0xf2f0e6 }, bronze: { name: '銅鑼燒銅', cost: 1900, color: 0xa8693a } } },
};
export const modOf = key => { const [s, i] = key.split('.'); const m = MODS[s] && MODS[s].items[i]; return m ? { slot: s, id: i, key, ...m } : null; };
