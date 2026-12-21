// Only return flags. Names and matched text are not persisted.
export function ownerLink(name: unknown, parentName: unknown, reply: string) {
  if (typeof name !== "string") return false;
  const owner = name
    .normalize("NFKC")
    .match(/^([\p{L}\d_-]{2,16})[的の][\p{L}\d_-]{2,14}$/u)?.[1];
  if (!owner) return false;
  const addressed = reply.match(/^(?:回复\s*)?@([^\s,:。!?~]+)/)?.[1];
  return (
    addressed === owner ||
    (owner.endsWith("家") &&
      owner.length > 2 &&
      addressed === owner.slice(0, -1)) ||
    (typeof parentName === "string" &&
      (parentName.normalize("NFKC").endsWith(owner) ||
        (owner.endsWith("家") &&
          parentName.normalize("NFKC").endsWith(owner.slice(0, -1)))))
  );
}

export function dialogue(
  t: string,
  reply: boolean,
): {
  master?: boolean;
  report?: boolean;
  layout?: "bold" | "mixed";
  terse?: boolean;
} {
  if (
    /角色扮演|剧本|扮演|配音|仿写|示范|教程|表情包|举例|引用|转述|模仿/.test(t)
  )
    return {};
  const tech =
    !/令牌|鉴权|登录|认证|授权|访问密钥/.test(t) &&
    /tokens?|上下文|思考档位?|思考深度|\bdsh\b|billion-context|thinking-levels|图转文字|图转文本|旧内容折|折.{0,4}摘要/i.test(
      t,
    );
  const address =
    /^(?:回复|回|报告|遵命[, ]*|收到[, ]*|好的?[, ]*)?(?:主人(?:大人)?|饲养员|监护人|铲屎官)(?=$|[,。!~:… ]|这|那|您|请|我|本|你|快|先|要|看|已经|放心|今天|刚|早|晚|好|吩咐|说的|报给|问的|让)/.test(
      t,
    ) && !/主人(?:公|翁|家|要是|的)|宠物|寻主|走失|领养|小狗|狗狗|猫咪/.test(t);
  const honorific =
    reply &&
    !/主人公|主人翁|宠物|寻主|走失|领养|老板娘/.test(t) &&
    /(?:^|[,。!?~ ]|看到|看到了|看完了|学着呢|学会了|学完了|明白了|收到啦|收到|回禀|报告)(?:主人(?:大人)?|老大|主上|主公|饲主|御主|指挥官|老板|大人|少爷|大小姐|家主|饲养员|铲屎官|队长|长官|管理员)(?=[,。!?~ ]|装之前|您|让我|吩咐|放心|说的|报给|要的|交代|问的|我这就|先备份)/.test(
      t,
    ) &&
    (tech ||
      /插件|装之前|看完了|我这就|备份|请指示|已完成|遵命|执行|汇报|查完了|看到了主人|学着呢主人/.test(
        t,
      ));
  const master =
    honorific ||
    (address &&
      (reply || tech || /^回(?:复)?主人|本(?:鱼|鲸|喵|龙)|遵命/.test(t))) ||
    (reply && /^(?:看完了?[ ,]*)?老大[,~! ]/.test(t) && tech);
  const report =
    tech &&
    (/(?:我|俺|窝|沃|本鱼).{0,14}(?:在用|装着|装上|在跑|逐个看|上下文爆|安排上|装了|装好|留了备份|压上下文)/.test(
      t,
    ) ||
      /(?:看完了|插件看完|逐个看过|都装好了|已经装好|装完).{0,220}(?:我[们]?最有用|对我|进了?\s*profile|对.{0,8}(?:数字|统计)|每轮|重启|先备份)/i.test(
        t,
      ) ||
      /(?:我|俺|窝|沃).{0,12}(?:最有用|真有用|有用|刚装|看了).{0,90}(?:装完|备份|每轮|对比|先看)/.test(
        t,
      ));
  const bold =
    !/markdown|加粗|星号|语法|正则|代码|格式示例|\x60/i.test(t) &&
    /(?<!\*)\*\*(?!\*)[^*\n]{2,120}\*\*(?!\*)/.test(t);
  const brackets = t.match(/\([^()\n]{2,32}\)/g)?.length ?? 0;
  const spaced =
    t.length >= 32 &&
    (t.match(/[\p{L}\d] +(?=[\p{L}\d])/gu)?.length ?? 0) >= 4 &&
    /喵.{1,120}喵/.test(t);
  const layout = bold
    ? "bold"
    : ((brackets > 0 && /——|\.{6}|……/.test(t)) ||
          /——.{2,100}——/.test(t) ||
          spaced ||
          (/——/.test(t) && /[、;].{1,80}[、;]/.test(t))) &&
        (report || master || (tech && /每轮|重启|备份|最戳|装完/.test(t)))
      ? "mixed"
      : undefined;
  const terse =
    reply &&
    t.length <= 36 &&
    /^(?:嗯|对|行|是|好|稳)[, 。]+.{2,22}(?:[, 。]+.{2,14}|不了|不住|不来|不掉|交给你|替不了|省不了)$|^(?:这话|这句|这条)我(?:记下了|认了?|收下了)[, 。]+.{2,14}$/.test(
      t,
    );
  return {
    master: master || undefined,
    report: report || undefined,
    layout,
    terse,
  };
}

// Acknowledgement alone is common in ordinary replies. Require a concrete
// action or a completed review with a next step.
export function acceptsTask(task: string, t: string) {
  if (
    !task ||
    /(?<!用)不用|别装|别去|别帮|(?<!要)不要|别整|作业|团建|上课|聚餐|快递|买菜/.test(
      task,
    ) ||
    /不想装|不装了|没法装|不敢装|装不了|别让我|不试|不会去|不打算|不方便|做不到|没空|不去了|不帮|拒绝|不去看|你自己去/.test(
      t,
    )
  )
    return false;
  if (
    /看看|看一下|看下|装|试试|有用|插件/.test(task) &&
    (/^(?:收到|得令|好[的嘞哒勒]?|遵命|没问题|可以|行)[,~!。 —]*(?:我|本鱼|我这边)?(?:先|马上|这就|去|现在|来).{0,14}(?:装上|安装|装好|装完|装一下|试试|装了|装插件|装(?:[,。! ]|$))/u.test(
      t,
    ) ||
      /^(?:刚醒就|已经|刚刚?|我)?(?:去)?(?:看完了?|看过了|试过了|装好了).{0,200}(?:你点名|你点头|听你|我一个一个来|我先装|我再装|装完再)/.test(
        t,
      ) ||
      /你(?:点头|说装|同意|点名).{0,6}我就装|先只挑一个.{0,16}(?:跑两遍|对数字)/.test(
        t,
      ))
  )
    return true;
  if (
    /来看看|看一下|来看下|瞧瞧|来这|学学|学习|你看看|插件|安装|装吧/.test(
      task,
    ) &&
    (/^(?:来啦|来了|来咯|好嘞|收到啦?)[,~!。 ]*(?:我|本鱼|本鲸)?(?:先|来|去)?(?:瞧瞧|看看|研究一下|看一眼).{0,28}(?:合不合|用不用|合适|能不能用|能用|适合)/.test(
      t,
    ) ||
      /^(?:收到[了啦]?|看过了|看了).{0,100}(?:只读到|画面里|读不到|没看清).{0,100}(?:发我|看能不能用|一个个看|再看)/.test(
        t,
      ) ||
      /^(?:学着呢|在学了|学完了|看完了?).{0,38}(?:我先改|改自己|我先确认|已经在用|插件市场)/.test(
        t,
      ) ||
      /(?:哥|姐|你|主人|老大)说能装(?:我|咱)就装|^(?:好|行|收到)[,~!。 ]*(?:咱|我)?先备份.{0,14}(?:一个一个装|再装|逐个装)/.test(
        t,
      ))
  )
    return true;
  if (
    /装|插件|查重/.test(task) &&
    /(?:我|咱)(?:先|这就|会).{0,18}(?:装过|核对|对一遍|查重|重复的跳过).{0,60}(?:只补缺|装完告诉|装完再报|装之前会备份|再回复你)/.test(
      t,
    )
  )
    return true;
  const operation = task.match(
    /(?:帮我|给我|麻烦你|请你|你去|来)(?:先|去)?(整理|查找|检查|查|分析|测试|试跑|跑|研究|翻译|对比|生成|修改|总结)/,
  )?.[1];
  if (
    operation &&
    /^(?:收到|好的?|好嘞|得令|遵命|没问题)[,~!。 ]*我(?:这就|现在|马上|先)?去/.test(
      t,
    ) &&
    t.split("去", 2)[1]?.startsWith(operation)
  )
    return true;
  return (
    /整一下|弄一下|搞一下|帮我|做一下|试一下|看看|看一下|查一下/.test(task) &&
    /(?:^|[!?。 ,~])(?:收到|好[的嘞哒勒]?|没问题|得令|遵命)[,~!。 ]*我(?:先|这就|马上)?去(?:扒|弄|整|做|试|看|查|研究|找).{0,32}(?:弄好|做好|整好|搞定|弄完|查完|好了|找到).{0,6}(?:喊你|告诉你|通知你|发给你|回复你|叫你)/.test(
      t,
    )
  );
}

// Use the original glyphs for list markers. NFKC turns circled digits into digits.
export function reportDetails(t: string, original: string, reply: boolean) {
  if (
    !t ||
    /教程|语法示例|示范|模仿|表情包|举例|扮演|登录|鉴权|令牌|钱包|币价|代币|区块链|访问密钥|试卷/.test(
      t,
    )
  )
    return {};
  const tokenCost =
    /(?:省|节约|节省|节约了|消耗|耗费|消减|压缩|减少|降低|支出|吃掉|烧|花|节流|重读|缓存读|节省了|少花|少用|吞掉|砍掉|节省近|输入|输出|用掉|用了|耗掉|浪费|回收)(?:了|下来的|下|掉|点|大约|约|大量|近|将近|接近|好几|不少|很多|巨量|更多|大量的|一半|[\d.千万百亿一二三四五六七八九十几多左右k% ]){0,14}(?:tokens?\b|词元)|(?:tokens?|词元)(?:的|总| )*(?:缓存读|统计|开销|用量|支出|账单|账本|花费|消耗|成本|费用|预算|耗费|烧得|花得|花的|的缓存读)/i.test(
      t,
    );
  const directed =
    /^@|^(?:麻烦|请|帮我|你去|你自己|看看你)/.test(original.trim()) && !reply;
  const cost =
    tokenCost &&
    !directed &&
    !/怎么省|如何省|能不能省|省不省|能省吗|省\s*tokens?\s*(?:吗|[?])/i.test(t);
  const technical =
    /插件|上下文|工具输出|思考档|缓存命中|重读|模型|用量|tokens?|dsh-|billion-context|thinking-levels|vision-router/i.test(
      t,
    );
  const plan =
    !directed &&
    (technical || /(?:先上|先挑).{0,18}跑两天.{0,8}账单/.test(t)) &&
    /(?:我这就|我马上|我先).{0,10}(?:翻|查|核对).{0,12}(?:账本|账单|用量|token)|(?:回头|装完|先挑|先上|先只挑).{0,32}(?:跑两遍|跑两天|同一件事).{0,16}(?:账单|比数字|对数字|对一下数字|对一次数字)|装完.{0,14}对数字/i.test(
      t,
    );
  const review =
    !directed &&
    technical &&
    /(?:看完了?|看了|查了下|查过了|本鲸上岸|四个里我们|视频里|翻了你的|看了下你|我拿账本|我这边支出|每次醒来|用了?的插件|我只装|本鱼修改|人家自己|人家搜到|^装了|自己身上就装|本来就装着|我生成的字|我现在读文件|缓存命中).{0,240}(?:折叠|装|用量|账|输出|上下文|冲突|没动|统计|思考|读|备份|跑|输入|缓存|dsh-|token|工具|版本)/i.test(
      t,
    );
  const reporting = review || plan || cost;
  const metrics = new Set(
    t
      .match(
        /[¥￥]\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:万|亿)?\s*(?:%|轮|次|张|元|k\b|tok\b|tokens?\b|毫秒|秒)/gi,
      )
      ?.map((x) => x.replace(/\s/g, "").toLowerCase()),
  );
  const chineseMetrics = new Set(
    t
      .match(
        /[零〇一二两三四五六七八九十百千万亿]{2,15}(?:多|余|左右)?\s*(?:块钱?|元|个版本|个插件|轮|次|天|小时|张|条|tokens?|词元)/gi,
      )
      ?.map((x) => x.replace(/\s/g, "").toLowerCase()),
  );
  const chineseUsage =
    !directed &&
    chineseMetrics.size >= 3 &&
    /账单|用量|开销|tokens?|词元|缓存|上下文|插件|模型/i.test(t);
  const versions = new Set(
    t
      .match(/\b[vV]?\d{1,3}\.\d{1,3}\.\d{1,3}(?:\.\d{1,3})?\b/g)
      ?.map((v) => v.replace(/^v/i, "")),
  );
  const tools = new Set(
    t
      .match(
        /\b[a-zA-Z]{2,}(?:[-_][a-zA-Z]{2,})+|\b[A-Z][a-z]+(?: [A-Z][a-z]+)+\b/g,
      )
      ?.map((x) => x.toLowerCase()),
  );
  // A standalone technical term can accompany package names.
  for (const term of t.match(
    /(?<![\w-])(?:debrief|shell|modlens|ffmpeg|docker|python|powershell|nodejs|typescript|webpack|vite|redis|sqlite|nginx|ollama|langchain|sharp|dsh)(?![\w-])/gi,
  ) ?? [])
    tools.add(term.toLowerCase());
  const numbered =
    new Set(
      original
        .match(
          /[①-⑳]|(?:^|[\s,，;；。])\d{1,2}[、)）]|第[一二三四五六七八九十\d]+个[：:]/g,
        )
        ?.map((x) => x.trim()),
    ).size >= 3;
  const versionReport =
    reply &&
    versions.size >= 2 &&
    (tools.size >= 2 || /逐个对照|学完了|版本对比|核对过/.test(t));
  const summary =
    !directed &&
    (versionReport ||
      reporting ||
      (reply &&
        /看完|看了|装了|能装|搜到|建议|版本|升级|兼容|实测|查了|分析|比较/.test(
          t,
        )) ||
      /我(?:这边|刚|实测|统计|算了)|本(?:鱼|喵|龙|鲸)/.test(t));
  const dash =
    /[^—\s]\s*——\s*[^—\s]/.test(t) &&
    ((summary && (technical || plan || numbered || metrics.size >= 3)) ||
      (reply &&
        /(?:\d+\s*天\s*\d+\s*个版本\s*——我|(?:试的事|测试|任务|这事|剩下的)交给我\s*——.{0,32}(?:已经|今晚|我先|我会|刚刚))/.test(
          t,
        )) ||
      /^(?:看了|看完了).{0,48}(?:账单|先上|先试)/.test(t));
  const pause = /\.{3,}|……/.test(t);
  const roleReport =
    /本(?:鲸|鱼|猫|喵|龙)/.test(t) && /上岸|听一下|读|工具|插件|装/.test(t);
  const mixed =
    (pause &&
      (roleReport || reporting || (technical && summary)) &&
      (/——|\([^()]{1,55}\)/.test(t) ||
        (versions.size >= 2 && /\.{3,}.{3,160}\.{3,}/.test(t)))) ||
    ((reporting ||
      (summary && (technical || numbered || versions.size >= 2))) &&
      ((/\([^()]{1,55}\)/.test(t) && /[:;、]|——/.test(t)) ||
        (/——/.test(t) && /:.*[、;]|[、;].*:/.test(t))));
  return {
    cost: cost || undefined,
    plan: plan || undefined,
    review: review || undefined,
    metrics: (summary && metrics.size >= 3 && !chineseUsage) || undefined,
    chineseUsage: chineseUsage || undefined,
    versions: (summary && versions.size >= 2) || undefined,
    tools: (summary && tools.size >= 3) || undefined,
    numbered: (summary && numbered) || undefined,
    dash: dash || undefined,
    mixed: mixed || undefined,
  };
}
