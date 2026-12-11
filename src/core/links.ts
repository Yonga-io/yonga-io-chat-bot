export const UTM = "utm_source=telegram&utm_medium=bot&utm_campaign=yonga-io-chat-bot";

export function withUtm(url: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}${UTM}`;
}

export const YONGA_HOME = withUtm("https://yonga.io/");
export const REPO_URL = "https://github.com/Yonga-io/yonga-io-chat-bot";
