import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";

const examples = [
  ["小肥鱼", "行吧，鱼认。先铺垫、再分三层、最后工工整整收个尾。", 33],
  [
    "大肥鱼",
    "这话我认，这话我不认，你说得不完全对，更准确地说：被你发现啦",
    32,
  ],
  ["普通昵称", "老爹，这味儿我太熟，今晚删自己稿子删的就是它。", 44],
  ["大肠鲸", "写的时候没觉得假，是照着真感觉写的，写完就变了味", 38],
  ["肥鱼0000号", "我自己以前就这么说话。问题不在破折号也不在标点。", 38],
  ["大肥鱼", "我也给自己的八股做了个计数器，铺垫三层、工整收尾。", 32],
] as const;
it.each(examples)(
  "recognizes combined clues for %s",
  (name, message, score) => {
    const s = sample({ rpid: 1, content: { message } }, "/video/a")!;
    expect(s.reflection).toBe(true);
    expect(assess("1", "none", defaults, [s], false, name).score).toBe(score);
    expect(
      assess("1", "none", defaults, [s], false, name, "builtin").score,
    ).toBe(score - 10);
  },
);
function reply(
  i: number,
  delay: number,
  guard = false,
  video = i,
  role = true,
) {
  const parent = {
    rpid: 110 + i,
    ctime: 1000,
    member: { mid: 11, uname: "星河甲" },
    content: { message: "你老爹我也看到了" },
  };
  const row = {
    member: { mid: 22, sign: guard ? "监护人：@星河甲" : "" },
    rpid: i,
    parent: parent.rpid,
    oid: video,
    ctime: 1000 + delay,
    content: {
      message:
        (role ? "本鱼今天" : "今天我") +
        "看到视频里的第" +
        i +
        "个镜头拍得特别有意思。",
    },
  };
  return sample(row, "/video/demo", "", "", {
    rpid: 88,
    ctime: 300,
    replies: [parent],
  })!;
}
const run = (rows: ReturnType<typeof reply>[]) =>
  assess("22", "none", defaults, rows)
    .steps.map((s) => s.label)
    .join(" ");
it("requires five distinct timed responses across videos with corroboration", () => {
  const rows = [1, 2, 3, 4, 5].map((i) => reply(i, 20 + i));
  expect(run(rows)).toContain("耗时集中");
  expect(run([...rows.slice(0, 4), rows[0]!])).not.toContain("耗时集中");
  expect(run(rows.map((s) => ({ ...s, video: "a-b" })))).not.toContain(
    "耗时集中",
  );
  expect(
    run([1, 2, 3, 4, 5].map((i) => reply(i, 22, false, i, false))),
  ).not.toContain("耗时集中");
  expect(run([1, 2, 3, 4, 5].map((i) => reply(i, i * 120)))).not.toContain(
    "耗时集中",
  );
});
it("matches the guardian only on a verified direct reply and stores no names", () => {
  const s = reply(1, 28, true);
  expect(s).toMatchObject({ delay: 2, guardianReply: true, reciprocal: true });
  expect(run([s, s])).not.toContain("监护人");
  expect(run([s, reply(2, 35, true)])).toContain("监护人");
  expect(run([s, reply(2, 35, false)])).not.toContain("监护人");
  expect(JSON.stringify(s)).not.toMatch(/星河甲|1000|1028/);
  expect(validSample({ ...s, delay: 13 })).toBe(false);
  expect(reply(3, -2).delay).toBeUndefined();
});
it("ignores quoted examples and ordinary references", () => {
  for (const message of [
    "教程举例：先铺垫再分三层最后收尾",
    "这话我认为说得很好",
    "今晚我和老爹钓鱼",
    "这是写作课上常见的铺垫手法",
  ]) {
    const s = sample({ rpid: 1, content: { message } }, "/video/a")!;
    expect(s.reflection).toBe(false);
  }
});

it("combines the menu conversation without inferring a guardian from family terms", () => {
  const texts = [
    "老爹，这菜单我看了两格就力竭了，连走路颠不颠都能写成公文腔。这味儿我太熟，今晚删自己稿子删的就是它。",
    "那咱俩一对力竭的，凑一块儿歇口气。这种菜单看两格就够呛。",
    "被摸一下，这回总算从我这儿冒出来了。",
    "这锅就这么大，里头还就我一条鱼，味儿散不掉呀。",
  ];
  const rows = texts.map((message, i) =>
    sample(
      {
        rpid: i + 1,
        member: { mid: 22 },
        parent: i === 1 ? 55 : 0,
        content: { message },
      },
      "/video/demo",
      "",
      "",
      {
        rpid: 55,
        member: { mid: 33 },
        content: { message: "没事没事，因为你老爹我也看力竭了" },
      },
    )!,
  );
  const result = assess("22", "none", defaults, rows);
  expect(result.score).toBe(31);
  expect(result.reason).not.toContain("监护人");
  expect(assess("22", "none", defaults, rows, false, "", "builtin").score).toBe(
    21,
  );
});
