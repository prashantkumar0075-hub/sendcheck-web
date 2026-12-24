// Copies the published SendCheck site into site/ exactly as it is served,
// following every relative file the pages, scripts and agent files point to.
// Usage: node tools/snapshot.mjs https://sendcheck-web-preflight.rightwave.chatgpt.site/ site
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const base = new URL(process.argv[2]);
const outDir = process.argv[3] || "site";
const seen = new Map();
const queue = ["index.html", "agent-manifest.json", "sendcheck.network.json", "robots.txt", "llms.txt", ".well-known/agent-manifest.json"];
const optional = new Set(["robots.txt", "llms.txt", ".well-known/agent-manifest.json"]);
const refRe = /(?:import\s*(?:[^'"()]*?\sfrom\s*)?|import\(\s*|export\s[^'"]*?from\s*|src=|href=|url\()\s*["']?([^"')\s>]+)["']?/g;
const strRe = /["']([A-Za-z0-9_./-]+\.(?:mjs|js|json|css|hocon|html|svg|png|ico|txt|md))["']/g;

function resolve(from, ref) {
  if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref)) return null;
  const u = new URL(ref, new URL(from, base));
  if (u.origin !== base.origin) return null;
  let p;
  try { p = decodeURIComponent(u.pathname).replace(/^\//, ""); } catch { return null; }
  if (/[\s${}<>`|*]/.test(p)) return null;
  if (p === "" || p.endsWith("/")) p += "index.html";
  return p;
}

while (queue.length) {
  const rel = queue.shift();
  if (seen.has(rel)) continue;
  const res = await fetch(new URL(rel, base), { cache: "no-store" });
  if (!res.ok) {
    if (optional.has(rel) || res.status === 404) { console.warn(`skip ${rel}: HTTP ${res.status}`); seen.set(rel, null); continue; }
    if (optional.has(rel)) { seen.set(rel, null); continue; }
    throw new Error(`${rel}: HTTP ${res.status}`);
  }
  let buf = Buffer.from(await res.arrayBuffer());
  // The host's CDN adds a bot-check script with a new id on every response. It is not
  // part of the site, so it is left out of the copy and of the comparison.
  if (rel.endsWith(".html")) {
    buf = Buffer.from(buf.toString("utf8").replace(/<script>\(function\(\)\{function c\(\)\{[\s\S]*?__CF\$cv\$params[\s\S]*?<\/script>/g, ""));
  }
  seen.set(rel, buf);
  const file = path.join(outDir, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buf);
  if (/\.(?:html|mjs|js|css|json|hocon)$/.test(rel) && buf.length < 400000) {
    const text = buf.toString("utf8");
    for (const re of [refRe, strRe]) {
      for (const m of text.matchAll(re)) {
        const p = resolve(rel, m[1]);
        if (p && !seen.has(p) && !queue.includes(p)) queue.push(p);
      }
    }
  }
}

const lines = [];
for (const [rel, buf] of [...seen].sort()) {
  if (!buf) continue;
  lines.push(`${createHash("sha256").update(buf).digest("hex")}  ${rel}`);
}
await writeFile(path.join(outDir, "SHA256SUMS"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
console.log(`${lines.length} files`);
