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
        if (m.id)
          el.dispatchEvent(
            new CustomEvent("bilihuman:identity", {
              detail: JSON.stringify([
                m.id,
                classify(el.data?.member?.sign, m.badge),
                typeof el.data?.member?.uname === "string"
                  ? el.data.member.uname.trim().slice(0, 48)
                  : "",
                sample(el.data, location.pathname),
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
