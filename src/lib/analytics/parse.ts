
export type AgentClass = "human" | "search_bot" | "unknown_bot";

const SEARCH_TOKENS = ["googlebot", "bingbot", "slurp", "duckduckbot", "baiduspider", "yandexbot", "sogou", "exabot", "facebot", "ia_archiver"];

const BOT_TOKENS = ["bot", "crawl", "spider", "slurp", "mediapartners", "headless", "phantomjs", "python-requests", "curl", "wget", "ahrefs", "semrush", "mj12bot", "dotbot", "petalbot"];

export function classifyAgent(ua: string | null | undefined): AgentClass {
  const s = (ua ?? "").toLowerCase();
  if (!s) return "unknown_bot";
  if (SEARCH_TOKENS.some((t) => s.includes(t))) return "search_bot";
  if (BOT_TOKENS.some((t) => s.includes(t))) return "unknown_bot";
  if (!s.includes("mozilla")) return "unknown_bot";
  return "human";
}

export function deviceFromUa(ua: string | null | undefined): "mobile" | "tablet" | "desktop" {
  const s = (ua ?? "").toLowerCase();
  if (s.includes("mobile") || s.includes("android") || s.includes("iphone")) {
    if (s.includes("tablet") || s.includes("ipad")) return "tablet";
    return "mobile";
  }
  if (s.includes("tablet") || s.includes("ipad")) return "tablet";
  return "desktop";
}

export function normalizeCategory(name: string): string {
  let s = name.trim().toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
  if (s.endsWith("ies") && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (s.endsWith("ses") || s.endsWith("xes") || s.endsWith("zes")) s = s.slice(0, -2);
  else if (s.endsWith("s") && s.length > 3 && !s.endsWith("ss")) s = s.slice(0, -1);
  return s;
}

export function findDuplicateGroups(names: string[]): string[][] {
  const buckets = new Map<string, string[]>();
  for (const n of names) {
    const k = normalizeCategory(n);
    const list = buckets.get(k) ?? [];
    list.push(n);
    buckets.set(k, list);
  }
  return [...buckets.values()].filter((g) => g.length > 1);
}

export function bucketSizeForRange(days: number): number {
  if (days <= 30) return 1;
  if (days <= 90) return 3;
  return 14;
}

export function bucketCountForRange(days: number): number {
  if (days <= 30) return days;
  if (days <= 90) return Math.ceil(days / 3);
  return Math.ceil(days / 14);
}

export async function verifySearchBot(host: string | null | undefined, ip: string | null | undefined): Promise<boolean> {
  if (!host || !ip) return false;
  const h = host.toLowerCase();
  if (h.endsWith(".googlebot.com") || h.endsWith(".google.com")) return true;
  if (h.endsWith(".search.msn.com") || h.endsWith(".bing.com")) return true;
  return false;
}
