import { editions, type RuleId } from "./variants.ts";

export const regions:Record<string,RuleId[]>={
  "華東":["hefei","suzhou","nanjing","pingdu","wuhu","shanghai","hangzhou","fuzhou"],
  "北方":["shaanxi","chifeng","zhengzhou","beijing","shenyang","tianjin"],
  "中西部":["guiyang","zhuanzhuan","changsha","river","wuhan","red","kunming"],
  "華南南洋":["liuzhou","shenzhen","guangdong","singapore","hainan"],
};
const aliases:Partial<Record<RuleId,string>>={
  fuzhou:"福建 金雀 三金倒 抢金 搶金",tianjin:"天津双混 天津混儿 混兒 捉五 捉伍 捉五魁 本混龙",
  kunming:"雲南 云南 昆明软烂 七星烂 七星爛 么牌",hainan:"海口 海南有番 海南 令風 正花",
  hefei:"安徽 合肥斩幺九 八枝",wuhu:"安徽 芜湖八支 红中",pingdu:"山东 山東 青岛平度 平度八张",
  suzhou:"江苏 江蘇 苏州花麻将",nanjing:"江苏 江蘇 砸二跑二十",hangzhou:"浙江 杭州财神 白板",
  shaanxi:"陕西硬将 二五八 西安",chifeng:"内蒙古 內蒙古 赤峰飘胡",
  zhengzhou:"河南 郑州自摸",shenyang:"辽宁 遼寧 沈阳开门",beijing:"翻混儿 北京混儿",
  guiyang:"贵州 贵阳捉鸡 貴州",zhuanzhuan:"湖南转转 转转胡 轉轉胡 六鸟 六鳥 抓鸟 抓鳥",changsha:"湖南 长沙二五八 扎鸟 扎鳥",wuhan:"湖北 武汉开口 赖子",
  river:"四川血流成河",red:"红中赖子 湖南",liuzhou:"广西 廣西 七星烂",
  shenzhen:"广东 廣東 深圳抓马 廣東推倒胡 广东推倒胡 买马",guangdong:"广东鸡平胡",singapore:"新加坡麻将 南洋",
};

// Room titles use traditional characters. Accept common simplified names
// and filler words without inferring a different variant from a failed query.
const norm=(s:string)=>s.replace(/[\s·・、]/g,"").replace(/麻[將将]/g,"").replaceAll("幺","么");
export function localMatches(input:string,area:string){
  if(!input.trim())return regions[area]??[];
  const q=norm(input);
  return Object.values(regions).flat().filter(id=>{
    const e=editions[id];
    return [e.label,e.brief,...(aliases[id]??"").split(" ")].some(text=>norm(text).includes(q));
  });
}
