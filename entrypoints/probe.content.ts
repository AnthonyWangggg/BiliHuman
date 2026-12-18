import { scan } from "../lib/scan";
export default defineContentScript({
  matches: [
    "https://www.bilibili.com/*",
    "https://space.bilibili.com/*",
    "https://search.bilibili.com/*",
    "https://message.bilibili.com/*",
  ],
  world: "MAIN",
  main() {
    document.addEventListener("bilihuman:read", () => {
      document.dispatchEvent(
        new CustomEvent("bilihuman:result", { detail: JSON.stringify(scan()) }),
      );
    });
  },
});
