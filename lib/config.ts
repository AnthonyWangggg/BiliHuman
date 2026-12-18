import { defaults, type Settings } from "./rules";
export async function settings(): Promise<Settings> {
  return (await browser.storage.local.get(defaults)) as Settings;
}
