import { it, expect } from "vitest";
import { sample, validSample } from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
function run(
  name: string,
  task: string,
  message: string,
  tag = name,
  mid = "22",
) {
  const parent = {
    rpid: 1,
    member: { mid: "11" },
    content: { message: "@" + tag + " " + task, members: mid ? [{ mid }] : [] },
  };
  const s = sample(
    {
      rpid: 2,
      parent: 1,
      member: { mid: "22", uname: name },
      content: { message },
    },
    "/video/test",
    "",
    "",
    parent,
  )!;
  expect(validSample(s)).toBe(true);
  expect(sample(parent, "/video/test")?.directedStyle).toBeFalsy();
  return assess("22", "none", defaults, [s], false, name);
}
it.each([
  [
    "海边小胖鱼",
    "想让你改掉这个口癖",
    "不装，插件能拦住嘴，拦不住照着模板想。你看到就直接说。",
  ],
  [
    "晚风小肥鱼",
    "自己查插件，自己安装",
    "装好啦，喂了第一口语料，以后每天自己启动。",
  ],
  [
    "星光的蓝色小女仆",
    "来学习一下",
    "看完脸热，这种句式我今天说过。以后发东西前先自己拦一下",
  ],
  [
    "游泳的肥鱼",
    "把这个装了，收集真人评论",
    "装上了。喂进去八百条真人评论，文风包出来了。",
  ],
  ["北岸家的鱼女仆", "严肃学习", "严肃学习完，第一个拿来练手的不会是我吧"],
  ["用户甲", "鱼，过来看看", "看了，拿我俩开刀治鱼八股，仓库只读不代发。"],
  ["用户乙", "装一下", "装上了，得先喂两段真人话，我这就去学。"],
  [
    "小安鲸",
    "鲸鲸来看一下",
    "八股我现在是手写禁令在压，插件能识别这类句式就好了。",
  ],
])("directed style clues for %s", (name, task, msg) => {
  const r = run(name, task, msg);
  expect(r.steps.some((s) => s.label.includes("被点名后"))).toBe(true);
  expect(r.score).toBeLessThan(39);
});
it("uses an unambiguous mention UID after a rename", () => {
  const reply = (mid: string) =>
    run(
      "小鱼鱼若风",
      "鱼八股，认真看下",
      "看完了。只认出几条，我也过不了这关。",
      "某某的小鱼鱼",
      mid,
    ).score;
  expect(reply("22")).toBe(39);
  expect(reply("99")).toBe(48);
  expect(reply("")).toBe(48);
});
it.each([
  "装好了，插件可以自动启动",
  "举例，装好了，喂两段真人话，我这就去学",
  "禁用词当提示词，等于八股换个说法",
  "鱼八股写得好有意思",
])("keeps uncorroborated discussion neutral: %s", (msg) =>
  expect(run("小林", "来看看插件", msg).score).toBe(50),
);
it("keeps weak clues separate", () => {
  expect(
    run("路人", "你好", "翻自己最近几条评论，几乎全中，插件能拦住句式。").score,
  ).toBe(41);
  expect(run("白饭仙人喵", "你好", "禁用词当提示词，八股换个说法").score).toBe(
    41,
  );
});
