import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { registerActions as page } from "../site/bridge/bridge-actions.js";
import { samples } from "../site/lib/samples.mjs";
import { review } from "../site/lib/rules.mjs";
const read = async (p) => JSON.parse(await readFile(new URL(`../site/${p}`, import.meta.url)));

test("other sites get one read, open to every caller, with the page's own rules", async () => {
  const got = []; page({ register: (a) => got.push(a) });
  assert.deepEqual(got.map((a) => [a.name, a.effect, a.availability, a.callerOrigins]), [["check_email_draft", "read", "bridge", ["*"]]]);
  const { subject, content } = samples.recall;
  assert.deepEqual(got[0].execute({ subject, content }), review(samples.recall));
});
test("each network's actions are the ones its manifest names", async () => {
  for (const [dir, name] of [["", "dear_firstname"], ["desk/", "send_desk"]]) {
    const m = await read(`${dir}agent-manifest.json`), n = await read(`${dir}${name}.network.json`);
    const boxes = n.tools.filter((t) => t.toolbox).map((t) => t.toolbox.replace("website_", "")).sort();
    assert.deepEqual(boxes, [...m.actions.agentTools].sort());
    assert.ok(n.tools.some((t) => t.name === m.networks[0].front_man));
  }
});
test("the desk calls only the published Dear FirstName network", async () => {
  const n = await read("desk/send_desk.network.json"), m = await read("desk/agent-manifest.json");
  const urls = n.tools[0].tools.filter((t) => /^https?:/.test(t));
  assert.equal(urls.length, 1); assert.match(urls[0], /\/dear_firstname$/);
  assert.deepEqual(m.allowed_peers, [new URL(urls[0]).origin]); assert.equal(m.peer_policy.mode, "closed");
});
test("the desk's three emails give three different answers", async () => {
  const src = await readFile(new URL("../site/desk/desk.mjs", import.meta.url), "utf8");
  assert.ok(!/innerHTML/.test(src));
  const { sends } = await import("../site/desk/desk.mjs");
  assert.deepEqual(sends.map((s) => review(s.draft).decision), ["CHECKS PASSED", "HOLD", "REVIEW"]);
});
test("the files match SHA256SUMS", async () => {
  for (const line of (await readFile(new URL("../site/SHA256SUMS", import.meta.url), "utf8")).trim().split("\n")) {
    const [sum, rel] = line.split(/\s+/);
    assert.equal(createHash("sha256").update(await readFile(new URL(`../site/${rel}`, import.meta.url))).digest("hex"), sum, rel);
  }
});
