// The page. Buttons and the agent call the same methods here.
import { review, applyFixes, renderAll, visibleText, findTokens, detectPlatform, isHtml, blankView } from "./rules.mjs";
import { samples } from "./samples.mjs";

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const OPEN = "\u0002", SHUT = "\u0003";

export class App {
  static before = null;

  static draft() { return { subject: $("subject").value, content: $("content").value }; }

  static start() {
    for (const b of document.querySelectorAll("[data-sample]")) b.addEventListener("click", () => App.load(b.dataset.sample));
    for (const id of ["subject", "content"]) $(id).addEventListener("input", () => { App.before = null; App.press(null); $("note").textContent = ""; App.show(); });
    $("fix-all").addEventListener("click", () => App.fix());
    $("undo").addEventListener("click", () => { App.put(App.before); App.before = null; App.show(); $("content").focus(); });
    $("net-url").value = new URL("dear_firstname", document.baseURI.replace(/[#?].*$/, "").replace(/[^/]*$/, "")).href;
    $("copy-url").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("net-url").value); $("copy-url").textContent = "Copied"; } catch { $("net-url").select(); } });
    if (!App.fromLink()) App.load("webinar");
    addEventListener("hashchange", () => App.fromLink());
  }

  /** A partner site can hand over a draft in the address after "#", which is never sent to a server. */
  static fromLink() {
    if (!location.hash.startsWith("#draft=")) return false;
    try {
      const d = JSON.parse(decodeURIComponent(location.hash.slice(7)));
      review(d); // refuses a bad or oversized draft
      App.before = null; App.put({ subject: d.subject, content: d.content }); App.press(null);
      $("note").textContent = "This draft came from another site. Nothing was uploaded.";
      history.replaceState(null, "", location.pathname + location.search);
      App.show(); return true;
    } catch { return false; }
  }

  static press(name) { for (const b of document.querySelectorAll("[data-sample]")) b.setAttribute("aria-pressed", String(b.dataset.sample === name)); }
  static put(d) { $("subject").value = d.subject; $("content").value = d.content; }

  static load(name) {
    const s = samples[name];
    App.before = null; App.put(s); App.press(name);
    $("note").textContent = `${s.sender}, ${s.audience.toLocaleString("en-US")} contacts. ${s.note}`;
    App.show();
  }

  /** What the agent reads: the verdict and the reasons, on the draft in the page now. */
  static check() { return review(App.draft()); }

  /** Apply the safe fixes, all or by id. The page keeps the draft from before, for Undo. */
  static fix(ids = null) {
    const old = App.draft(), { draft, changed } = applyFixes(old, ids);
    if (changed.length) { App.before ??= old; App.put(draft); }
    App.show();
    const now = App.check();
    return { ok: changed.length > 0, changed, decision: now.decision, left: now.issues.map(({ id, severity, reason, fix }) => ({ id, severity, reason, fix })), ...(changed.length ? {} : { reason: "There was nothing left that is safe to fix without a person." }) };
  }

  static show() {
    const d = App.draft(), r = review(d);
    $("platform").textContent = r.platform === "No merge tags found" ? r.platform : `${r.platform} tags`;
    $("verdict").textContent = { HOLD: "Hold", REVIEW: "Needs a look", "CHECKS PASSED": "Checks passed" }[r.decision];
    $("verdict").dataset.v = r.decision;
    App.letter("full", d, { first: "Maya", last: "Fernandes" });
    App.letter("blank", d, {});
    const safe = r.issues.filter((x) => x.auto).length;
    $("fix-all").hidden = !safe; $("fix-all").textContent = safe === 1 ? "Apply the safe fix" : `Apply ${safe} safe fixes`;
    $("undo").hidden = !App.before;
    $("issues").replaceChildren(...(r.issues.length ? r.issues.map(App.issue) : [App.clear(r)]));
  }

  static clear(r) {
    const li = el("li"); const s = el("span", "Clear", "sev clear");
    li.append(s, el("div", `${r.checked.links} link${r.checked.links === 1 ? "" : "s"} and ${r.checked.tags} merge tag${r.checked.tags === 1 ? "" : "s"} checked. Both readers get a complete email.`, "why"));
    return li;
  }

  static issue(x) {
    const li = el("li"), s = el("span", x.severity === "block" ? "Hold" : "Look", "sev"), box = el("div");
    s.dataset.s = x.severity;
    const how = el("p", x.fix + (x.change ? " " : ""), "how");
    if (x.change) how.append(el("code", x.change.length > 110 ? x.change.slice(0, 107) + "…" : x.change));
    box.append(el("p", x.reason, "why"), how); li.append(s, box);
    if (x.auto) { const b = el("button", "Fix", "plain"); b.type = "button"; b.setAttribute("aria-label", `Fix: ${x.reason}`); b.addEventListener("click", () => { App.fix([x.id]); $("find-h").tabIndex = -1; $("find-h").focus({ preventScroll: true }); }); li.append(b); }
    return li;
  }

  /** Draw one reader's copy as text, marking the name, the gap, stray code and links. */
  static letter(who, d, contact) {
    const joined = d.subject + "\u0001" + d.content, tokens = findTokens(joined), main = detectPlatform(tokens);
    let out = "", at = 0;
    for (const t of tokens) {
      out += joined.slice(at, t.index); at = t.index + t.raw.length;
      const kind = t.platform !== main ? "code" : t.isName ? "name" : "";
      const text = t.platform !== main ? t.raw : renderAll({ subject: t.raw, content: "" }, contact).subject;
      out += kind ? `${OPEN}${kind === "name" && !text ? "hole" : kind}|${text}${SHUT}` : text;
    }
    out += joined.slice(at);
    let [subject, content] = out.split("\u0001");
    if (isHtml(content)) content = content.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (m, x) => `${OPEN}link|${x.replace(/<[^>]*>/g, "").trim()}${SHUT}`);
    App.paint($(`${who}-subject`), subject.trim() || "(no subject)");
    App.paint($(`${who}-body`), visibleText(content.replace(/<img\b[^>]*>/gi, (m) => { const a = /alt\s*=\s*"([^"]+)"/i.exec(m); return a ? `[${a[1]}]` : "[image, no description]"; })) || "(empty)");
  }

  static paint(node, text) {
    node.replaceChildren();
    for (const part of text.split(new RegExp(`(${OPEN}[a-z]+\\|[^${SHUT}]*${SHUT})`))) {
      const m = new RegExp(`^${OPEN}([a-z]+)\\|([^${SHUT}]*)${SHUT}$`).exec(part);
      if (!m) { node.append(part.replace(/[\u0002\u0003]/g, "")); continue; }
      const k = el("mark", m[2], m[1]);
      if (m[1] === "hole") { k.textContent = ""; k.setAttribute("role", "img"); k.setAttribute("aria-label", "missing name"); }
      node.append(k);
    }
  }

  static blank() { return blankView(App.draft()); }
}
if (typeof document !== "undefined") App.start();
