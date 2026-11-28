import { Resolver } from "node:dns/promises";

export async function hasValidMxRecord(email) {
  const domain = String(email || "").split("@")[1]?.trim().toLowerCase();
  if (!domain) return false;

  const lookup = async (servers) => {
    const resolver = new Resolver();
    if (servers) resolver.setServers(servers);
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("DNS timeout")), 2500);
      });
      const records = await Promise.race([resolver.resolveMx(domain), timeout]);
      return Array.isArray(records) && records.some((r) => r.exchange && r.exchange.length > 0);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    return await lookup(null);
  } catch (err) {
    const code = err?.code;
    if (code === "ECONNREFUSED" || code === "ETIMEOUT" || code === "ESERVFAIL" || err?.message === "DNS timeout") {
      try {
        return await lookup(["8.8.8.8", "1.1.1.1"]);
      } catch {
        return false;
      }
    }
    return false;
  }
}
