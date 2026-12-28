import test from "node:test";
import assert from "node:assert/strict";
import { review, applyFixes, blankView, findTokens, findLinks, renderAll, PLATFORMS } from "../site/lib/rules.mjs";
import { samples } from "../site/lib/samples.mjs";

const kinds = (r) => r.issues.map((i) => i.id.split(":")[0]).sort();
const ok = (over = {}) => ({ subject: "Your receipt", content: '<p>Hello,</p><a href="https://shop.example/a?utm_source=x&utm_medium=email&utm_campaign=y">Open</a><a href="{{unsubscribe_url}}">Unsubscribe</a>', ...over });

test("the webinar sample is held, with the reason for each line", () => {
  const r = review(samples.webinar);
  assert.equal(r.decision, "HOLD"); assert.equal(r.platform, "Marketo");
  assert.deepEqual(kinds(r), ["fallback", "footer", "http", "utm"]);
  assert.equal(r.blankContact.opening, "Dear ,");
  assert.equal(r.blankContact.subject, ", your Ops Visibility recording is ready");
});
test("the safe fixes clear the webinar sample and nothing else changes", () => {
  const { draft, changed } = applyFixes(samples.webinar);
  assert.equal(changed.length, 4);
  assert.equal(review(draft).decision, "CHECKS PASSED", JSON.stringify(review(draft).issues));
  assert.equal(blankView(draft).opening, "Dear there,");
  assert.equal(blankView(draft, { first: "Maya" }).opening, "Dear Maya,");
  assert.match(draft.content, /https:\/\/harborline\.example\/resources/);
  assert.match(draft.content, /request-a-demo\?utm_source=webinar&utm_medium=email&utm_campaign=2027q1_ops_webinar"/);
  assert.match(draft.content, /The recording covers routing exception alerts/);
});
test("another platform's tag is a block and is never auto-fixed", () => {
  const r = review(samples.recall);
  assert.equal(r.decision, "HOLD"); assert.deepEqual(kinds(r), ["alt", "fallback", "mixed-tags"]);
  assert.equal(review(applyFixes(samples.recall).draft).decision, "HOLD");
});
test("the clean sample passes", () => assert.deepEqual(review(samples.books).issues, []));
test("defaults are read in every supported dialect", () => {
  for (const [p, d] of Object.entries(PLATFORMS)) {
    const field = { marketo: "lead.First Name", sfmc: "FirstName", hubspot: "contact.firstname", liquid: "first_name", mailchimp: "FNAME", pardot: "Recipient.FirstName" }[p];
    const raw = { marketo: `{{${field}}}`, sfmc: `%%${field}%%`, hubspot: `{{ ${field} }}`, liquid: `{{${field}}}`, mailchimp: `*|${field}|*`, pardot: `{{${field}}}` }[p];
    const t = findTokens(raw)[0];
    assert.equal(t.platform, p, raw); assert.equal(t.fallback, null, raw); assert.ok(t.isFirst, raw);
    const fixed = findTokens(d.add(t));
    assert.equal(fixed.length, 1, d.add(t)); assert.equal(fixed[0].fallback, "there", d.add(t)); assert.equal(fixed[0].platform, p, d.add(t));
    const x = applyFixes({ subject: "Hello", content: `<p>Hi ${raw},</p>` }).draft;
    assert.equal(blankView(x).opening, "Hi there,", p); assert.equal(blankView(x, { first: "Asha" }).opening, "Hi Asha,", p);
    assert.ok(!kinds(review(x)).includes("footer"), p);
  }
});
test("AMPscript that sets a default through a variable is understood", () => {
  const c = '%%[ set @first = IIF(Empty(FirstName),"friend",FirstName) ]%%<p>Hi %%=v(@first)=%%,</p>';
  assert.equal(blankView({ subject: "x", content: c }).opening, "Hi friend,");
});
test("template leftovers and broken tags hold the send", () => {
  for (const [c, k] of [["<p>Dear FirstName,</p>", "leftover"], ["<p>Hi [First Name],</p>", "leftover"], ["<p>Hi there,</p><p>Lorem ipsum dolor</p>", "leftover"], ["<p>Hi {{first_name},</p>", "broken-tag"], ["<p>Hi *|FNAME*,</p>", "broken-tag"], ["<p>Hi {{first_name</p>", "broken-tag"]])
    assert.ok(kinds(review({ subject: "x", content: c })).includes(k), c);
});
test("ordinary copy is not mistaken for a leftover", () => {
  for (const c of ["<p>Hi there,</p>", "<p>Dear Name-day friends,</p>", "<p>Hello again. Add your name to the list.</p>"]) {
    const k = kinds(review({ subject: "x", content: c }));
    assert.ok(!k.includes("leftover") && !k.includes("broken-tag"), c + k);
  }
});
test("links: dead, relative, login, staging, repeated and mixed tracking", () => {
  const a = (h) => `<a href="${h}">Go</a>`;
  const q = "utm_source=x&utm_medium=email&utm_campaign=y";
  for (const [h, k] of [["#", "dead"], ["", "dead"], ["shop.example/a", "url"], [`https://u:p@shop.example/?${q}`, "login"], [`https://staging.shop.example/?${q}`, "staging"], [`https://shop.example/?${q}&utm_source=z`, "utm-twice"]])
    assert.ok(kinds(review(ok({ content: ok().content + a(h) }))).includes(k), h);
  assert.ok(kinds(review(ok({ content: ok().content + a("https://shop.example/b?utm_source=x&utm_medium=email&utm_campaign=old") }))).includes("utm-mixed"));
  assert.deepEqual(kinds(review(ok({ content: ok().content + a("mailto:hi@shop.example") + a("tel:+15550100") }))), []);
});
test("plain-text emails work too", () => {
  const d = { subject: "Hi", content: "Hi {{first_name}},\n\nSee http://shop.example/a?utm_source=x&utm_medium=email&utm_campaign=y.\nMore: https://shop.example/b" };
  assert.equal(findLinks(d.content).length, 2);
  const f = applyFixes(d).draft;
  assert.equal(review(f).decision, "CHECKS PASSED", JSON.stringify(review(f).issues) + f.content);
});
test("fixes can be applied one at a time, and twice changes nothing more", () => {
  const one = applyFixes(samples.webinar, ["footer"]);
  assert.equal(one.changed.length, 1); assert.ok(!kinds(review(one.draft)).includes("footer"));
  const all = applyFixes(samples.webinar).draft;
  assert.deepEqual(applyFixes(all).draft, all);
});
test("a script in a pasted draft stays text", () => {
  const d = { subject: "x", content: '<p>Hi</p><script>alert(1)</script><img src=x onerror=alert(1)>' };
  assert.ok(!renderAll(d).content.includes("undefined")); assert.equal(blankView(d).opening, "Hi");
});
test("bad input is refused", () => {
  assert.throws(() => review(null), TypeError);
  assert.throws(() => review({ subject: "x", content: "y".repeat(60001) }), RangeError);
});
