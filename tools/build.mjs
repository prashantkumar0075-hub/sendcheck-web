// Builds both networks and SHA256SUMS. Usage:
//   node tools/build.mjs <folder of cognizant-ai-labs/agentic-web> [public base URL]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const [aw, base = "https://prashantkumar0075-hub.github.io/sendcheck-web/"] = process.argv.slice(2);
if (!aw) { console.error("Give the folder of the agentic-web repository."); process.exit(2); }
const site = new URL("../site/", import.meta.url).pathname;
const network = new URL("dear_firstname", base).href;
writeFileSync(join(site, "desk/partner.mjs"), `// Written by tools/build.mjs.\nexport const PARTNER = { network: ${JSON.stringify(network)}, page: ${JSON.stringify(base)} };\n`);
writeFileSync(join(site, "desk/send_desk.hocon"), readFileSync(join(site, "desk/send_desk.hocon.tmpl"), "utf8").replaceAll("__PARTNER__", network));
const top = JSON.parse(readFileSync(join(site, "agent-manifest.json"), "utf8"));
const desk = structuredClone(top);
desk.brand = "Harborline Send Desk";
desk.networks = [{ name: "send_desk", front_man: "send_planner", hocon: "./send_desk.network.json", description: "Plans this week's email sends and asks Dear FirstName to check each one before it is locked.", tags: ["marketing-ops", "calendar"], sample_queries: ["Which of this week's sends are safe to lock?", "Ask Dear FirstName about the price change notice.", "Lock everything that passed.", "Move Thursday's send to Friday."] }];
desk.allowed_peers = [new URL(base).origin];
desk.peer_policy.note = "Planner calls only Dear FirstName after visitor consent. Separate optional human-triggered read-only publication inspection sends only its public network URL to Agent Customs.";
Object.assign(desk.agent_mcp, { network: "send_desk", front_man: "send_planner" });
desk.linking.exports = [{ network: "send_desk", front_man: "send_planner", aliases: ["send_desk", "send_planner"], url: "send_desk" }];
desk.actions = { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: ["list_sends", "check_send", "lock_send"] };
writeFileSync(join(site, "desk/agent-manifest.json"), JSON.stringify(desk, null, 2));
for (const [dir, name] of [["", "dear_firstname"], ["desk", "send_desk"]])
  console.log(execFileSync("node", [join(aw, "skills/agentify-website/scripts/build_network.mjs"), `${name}.hocon`, "--manifest", "agent-manifest.json", "--runtime", join(site, "runtime")], { cwd: join(site, dir), encoding: "utf8" }).split("\n").filter((l) => /^(WARN|ERR|OK)/.test(l)).join("\n"));
const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== "SHA256SUMS").map((f) => relative(site, join(f.parentPath, f.name))).sort();
writeFileSync(join(site, "SHA256SUMS"), files.map((f) => `${createHash("sha256").update(readFileSync(join(site, f))).digest("hex")}  ${f}`).join("\n") + "\n");
