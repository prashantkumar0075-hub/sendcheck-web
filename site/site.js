// Mounts the assistant and plays the run that needs no key.
import { App } from "./lib/app.mjs";

const base = new URL("./", import.meta.url).href;
const status = document.querySelector("#assistant-status");
const log = document.querySelector("#replay-log"), replay = document.querySelector("#replay");
let engine = null;

try {
  const { boot } = await import("./runtime/index.js");
  engine = (await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href })).engine;
  const needsKey = !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, add your own AI key under AI model settings. Everything above works without one." : "Connected to this page.";
} catch (error) {
  status.textContent = "The assistant could not load. The checks above still work.";
  console.error("Assistant startup failed", error);
}

// Runs the network's own actions in the order its front agent follows, through the same
// registry a model call uses. It is labelled as a replay because no model decides anything.
async function run(name, args = {}) {
  const scope = { base: engine.top.base, network: engine.top.network.name };
  const entry = engine.actions.catalog(scope).find((a) => a.name === name);
  if (!entry) throw new Error(`${name} is not published.`);
  const [receipt] = await engine.actions.execute(engine.actions.prepare({ kind: "action", action: entry.ref, arguments: args }), async () => true, crypto.randomUUID());
  if (receipt.status !== "succeeded") throw new Error(receipt.error || receipt.status);
  return receipt.result;
}
const line = (who, text) => { const li = document.createElement("li"), b = document.createElement("b"); b.textContent = who; li.append(b, text); log.append(li); };
const count = (rows, agent) => rows.filter((x) => x.agent === agent);

replay.addEventListener("click", async () => {
  if (!engine) { log.hidden = false; log.replaceChildren(); line("Not available", "The agent files did not load. Reload the page to try again."); return; }
  replay.disabled = true; log.hidden = false; log.replaceChildren();
  try {
    const r = await run("read_open_draft");
    line("release_desk reads your draft", `“${r.subject || "no subject"}” · ${r.platform} · ${r.checked.links} links, ${r.checked.tags} merge tags`);
    const copy = count(r.issues, "content_review"), links = count(r.issues, "tracking_review");
    line("copy_reviewer reports", copy.length ? copy.map((x) => x.reason).join(" ") : "Nothing to change in the copy.");
    line("link_reviewer reports", links.length ? links.map((x) => x.reason).join(" ") : "Every link is complete and tracked.");
    const safe = r.issues.filter((x) => x.auto).length;
    line("release_desk decides", { HOLD: "Hold.", REVIEW: "A person should look first.", "CHECKS PASSED": "Checks passed." }[r.decision] + (r.decision === "CHECKS PASSED" ? " You still decide when to send." : ` A contact with no first name would open with “${r.blankContact.opening}”`));
    if (safe) {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "plain"; b.textContent = `Let it apply ${safe} safe fix${safe > 1 ? "es" : ""}`;
      b.addEventListener("click", async () => {
        li.remove();
        const f = await run("apply_safe_fixes");
        line("release_desk calls apply_safe_fixes", `${f.changed.length} changed in the draft above. ` + (f.left.length ? `Left for you: ${f.left.map((x) => x.reason).join(" ")}` : "Nothing left to fix. Use Undo above to go back."));
      });
      li.append(b); log.append(li);
    }
  } catch (error) { line("Stopped", error.message); }
  replay.disabled = false;
});
