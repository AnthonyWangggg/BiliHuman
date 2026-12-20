import { replyInfo } from "../lib/replies";
import { faceKey } from "../lib/avatar";
import { classify } from "../lib/rules";
import { member } from "../lib/data";
import { scan } from "../lib/scan";
import { sample } from "../lib/evidence";
export default defineContentScript({
  matches: [
    "https://www.bilibili.com/*",
    "https://space.bilibili.com/*",
    "https://search.bilibili.com/*",
    "https://message.bilibili.com/*",
  ],
  world: "MAIN",
  main() {
    document.addEventListener(
      "bilihuman:member",
      (e) => {
        const el = e.composedPath()[0] as HTMLElement & { data?: any };
        if (
          !el?.matches?.(
            "bili-comment-thread-renderer,bili-comment-reply-renderer",
          )
        )
          return;
        const m = member(el.data);
        const thread = threadData(e.composedPath());
        if (m.id)
          el.dispatchEvent(
            new CustomEvent("bilihuman:identity", {
              detail: JSON.stringify([
                m.id,
                classify(
                  el.data?.member?.sign?.trim?.() ||
                    el.data?.member?.signature ||
                    el.data?.member?.user_sign,
                  m.badge,
                ),
                typeof el.data?.member?.uname === "string"
                  ? el.data.member.uname.trim().slice(0, 48)
                  : "",
                sample(
                  el.data,
                  location.pathname,
                  document.querySelector("h1.video-title,h1")?.textContent ??
                    "",
                  thread?.content?.message ?? "",
                  thread,
                ),
                faceKey(el.data?.member?.avatar),
                el.data?.member?.vip?.vipStatus === 1,
                el.data?.member?.level_info?.current_level,
                {
                  ...replyInfo(el.data),
                  threadId:
                    thread?.rpid_str ??
                    thread?.rpid ??
                    el.data?.root_str ??
                    el.data?.root,
                },
                !m.badge && el.data?.member?.official_verify?.type === 0,
              ]),
            }),
          );
      },
      true,
    );
    document.addEventListener("bilihuman:read", () => {
      document.dispatchEvent(
        new CustomEvent("bilihuman:result", { detail: JSON.stringify(scan()) }),
      );
    });
  },
});
function threadData(path: EventTarget[]) {
  const thread = path
    .slice(1)
    .find(
      (node) =>
        node instanceof Element &&
        node.localName === "bili-comment-thread-renderer",
    ) as { data?: any } | undefined;
  return thread?.data;
}
