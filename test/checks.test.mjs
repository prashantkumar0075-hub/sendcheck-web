// Tests for the site's own check rules (site/checks.mjs), run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { report, samples } from "../site/checks.mjs";

const ids = (r) => r.issues.map((i) => i.id).sort();

test("the blocked sample is held for the missing footer and the http link", () => {
  const r = report(samples.blocked);
  assert.equal(r.decision, "HOLD");
  assert.deepEqual(ids(r), ["fallback", "footer", "scheme-1", "utm-2"]);
  assert.equal(r.issues[0].severity, "block");
});

test("the review sample only lacks a first-name fallback", () => {
  const r = report(samples.review);
  assert.equal(r.decision, "REVIEW");
  assert.deepEqual(ids(r), ["fallback"]);
});

test("the clean sample passes every check", () => {
  const r = report(samples.clean);
  assert.equal(r.decision, "CHECKS PASSED");
  assert.equal(r.issues.length, 0);
  assert.deepEqual(r.trace.map((t) => t.agent), ["release_review", "content_review", "tracking_review", "release_review"]);
});

test("a Marketing Cloud footer and first-name token are recognised", () => {
  const r = report({ ...samples.clean, body: "Hi %%FirstName%%,\n\nSee you Tuesday.\n\n%%unsub_center_url%%", fallback: false });
  assert.deepEqual(ids(r), ["fallback"]);
});

test("links with credentials, bad URLs, repeated or missing UTM keys are caught", () => {
  const urls = [
    "https://user:pw@harborline.example/a?utm_source=x&utm_medium=email&utm_campaign=y",
    "harborline.example/no-scheme",
    "https://harborline.example/b?utm_source=x&utm_source=z&utm_medium=email&utm_campaign=y",
    "https://harborline.example/c?utm_source=x&utm_medium=email",
  ].join("\n");
  const r = report({ ...samples.clean, urls });
  assert.deepEqual(ids(r), ["scheme-1", "url-2", "utm-4", "utm-repeat-3"]);
  assert.equal(r.decision, "HOLD");
});

test("no links, a long subject and an empty body are flagged", () => {
  const r = report({ subject: "x".repeat(61), body: " ", urls: "", fallback: true });
  assert.deepEqual(ids(r), ["body-empty", "footer", "no-links", "subject-length"]);
});

test("more than 20 links is held and only the first 20 are read", () => {
  const ok = "https://harborline.example/a?utm_source=x&utm_medium=email&utm_campaign=y";
  const r = report({ ...samples.clean, urls: Array(21).fill(ok).join("\n") + "\nnot a url" });
  assert.deepEqual(ids(r), ["too-many"]);
});

test("malformed or oversized drafts are refused before any check runs", () => {
  assert.throws(() => report(null), TypeError);
  assert.throws(() => report({ ...samples.clean, fallback: "yes" }), TypeError);
  assert.throws(() => report({ ...samples.clean, body: "x".repeat(12001) }), RangeError);
});

test("the coded-tool bundle matches the integrity hash in the manifest", async () => {
  const manifest = JSON.parse(await readFile(new URL("../site/agent-manifest.json", import.meta.url)));
  const bundle = await readFile(new URL("../site/review-tools.mjs", import.meta.url));
  const actual = "sha384-" + createHash("sha384").update(bundle).digest("base64");
  assert.equal(actual, manifest.coded_tools.integrity);
});

test("the shipped files match SHA256SUMS", async () => {
  const sums = (await readFile(new URL("../site/SHA256SUMS", import.meta.url), "utf8")).trim().split("\n");
  for (const line of sums) {
    const [hash, rel] = line.split(/\s+/);
    const buf = await readFile(new URL(`../site/${rel}`, import.meta.url));
    assert.equal(createHash("sha256").update(buf).digest("hex"), hash, rel);
  }
});
