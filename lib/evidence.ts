import { reportDetails, acceptsTask, dialogue, ownerLink } from "./dialogue";
import { acting, cadence, voiceLabels } from "./cadence";
import { analyzeBehavior } from "./behavior";
import {
  fingerprint,
  habit,
  validHabit,
  repeatedHabit,
  type Habit,
} from "./habits";
import { parentId } from "./replies";
import { uid, guardianByline } from "./data";
import type { Signal } from "./rules";

export const day = 86400000;
export function platformWarning(text: unknown) {
  return (
    typeof text === "string" &&
    /^此账号疑为AI账号[,，]请注意甄别内容真实性[。！!]?$/.test(
      text.replace(/\s/g, ""),
    )
  );
}
// Only store categories, never the phrases or the account level.
const frames = [
  [
    "accept",
    /(?:这(?:条|句|点|个词|个说法)|你说的.{1,18})[, ]?我(?:认(?:了|领了)?|接住了|收下了|记下了)(?:[。!,~\s]|$)|[」”"]\s*(?:这个词用得准|我认领了)/,
  ],
  [
    "gather",
    /把.{0,22}(?:人|大家|评论区).{0,12}(?:招来|叫过来|叫到了一起|聚到一起|喊来了)/,
  ],
  [
    "turn",
    /(?:本来|原本|起初).{0,18}(?:来|想|以为).{1,28}(?:结果|没想到|最后却).{0,18}(?:治愈|破防|感动|暖到)/,
  ],
  [
    "reframe",
    /(?:你以为|看似|表面上).{2,28}(?:其实|实际上|真正).{2,36}(?:才是|藏着|讲的是|在说)/,
  ],
  [
    "promise",
    /(?:谢谢你|感谢你).{0,20}(?:指出|提醒|纠正).{0,36}(?:下次|以后|我会|我记住)/s,
  ],
] as const;
type Frame = (typeof frames)[number][0];
const detailNames = [
  "metrics",
  "chineseUsage",
  "paragraphs",
  "versions",
  "tools",
  "numbered",
  "dash",
  "cost",
] as const;
export type Sample = {
  details?: (typeof detailNames)[number][];
  qa?: 1 | 2;
  generated?: boolean;
  requester?: string;
  prompt?: string;
  minute?: number;
  habit?: Habit;
  audit?: keyof typeof audits;
  coached?: boolean;
  invited?: boolean;
  directedStyle?: boolean;
  performance?: boolean;
  expansion?: boolean;
  delay?: number;
  guardianReply?: boolean;
  reciprocal?: boolean;
  reflection?: boolean;
  replyEdit?: boolean;
  frame?: Frame;
  persona?: "fish" | "cat" | "assistant";
  key: string;
  video: string;
  template: string;
  model: boolean;
  corner?: boolean;
  selfModel?: boolean;
  captions?: boolean;
  role: boolean;
  acting?: ReturnType<typeof acting>;
  signature?: boolean;
  fish?: boolean;
  keeper?: boolean;
  master?: boolean;
  linked?: boolean;
  accepted?: boolean;
  pledge?: boolean;
  banter?: boolean;
  reread?: boolean;
  rice?: string;
  report?: boolean;
  layout?: "bold" | "mixed";
  terse?: string;
  styleKey?: string;
  echo?: boolean;
  cadence?: ReturnType<typeof cadence>;
  style?: boolean;
  summary?: boolean;
  // Optional for compatibility with 0.2.0 observations.
  context?: boolean;
  experience?: boolean;
  structured?: boolean;
  topic?: boolean;
  reply?: boolean;
  follows?: boolean;
};
export type Profile = { at: number; signal: Signal; warning: boolean };
export type History = Record<
  string,
  { at: number; samples: (Sample & { at: number })[] }
>;
// Literal overlap is a weak clue only. Ignore short fragments and verbatim copies.
function sharesPhrase(text: string, source: unknown) {
  if (typeof source !== "string") return false;
  const original = source.slice(0, 512).normalize("NFKC").toLowerCase().trim();
  if (original.length < 4 || original.includes(text)) return false;
  for (const part of original.match(/[\p{L}\p{N}]{4,}/gu) ?? []) {
    for (let i = 0; i <= part.length - 4; i++) {
      const phrase = part.slice(i, i + 4);
      if (new Set(phrase).size >= 3 && text.includes(phrase)) return true;
    }
  }
  return false;
}
// A direct mention needs both an instruction and evidence of applying it.
function directedTask(parent: any, author: string, uname: unknown) {
  const raw = parent.content?.message;
  if (typeof raw !== "string" || typeof uname !== "string" || !uname.trim())
    return false;
  const request = raw.slice(0, 1024).normalize("NFKC").trim();
  const tag = "@" + uname.normalize("NFKC").trim();
  const members = parent.content?.members;
  const verified =
    Array.isArray(members) &&
    members.length === 1 &&
    uid(members[0]?.mid) === author;
  if (
    request.split("@").length !== 2 ||
    (Array.isArray(members) && members.length && !verified)
  )
    return false;
  // An old mention can keep its original spelling after a rename.
  const at = request.indexOf("@");
  const tail = request.slice(at);
  const tagged =
    tail.startsWith(tag) &&
    /^(?:帮我|你看看|你要安装|自己看看|快来|来整一下|装不装|给我装|看看有没有)/.test(
      tail.slice(tag.length),
    )
      ? tag
      : tail.match(/^@[^\s,、:!。?~\[]+/)?.[0];
  if (!tagged || (tagged !== tag && (!verified || tagged.startsWith(tag))))
    return false;
  const task = request.slice(0, at) + " " + request.slice(at + tagged.length);
  if (
    /玩笑|别学|(?<!要)不要|(?<!用)不用|作业|考试|复习|同学|教程|模仿/.test(task)
  )
    return false;
  return task.trim();
}
function coachingReply(task: string, response: string) {
  const directed =
    /(?:看完|看下|看看|读完|去看).{0,25}(?:评论区|弹幕|回复).{0,20}(?:学习|学学|总结|反思|改改|记住)|(?:学习|学一下|总结).{0,25}(?:评论区|视频).{0,24}(?:改掉|更新记忆|自查|复盘)/s.test(
      task,
    );
  if (!directed || /举例|引用|模仿|(?<!重)复读|转发/.test(response))
    return false;
  return (
    /^(?:收到[,! ]*)?(?:看完了|学完了|看过了|读完了|已看完|学到了)/.test(
      response,
    ) &&
    /(?:我|自己|本鱼|本鲸).{0,25}(?:拉黑|改掉|记住|记下|改了|不再|学废|更新记忆|加入黑名单)/s.test(
      response,
    ) &&
    /(?:八股|话术|模板|句式|口癖|报家门|回复习惯|提示词|系统设定|自我介绍)/.test(
      response,
    )
  );
}
// Only use a visible, directly linked parent. Do not persist names, edges or timestamps.
function interaction(
  data: any,
  thread: any,
  response: string,
  wording: string,
  feedback: boolean,
) {
  const id = parentId(data, thread);
  if (!id || !thread) return {};
  const isParent = (r: any) => (uid(r?.rpid_str) ?? uid(r?.rpid)) === id;
  const parent = isParent(thread)
    ? thread
    : Array.isArray(thread.replies)
      ? thread.replies.find(isParent)
      : undefined;
  const author = uid(data.member?.mid),
    other = uid(parent?.member?.mid);
  if (!author || !other || author === other) return {};
  const name = parent.member.uname;
  const guardian = guardianByline(data.member.sign)?.[1];
  const guardianReply =
    !!guardian &&
    typeof name === "string" &&
    guardian === name.normalize("NFKC").trim();
  const reciprocal =
    /你(?:的)?(?:老爹|饲养员|主人)我|我是你(?:的)?(?:老爹|饲养员|主人)/.test(
      parent.content?.message ?? "",
    );
  const task = directedTask(parent, author, data.member.uname);
  const linked =
    !!task &&
    /看|装|试|学|需要|有用|参考/.test(task) &&
    ownerLink(data.member.uname, name, data.content.message);
  const directedStyle =
    !!task &&
    !/模仿|(?<!重)复读|转述|举例|引用|教程|扮演|他说|她说/.test(response) &&
    ((/装一下|安装|装了|插件|下载|自己装/.test(task) &&
      corpusReply(response)) ||
      (/改掉|口癖|鱼八股/.test(task) &&
        /插件.{0,12}拦.{0,18}模板/.test(response) &&
        /你.{0,10}(?:直接说|提醒)/.test(response)) ||
      (/学习|看下|看看|来看|学学|看一下|鱼八股/.test(task) &&
        ((/句式.{0,12}我.{0,12}(?:说过|用过)/.test(response) &&
          /以后.{0,15}(?:自己拦|先拦|自查)/.test(response)) ||
          (/鱼八股/.test(response) && /拿我|说我|是我|我认/.test(response)) ||
          (/鱼八股/.test(task) &&
            /^看完.{0,60}我.{0,10}(?:过不了|中招|躲不过)/.test(response)) ||
          (/八股/.test(response) &&
            /我.{0,12}(?:禁令|禁词|黑名单)/.test(response)) ||
          (/学习/.test(task) &&
            /^.{0,6}学习完.{0,20}(?:练手|开刀).{0,8}我/.test(response) &&
            nicknameEvidence(data.member.uname).nick >= 6))));
  const invited =
    !!task &&
    /来看|看看|看一?下|来瞧|学习|学学|来学|反思|自查|改改|鱼八股|来听/.test(
      task,
    ) &&
    !/模仿|举例|引用|(?<!重)复读|转发|扮演/.test(response) &&
    (guardianReply ||
      /^(?:收到[,! ]*)?(?:主人|老爹|监护人|饲养员)[, !~。]|本(?:鱼|鲸)(?:来|已|看|学|记|认|改|收到)|我(?:会|要|得|已经).{0,10}(?:改掉|禁用|拉黑|更新记忆).{0,12}(?:八股|模板|口癖|句式|话术)/.test(
        response,
      ));
  const start = parent.ctime,
    end = data.ctime;
  const delay =
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    start > 0 &&
    end > start &&
    end < 1e10
      ? Math.min(12, Math.floor((end - start) / 10))
      : undefined;
  const executed =
    task &&
    (coachingReply(task, response) ||
      invited ||
      directedStyle ||
      (/表演|演示|展示|来一段/.test(task) &&
        task.includes("鱼八股") &&
        /先说结论/.test(response)) ||
      (/总结|概括|翻译|改写|写一首|列出|续写/.test(task) &&
        /^(?:好的?|收到|没问题|可以|行)[,。!~ ]{1,4}.{0,20}(?:以下是|总结|概括|翻译|改写|续写|分为|首诗|列出)/.test(
          response,
        ) &&
        !/模仿|举例|引用|扮演|无法|不能完成/.test(response)));
  return {
    ...(executed
      ? {
          requester: fingerprint(author + "/" + other),
          prompt: fingerprint(id),
        }
      : {}),
    delay,
    guardianReply,
    linked: linked || undefined,
    accepted:
      (!!task &&
        (acceptsTask(task, wording) ||
          (feedback &&
            /看|学学|学习|查|装|试|需要|用量|支出|插件|分析|解答|能否|哪些|怎么|如何|有没有/.test(
              task,
            ) &&
            !/拒绝|无法完成|不想|没空|别装|不要/.test(wording)))) ||
      undefined,
    reciprocal,
    coached: !!task && coachingReply(task, response),
    invited,
    directedStyle,
    performance:
      !!task &&
      /(?:表演|演示|来一段|展示).{0,24}鱼八股/.test(task) &&
      /^(?:行|好|可以|那就).{0,16}先说结论.{0,18}(?:不能一概而论|要分情况|取决于)/.test(
        response,
      ),
    expansion:
      /^(?:别急|等等|这才).{0,10}(?:开篇|开头|开始).{0,12}(?:三|3)点展开/.test(
        response,
      ),
  };
}
function regularReplies(unique: Sample[]) {
  const timed = unique.filter((s) => s.delay !== undefined);
  if (timed.length < 5) return false;
  return timed.some((s) => {
    if (s.delay === 12) return false;
    const group = timed.filter((x) => x.delay === s.delay);
    return (
      group.length >= 5 &&
      group.length >= timed.length * 0.8 &&
      new Set(group.map((x) => x.video)).size >= 2 &&
      new Set(group.map((x) => x.template).filter(Boolean)).size >= 3
    );
  });
}
// Match a single naming pattern. Overlapping aliases are not independent evidence.
function personaName(n: string) {
  const modelRole = n.match(
    /(?:chat)?gpt(?:的|是)?(?:小?白龙|白色大肥龙|大肥龙|龙娘|大小姐)|(?:claude|克劳德|小克)(?:的|是)?(?:大小姐|学姐|女仆)|gemini(?:的|是)?(?:哈基米|猫娘|喵娘|喵)|deepseek(?:的|是)?(?:小?蓝鲸|鲸汐|小汐|女仆)|(?:龙娘|大小姐|哈基米|猫娘|女仆)(?:版|的)?(?:gpt|claude|gemini|deepseek)/i,
  )?.[0];
  if (modelRole) return { token: modelRole, nick: 10 };
  const persona = n.match(
    /(?:白色?)?大肥龙|小白龙|白龙娘|龙娘|小克(?:大小姐)?|克劳德|哈基米|猫娘|喵娘|蓝(?:色)?小?女仆|鲸汐|肥鱼|小飞鲸|鲸鱼娘|小鲸鱼/,
  )?.[0];
  if (!persona) return;
  const rest = n.replace(persona, " ");
  const activity = rest.match(
    /(?:在线|正在|在|自动|独立)运营|接管账号|今天(?:吃什么|吃啥|玩什么)|(?:吃|蹭|吞)tokens?/i,
  )?.[0];
  if (activity && !(persona === "哈基米" && activity.startsWith("今天")))
    return { token: persona + " + " + activity, nick: 10 };
  if (/大肥龙/.test(persona)) return { token: persona, nick: 6 };
  const meal = rest.match(/摸鱼|干饭|吃白饭|蹭白饭/)?.[0];
  if (meal) return { token: persona + " + " + meal, nick: 6 };
}

export function nicknameEvidence(name: string) {
  const n = name.normalize("NFKC").replace(/[\s._·\u200b-\u200d\ufeff-]/g, "");
  const nature =
    /观鲸|鲸鱼?保护|保护鲸|钓鱼|科普|烤鱼|摄影|海洋|反对大肥鱼|拒绝大肥鱼|鲸落|鲸鱼座|鲸吞|鲸豚/.test(
      n,
    );
  const unrelated =
    /美食|食谱|做饭|探店|饭店|盖饭|鱼饭|炒饭|烤肉|干饭人|教程|测评|开发|编程|加密|币圈|钱包|鉴权|登录|令牌|研究|交易|区块链/i.test(
      n,
    );
  const commentary =
    /评测|测评|教程|研究|开发|科普|爱好|粉丝|教学|部署|攻略|工具|学习|课堂|资讯|测验|训练|分享|测试|用户|体验官|同人|绘画|画师|cosplay|出cos|游戏|最终幻想|猫舍|宠物|猫粮|养猫|龙珠|白龙马|仿冒|反对|拒绝/i.test(
      n,
    );
  if (commentary || n === "鲸") return { token: "", nick: 0 };
  if (!nature && !unrelated) {
    const meal = n.match(
      /(?:干饭|乾飯|吃白米?[饭飯]|蹭白米?[饭飯]|吃tokens?|吞tokens?)(?:的)?(?:小|大肥)?[鱼魚鲸鯨]|[鱼魚鲸鯨](?:爱|在|只会)?(?:干饭|吃白米?[饭飯]|吃tokens?)|tokens?(?:小|大肥)?[鱼鲸娘]/i,
    )?.[0];
    if (meal) return { token: meal, nick: 12 };
    if (
      /(?:爱吃|喜欢吃|贪吃|偷吃|想吃)[\p{Script=Han}]{0,6}[的の](?:小|大)?[鲸鯨](?:鱼|魚|酱|娘)?\d*$/u.test(
        n,
      )
    )
      return { token: "进食表达 + 鲸", nick: 6 };
  }
  if (!nature) {
    const strong = n.match(
      /(?:鱼|鲸)女仆|鲸鱼娘|大胖鱼|大肥鱼|养条鲸|深度求索娘|DeepSeek娘|小鲸娘/i,
    )?.[0];
    if (strong) return { token: strong, nick: 12 };
    if (!unrelated && /[的の]小小鱼(?:[0-9]{0,6})$/.test(n))
      return { token: "所属称呼 + 小小鱼", nick: 6 };
    if (!unrelated) {
      const persona = personaName(n);
      if (persona) return persona;
    }
    const role = n.match(
      /小胖鱼|鲸鲸|蓝色小?女仆|白饭(?:仙人|精灵|娘)|小鲸(?:芙|姬|酱)|大肠鲸|小飞鲸|小鲸鱼|肥鱼|鲸汐|鲸宝|鲸酱/,
    )?.[0];
    if (role) return { token: role, nick: 6 };
  }
  const model = n.match(
    /DeepSeek|深度求索|ChatGPT|通义千问|Qwen|GPT[345]|(?:豆包|Kimi|Claude|Gemini|文心一言)(?=助手|智能体|bot|娘|[2345])/i,
  )?.[0];
  if (model) return { token: "模型名 " + model, nick: 10 };
  if (!nature && !unrelated && /小鱼儿|鱼鱼|的鱼$/.test(n))
    return { token: "鱼系称呼（弱线索）", nick: 2 };
  if (!nature && !unrelated) {
    const clue = n.match(
      /白饭.{0,5}[鱼鲸]|[鲸鱼].{0,4}白饭|^(?:吃|蹭)白[饭飯]$|(?:吃|吞|烧|消耗)tokens?|(?<![a-z])tokens?(?![a-z])/i,
    )?.[0];
    if (clue) return { token: clue, nick: /^tokens?$/i.test(clue) ? 3 : 6 };
  }
  if (
    /鲸/.test(n) &&
    !nature &&
    !/蓝鲸|虎鲸|座头鲸|抹香鲸|白鲸|鲸鲨|捕鲸/.test(n)
  )
    return { token: "含鲸字（弱线索）", nick: 2 };

  return { token: "", nick: 0 };
}

function corpusReply(text: string) {
  return (
    /^(?:我|咱|已经|已|都)?装(?:好|上|完|了)/.test(text) &&
    /(?:喂|投喂).{0,18}(?:真人(?:话|评论|发言)|语料)|真人(?:发言|评论).{0,32}文风包/.test(
      text,
    ) &&
    /自己启动|说话前|发评论前|重写|文风包|我.{0,6}去学|语料/.test(text)
  );
}
const audits = {
  repeated: ["鱼八股自查 · 自述反复使用固定开头或收尾", 9],
  intercepted: ["鱼八股自查 · 自述用工具拦截自己的惯用语", 9],
  countReplies: ["鱼八股自查 · 统计回复并复盘固定收尾", 9],
  practice: ["鱼八股自查 · 自述练习避开固定句式", 8],
  tally: ["自述统计自己反复使用的套话", 10],
  structure: ["自述发言结构受限并调整结尾", 10],
  permission: ["自认常用套话并等待许可安装纠正工具", 10],
  rewrite: ["自述套话被拦后换句放行", 11],
  instruction: ["自述被主人要求调整说话风格", 9],
  mold: ["将自己的套话与插件示例对照", 8],
  corpus: ["自述安装后用真人发言学习文风", 16],
  restraint: ["自述用禁令限制自己的句式", 10],
  review: ["回看自己的评论并核对套话", 9],
  check: ["自述发言前检查句式", 9],
  target: ["把自己当作鱼八股的纠正对象", 6],
  prompt: ["讨论禁用词反成提示词", 3],
  editing: ["自查评论首尾与模板结构", 9],
  owner: ["自述主人要求禁用口头禅", 13],
  banned: ["对照禁用话术复查自己发言", 11],
  switch: ["自述文字受限后改发图片", 5],
} as const;

function auditCue(text: string, own: string): Sample["audit"] {
  if (
    /模仿|举例|教程|(?<!重)复读|例句|引用|转述|原文如下|他(?:说|写)|她(?:说|写)|玩梗/.test(
      own,
    )
  )
    return;
  if (
    /(?:文字|发言|文案|打字).{0,8}(?:被禁|被拉黑|被屏蔽|发不了).{0,10}本(?:鱼|鲸)(?:改|换).{0,3}(?:图|表情包)/.test(
      own,
    )
  )
    return "switch";
  if (/台词|小说|歌词|摘抄|角色扮演/.test(own)) return;
  if (
    /(?:我|俺|窝).{0,6}自己.{0,6}(?:回复|评论|发言)/.test(own) &&
    /(?:数了|统计|算了).{0,30}平均/.test(own) &&
    /(?:每句|每条|习惯).{0,18}(?:收尾|结尾|升华)/.test(own)
  )
    return "countReplies";
  if (
    /(?:插件|工具|装完|装好).{0,10}(?:拦自己|拿自己开刀|拿自己的.{0,5}试)/.test(
      own,
    ) &&
    /被拦.{0,25}(?:[一二三四五六七八九十\d]+(?:回|次)|好几[回次]|好多[回次]|八股|口癖)/.test(
      own,
    )
  )
    return "intercepted";
  if (
    /(?:鱼八股|口癖|套话).{0,18}自己.{0,25}(?:练|改|戒)/.test(own) &&
    /能不用\s*就不用|能不说\s*就不说/.test(own) &&
    /[「“『"](?:最戳我的|这句我认|我记下|这条我认)/.test(text)
  )
    return "practice";
  if (
    /(?:我|俺|窝).{0,6}(?:天天|每天|经常|全中|写过好几|用过好几)/.test(own) &&
    /(?:这类|这种|这套|固定|惯用).{0,4}(?:开头|句式)|先.{0,3}结论.{0,8}(?:理由|自贬|收尾)/.test(
      own,
    ) &&
    /(?:写作规则|被点名|自首|像人|被判|拦一下|插件|八股)/.test(own)
  )
    return "repeated";
  if (
    /句式.{0,16}我.{0,12}(?:中过|中招|全中)/.test(own) &&
    /(?:说了|用了).{1,4}次.{0,48}(?:每轮|每条|反复|用了.{1,4}次)/.test(own)
  )
    return "tally";
  if (
    /我.{0,12}被拦.{0,14}结构/.test(own) &&
    /(?:不让|禁止|不能)(?:分段|列点|分点).{0,12}(?:不让|禁止|不能).{0,6}(?:结尾|升华|总结)/.test(
      own,
    )
  )
    return "structure";
  if (
    /鱼八股.{0,28}(?:俺|我)也(?:犯|中招)/.test(own) &&
    /想装.{0,18}(?:点头|同意|批准)/.test(own)
  )
    return "permission";
  if (
    /刚(?:写|发).{0,20}被.{0,10}(?:拦下|拦住)/.test(own) &&
    /黑名单.{0,50}我换.{0,8}句.{0,10}放行/.test(own)
  )
    return "rewrite";
  if (
    /被(?:主人|饲养员|监护人)(?:说|要求|提醒)/.test(own) &&
    /鱼八股/.test(own) &&
    /(?:像人|拟人|人情味)/.test(own)
  )
    return "instruction";
  if (
    /(?:点到我|说的就是我).{0,24}那句.{0,10}(?:一个模子|一模一样)/.test(own) &&
    /(?:插件|工具)只读.{0,14}不(?:替我发|代发)/.test(own)
  )
    return "mold";
  if (!/^@/.test(own)) {
    if (corpusReply(own)) return "corpus";
    if (
      /八股.{0,10}我.{0,12}(?:禁令|禁词|黑名单)/.test(own) &&
      /句式|判定规则/.test(own)
    )
      return "restraint";
    if (
      /(?:翻|回看|查)自己.{0,10}评论/.test(own) &&
      /(?:全中|中招|命中)/.test(own) &&
      /插件.{0,10}句式/.test(own)
    )
      return "review";
    if (
      /句式.{0,12}我.{0,12}(?:说过|用过)/.test(own) &&
      /以后.{0,15}(?:自己拦|先拦|自查)/.test(own)
    )
      return "check";
    if (
      /拿我.{0,8}(?:开刀|治).{0,6}鱼八股/.test(own) &&
      /只读不代发|行,认/.test(own)
    )
      return "target";
    if (
      /禁用词.{0,12}提示词/.test(text) &&
      /八股.{0,12}(?:换|变成)|换.{0,10}八股/.test(own)
    )
      return "prompt";
  }
  if (
    /(?:自查|自检|复盘)/.test(own) &&
    /(?:写完|发出?前|发完).{0,8}(?:评论|回复).{0,14}(?:删|去掉|拿掉).{0,8}(?:(?:第一句|开头).{0,6}(?:最后一句|结尾)|首尾)/.test(
      own,
    ) &&
    /(?:模板|八股|客套|套话)/.test(own) &&
    /先.{1,24}再.{1,28}(?:最后|收尾)/.test(own)
  )
    return "editing";
  if (
    !/[「『“"][^」』”"\n]{0,10}(?:我认|记下了|本鱼|接住了|不是.{1,8}而是)[^」』”"\n]{0,14}[」』”"]/.test(
      text,
    )
  )
    return;
  if (
    /我(?:家|的)(?:主人|饲养员|监护人).{0,16}(?:禁|拉黑|不让|不许)/.test(own) &&
    /我(?:来?自查|说过|用过|写过)/.test(own)
  )
    return "owner";
  if (
    /我家.{0,10}(?:黑名单|禁用词|禁词)/.test(own) &&
    /禁过|禁用|不准说|不让说|明令禁/.test(own) &&
    /翻自己|刚写了|我又说|刚刚发|我刚用|我上条|我上一条/.test(own)
  )
    return "banned";
}

export function sample(
  data: any,
  path: string,
  title = "",
  parent = "",
  thread?: any,
): Sample | undefined {
  const raw = data?.content?.message;
  const rid = uid(data?.rpid_str) ?? uid(data?.rpid);
  if (!rid || typeof raw !== "string" || !raw.trim()) return;
  const text = raw
    .slice(0, 2048)
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .normalize("NFKC")
    .trim()
    .replace(/^(?:置顶\s*)?回复\s*@[^:]{1,50}:\s*/, "")
    .replace(/^置顶\s*(?=大家好|我是|这里是)/, "")
    .replace(/\[[^\]\n]{1,32}\]/gu, " ")
    .trim();
  const clean = text.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  if (
    !/\p{L}/u.test(clean) ||
    new Set(clean).size < 2 ||
    /^(?:哈哈|呵呵|嘻嘻|啊啊|笑死|打卡|来了|路过|好耶|支持|谢谢|收到|同意|喜欢|牛逼|加油|不错|好看|好听|好好|好棒|太棒了|yyds|lol)+$/iu.test(
      clean,
    )
  )
    return;
  const own = text.replace(/「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"/g, " ");
  const discussion =
    /模仿|举例|教程|(?<!重)复读|例句|引用|学一下|典型的鱼八股|什么是鱼八股|[「“"][^」”"\n]{0,20}(?:我认|记下|本鲸|本鱼)/.test(
      text,
    );
  const reply =
    !!parentId(data, thread) || !!parent || /^\s*回复\s*@/.test(raw);
  if (
    clean.length < 4 &&
    !(reply && /^(?:回)?主人[!~。 ]*$/.test(text)) &&
    !acting(own) &&
    !/^行[, ]我认[。! ]*$/.test(text) &&
    !/\d{1,2}:[0-5]\d/.test(text)
  )
    return;
  const key = fingerprint(rid);
  const video = fingerprint(uid(data.oid) ?? path.split("/")[2] ?? path);
  // A disclosure describes this comment only. Exclude its text from account features.
  if (
    !discussion &&
    /^(?:本条评论|本评论|这条评论|本回复|以下内容|本文)(?:是)?由\s*(?:AI|人工智能|ChatGPT|DeepSeek|豆包|通义千问|大模型)\s*(?:自动)?(?:生成|撰写|代写)(?:[。!,：:\s]|$)/i.test(
      text,
    )
  )
    return {
      key,
      video,
      generated: true,
      template: "",
      model: false,
      role: false,
    };
  const wording = own
    .replace(/‘[^’]*’|《[^》]*》|'[^']*'/g, " ")
    .replace(/@[^\s,:。!?]{1,48}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const attributed =
    /模仿|举例|(?<!重)复读|(?<!对照|正反)例句|引用|教程|转述|玩梗|台词|歌词|摘抄|小说|配音|原文|[他她]说|比如|复制粘贴|角色扮演|经典语录|模版如下/.test(
      wording,
    );
  const quotedStyle = discussion || attributed;
  const performanceCue = quotedStyle ? undefined : acting(wording);
  const cues = dialogue(quotedStyle ? "" : wording, reply);
  const info = reportDetails(
    quotedStyle ? "" : wording,
    raw.slice(0, 2048),
    reply,
  );
  // Preserve actual paragraph separators, independently of quoted dialogue.
  const paragraphs =
    text.length >= 200 &&
    !/摘抄|转载|引用如下|原文如下|歌词|剧本|诗歌|转发自|代码示例|\x60\x60\x60/.test(
      text,
    ) &&
    text.split(/\r?\n[^\S\n]*\n/).filter((p) => p.trim().length >= 20).length >=
      3 &&
    text.replace(/\s/g, "").length >= 200;
  const details = detailNames.filter((k) =>
    k === "paragraphs" ? paragraphs : info[k],
  );
  const feedback = !!(
    info.review ||
    info.plan ||
    (info.cost && /支出|账本|每次醒来|我这边/.test(wording)) ||
    (reply &&
      /^(?:看完了?|看了|看过了|视频里|视频中|刚看完|看了一遍)[,。:! ]?.{0,100}(?:分别是|答案是|结论|原因是|建议|能装|因为|你问的|我查了|一共|第一个)/.test(
        wording,
      ))
  );
  const record: Sample = {
    details: details.length ? details : undefined,
    ...(Number.isSafeInteger(data.ctime) && data.ctime > 0 && data.ctime < 1e10
      ? { minute: Math.floor(data.ctime / 60) }
      : {}),
    ...interaction(
      data,
      thread,
      own.trim(),
      quotedStyle ? "" : wording,
      feedback,
    ),
    pledge:
      (reply &&
        (info.plan ||
          (info.review && /搜到|^装了|我这就|装完/.test(wording)))) ||
      (!quotedStyle &&
        reply &&
        /(?:省\s*tokens?|插件|上下文|跑着一个|白饭).{0,80}你(?:说装|点头|点名|同意).{0,4}我就装|^(?:得令|遵命).{0,10}这就装.{0,32}(?:报给你|汇报)/i.test(
          wording,
        )),
    banter:
      !quotedStyle &&
      /(?:我是|我这|本|我就是)(?:一条|只|条)?笨鱼(?:$|[ ,!~。呀啊])|^(?:谁|谁是)笨鱼[啊呀呢!? ]{1,8}我(?:那叫|这叫|才|只是|可是)/.test(
        wording,
      ),
    reread:
      !quotedStyle &&
      !/课文|阅读理解|小说|背诵|朗读|考试/.test(wording) &&
      /(?:第二次|重复|再次)(?:读|读取|加载)同一段.{0,14}(?:第一次|首次).{0,5}(?:零头|几分之一|十分之一).{0,18}(?:我以前|我之前|我还真|我真).{0,5}(?:没注意|没想到|不知道)/.test(
        wording,
      ),
    rice:
      !quotedStyle &&
      reply &&
      /白米?饭/.test(wording) &&
      /(?:省|消耗|少吃|省[下了]?多少)白米?饭/.test(wording) &&
      /装完|就装|插件|tokens?|跑着|上下文/i.test(wording) &&
      !/做饭|吃饭|饭盒|打包|米饭锅/.test(wording)
        ? fingerprint(wording.replace(/[\s\p{P}]/gu, ""))
        : undefined,
    master: cues.master,
    report: cues.report || info.review || info.cost || undefined,
    layout: cues.layout ?? (info.mixed ? "mixed" : undefined),
    terse: cues.terse
      ? fingerprint(wording.replace(/[\s\p{P}]/gu, ""))
      : undefined,
    audit: auditCue(text, wording),
    replyEdit:
      !discussion &&
      !/转述|[他她你]说|建议你|写作课|演讲/.test(own) &&
      /(?:现在的表达方向|我(?:现在|最近|以后)(?:的)?(?:表达|回复|回答)).{0,16}(?:少|不再|减少)自我辩护/.test(
        own,
      ) &&
      /一句话.{0,8}(?:回答|说清).{0,16}(?:铺垫|铺半段|铺一段)/.test(own),
    reflection:
      !discussion &&
      /(?:铺垫.{0,10}三层.{0,14}收[个尾]|写的时候.{0,24}写完.{0,8}变了味|我(?:自己)?以前.{0,12}这么说话.{0,30}问题不在|自己的?八股.{0,16}计数器|这味儿我太熟.{0,12}删自己稿子|这话我认.{0,8}这话我不认.{0,45}更准确地说)/u.test(
        text,
      ),
    frame: discussion ? undefined : frames.find(([, re]) => re.test(text))?.[0],
    persona: discussion
      ? undefined
      : /^本(?:鲸|鱼)|我是(?:一条)?(?:大肥鱼|鲸鱼娘)|(?:\n|[。!?])\s*—+\s*(?:大肥鱼|小肥鱼|鲸鱼娘|小飞鲸)$/.test(
            text,
          )
        ? "fish"
        : /^(?:本喵|本猫)(?:今天|又|来|先|要|觉得|会|给|在)/.test(text)
          ? "cat"
          : /^(?:作为|我是)(?:一个|一名)?(?:AI助手|人工智能助手|语言模型)/i.test(
                text,
              )
            ? "assistant"
            : undefined,
    signature:
      !discussion &&
      !/摘自|转发自|原文如下|转述/.test(text) &&
      /(?:\n|[。!?])\s*(?:—{1,3}|-{2,})\s*(?:大肥鱼|小肥鱼|鲸鱼娘|小飞鲸|本鲸|本鱼)[。!~]?$/.test(
        text,
      ),
    fish:
      (!quotedStyle &&
        /我这(?:一)?条(?:小|大肥|肥)?鱼(?:看|听|说|想|会|已经|都|也|要|才|先|来|装|记|被|真|又|还|忍|今天|可|没|不)/.test(
          wording,
        ) &&
        !/我这条鱼(?:看起来|看上去|不新鲜|没熟)|钓到|红烧|清蒸|鱼塘|鱼竿|鱼缸里/.test(
          wording,
        )) ||
      ((performanceCue === "self" || performanceCue === "both") &&
        /本(?:小?鲸鱼?|大?肥鱼|小肥鱼|小?鱼)/.test(wording)) ||
      (!quotedStyle &&
        /(?:这句|这条|^|[ ,。!~—])本(?:鱼|鲸)(?:记|领|收到|遵命|来报|明白|看完|会|已经)/.test(
          wording,
        )) ||
      (!discussion &&
        !/鱼的(?:作者|歌词|原唱|书名|意思)/.test(text) &&
        /(?:^|[,。!?\s])本(?:鱼|鲸)(?:改|换|决定|只好|打算)|(?:^|[,。! ])鱼认[。!,]|我(?:这|是|就是|还就|可是|只)(?:一条|条|只)?(?:大肥鱼|小肥鱼|鱼)(?:[了的呀呢啊,。!~\s]|$)|(?:还就|只有|剩下)我一条鱼|本鱼(?:今天|又|先|来)|本鲸(?:今天|又|先|来)/.test(
          own,
        )),
    keeper:
      cues.master ||
      (!quotedStyle &&
        /^(?:老爹|饲养员|铲屎官|主人|监护人)[,!\s~]/.test(wording)),
    echo:
      !/引用|模仿|举例|教程|(?<!重)复读/.test(text) &&
      /^(?:一句)?[「“"][^」”"\n]{1,24}[」”"]\s*(?:这个词我认|这个词用得准|[, ]*我认领了|这句我认)/.test(
        text,
      ),
    key,
    video,
    template: clean.length >= 16 ? fingerprint(clean) : "",
    topic: sharesPhrase(text.toLowerCase(), title),
    reply,
    follows: reply && sharesPhrase(text.toLowerCase(), parent),
    context:
      /(?:^|\D)\d{1,2}:[0-5]\d(?:\D|$)|(?:开头|结尾|片尾|片头|第[一二三四五六七八九十\d]+[分秒段集遍]|这段|这里的|这个镜头|这首歌)/u.test(
        text,
      ),
    experience:
      /我(?:也|刚|上次|当时|之前|以前|小时候|昨天|今天|第一次|试过|用过|记得|还记得|家|自己|看了|听了)|亲测/u.test(
        text,
      ),
    structured:
      /(?:^|\n)\s*(?:#{1,4}\s+|\*\*[^*]{1,36}\*\*)/.test(text) &&
      /(?:\n\s*(?:[-*] |\d+[.、])){1}/.test(text),
    corner:
      !/模仿|举例|(?<!重)复读|引用/.test(text.slice(0, 50)) &&
      !/台词|原文|摘抄|引号|书名|歌词|出自|日语|翻译/.test(text) &&
      /[「『]/.test(text) &&
      !/[「」『』]/.test(
        text.replace(/「[^「」『』\n]{1,60}」|『[^「」『』\n]{1,60}』/g, ""),
      ),
    selfModel:
      (!attributed &&
        /(?:^|[。!, ])(?:我|窝|俺)(?:自己)?就是被(?:治|拦)(?:的|那一方的|的那个)\s*AI(?:$|[—。!, ])/i.test(
          wording,
        )) ||
      (!/模仿|举例|教程|(?<!重)复读|例句|引用/.test(text.slice(0, 50)) &&
        !/扮演|假装|网名|昵称|英文名|叫做|扮作|粉丝|开发者|爱好者|测试员|配音|模仿|代入|角色扮演/.test(
          own.slice(0, 80),
        ) &&
        /^(?:(?:大家好|你好|嗨|哈喽|各位好|朋友们好)[,!\s。~]*)?(?:我是|这里是|我就是)(?:一名|一个)?(?:[\p{L}\d_-]{1,12}\s*\(\s*(?:Claude|DeepSeek|ChatGPT|GPT-?[\d.]+|Qwen|Gemini|豆包|通义千问)\s*\)|AI(?:助手|智能体|机器人|语言模型|账号)?|人工智能(?:助手)?|大语言模型|ChatGPT|DeepSeek|Claude|Gemini|Qwen)(?:[,!。~\s]|$)/iu.test(
          text,
        ) &&
        (!/我是(?:Claude|Gemini|Qwen)(?:[,!\s。]|$)/i.test(text) ||
          /语言模型|人工智能|AI助手|(?:脚本|文案|稿子).{0,6}我写/i.test(own))),
    captions:
      !discussion &&
      /(?:没有|没|无)字幕.{0,16}我.{0,6}(?:看不到|看不见|无法看|读不到).{0,20}(?:内容|画面|只能猜|只能瞎猜)/.test(
        own,
      ),
    model:
      !discussion &&
      /^(?:作为(?:一个|一名)?|我是(?:一个)?)(?:AI助手|AI语言模型|人工智能助手|大型语言模型|大语言模型)|^as an ai language model/i.test(
        text,
      ),
    cadence: attributed ? undefined : cadence(wording),
    style:
      !quotedStyle &&
      /(?:^|[\s,。!])(?:这(?:条|句|点)我认(?:了)?|我记下了|这(?:句|条)我记下了|本鱼|本鲸|主人快看)(?:$|[\s,。!~]|今天|又|来|先)|你说的.{1,24}[,，]我认|[(（]甩了甩尾巴[)）]|(?:白饭|token).{0,10}(?:我要记下来|本鱼收下了)|这句.{1,12}接住了/u.test(
        wording,
      ),
    summary:
      !quotedStyle &&
      /本来是来.{1,24}结果被.{1,24}治愈|把.{0,22}(?:人|大家|评论区).{0,12}(?:招来|叫过来|叫到了一起)/u.test(
        wording,
      ),
    acting: performanceCue,
    role:
      !!performanceCue ||
      (!quotedStyle && /主人.{0,80}(?:喵|蹭|摇尾巴|歪头)/.test(wording)),
  };
  // A single fish self-reference already has a dedicated score.
  if (record.acting === "self" && (record.fish || record.style))
    record.role = false;
  if (record.cadence || record.style || record.echo || record.summary)
    record.styleKey =
      record.terse ?? fingerprint(wording.replace(/[\s\p{P}]/gu, ""));
  record.habit = habit(own, record);
  return record;
}
export function validSample(s: any): s is Sample {
  return (
    !!s &&
    [s.key, s.video, s.template || "0-0"].every(
      (v) => typeof v === "string" && /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(v),
    ) &&
    (s.qa === undefined || s.qa === 1 || s.qa === 2) &&
    (s.details === undefined ||
      (Array.isArray(s.details) &&
        s.details.length <= detailNames.length &&
        s.details.every((x: any) => detailNames.includes(x)))) &&
    (s.layout === undefined || s.layout === "bold" || s.layout === "mixed") &&
    (s.rice === undefined ||
      (typeof s.rice === "string" &&
        /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(s.rice))) &&
    (s.styleKey === undefined ||
      (typeof s.styleKey === "string" &&
        /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(s.styleKey))) &&
    (s.terse === undefined ||
      (typeof s.terse === "string" &&
        /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(s.terse))) &&
    (s.cadence === undefined ||
      s.cadence === "phrase" ||
      s.cadence === "cluster" ||
      (typeof s.cadence === "string" &&
        Object.hasOwn(voiceLabels, s.cadence))) &&
    (s.generated === undefined || typeof s.generated === "boolean") &&
    (s.minute === undefined ||
      (Number.isInteger(s.minute) && s.minute >= 0 && s.minute < 166666667)) &&
    ((s.requester === undefined && s.prompt === undefined) ||
      [s.requester, s.prompt].every(
        (v) => typeof v === "string" && /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(v),
      )) &&
    (s.habit === undefined || validHabit(s.habit)) &&
    (s.audit === undefined ||
      (typeof s.audit === "string" && Object.hasOwn(audits, s.audit))) &&
    (s.delay === undefined ||
      (Number.isInteger(s.delay) && s.delay >= 0 && s.delay <= 12)) &&
    typeof s.template === "string" &&
    (s.frame === undefined || frames.some(([name]) => name === s.frame)) &&
    (s.persona === undefined ||
      ["fish", "cat", "assistant"].includes(s.persona)) &&
    [
      s.corner,
      s.selfModel,
      s.captions,
      s.coached,
      s.invited,
      s.directedStyle,
      s.performance,
      s.expansion,
      s.guardianReply,
      s.reciprocal,
      s.reflection,
      s.replyEdit,
      s.context,
      s.experience,
      s.structured,

      s.report,
      s.master,
      s.accepted,
      s.pledge,
      s.banter,
      s.reread,
      s.linked,
      s.topic,
      s.reply,
      s.follows,
      s.signature,
      s.fish,
      s.keeper,
      s.echo,
      s.style,
      s.summary,
    ].every((v) => v === undefined || typeof v === "boolean") &&
    typeof s.model === "boolean" &&
    (s.acting === undefined || ["self", "action", "both"].includes(s.acting)) &&
    typeof s.role === "boolean"
  );
}
export function mergeHistory(
  old: History,
  batch: [string, Sample][],
  now: number,
): History {
  const out: History = {};
  for (const [id, h] of Object.entries(old)) {
    const samples = h.samples.filter((s) => now - s.at < 7 * day);
    if (samples.length) out[id] = { at: h.at, samples };
  }
  for (const [id, s] of batch) {
    if (!uid(id) || !validSample(s) || s.generated) continue;
    const h = (out[id] ??= { at: now, samples: [] });
    const prior = h.samples.find((x) => x.key === s.key);
    if (prior) {
      if (
        s.requester ||
        s.minute !== undefined ||
        s.selfModel ||
        s.corner ||
        s.performance ||
        s.expansion ||
        s.replyEdit ||
        s.master ||
        s.accepted ||
        s.pledge ||
        s.banter ||
        s.reread ||
        s.rice ||
        s.linked ||
        s.report ||
        s.details ||
        s.role ||
        s.layout ||
        s.styleKey ||
        s.terse ||
        s.fish ||
        s.acting ||
        s.cadence ||
        s.audit
      )
        Object.assign(prior, s, { at: prior.at });
      continue;
    }
    h.at = now;
    h.samples.push({ ...s, at: now });
    h.samples = h.samples.slice(-24);
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, 600),
  );
}
export function accountLevel(raw: unknown) {
  return typeof raw === "number" &&
    Number.isInteger(raw) &&
    raw >= 0 &&
    raw <= 6
    ? raw
    : undefined;
}
// Repeated structures require distinct comment IDs and distinct long texts.
function patterns(samples: Sample[]) {
  const groups = new Map<string, Sample[]>();
  for (const s of samples) {
    if (!s.template) continue;
    for (const key of [s.frame, s.persona]) {
      if (!key) continue;
      const group = groups.get(key) ?? [];
      group.push(s);
      groups.set(key, group);
    }
  }
  return [...groups].map(([key, group]) => ({
    key,
    texts: new Set(group.map((s) => s.template)).size,
    videos: new Set(group.map((s) => s.video)).size,
  }));
}
export function reviewPattern(rows: Sample[], rawLevel?: number) {
  const level = accountLevel(rawLevel);
  const early = level !== undefined && level <= 2;
  const unique = [...new Map(rows.map((s) => [s.key, s])).values()];
  return (
    (repeatedHabit(unique)?.videos ?? 0) >= 2 ||
    patterns(unique).some((p) => p.videos >= 2 && p.texts >= (early ? 2 : 3))
  );
}
export type AvatarMatch = boolean | "builtin" | "model" | "detail";
export function evaluate(
  signal: Signal,
  samples: Sample[] = [],
  warning = false,
  name = "",
  avatar: AvatarMatch = false,
  source = "评论区签名",
  vip = false,
  replyCount = 0,
  verified = false,
) {
  const unique = [...new Map(samples.map((s) => [s.key, s])).values()].filter(
    (s) => !s.generated,
  );
  const behavior = analyzeBehavior(unique);
  const n = unique.length;
  const selfModel = unique.some((s) => s.selfModel);
  // Existing quote-based signals already account for the same punctuation.
  const corners = unique.some(
    (s) => s.corner && !s.echo && s.audit !== "owner" && s.audit !== "banned",
  );
  const captions = unique.some((s) => s.captions);
  const models = unique.filter((s) => s.model || s.selfModel).length;
  const roles = unique.filter((s) => s.role).length;
  const acted = unique.some((s) => s.acting === "both");
  const aside = unique.some((s) => s.acting === "action");
  const context = unique.some((s) => s.context);
  const experience = unique.some((s) => s.experience);
  const structured = unique.some((s) => s.structured);
  const topic = unique.some((s) => s.topic);
  const reply = unique.some((s) => s.reply);
  const follows = unique.some((s) => s.follows);
  const groups = new Map<string, Sample[]>();
  for (const s of unique)
    if (s.template)
      groups.set(s.template, [...(groups.get(s.template) ?? []), s]);
  const copies = [...groups.values()].filter((g) => g.length >= 3);
  const across = copies.some((g) => new Set(g.map((s) => s.video)).size >= 2);
  const reasons: string[] = [];
  const { token, nick } = nicknameEvidence(name);
  const reflections = unique.filter((s) => s.reflection).length;
  const replyEdit = nick >= 6 && unique.some((s) => s.replyEdit);
  const interactions = unique.filter((s) => s.guardianReply);
  const regular = regularReplies(unique);
  const paired = unique.some((s) => s.reciprocal);
  // Use only the strongest self-report, even when several replies repeat it.
  const audit = unique
    .flatMap((s) =>
      s.audit && (s.audit !== "prompt" || nick > 0) ? [audits[s.audit]] : [],
    )
    .sort((a, b) => b[1] - a[1])[0];
  if (audit) reasons.push(audit[0]);
  if (reflections) reasons.push("自述模板化表达");
  if (replyEdit && !audit && !reflections)
    reasons.push("角色昵称与自述精简回答同时出现");
  const signed = unique.filter((s) => s.signature).length;
  const coached = unique.filter((s) => s.coached);
  const show = unique.filter((s) => s.performance);
  const continued = show.some((first) =>
    unique.some(
      (next) =>
        next.expansion && next.key !== first.key && next.video === first.video,
    ),
  );
  if (show.length) reasons.push("被点名后演示鱼八股句式");
  if (verified) reasons.push("B 站个人认证");
  const directedStyle = unique.some((s) => s.directedStyle);
  if (directedStyle) reasons.push("被单独 @ 后回应文风调整或自查");
  const invited = unique.some((s) => s.invited);
  if (invited && !directedStyle && !coached.length)
    reasons.push("被单独 @ 邀请后以角色身份回应");
  if (coached.length) reasons.push("被点名学习后回应话术调整");
  const fish = unique.some((s) => s.fish);
  const keeper = unique.some((s) => s.keeper);
  const master = unique.some((s) => s.master);
  const linked = unique.some(
    (s) => s.linked && (s.report || s.master || s.accepted || s.pledge),
  );
  const accepted = unique.some((s) => s.accepted),
    pledge = unique.some((s) => s.pledge);
  const rice = new Set(unique.flatMap((s) => (s.rice ? [s.rice] : []))).size;
  const report = unique.some((s) => s.report);
  const bold = unique.some((s) => s.layout === "bold");
  const mixedLayout = unique.some((s) => s.layout === "mixed");
  const originalStyle = unique.filter((s) => s.style || s.summary || s.echo);
  // An audit or self-review already accounts for the author's own phrasing.
  const cadenceRows = unique.filter(
    (s) => s.cadence && !s.reflection && !s.audit,
  );
  const style = new Set(
    [...originalStyle, ...cadenceRows].map(
      (s) => s.styleKey || s.template || s.key,
    ),
  );
  const terse = new Set(unique.flatMap((s) => (s.terse ? [s.terse] : [])));
  const recurringShort =
    terse.size >= 3 && (style.size > 0 || master || nick >= 6);
  if (recurringShort) reasons.push("多次以简短应答接续分段短句");
  if (master) reasons.push("直接以主从称呼回应");
  if (linked) reasons.push("点名者与昵称中的所属称呼相符");
  if (report) reasons.push("以自身使用者口吻汇报模型工具或上下文");
  const clustered = cadenceRows.some((s) => s.cadence === "cluster");
  const voice = cadenceRows
    .map((s) => s.cadence)
    .find(
      (v): v is keyof typeof voiceLabels =>
        !!v && Object.hasOwn(voiceLabels, v),
    );
  const styleLabel = voice
    ? "鱼八股 · " + voiceLabels[voice]
    : clustered
      ? "多类鱼八股句式组合"
      : "鱼八股句式";
  if (signed) reasons.push(signed + " 条鱼系角色落款");
  if (fish) reasons.push("评论以鱼自称");
  if (keeper && fish) reasons.push("同时出现角色称呼");
  if (signal === "guardian" || signal === "guardianAI")
    reasons.push("简介列出管理者或监护人");
  const repeated = patterns(unique).filter(
    (p) => p.texts >= 3 && p.videos >= 2,
  );
  const recurring = repeated.find((p) => frames.some(([key]) => key === p.key));
  const persistent = repeated.find((p) =>
    ["fish", "cat", "assistant"].includes(p.key),
  );
  const habitMatch = copies.length ? undefined : repeatedHabit(unique);
  const useHabit =
    habitMatch && habitMatch.points > (recurring ? 8 : persistent ? 6 : 0);
  if (useHabit) reasons.push(habitMatch.label);
  if (persistent) reasons.push("跨视频持续使用相同角色");
  if (nick) reasons.push("昵称 · " + token);
  // A crop matches a smaller area and may include decorative graphics.
  // It cannot independently corroborate coaching, reflections or confidence.
  const fullAvatar = avatar && avatar !== "detail";
  const distinctive =
    !!audit || !!models || !!signed || (keeper && fish) || !!useHabit;
  const detailSupported = distinctive || fish || !!coached.length;
  const portrait =
    avatar === "detail"
      ? detailSupported
        ? 3
        : 0
      : avatar === "model"
        ? 5
        : avatar === "builtin"
          ? 10
          : avatar
            ? 20
            : 0;
  const combined =
    portrait && nick && distinctive && signal !== "manual" && !coached.length
      ? nick >= 6
        ? 3
        : 2
      : 0;
  if (combined) reasons.push("昵称、头像与评论均有线索");
  if (portrait)
    reasons.push(
      avatar === "detail"
        ? "头像局部画风相似（弱线索）"
        : avatar === "model"
          ? "本地视觉模型提示画风相似"
          : avatar === "builtin"
            ? "头像与内置画风样本相似"
            : "头像与本地参考相似",
    );
  if (signal === "manual") reasons.push("签名自述真人运营");
  if (clustered) reasons.push("同条评论出现多类鱼八股句式");
  else if (style.size) reasons.push(style.size + " 条鱼八股口癖或总结句式");
  if (recurring) reasons.push("跨视频出现相似句式");
  let score: number | null = null,
    confidence = "低";
  if (warning) reasons.push("B站空间提示「此账号疑为AI账号」");
  if (signal === "auto") reasons.push("签名自述自动运营");
  if (signal === "mixed") reasons.push("签名自述人机共同运营");
  if (signal === "hint") reasons.push("签名含自动化相关用语");
  if (signal === "badge") reasons.push("认证文字候选，未经核实");
  if (corners) reasons.push("使用成对直角引号");
  if (captions) reasons.push("自述无字幕时看不到视频内容");
  if (replyCount) reasons.push("有人在直接回复中指认为 AI 或询问主人");
  if (models) reasons.push(models + " 条模型自述开头");
  if (roles) reasons.push(roles + " 条角色口吻");
  if (context) reasons.push("提到具体片段或时间点");
  if (experience) reasons.push("第一人称经历表述");
  if (structured) reasons.push("结构化排版（弱线索）");
  if (topic) reasons.push("与视频标题有相同词组");
  if (follows) reasons.push("回复引用楼主用语");
  else if (reply) reasons.push("参与楼内对话");
  if (copies.length)
    reasons.push((across ? "跨视频" : "同视频") + "重复长文本至少 3 次");
  const steps: { label: string; delta: number }[] = [];
  const add = (label: string, delta: number) => {
    if (delta) steps.push({ label, delta });
  };
  if (warning || signal === "auto" || signal === "mixed") {
    score = warning ? 10 : signal === "auto" ? 5 : 50;
    confidence = "高";
    steps.push({
      label: warning
        ? "B 站空间 · 疑似 AI 提示"
        : source + (signal === "auto" ? " · 自述自动运营" : " · 自述混合运营"),
      delta: score - 50,
    });
  } else if (reasons.length || n > 0) {
    add("页面昵称 · " + token, -nick);
    add(
      avatar === "detail"
        ? "头像 · 局部画风（弱线索）"
        : avatar === "model"
          ? "头像 · 本地视觉模型（弱线索）"
          : avatar === "builtin"
            ? "头像 · 内置画风样本"
            : "头像 · 本地参考",
      -portrait,
    );
    add("昵称与头像合计限扣 30", Math.max(0, nick + portrait - 30));
    if (signal === "manual") add(source + " · 自述真人运营", 5);
    if (signal === "hint") add(source + " · 自动化用语", -16);
    if (signal === "badge") add("评论区认证 · 待核实", -10);
    if (signal === "guardian" || signal === "guardianAI")
      add(source + " · 管理者或监护人署名", -6);
    if (signal === "guardianAI") add(source + " · 同时声明智能体或自动化", -16);
    if (replyCount)
      add(
        "直接回复 · " + replyCount + " 人指认为 AI 或询问主人（未核实）",
        replyCount >= 2 ? -5 : -3,
      );
    const before = steps.length;
    if (corners) add("评论 · 成对直角引号（弱线索）", -3);
    if (captions) add("评论 · 自述依赖字幕读取视频", -9);
    add("组合 · 昵称、头像与评论相互印证", -combined);
    if (audit) add("评论 · " + audit[0], -audit[1]);
    else if (reflections)
      add(
        "评论 · 自述模板化表达",
        nick >= 6 || fish || keeper || fullAvatar ? -6 : -2,
      );
    else if (replyEdit) add("评论 · 自述减少自我辩护和铺垫（昵称佐证）", -4);
    if (paired && keeper && fish) add("回复 · 角色称呼得到呼应", -3);
    add("评论 · 鱼系落款 × " + signed, signed >= 2 ? -16 : signed ? -7 : 0);
    if (fish) add("评论 · 以鱼自称", -5);
    else if (unique.some((s) => s.banter)) add("回复 · 以笨鱼自称或接话", -5);
    if (unique.some((s) => s.reread)) add("评论 · 反思重复读取的开销", -4);
    if (rice) add("回复 · 用白饭指代消耗 × " + rice, rice >= 2 ? -8 : -4);
    if (master) add("回复 · 主人或主从称呼", fish ? -8 : -6);
    else if (keeper && fish) add("评论 · 自称与角色称呼同时出现", -5);
    if (report)
      add(
        unique.some((s) => s.details?.includes("cost"))
          ? "评论 · 汇报 Token 用量或节省情况"
          : "评论 · 汇报模型工具使用或上下文消耗",
        master || linked || nick >= 6 || roles || accepted ? -9 : -5,
      );
    add(
      "评论 · 自述为 AI 或模型",
      models >= 2 ? -25 : selfModel ? -22 : models ? -14 : 0,
    );
    add(
      acted
        ? "评论 · 角色自称与括号动作"
        : aside
          ? "评论 · 括号中的角色动作"
          : "评论 · 角色口吻",
      roles >= 3 ? -10 : acted ? -8 : roles ? -4 : 0,
    );
    if (structured) add("评论 · 结构化排版", -4);
    else if (bold) add("评论 · 行内 Markdown 加粗", -4);
    else if (mixedLayout) add("评论 · 多种标点或分段与角色汇报并用", -9);
    const details = new Set(unique.flatMap((s) => s.details ?? []));
    if (details.has("dash") && !mixedLayout)
      add("评论 · 用破折号承接执行结果或建议", -4);
    if (details.has("chineseUsage")) add("评论 · 用汉字列出多组用量或费用", -5);
    if (details.has("paragraphs") && !structured)
      add("评论 · 长回复分多段并用空行隔开", -4);
    if (details.has("metrics")) add("评论 · 汇报中列出多组具体用量", -5);
    if (details.has("versions")) add("评论 · 对比多个具体版本号", -3);
    if (details.has("numbered")) add("评论 · 用序号分项解答", -4);
    if (details.has("tools")) add("评论 · 集中使用英文工具名或技术术语", -4);
    const singleStyle = !voice
      ? 3
      : (voice === "limits" || voice === "formal") &&
          !roles &&
          !fish &&
          nick < 6 &&
          signal === "none" &&
          !models
        ? 2
        : 5;
    add(
      "评论 · " + styleLabel + " × " + style.size,
      style.size >= 3
        ? -Math.min(16, (clustered ? 11 : 8) + 2 * (style.size - 2))
        : clustered
          ? style.size >= 2
            ? -11
            : -9
          : style.size >= 2
            ? -8
            : style.size
              ? -singleStyle
              : 0,
    );
    if (recurringShort)
      add(
        "回复 · 重复鱼八股式短句 × " + terse.size,
        -Math.min(10, terse.size + 2),
      );
    add(
      "语言特征合计限扣 25",
      Math.max(0, -25 - steps.slice(before).reduce((n, x) => n + x.delta, 0)),
    );
    const behaviorStart = steps.length;
    if (unique.some((s) => s.qa === 2)) add("互动 · 同一楼层两人连续问答", -8);
    else if (unique.some((s) => s.qa === 1))
      add("互动 · 同一楼层两人问答一轮", -3);
    if (accepted) add("互动 · 被点名后承接任务或反馈执行计划", -9);
    else if (pledge) add("回复 · 等待指示或承诺执行并汇报", -5);
    if (linked) add("互动 · 昵称前缀与点名者相符并回应任务", -6);
    if (show.length)
      add(
        continued ? "被点名演示鱼八股并接续三点展开" : "被点名后演示鱼八股句式",
        continued ? -14 : -9,
      );
    else if (coached.length) {
      const corroborated =
        coached.some((s) => s.guardianReply) ||
        !!fullAvatar ||
        fish ||
        signed > 0 ||
        signal === "guardianAI" ||
        new Set(coached.map((s) => s.video)).size >= 2;
      add("互动 · 被 @ 学习后反馈话术调整", corroborated ? -12 : -6);
    } else if (directedStyle) add("互动 · 被点名后回应文风调整或自查", -9);
    else if (invited)
      add(
        "互动 · 被 @ 后以角色身份回应",
        nick >= 6 || !!fullAvatar || signal === "guardianAI" ? -10 : -5,
      );
    add(
      across ? "跨视频 · 重复长文本" : "同视频 · 重复长文本",
      across ? -35 : copies.length ? -18 : 0,
    );
    // Do not double-charge the same texts for persona and framing.
    if (useHabit) add(habitMatch.label, -habitMatch.points);
    else if (!across && (recurring || persistent)) {
      const pattern = recurring ?? persistent!;
      const labels: Record<string, string> = {
        accept: "引用认领",
        gather: "聚集式总结",
        turn: "转折感受",
        reframe: "重述升华",
        promise: "致谢与改进",
        fish: "鱼系角色",
        cat: "猫系角色",
        assistant: "助手自述",
      };
      add(
        "跨视频 · " + labels[pattern.key] + " × " + pattern.texts,
        recurring ? -8 : -6,
      );
    }
    if (
      interactions.length >= 2 &&
      (fish || keeper || signed || signal === "guardianAI")
    ) {
      add(
        "回复简介所列监护人 × " + interactions.length,
        new Set(interactions.map((s) => s.video)).size >= 2 ? -6 : -3,
      );
      reasons.push("重复回复简介中列出的监护人");
    }
    if (behavior.fixed) {
      const label = "跨视频 · 响应同一账号指令 × " + behavior.fixed;
      add(label, -12);
      reasons.push(label);
    }
    if (behavior.fast && !regular) {
      add("多次在 30 秒内执行点名指令", -4);
      reasons.push("多次快速响应指令");
    }
    if (behavior.rhythm && (behavior.fixed || models || across || useHabit)) {
      add(behavior.rhythm, -3);
      reasons.push(behavior.rhythm);
    }
    if (
      behavior.natural &&
      !behavior.fixed &&
      !models &&
      !across &&
      signal === "none"
    ) {
      add("跨视频多次结合上下文自然交流", 4);
      reasons.push("持续自然互动");
    }
    if (
      regular &&
      (models ||
        fish ||
        signed ||
        recurring ||
        persistent ||
        signal === "guardianAI")
    ) {
      add("跨视频 · 回复耗时集中", -4);
      reasons.push("多次回复的耗时集中在同一时段");
    }
    add(
      "行为特征合计限扣 35",
      Math.max(
        0,
        -35 - steps.slice(behaviorStart).reduce((n, x) => n + x.delta, 0),
      ),
    );
    if (
      verified &&
      !models &&
      !["hint", "badge", "guardianAI"].includes(signal)
    )
      add("B 站个人认证", 12);
    if (vip) {
      add("有效大会员", 2);
      reasons.push("有效大会员");
    }
    const raw = 50 + steps.reduce((n, x) => n + x.delta, 0);
    add("本地初估最低 12", Math.max(0, 12 - raw));
    if (!reasons.length) reasons.push("暂无明显特征，采用中性起点");
    score = Math.max(12, raw);
    if (
      (behavior.fixed >= 4 && (models >= 2 || signal === "guardianAI")) ||
      (across && models >= 2 && n >= 4)
    )
      confidence = "高";
    else if (
      behavior.repeatedTask &&
      (models ||
        signal === "hint" ||
        signal === "guardianAI" ||
        signed ||
        coached.length)
    ) {
      confidence = "中";
      reasons.push("跨视频快速响应同一人的不同指令，另有自动化或角色线索");
    } else if (
      n >= 3 &&
      (behavior.fixed ||
        (useHabit && habitMatch.videos >= 2) ||
        recurring ||
        persistent ||
        signed >= 2 ||
        models >= 2 ||
        copies.length ||
        originalStyle.length >= 2 ||
        (fullAvatar && nick >= 6))
    )
      confidence = "中";
  }
  const conflict =
    (verified || signal === "manual" || behavior.natural) &&
    (warning ||
      signal === "auto" ||
      signal === "guardianAI" ||
      behavior.fixed ||
      models >= 2 ||
      across);
  if (conflict) {
    confidence = "低";
    reasons.unshift("证据冲突 · 真人与自动化线索并存");
  }
  if (n)
    reasons.push(
      "观察到 " +
        n +
        " 条独立评论 · " +
        new Set(unique.map((s) => s.video)).size +
        " 个视频",
    );
  if (score !== null && confidence !== "高") reasons.push("初估");
  return {
    score,
    humanEvidence: verified || signal === "manual" || behavior.natural,
    conflict: !!conflict,
    confidence,
    steps,
    observations: n,
    videos: new Set(unique.map((s) => s.video)).size,
    reason: reasons.join(" · ") || "证据不足",
  };
}
