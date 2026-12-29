// The client selects a preset. Only this allowlist can describe a server room.
export type RuleId = "riichi" | "classic" | "hk" | "guangdong" | "taiwan" | "singapore" |
  "battle" | "river" | "mcr" | "changsha" | "hangzhou" | "red" | "shenyang" | "custom" |
  "shaanxi" | "zhengzhou" | "pingdu" | "chifeng" | "hefei" | "wuhu" | "nanjing" | "suzhou" |
  "zhuanzhuan" | "shenzhen" | "liuzhou" | "guiyang" |
  "fuzhou" | "hainan" | "kunming" | "tianjin" |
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
  secondJoker?: number;
  min: number;
  rounds: number;
  reserve: number;
};
export const suits = ["萬", "筒", "索"];
export const winds = ["東", "南", "西", "北"];
export const honors = [...winds, "白", "發", "中", "春", "夏", "秋", "冬", "梅", "蘭", "菊", "竹", "貓", "鼠", "雞", "蜈", "百", "花", "財", "盆"];
export const tileText = (type: number) => type < 27 ? (type % 9 + 1) + suits[Math.floor(type / 9)] : honors[type - 27];
export const deckSize = (r: Rules) => r.id==="american"||r.id==="suzhou"?152:r.id==="hefei"?84:108 + (r.honors === "all" ? 28 : r.honors === "red" ? 4 : 0) + r.flowers;
export const sichuan = (r: Rules) => r.id === "battle" || r.id === "river";
export const eightSuit = (r: Rules) => ["hefei","pingdu","wuhu"].includes(r.id);
export const isWild = (r:Rules,t:number) => r.joker===t || r.secondJoker===t;
export const repeats = (r:Rules) => ["taiwan","shaanxi","chifeng","hainan","fuzhou"].includes(r.id);
export const units = (r: Rules) => r.id==="hefei"?"咀":r.id==="nanjing"||r.id==="suzhou"?"花":
  r.id==="changsha"?"項大胡": ["shaanxi","zhengzhou","pingdu","chifeng","wuhu","zhuanzhuan","shenzhen","liuzhou","guiyang","tianjin","hainan","fuzhou"].includes(r.id)?"分": r.id === "taiwan" || r.id === "singapore" ? "台" : r.id === "mcr" ? "分" :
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
const exchange = "每家暗選同門三張，全桌隨機同向交換。再選一門定缺，缺門先打，不能用缺門碰槓或胡牌。過胡至自己摸碰槓前只可胡更高番。";
const battlePay = "底 1，四番封頂，自摸每家加 1。點槓付 2，暗槓各付 2，補槓各付 1。槓後首打點炮，最近一筆槓分另轉給每位胡家。牌盡無叫退稅，再查花豬與大叫。";
const sc = { honors: "none", chi: false, orphans: false } as const;
const genericPay = "平胡底 1，門清、自摸各加一番，碰碰胡、七對各二番，混一色二番，清一色四番。每多一番翻倍，六番封頂。";
export const editions: Record<RuleId, Edition> = {
  riichi: {
    label: "日本立直", group: "經典", brief: "東風戰，門清可立直，至少一役。",
    guide: "有赤五、食斷、一發、振聽與多人榮和。吃碰可選赤五或普通五，禁止食替（同張及順子另一端）。寶牌不算役，立直付 1,000 點，之後只可摸切或合法暗槓。",
    pay: "每人 25,000 點。連風雀頭 4 符，不切上滿貫，13 番起累計役滿。東四換莊結束，終局供託由首名均分，餘點按起始座次。莊家和牌或流局聽牌連莊。流局加一本場；加槓可搶，暗槓只限國士搶槓。含雙立直、天和、地和。單倍役滿，無特殊途中流局。",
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
    pay: "底 30，每台 10。莊家參與的每筆另計莊台與連莊台。門清自摸共三台，花槓取代正花。七搶一、八仙過海各八台，不疊其他牌型；前者單花者付，後者三家付。",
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
    guide: "可吃碰槓，支援十三幺、全不靠、七星不靠、組合龍。依世界麻將組織綠皮書計七對自摸加不求人 4 分、雙暗槓 8 分、明暗槓 6 分。本桌七對可兼計字一色與清混幺九；花不抵八分。單響取近家。",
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
    guide: "只有萬筒索，可吃碰槓。清一色、碰碰胡、七對、將將胡、全求人不限將。莊家起手成牌算天胡，閒家接莊家首打算地胡，各一項大胡。過胡後要更高大胡，直到摸吃碰槓。無起手小胡，槓後補一張。",
    pay: "小胡 1，涉莊 2；大胡每項 6，涉莊另加 1。翻兩鳥，從莊家起按點數輪數。鳥落胡家或付款方，該筆翻倍；小胡自摸在算鳥後每家再加 1。海底用胡張作鳥。",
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
  shaanxi: {
    label:"陝西硬將", group:"地方", brief:"二五八硬將，莊家收付翻倍。",
    guide:"萬筒索，不吃，可碰槓。只收四組一對，任何牌型都必須以二、五、八作將。過胡同張須等自己摸、碰或槓。炮子固定零，不帶風或賴子。",
    pay:"點炮獨付 1，自摸各付 2，涉及莊家的胡分翻倍。直槓供牌者付 1，補槓各 1，暗槓各 2；槓分不翻倍，流局保留。",
    sample:[1,4,7,16,16],options:{...sc,pairs:false,multiRon:false},
  },
  zhengzhou: {
    label:"鄭州自摸",group:"地方",brief:"不帶混，不接炮，七對自摸翻倍。",
    guide:"無字牌，不吃，可碰槓。四組一對或門清七對，只能自摸，不搶槓。選零跑、無混、不加莊，開七對加倍。",
    pay:"自摸各付 2，七對各 4。直槓向供牌者收 1，補槓向原被碰者收 1，暗槓向三家各收 2。流局退槓。",
    sample:[21,12,12,22,22],options:{...sc,selfDraw:true,multiRon:false},
  },
  pingdu: {
    label:"青島平度",group:"地方",brief:"同門滿八張，只有胡家收槓分。",
    guide:"含字不吃，數牌同一門至少八張，含副露及槓的實張。無混、不扣聽，過胡到自己打牌後解除。末四張依序自摸，不出牌、不開槓。",
    pay:"平胡 1，碰碰胡、清一色、七對 2，豪七 4，雙豪七 8，取高。一條龍、手把一、槓開各翻倍，再加明槓 1、暗槓 2。點炮獨付，自摸各付。",
    sample:[13,10,11,12,13],options:{chi:false,orphans:false,multiRon:false},
  },
  chifeng:{
    label:"赤峰飄胡",group:"地方",brief:"點炮包三家，末四張只自摸。",
    guide:"含字不吃，開飄胡、關清一色翻倍。過胡後須等自己打牌才能再接炮。餘十八張開始分張，四家依序各摸一次，只可自摸，尾留十四張。",
    pay:"平胡 1，飄胡 2，七對 4，豪七 8，雙豪七 16，十三幺 8。槓開、槓炮翻倍。自摸各付雙份；點炮者自己的份翻倍並包另兩家。涉莊的胡分逐筆翻倍。明槓各 1、暗槓各 2，流局退槓。",
    sample:[28,31,31,31,28],options:{chi:false,multiRon:false,reserve:14},
  },
  hefei:{
    label:"合肥斬么九",group:"地方",brief:"只用二至八，八枝起胡，可暗槓。",
    guide:"全桌 84 張，只可暗槓或胡牌。四組一對或七對，同門至少八張。最後四張每家一摸，只自摸不出牌。四人輪莊，不加連莊咀。",
    pay:"底 15 咀，加超八枝張數、缺門 2、暗刻每組 1、會、活、雙龍子等。七對 10，豪七 50，雙豪七、清一色各 100。海底加 15，槓開翻倍。點炮獨付，自摸各付。",
    sample:[3,1,2,3,7],options:{...sc,pon:false,multiRon:false},
  },
  wuhu:{
    label:"蕪湖八支",group:"地方",brief:"紅中不是百搭，壓檔按點數加支。",
    guide:"數牌加四紅中，不能吃。四組一對，至少八張同門數牌。壓檔須只聽順子中間一張。筒萬索按實際張數計支。無報警、包牌。",
    pay:"底番：平胡 4、壓檔 6、自摸 8、自摸壓檔 10。最多門張數加壓檔點數為支番，接炮減半進位。涉莊再加底番；另計嘴子、交牌、明暗槓，搶槓三倍。點炮獨付，自摸各付。",
    sample:[33,3,4,5,33],options:{...sc,honors:"red",pairs:false,multiRon:false},
  },
  nanjing:{
    label:"南京砸二",group:"地方",brief:"跑二十，三元補花，開門小胡四硬花。",
    guide:"不吃，三元與八花共二十硬花，亮出補摸。開門小胡至少四硬花，軟花不能抵。門清或大胡可無硬花。採砸二跑二十，不打比下胡、罰花。",
    pay:"底 20，每花 2。門清加 20，混一色、對對胡各 40，清一色 60，七對加 80 起不計門清。莊家起手天胡 320、接莊首打地胡 280，兩者獨計。銃家獨付，自摸各付。搶槓及明槓開花包三份；明槓供牌者付 6，暗槓各 3。",
    sample:[32,35,27,27,33],options:{flowers:8,chi:false,orphans:false,multiRon:false},
  },
  suzhou:{
    label:"蘇州花麻將",group:"地方",brief:"二十八花，三花自摸、四花接銃。",
    guide:"萬筒索及四風入手。三元、四張百搭、八花與鼠財貓盆共二十八花，全補摸。不吃，門清不限花，開門三花自摸或四花點胡。無硬花、風刻及槓時，即使碰過數牌也算大門清，加 10。",
    pay:"成牌 5 加花，混一色、對對、槓花開各 5，清一色 10。七對加 15 且硬花加倍，不重計小門清。點炮獨付，自摸各付，直槓開花由供牌者包三份。無豹子、滴零。",
    sample:[48,43,46,42,49],options:{flowers:8,chi:false,orphans:false,multiRon:false},
  },
  zhuanzhuan:{
    label:"湖南轉轉",group:"地方",brief:"留尾六鳥，一五九中鳥，全空也得分。",
    guide:"只有數牌，可碰槓不可吃。四組一對，任意將，不分大小胡。牌尾六張固定保留作鳥。點炮或搶補槓由一人付，自摸各付。",
    pay:"底 1，自摸 2 且每槓再加 1。六鳥中一、五、九每張加 1；全不中反加 6，全中加 12。鳥分加在每一筆，不另外翻倍。",
    sample:[0,4,8,13,26],options:{...sc,reserve:6,pairs:false},
  },
  shenzhen:{
    label:"深圳抓馬",group:"地方",brief:"廣東推倒胡，胡後抓兩馬。",
    guide:"含字不吃，可碰槓。四組一對或七對，只能自摸或搶補槓。翻餘牌前兩張，東家中一五九東，南家二六南中，西家三七西發，北家四八北白。",
    pay:"每家付 2，每中一馬另加 2。搶槓由補槓者包三份，直槓開花由供槓者包三份。直槓供牌者付 3、補槓各 1、暗槓各 2，流局退槓。首巡無碰槓且四家打同牌，跟莊：莊付三家各 1。",
    sample:[27,4,33,7,31],options:{chi:false,orphans:false,multiRon:false},
  },
  liuzhou:{
    label:"柳州十三幺",group:"地方",brief:"同門相隔三以上，七字齊為七星爛。",
    guide:"含字，吃上家、碰槓皆可。可胡四組一對、七對，或無副露的散牌十三幺：三門皆有，同門相隔至少三，字牌不重。集齊七字為七星爛。",
    pay:"平和點胡 5，莊胡 7；自摸每家 2、涉莊 4。散牌點胡 8，莊胡 10；自摸 3、涉莊 5。七星、七對、碰碰、清一色點 35 摸 15；清碰、清七對、字一色再倍。槓開、槓炮、搶槓翻倍。",
    sample:[28,0,3,7,32],options:{orphans:false,multiRon:false},
  },
  guiyang:{
    label:"貴陽捉雞",group:"地方",brief:"有豆可接平胡，胡後翻雞，全桌結雞。",
    guide:"只有數牌，不吃。平胡無豆須自摸，已槓、大牌、熱炮或搶補槓可點胡。胡後翻餘牆首張，同門下一張與一索是雞。手牌、副露、未被取走的捨牌都計，翻九索時一索算雙。",
    pay:"平胡 1、大對 5、七對 7、龍七或清一色 10、清大對 15、清七對 17、清龍七 20。自摸各付，點炮獨付，搶槓包三份。每雞另收三家各 1。直槓供牌者付 1，暗槓各 2、補槓各 3。熱炮燒豆和雞。",
    sample:[18,8,0,18,18],options:{...sc,multiRon:false},
  },
  fuzhou:{
    label:"福州金雀",group:"地方",brief:"十六張，三十六花，開牌可搶金。",
    guide:"五組一對。字牌、八花全補；牌尾翻到花算莊家的，再翻到數牌為金。金不能打、不能吃碰槓。開金時可搶金，莊須先選一張非金換出，莊起依座次截胡。",
    pay:"底 3，金和花每張加 1，四同字、四季、四君子每套另加 2；明槓加 1、暗槓加 2，每連莊加 2。點胡 ×1、自摸 ×2、三金倒 ×3、金雀 ×4、搶金 ×5、金龍 ×8，依本館取高。三家各付。",
    sample:[27,34,21,21,21],options:{cards:16,flowers:8,pairs:false,orphans:false,multiRon:false},
  },
  tianjin:{
    label:"天津雙混",group:"地方",brief:"翻牌和下一張都是混兒，只自摸。",
    guide:"不吃、不接炮、不搶槓。翻牌及同門下一張都是混兒，九接一，北接東，字牌白中發循環。不能打混或用混碰槓。四組一對，開提溜，無七對。",
    pay:"每家付：提溜 1，捉五萬 3，龍 4，捉五龍 7。無混、混兒吊、本混龍、槓開各翻倍，捉五僅可配雙混吊。明槓各 1、暗槓各 2，流局照計。不拉莊。",
    sample:[3,4,5,9,10],options:{chi:false,selfDraw:true,multiRon:false,pairs:false,orphans:false},
  },
  kunming:{
    label:"昆明軟爛",group:"地方",brief:"可吃碰槓，軟爛、七星、么牌都能胡。",
    guide:"同門相隔至少三、字不重可胡軟爛，集齊七字成七星。么牌只含一九和字，不要求四組一對。兩種都須無副露。過胡到摸吃碰槓前只可接更高番。",
    pay:"平胡 0 番按 1 付，軟爛、么牌 1，七星、七對 2，龍七、清一色、槓花、海底自摸 4，雙龍七 8，天胡 12，取最高。自摸各雙，點炮雙、旁家單，胡家不互付。明槓各 1、暗槓各 2，槓炮退最後一槓。",
    sample:[0,3,7,27,31],options:{orphans:false},
  },
  hainan:{
    label:"海南有番",group:"地方",brief:"有番可接炮，無番靠自摸或搶槓。",
    guide:"八花，留尾 15 張。門清、二五八將、四順、正花、門風刻、令風刻、三元刻、混一色或大牌均為有番，可接炮。自摸不限。四局一令，東南西北共十六局。",
    pay:"番是資格，不累乘。平胡 1，自摸、七對、碰碰、清一色 2，槓開 3，十三幺 13，取高。自摸三家各付；點炮雙份、旁家單份。無番搶補槓或雙方三道包牌時，責任家獨付三份。",
    sample:[34,38,13,13,27],options:{flowers:8,reserve:15,rounds:16,multiRon:false},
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
