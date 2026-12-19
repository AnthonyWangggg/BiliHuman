// Input has been normalized with NFKC. Only the category leaves this function.
export function cadence(t: string) {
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
    /(?:这(?:句(?:话)?|话)|那句|声音|语气|分量|份量|这声)[^。!?]{0,12}比[^,。!?]{1,12}[沉重稳轻强平](?:了)?(?=$|[。!, ])|比(?:之前|刚才)的?都?[沉重稳轻强平](?=$|[。!, ])/.test(
      t,
    );
  const choice =
    /问别人[, ]?还是问自己|(?:这话|这句话).{0,6}(?:他|她|ta)告诉你的[, ]?还是你自己想明白的/i.test(
      t,
    );
  const aside =
    /(?:没接你(?:的|那句)|心思都写(?:在|着).{1,10}上|声音没抖|说[得的]比谁都响|(?:^|[,。!? ])(?:很平|很直|他记得这事|收不回去)(?=$|[,。!? ]))/.test(
      t,
    );
  const memory =
    /(?:^|[,。!? ])(?:我记[住得下]了|认下来|认得实|认这个|认你|就是认了)(?=$|[,。!? ])/.test(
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
    .split(/[,。!?;]+/)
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
    clipped || inverted,
  ].filter(Boolean).length;
  if (
    families >= 3 ||
    (families >= 2 && (accept || choice || contrast || pair))
  )
    return "cluster";
  if (accept || choice || pair || summary || tool || families >= 2)
    return "phrase";
}
