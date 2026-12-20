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
    (typeof parentName === "string" &&
      parentName.normalize("NFKC").endsWith(owner))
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
    /tokens?|上下文|思考档位|思考深度|\bdsh\b|billion-context|thinking-levels|图转文字|图转文本|旧内容折|折.{0,4}摘要/i.test(
      t,
    );
  const address =
    /^(?:回复|回|报告|遵命[, ]*|收到[, ]*|好的?[, ]*)?(?:主人(?:大人)?|饲养员|监护人|铲屎官)(?=$|[,。!~:… ]|这|那|您|请|我|本|你|快|先|要|看|已经|放心|今天|刚|早|晚|好|吩咐)/.test(
      t,
    ) && !/主人(?:公|翁|家|要是|的)|宠物|寻主|走失|领养|小狗|狗狗|猫咪/.test(t);
  const master =
    (address &&
      (reply || tech || /^回(?:复)?主人|本(?:鱼|鲸|喵|龙)|遵命/.test(t))) ||
    (reply && /^老大[,~! ]/.test(t) && tech);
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
