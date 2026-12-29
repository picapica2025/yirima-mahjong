// The client selects a preset. Only this allowlist can describe a server room.
export type RuleId = "riichi" | "classic" | "hk" | "guangdong" | "taiwan" | "singapore" |
  "battle" | "river" | "mcr" | "changsha" | "hangzhou" | "red" | "shenyang" | "custom" |
  "shanghai" | "beijing" | "wuhan" | "zungjung" | "american" | "filipino" | "vintage";

export type Rules = {
  id: RuleId;
  cards: 13 | 16;
  honors: "all" | "none" | "red";
  flowers: 0 | 8 | 12;
  chi: boolean;
  pon: boolean;
  selfDraw: boolean;
  multiRon: boolean;
  manual: boolean;
  pairs: boolean;
  orphans: boolean;
  joker: number;
  min: number;
  rounds: number;
  reserve: number;
};
export const suits = ["萬", "筒", "索"];
export const winds = ["東", "南", "西", "北"];
export const honors = [...winds, "白", "發", "中", "春", "夏", "秋", "冬", "梅", "蘭", "菊", "竹", "貓", "鼠", "雞", "蜈", "百", "花"];
export const tileText = (type: number) => type < 27 ? (type % 9 + 1) + suits[Math.floor(type / 9)] : honors[type - 27];
export const deckSize = (r: Rules) => r.id==="american"?152:108 + (r.honors === "all" ? 28 : r.honors === "red" ? 4 : 0) + r.flowers;
export const sichuan = (r: Rules) => r.id === "battle" || r.id === "river";
export const units = (r: Rules) => r.id === "taiwan" || r.id === "singapore" ? "台" : r.id === "mcr" ? "分" :
  r.id==="filipino"?"倍":["zungjung","american","vintage"].includes(r.id) ? "分" : r.id==="shanghai" || r.id==="beijing" ? "點／份" : "番";
export const baseRules: Rules = {
  id: "classic", cards: 13, honors: "all", flowers: 0, chi: true, pon: true,
  selfDraw: false, multiRon: true, manual:false, pairs: true, orphans: true, joker: -1,
  min: 0, rounds: 4, reserve: 0,
};

type Edition = {
  label: string;
  group: "經典" | "地方" | "國際" | "自訂";
  brief: string;
  guide: string;
  pay: string;
  sample: number[];
  options: Partial<Omit<Rules, "id">>;
};
const exchange = "每家暗選同門三張，全桌隨機同向交換。再選一門定缺，手中有缺門必須先打，不能用缺門碰槓或胡牌。";
const battlePay = "底 1，四番封頂，自摸每家加 1。點槓付 2，暗槓各付 2，補槓各付 1。牌盡查花豬和聽牌，不退槓。";
const sc = { honors: "none", chi: false, orphans: false } as const;
const genericPay = "平胡底 1，門清、自摸各加一番，碰碰胡、七對各二番，混一色二番，清一色四番。每多一番翻倍，六番封頂。";
export const editions: Record<RuleId, Edition> = {
  riichi: {
    label: "日本立直", group: "經典", brief: "東風戰，門清可立直，至少一役。",
    guide: "有赤五、食斷、一發、振聽與多人榮和。寶牌不算役，立直付 1,000 點，之後只可摸切或合法暗槓。",
    pay: "每人 25,000 點，按番符計分。東四局後換莊結束，莊家和牌或流局聽牌連莊。採常用役種，不含所有競賽役、特殊流局與加槓。",
    sample: [0,1,2,13,27], options: {min: 1, reserve: 14},
  },
  classic: {
    label: "推倒胡", group: "經典", brief: "湊四組一對就能胡，適合暖身。",
    guide: "可吃上家，可碰槓，七對和十三么也能胡。放銃可多響，四局一場，每局輪莊。",
    pay: genericPay, sample: [9,10,11,33,33], options: {},
  },
  taiwan: {
    label: "台灣十六張", group: "經典", brief: "五組一對，補八花，連莊加台。",
    guide: "莊家 17 張，其他人 16 張。留 16 張，無七對、十三么。零台可胡，胡牌優先取近家，莊胡或流局連莊。",
    pay: "底 30，每台 10。莊家參與的每筆另計莊台與連莊台。門清自摸共三台，花槓取代正花。不另計七搶一、八仙過海。",
    sample: [34,35,36,37,27], options: {cards:16, flowers:8, pairs:false, orphans:false, multiRon:false, reserve:16},
  },
  hk: {
    label: "香港三番", group: "經典", brief: "舊章打花，三番起糊，十番封頂。",
    guide: "四順平糊一番，正花或無花可加番，混一色和對對糊各三番。可食上家，截糊取近家，不另計門清。",
    pay: "三至十番每份依次為 8、16、24、32、48、64、96、128。出銃獨付雙份，自摸三家各一份。",
    sample: [31,32,33,38,41], options: {flowers:8, min:3, pairs:false, multiRon:false},
  },
  battle: {
    label: "四川血戰", group: "經典", brief: "換三張、定缺，三家胡完才收局。",
    guide: exchange+"胡後退出，不再收付。可一炮多響，三家胡或牌牆摸完結束。",
    pay: battlePay, sample: [20,21,22,7,7], options: sc,
  },
  river: {
    label: "四川血流", group: "地方", brief: "胡完鎖手繼續摸，可再胡到牌盡。",
    guide: exchange+"胡張另放。胡後不再副露或槓，只可再胡或摸切，仍參與收付。",
    pay: battlePay, sample: [4,4,4,11,11], options: sc,
  },
  guangdong: {
    label: "廣東雞平胡", group: "地方", brief: "無花，雞胡可食，三番滿六番爆。",
    guide: "四順一對的平胡可用字牌作眼，混一色、對對胡各二番。自摸不另加番。清一色以上例牌取最高，單響。",
    pay: "雞胡 1 分，每番翻倍。小牌最高三番，例牌最高六番。放銃付一份，自摸三家各付一份。",
    sample: [3,4,5,27,27], options: {pairs:false, multiRon:false},
  },
  mcr: {
    label: "國標八分", group: "經典", brief: "八分起和，花分另計，可和組合龍。",
    guide: "可吃碰槓，也支援十三幺、全不靠、七星不靠、組合龍。花牌不計入八分門檻。一炮取近家。友局版不作競賽裁判。",
    pay: "三家先各付 8 分。點和另由放銃者付番分，自摸各加番分。每四局換圈，共十六局。",
    sample: [1,10,19,28,29], options: {min:8, flowers:8, rounds:16, multiRon:false},
  },
  singapore: {
    label: "新加坡麻將", group: "地方", brief: "八花四獸，一台起胡，五台封頂。",
    guide: "四獸為貓、鼠、雞、蜈蚣。每獸一台，四獸合計五台，仍須成牌。無花獸平胡四台，有花獸改計臭平胡。",
    pay: "一至五台每份 1、2、4、8、16，銃家雙份、其餘各一份。自摸三家各付雙份，無即付獎勵。",
    sample: [42,43,44,45,38], options: {min:1, flowers:12, pairs:false, multiRon:false},
  },
  changsha: {
    label: "長沙二五八", group: "地方", brief: "普通小胡要用二、五、八作將。",
    guide: "只有萬筒索，可吃碰槓。清一色、碰碰胡和七對不受二五八將限制。不含起手獎勵與抓鳥。",
    pay: "小胡 1 分，大胡每項加兩番，每番翻倍，六番封頂。點炮付一份，自摸每家付一份。",
    sample: [1,4,7,13,13], options: {honors:"none", orphans:false},
  },
  hangzhou: {
    label: "杭州財神", group: "地方", brief: "白板當財神，有財須爆頭，只自摸。",
    guide: "白板不吃碰槓。有財神時，摸前須留一張白板，其餘湊齊四組，摸到的牌與財神做眼。無財可平胡。此桌不計財飄與承包。",
    pay: "平胡 1 分、爆頭 2 分，槓上開花再翻倍。三家各付一份。",
    sample: [6,7,8,31,31], options: {joker:31,selfDraw:true,pairs:false,orphans:false},
  },
  red: {
    label: "紅中賴子", group: "地方", brief: "四張紅中作百搭，不吃，只自摸。",
    guide: "萬筒索加紅中。紅中能補暗手的順子、刻子或將，不用來碰槓，四紅中可直接胡。無抓鳥。",
    pay: "平胡 1 分，沒有賴子加一番，七對加兩番，四中四番。每番翻倍，三家各付一份。",
    sample: [18,33,20,33,33], options: {honors:"red",joker:33,chi:false,selfDraw:true,orphans:false},
  },
  shenyang: {
    label: "瀋陽開門", group: "地方", brief: "開門、三門齊、有幺九或字牌。",
    guide: "須至少吃碰明槓一次，暗槓不算開門。另須有刻或槓，中發白作將可替代此條件。不含旋風槓。",
    pay: "平胡 1 分，自摸、碰碰胡各加一番，每番翻倍。可一炮多響。",
    sample: [0,17,24,32,32], options: {pairs:false,orphans:false},
  },
  shanghai: {
    label:"上海敲麻", group:"地方", brief:"三元作花，先敲報聽，敲後鎖手。",
    guide:"中發白與八花都亮出補牌。打出後能聽，選「敲聽打出」才可胡；敲後只能胡或摸切，放過一次胡牌本局停胡。四組一對，不收七對。",
    pay:"底一花，正花、三元、風刻各一花，明槓另加一、暗槓加二。無花果十花。門清、槓花開、碰碰、混一色各翻一番，清一色兩番。每家上限 128 點。不計包牌，敲後不再槓。",
    sample:[32,33,31,35,38],options:{flowers:8,pairs:false,orphans:false,multiRon:false},
  },
  beijing: {
    label:"北京翻混",group:"地方",brief:"每局翻混，副露或三混只能自摸。",
    guide:"翻開一張，以同門下一張為混。九接一、北接東，三元按中發白循環。混不吃碰槓，有其他牌時不能打混。開門或手持三混只能自摸，四混可直接自摸。",
    pay:"每份底 1。門清、碰碰胡、七對各翻一番，清一色或槓開各翻兩番。四混每份 20。放銃包三份，自摸各一份。此桌不計燒莊及海撈。",
    sample:[4,5,6,7,8],options:{orphans:false,multiRon:false},
  },
  wuhan: {
    label:"武漢開口",group:"地方",brief:"翻賴子，須開口，小胡用二五八將。",
    guide:"每局翻一張定賴子，序數九接一，字牌按東南西北發白循環，中指發。賴子不可吃碰槓。須吃碰或明槓開口，小胡只許一賴且用二五八將，清一色、碰碰胡、全求人不限。",
    pay:"底 1，每副吃碰一番、槓兩番。無賴加一番；清一色、碰碰胡、全求人各兩番。點炮一份，自摸各付，六番封頂。友局不設皮、紅中槓、承包。",
    sample:[1,4,7,14,14],options:{orphans:false,pairs:false,multiRon:false},
  },
  zungjung: {
    label:"中庸麻將",group:"國際",brief:"牌型加分，雞和也能胡，跟打免責。",
    guide:"136 張，無花，四局輪莊。按中庸 v3.3 的牌型加分，同系列取高，無分雞和算 1 分。合計 320 封頂；列明 320 以上的牌型只取最高。七對可用未槓的四張作兩對。",
    pay:"胡家共收牌值的三倍。自摸或不超過 25 分由三家均付；大牌點和其餘兩家各付 25，責任家包餘額。從胡家上次捨牌起，同牌首打者負責，若是胡家本人則均付。",
    sample:[2,11,20,27,27],options:{multiRon:false},
  },
  american: {
    label:"美式牌卡",group:"國際",brief:"三輪傳牌、八百搭，照本館牌卡湊胡。",
    guide:"八花可互代，不補花。開局依序向右、對面、左各傳三張，不傳百搭。對照下方本館原創牌卡湊足 14 張；百搭只能補三張以上的同牌組，不能補單張和對子。",
    pay:"非門清牌型可叫三至五張同牌組，不補摸。輪到你打牌時可用正牌換回任一明組的百搭。自摸每家付雙份，點胡銃家付雙份、另外兩家各一份。只打第一輪查爾斯頓，不設盲傳、禮讓傳或無百搭翻倍。",
    sample:[47,46,33,33,46],options:{chi:false,joker:46,flowers:8,pairs:false,orphans:false,multiRon:false},
  },
  filipino:{
    label:"菲律賓十六張",group:"國際",brief:"字牌一律補花，可胡七對加一組。",
    guide:"萬筒索組成五組一對，或不副露的七對加一順或一刻。風牌、三元與八花均亮出補摸。無百搭，七對部分可用四張相同牌作兩對。",
    pay:"底 1 倍。門清、清一色、全刻、無花、海底自摸、同門一至九各加 1，七對加一組另加 2。自摸各付兩份，點胡銃家兩份、旁家各一份。暗槓各家即付 1 點，流局保留。",
    sample:[37,27,33,34,39], options:{cards:16,flowers:8,pairs:false,orphans:false,multiRon:false},
  },
  vintage:{
    label:"中式古典",group:"國際",brief:"刻槓算底，莊家雙付，三家另算差額。",
    guide:"留 14 張，八花，東圈四局。和牌底 10，另按刻、槓、字對、花牌與和法加底再翻倍。無七對，十三么、字一色、四喜等限 500 分。友局不計報聽。",
    pay:"三家付胡家手牌值，放銃不另罰。未胡者按各自已成的刻槓、字對和花牌兩兩補差額，涉及莊家的每筆加倍。詳細分項在結算頁。",
    sample:[27,27,27,38,34], options:{flowers:8,reserve:14,pairs:false,multiRon:false},
  },
  custom: {
    label: "自訂房規", group: "自訂", brief: "按你們習慣的牌組、吃碰與起胡番數開桌。",
    guide: "選好後整場固定。十六張用五組一對。百搭只在暗手使用，不可副露。達門檻才可胡，花牌在達標後加分。",
    pay: genericPay, sample: [27,28,29,30,33], options: {},
  },
};

export const ruleIds = Object.keys(editions) as RuleId[];
export const preset = (id: RuleId): Rules => ({ ...baseRules, id, ...editions[id].options });
export const customChoices = {
  cards:[13,16], honors:["all","red","none"], flowers:[0,8], joker:[-1,31,33], min:[0,1,2,3],
  rounds:[1,4,8,16], chi:[true,false], pon:[true,false], selfDraw:[true,false],
  pairs:[true,false], orphans:[true,false], multiRon:[true,false], manual:[true,false],
} as const;

export function readRules(input: unknown): Rules | null {
  if (input === undefined) return preset("riichi"); // Pre-upgrade clients.
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const values = input as Record<string, unknown>;
  if (typeof values.id !== "string" || !Object.hasOwn(editions, values.id)) return null;
  const rules = preset(values.id as RuleId);
  if (rules.id !== "custom") return Object.keys(values).length === 1 ? rules : null;
  for (const [key, value] of Object.entries(values)) {
    if (key === "id") continue;
    if (!Object.hasOwn(customChoices, key) || !(customChoices[key as keyof typeof customChoices] as readonly unknown[]).includes(value)) return null;
    Object.assign(rules, { [key]: value });
  }
  if ((rules.joker === 31 && rules.honors !== "all") || (rules.joker === 33 && rules.honors === "none")) return null;
  if (rules.cards === 16) rules.pairs = false;
  if (rules.cards === 16 || rules.joker !== -1 || rules.honors !== "all") rules.orphans = false;
  if (rules.selfDraw) rules.multiRon = false;
  if (rules.manual) {
    rules.min = 0;
    rules.orphans = rules.pairs = rules.multiRon = false;
  }
  return rules;
}
