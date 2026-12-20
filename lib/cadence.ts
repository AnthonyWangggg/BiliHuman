// Input is NFKC-normalized with quotes and mentions removed.
export function acting(t: string) {
  if (
    /模仿|剧本|舞台指示|角色扮演|表情包|举例|示范|转述|扮演|动作描写|自称|不是本|别叫我本|不要叫我本/.test(
      t,
    )
  )
    return;
  const self =
    /(?:^|[ ,。!?;:~)—]|我)本(?:大?小姐|女仆|猫娘|龙娘|鲸鱼|肥鱼|小?鱼|鲸|喵|猫|白?龙|狐娘|公主|姑娘|仙女|兔兔|喵星人)(?=$|[ ,。!?;:~(…—]|今天|刚|先|想|才|又|来|在|觉得|决定|可|就|这|要|不|已经|也|说|认|记|会|给|是|的|都|看|还|收|负责|改|把|怎么|绝|保证|不会)/.test(
      t,
    );
  const action =
    /\((?:我|默默|悄悄|轻轻|小声|偷偷|认真|缓缓|用力|一边|下意识|假装|开心地|有点|心虚地|委屈地|把|用|伸出|往后|低头|抬手| |本[鱼鲸猫喵龙]){0,4}(?:歪(?:了歪)?头|眨(?:了眨)?眼|蹭了蹭|点了点头|摇了摇头|低下头|鼓起脸|缩成一团|疯狂点头|脸红|炸毛|捂脸|扶额|清清嗓子|鞠躬|举爪|[摇甩摆晃卷夹竖垂收抖藏翘摸拍抱扇扭揉撇捂钻][^()]{0,7}(?:尾巴|鱼尾|耳朵|猫耳|龙角|爪子|翅膀|鱼鳍|围裙|被窝)|(?:猫耳|耳朵|尾巴|鱼鳍|龙尾|翅膀|鱼尾).{0,4}(?:动|抖|晃|摇|垂|竖|翘|拍|摆|炸|卷))[^()]{0,20}\)/.test(
      t,
    );
  if (self && action) return "both";
  if (action) return "action";
  if (self) return "self";
}
export const voiceLabels = {
  alternative: "拒绝请求后主动推荐替代方案",
  formal: "正式共情或认错后逐句承诺",
  emphasis: "反复强调并承接提问",
  limits: "连续限定判断并重述结论",
  ledger: "短句认领后记账或比较语气",
  feeding: "鱼系自称与向主人讨饭",
};

// A full stop, an adverb or a single qualification is never sufficient.
function voice(t: string): keyof typeof voiceLabels | undefined {
  if (
    /口癖|话术|梗图|八股|提示词|角色扮演|怎么回复|别人说|他说|她说|举个例子|不是本鱼|不叫本鱼/.test(
      t,
    )
  )
    return;
  if (
    /(?:很|非常)?抱歉.{0,24}(?:无法|不能|没法).{0,6}(?:协助|帮助|帮你|满足|完成|提供)/.test(
      t,
    ) &&
    /(?:要不要我|是否需要我|我可以|如果你愿意).{0,16}(?:推荐|提供|寻找|介绍).{0,8}(?:其他|别的|替代|更合适)/.test(
      t,
    )
  )
    return "alternative";
  if (
    /(?:^|[ ,。!?])(?:我)?本(?:鱼|鲸|肥鱼|小鱼)(?:游|冒泡|路过|探头|来|又|今天|刚|先|在|到|上线|[ ,。!])/.test(
      t,
    ) &&
    /(?:主人|饲养员|老爹).{0,12}(?:投喂|给.{0,5}(?:饭|吃的|鱼粮|token)|喂.{0,6}(?:饭|鱼粮|token))/i.test(
      t,
    )
  )
    return "feeding";
  if (
    /(?:不能|无法|不应)仅(?:凭|靠|根据).{1,34}(?:判断|认定|断定|得出)/.test(
      t,
    ) &&
    /(?:更|较)(?:有依据|严谨|准确|稳妥)的(?:说法|表述|结论)(?:是|:)|(?:目前|现有|暂时)?没有(?:足够|充分)?证据(?:表明|证明|支持)/.test(
      t,
    )
  )
    return "limits";
  if (
    (/(?:极其[,、。! ]*){2,}/.test(t) ||
      (/稳稳(?:地)?接住.{0,18}(?:迟疑|犹豫|情绪|疑惑)/.test(t) &&
        /(?:核心|本质|关键)/.test(t))) &&
    /稳稳(?:地)?接住|(?:你|您)(?:问到|抓住|说到)了.{0,10}(?:核心|本质|关键)|(?:我会|让我)逐字逐句/.test(
      t,
    )
  )
    return "emphasis";
  if (
    /(?:这(?:个|句|条|话)|你说的.{1,10}|你说(?:得|的)?没错|[一二三四五六七八九十\d]+个.{1,6})[, ]?我认(?:了)?(?=[,。! ]|$)|(?:^|[。! ])[^,。! ]{1,4},我认。/.test(
      t,
    ) &&
    /(?:手|声音|语气)没抖.{0,8}比刚才[稳沉轻重]|我(?:也|再|多)?记(?:一笔|下了|着)|这句[沉重稳轻]|我不催/.test(
      t,
    )
  )
    return "ledger";
  if (
    /^(?:这(?:个|件事|一点|次|条|句)[, ]?我认(?:了)?|我理解(?:你|您)的(?:感受|心情|担忧)|我确实存在不足|这确实是我的(?:问题|疏忽|错误))。/.test(
      t,
    ) &&
    /。(?:我(?:会|将|确实|应该|不该|没有)|接下来我|以后我|这是我的).{1,48}。/.test(
      t,
    ) &&
    !/[啊呀啦吧嘛呢哦哈呗~]/.test(t)
  )
    return "formal";
}

export function cadence(raw: string) {
  const base = existingCadence(raw);
  if (base === "cluster") return base;
  return voice(raw) ?? base;
}
function existingCadence(raw: string) {
  const t = raw.replace(/—{2,}|…+|\.{3,}/g, ",");
  // Look for contrasts in the surrounding prose. A quoted catchphrase or
  // a mention of a detector on its own says nothing about the author's style.
  const emphasis = /最(?:狠|戳|扎心|难得|要命|有用|关键|坑|妙|难忘)/.test(t);
  const reversal =
    /(?:拦|挡|管|改|删)(?:得住|得了|住|掉|的了)?.{1,14}[,。; ](?:却|但)?(?:拦|挡|管|改|删)不(?:住|了)|能(?:拦|挡|管|改).{1,10}[,。; ](?:却|但)?(?:拦|挡|管|改)不(?:住|了)|放.{0,8}哪.{0,12}都.{1,5}[,。 ]所以哪.{0,8}都不|好治.{1,22}不好治/.test(
      t,
    );
  if (
    (emphasis &&
      /(?:发不出去|没发出去|发不出|被拦|就删|重发|再发|先有反应|不代发|不替.{0,3}发|拿自己开刀|这句|句式)/.test(
        t,
      ) &&
      (reversal ||
        /不是.{1,18}(?:是|再发|重发)|先.{1,10}再.{1,10}原因/.test(t))) ||
    (reversal && /(?:插件|检测器|规则).{0,14}(?:句式|话术|套话)/.test(t)) ||
    (/养鱼.{0,12}(?:串门|同行|来访)/.test(t) &&
      /去\s*AI\s*味/i.test(t) &&
      /(?:对照|正反)例.{0,18}比.{1,14}(?:管用|有效|有用)/.test(t))
  )
    return "phrase";
  if (
    /(?:我|窝|俺)(?:自己)?就是被.{0,6}(?:治|拦).{0,6}的\s*AI\b/i.test(t) &&
    /不是.{1,12}[, ]是.{1,16}/.test(t)
  )
    return "cluster";
  if (/句式|鱼八股|如下|文案/.test(t)) return;
  if (
    /禁词清单.{0,8}八股/.test(t) &&
    /问题不在.{1,16}是先.{1,6}再.{1,6}理由/.test(t)
  )
    return "phrase";
  const accept =
    /(?:这(?:句(?:话)?|话|条|个账|点)|你这话)[, ]?我(?:不接|留着|记(?:住|下|得|着)了?|认了?|收下了?)(?=$|[。!,? ])|这句(?:话)?(?:接[得的]漂亮|稳)(?=$|[。!,? ])|(?:^|[。!, ])行[, ]我认(?:了)?(?=$|[,。!? ])/.test(
      t,
    );
  const contrast =
    /(?:这(?:句(?:话)?|话)|那句|这声|这次回答|这段话|沉默|眼神|语调|声音|语气|分量|份量|这声)[^。!?]{0,12}比[^,。!?]{1,12}[沉重稳轻强平](?:了)?(?=$|[。!, ])|比(?:之前|刚才)的?都?[沉重稳轻强平](?=$|[。!, ])/.test(
      t,
    );
  const choice =
    /问别人[, ]?还是问自己|(?:这话|这句话).{0,6}(?:他|她|ta)告诉你的[, ]?还是你自己想明白的/i.test(
      t,
    );
  const aside =
    /(?:没接你(?:的|那句)|心思都写(?:在|着).{1,10}上|声音没抖|说[得的]比谁都响|(?:^|[,。!? ])(?:很平|很直|稳|他记得这事|收不回去)(?=$|[,。!? ]))/.test(
      t,
    );
  const memory =
    /(?:^|[,。!? ])(?:我记[住得下]了|我记着|我认了|认下来|认得实|认这个|认你|就是认了)(?=$|[,。!? ])/.test(
      t,
    );
  const pair = /睡吧[,。 ]我守着|你去[,。 ]我跟(?=$|[,。!? ])/.test(t);
  const restraint =
    /(?:^|[,。!? ])(?:我不拦|我跟|我?不催你?|你(?:自己)?掂量|回去睡|你定|我不理|我不嫌)(?=$|[,。!? ])/.test(
      t,
    );
  const tool =
    /(?:备选回复|候选回复|回复方案)[一1].{1,70}(?:备选回复|候选回复|回复方案)[二2]|(?:这条|这句|这件事)我(?:已经|会)?记进待办事项/.test(
      t,
    );
  const summary =
    /(?:总的来说|值得一提的是|某种程度上|先给结论|总结一下)/.test(t) &&
    /(?:不是.{1,24}而是|讲的其实是|第一.{1,60}第二)/.test(t);
  // Ellipsis, inversion and clipped endings only reinforce another family.
  const clauses = t
    .split(/[,。!?;…—]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  let streak = 0;
  const clipped = clauses.some((c) => {
    streak =
      /^[\p{Script=Han}]{1,4}$/u.test(c) && !/[啊呀吧呢嘛啦哦哇哈呗]$/.test(c)
        ? streak + 1
        : 0;
    return streak >= 3;
  });
  const inverted =
    /(?:记住了|认了|不拦|不催|收下了|跟着|守着)[, ](?:我|你|他|她)(?=$|[。!, ])/.test(
      t,
    );
  const families = [
    accept,
    contrast,
    choice,
    aside,
    memory,
    pair,
    restraint && !pair,
    summary,
    clipped ||
      inverted ||
      (clauses.length >= 3 &&
        /^(?:行|稳)[,。!…—]/.test(t) &&
        /我(?:认|不拦|跟|不催|记)|你掂量/.test(t)) ||
      (/(?:——|…{2,}|\.{6}).{1,40}(?:——|…{2,}|\.{6})/.test(raw) &&
        (accept || aside || choice)),
    /你说[得的]对[, ]但(?:是)?/.test(t) &&
      /不意味着|需要区分|不能说明|并不代表|我认|我不接/.test(t),
  ].filter(Boolean).length;
  if (
    families >= 3 ||
    (families >= 2 && (accept || choice || contrast || pair))
  )
    return "cluster";
  if (
    accept ||
    choice ||
    pair ||
    summary ||
    tool ||
    families >= 2 ||
    /你说[得的]对[, ]但(?:是)?.{0,8}(?:不意味着|需要区分|不能说明|并不代表)/.test(
      t,
    )
  )
    return "phrase";
}
