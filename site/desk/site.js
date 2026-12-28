import { Desk } from "./desk.mjs";
const base = new URL("./", import.meta.url).href, status = document.querySelector("#assistant-status");
try {
  const { boot } = await import("./runtime/index.js");
  Desk.engine = (await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("./runtime/sandbox-worker.js", base).href })).engine;
  status.textContent = !Desk.engine.byokKey ? "To chat, add your own AI key under AI model settings. The calendar works without one." : "Connected to this page.";
} catch (error) { status.textContent = "The assistant could not load. Reload to try again."; console.error("Assistant startup failed", error); }
