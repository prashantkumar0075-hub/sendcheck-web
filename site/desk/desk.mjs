// The calendar. Buttons and the planner agent call the same methods.
import { PARTNER } from "./partner.mjs";

const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const link = "utm_source=lifecycle&utm_medium=email&utm_campaign=2027q1_onboarding";

export const sends = [
  { id: "trial-day-3", day: "Tue 12 Jan", time: "10:00", name: "Trial, day 3", list: 640, owner: "Priya Raman",
    draft: { subject: "Connect your first dock in five minutes", content: `<p>Hi {{lead.First Name:default=there}},</p>\n<p>Teams that connect a dock in week one see their first late-truck alert the same day.</p>\n<p><a href="https://harborline.example/docs/first-dock?${link}">Connect a dock</a></p>\n<p><a href="{{system.unsubscribeLink}}">Unsubscribe</a></p>` } },
  { id: "price-change", day: "Wed 13 Jan", time: "09:30", name: "Price change notice", list: 3275, owner: "Owen Achterberg",
    draft: { subject: "Your Harborline plan from 1 March", content: `<p>Dear {{lead.First Name}},</p>\n<p>From 1 March your plan moves to per-dock pricing. For most customers the bill stays the same.</p>\n<p><a href="https://staging.harborline.example/pricing-2027?utm_source=billing&utm_medium=email&utm_campaign=2027_pricing">See your new price</a></p>\n<p><a href="{{system.unsubscribeLink}}">Unsubscribe</a></p>` } },
  { id: "user-group", day: "Thu 14 Jan", time: "15:00", name: "User group invite", list: 1120, owner: "Lucia Benedetti",
    draft: { subject: "Rotterdam user group: 4 February", content: `<p>Hi {{lead.First Name}},</p>\n<p>Join 60 dock managers for an afternoon of demos and a port tour.</p>\n<p><a href="https://harborline.example/rotterdam?utm_source=events&utm_medium=email&utm_campaign=2027_rotterdam">Save a seat</a></p>\n<p><a href="{{system.unsubscribeLink}}">Unsubscribe</a></p>` } },
];

export class Desk {
  static engine = null;
  static allowed = false;

  static find(id) { return sends.find((s) => s.id === id); }

  static start() {
    document.querySelector("#ask-all").addEventListener("click", async () => { for (const s of sends) if (!(await Desk.check(s.id)).ok) break; });
    Desk.show();
  }

  static list() { return { partner: PARTNER.page, sends: sends.map(({ draft, answer, ...s }) => ({ ...s, subject: draft.subject, status: s.locked ? "locked" : answer ? answer.decision : "not checked", findings: answer?.issues.map((x) => x.reason) ?? [] })) }; }

  static draft(id) { const s = Desk.find(id); return s ? { ok: true, name: s.name, ...s.draft } : { ok: false, reason: "There is no send with that id." }; }

  /** Edits are human-owned. A changed draft can never inherit a previous verdict or lock. */
  static revise(id, draft) {
    const s = Desk.find(id);
    if (!s) return { ok: false, reason: "There is no send with that id." };
    if (s.busy) return { ok: false, reason: "Wait for the current check to finish." };
    if (!draft || typeof draft.subject !== "string" || typeof draft.content !== "string" || draft.subject.length > 300 || draft.content.length > 60000) return { ok: false, reason: "Use a subject up to 300 characters and a message up to 60,000 characters." };
    if (s.draft.subject === draft.subject && s.draft.content === draft.content) return { ok: true, changed: false };
    s.draft = { subject: draft.subject, content: draft.content };
    s.revision = (s.revision || 1) + 1;
    s.answer = null; s.error = ""; s.locked = false;
    Desk.show();
    return { ok: true, changed: true, revision: s.revision };
  }

  static edit(s) {
    const dialog = el("dialog", undefined, "edit-draft"), title = el("h2", `Edit ${s.name}`), intro = el("p", "Save your revised draft here, then ask Dear FirstName again. Editing clears any old pass or lock. Nothing is sent or saved outside this demo tab."), sl = el("label", "Subject"), body = el("label", "Email (HTML or plain text)"), subject = el("input"), content = el("textarea"), msg = el("p"), acts = el("div", undefined, "acts"), save = el("button", "Save revised draft"), cancel = el("button", "Cancel", "plain");
    title.id = "edit-title"; dialog.setAttribute("aria-labelledby", title.id);
    subject.value = s.draft.subject; subject.maxLength = 300;
    content.value = s.draft.content; content.maxLength = 60000; content.rows = 9;
    sl.append(subject); body.append(content); msg.setAttribute("role", "status");
    save.type = cancel.type = "button";
    save.addEventListener("click", () => { const result = Desk.revise(s.id, { subject: subject.value, content: content.value }); if (result.ok) dialog.close("saved"); else msg.textContent = result.reason; });
    cancel.addEventListener("click", () => dialog.close("cancel"));
    acts.append(save, cancel); dialog.append(title, intro, sl, body, msg, acts);
    dialog.addEventListener("close", () => { dialog.remove(); document.getElementById(`edit-${s.id}`)?.focus(); });
    document.body.append(dialog); dialog.showModal(); subject.focus();
  }

  /** Load the partner's published network, then run the check it shares, on its own page. */
  static async check(id) {
    const s = Desk.find(id);
    if (!s) return { ok: false, reason: "There is no send with that id." };
    if (s.busy) return { ok: false, reason: "A check is already running." };
    if (!Desk.engine) return { ok: false, reason: "The agent files did not load. Reload the page." };
    s.busy = true; Desk.show();
    try {
      if (!Desk.allowed && !(await Desk.consent(s))) return { ok: false, reason: "The visitor chose not to contact Dear FirstName." };
      s.error = ""; s.answer = null; s.locked = false; Desk.show();
      const e = Desk.engine;
      const session = await e.resolveRemote(PARTNER.network, [], null, e.top.manifest, e.top.base);
      const action = e.actions.catalog({ base: session.base, network: session.network.name }).find((a) => a.name === "check_email_draft");
      if (!action) throw new Error("Dear FirstName does not share its check with this site.");
      const [receipt] = await e.actions.execute(e.actions.prepare({ kind: "action", action: action.ref, arguments: s.draft }), async () => true, crypto.randomUUID());
      if (receipt.status !== "succeeded") throw new Error(receipt.error || "No answer came back.");
      const answer = receipt.result;
      if (!answer || !["HOLD", "REVIEW", "CHECKS PASSED"].includes(answer.decision) || !Array.isArray(answer.issues) || (answer.decision === "CHECKS PASSED" && answer.issues.length)) throw new Error("Dear FirstName returned an invalid verdict.");
      s.answer = answer;
      return { ok: true, id, decision: s.answer.decision, blankContact: s.answer.blankContact, findings: s.answer.issues.map(({ severity, reason, fix }) => ({ severity, reason, fix })) };
    } catch (error) { s.error = error.message; return { ok: false, reason: error.message }; }
    finally { s.busy = false; Desk.show(); }
  }

  static lock(id) {
    const s = Desk.find(id);
    if (!s) return { ok: false, reason: "There is no send with that id." };
    if (s.locked) { s.locked = false; Desk.show(); return { ok: true, id, locked: false }; }
    if (s.busy || s.error || !s.answer) return { ok: false, reason: "A successful current check is required." };
    if (s.answer.decision !== "CHECKS PASSED" || s.answer.issues.length) return { ok: false, reason: "Resolve every finding and recheck before locking." };
    s.locked = !s.locked; Desk.show();
    return { ok: true, id, locked: s.locked };
  }

  static consent(s) {
    return new Promise((done) => {
      const d = el("dialog"), h = el("h2", "Ask Dear FirstName about this email?"), acts = el("div", undefined, "acts");
      h.id = "ask-title"; d.setAttribute("aria-labelledby", h.id);
      const yes = el("button", "Yes, ask"), no = el("button", "Not now", "plain");
      yes.addEventListener("click", () => d.close("yes")); no.addEventListener("click", () => d.close("no"));
      acts.append(yes, no);
      d.append(h, el("p", `It gets the subject and text of “${s.name}”. The check runs in this browser on ${new URL(PARTNER.page).host}. No contacts are shared.`), acts);
      d.addEventListener("close", () => { d.remove(); if (d.returnValue === "yes") Desk.allowed = true; done(d.returnValue === "yes"); });
      document.body.append(d); d.showModal(); h.tabIndex = -1; h.focus();
    });
  }

  static headline() {
    const done = sends.filter((s) => s.answer), held = done.filter((s) => s.answer.decision === "HOLD").length, word = ["None", "One", "Two", "Three"];
    if (!done.length) return "Three sends this week. None is checked yet.";
    if (done.length < sends.length) return `Three sends this week. ${word[done.length]} checked.`;
    return held ? `Three sends checked. ${word[held]} ${held === 1 ? "is" : "are"} on hold.` : "Three sends checked. None is on hold.";
  }

  static show() {
    document.querySelector("#headline").textContent = Desk.headline();
    document.querySelector("#board").replaceChildren(...sends.map((s) => {
      const row = el("article", undefined, "send"), when = el("time", s.day), what = el("div"), answer = el("div", undefined, "answer"), act = el("div", undefined, "do");
      when.append(el("small", `${s.time}, ${s.list.toLocaleString("en-US")} contacts`));
      what.append(el("h3", s.name), el("p", s.draft.subject), el("p", `${s.owner} · draft v${s.revision || 1}`));
      answer.setAttribute("aria-live", "polite");
      if (s.busy) answer.append(el("p", "Dear FirstName is reading it…"));
      else if (s.error) answer.append(el("p", `No answer: ${s.error}`));
      else if (s.answer) {
        const st = el("span", { HOLD: "Hold", REVIEW: "Needs a look", "CHECKS PASSED": "Checks passed" }[s.answer.decision], "stamp"); st.dataset.v = s.answer.decision;
        answer.append(st, ...(s.answer.issues.length ? s.answer.issues.map((x) => el("p", x.reason)) : [el("p", "Both readers get a complete email.")]));
      } else answer.append(el("p", s.revision > 1 ? "Revised draft. Check again before locking." : "Not checked yet."));
      const ask = el("button", s.answer ? "Ask again" : "Ask Dear FirstName", s.answer ? "plain" : ""); ask.type = "button"; ask.disabled = !!s.busy; ask.addEventListener("click", () => Desk.check(s.id));
      const edit = el("button", "Edit draft", "plain"); edit.type = "button"; edit.id = `edit-${s.id}`; edit.disabled = !!s.busy; edit.setAttribute("aria-label", `Edit draft: ${s.name}`); edit.addEventListener("click", () => Desk.edit(s));
      act.append(ask, edit);
      if (s.answer) {
        const lock = el("button", s.locked ? "Locked. Unlock" : "Lock the send"); lock.type = "button"; lock.disabled = !s.locked && (s.busy || !!s.error || s.answer.decision !== "CHECKS PASSED" || !!s.answer.issues.length); lock.addEventListener("click", () => Desk.lock(s.id)); act.append(lock);
      }
      row.append(when, what, answer, act);
      return row;
    }));
  }
}
if (typeof document !== "undefined") Desk.start();
