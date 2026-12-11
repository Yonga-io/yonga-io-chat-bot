import type { Lang } from "../../env.js";
import { en } from "./en.js";
import { tr } from "./tr.js";

export type Messages = typeof tr;

export function t(lang: Lang): Messages {
  return lang === "en" ? en : tr;
}
