import { Engine } from "./runtime/engine.js";
import { report, samples } from "./checks.mjs";
const base = new URL("./", location.href).href;
const router = "https://api.openai.com/v1";
const opts = {originUrl: base, sandboxWorkerUrl: new URL("./runtime/sandbox-worker.js", base).href};
const mock = new Engine(opts);
const field = id => document.getElementById(id);
const out = field("agent-output");
const keyState = field("key-state");
let key = "";
field("save-key").addEventListener("click", () => {
  key = field("provider-key").value.trim();
  field("provider-key").value = "";
  keyState.textContent = key ? "Key set for this tab. Run agent to contact OpenAI." : "No key set. The no-key preview uses the blocked sample.";
});
field("clear-key").addEventListener("click", () => {
  key = "";
  field("provider-key").value = "";
  keyState.textContent = "Key cleared. The no-key preview uses the blocked sample.";
});
try {
  const {network} = await mock.loadTop();
  out.textContent = "Ready: " + network.name + ". No model calls made.";
  field("launch").disabled = false;
} catch (e) {
  out.textContent = "Network loading failed: " + e.message;
}
field("agent-form").addEventListener("submit", async e => {
  e.preventDefault();
  const prompt = field("query").value.trim();
  if (!prompt) { out.textContent = "Enter a question about a fictional sample."; return; }
  const model = field("provider-model").value.trim();
  if (key && !model) { out.textContent = "Enter a model ID for the OpenAI route."; return; }
  field("launch").disabled = true;
  out.textContent = "Working on the fictional sample...";
  try {
    const engine = key ? new Engine({...opts, routerOverride: router, byokKey: key, modelOverride: model}) : mock;
    if (engine !== mock) await engine.loadTop();
    engine.resetHistory();
    const answer = await engine.run(prompt);
    if (engine === mock && answer.includes('"sample":"blocked","decision":"HOLD"')) {
      const evidence = report(samples.blocked);
      out.textContent = "Simulated agent run · Blocked sample: " + evidence.decision +
        "\n\n" + evidence.issues.map(x => "• " + x.reason + " " + x.fix).join("\n");
    } else {
      out.textContent = (engine === mock ? "Simulated graph run: " : "Provider graph run: ") + answer;
    }
  } catch {
    out.textContent = "The agent could not finish. Check the key and model or try the simulated preview.";
  } finally { field("launch").disabled = false; }
});
