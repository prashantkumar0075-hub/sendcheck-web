// What this page lets its own agents do. Each action calls the method its buttons use.
import { App } from "./lib/app.mjs";
import { review } from "./lib/rules.mjs";
import { assertRedactedTemplate } from "./lib/privacy.mjs";

export const DRAFT = {
  type: "object", additionalProperties: false, required: ["subject", "content"],
  properties: {
    subject: { type: "string", maxLength: 300, description: "The subject line, with its merge tags as written." },
    content: { type: "string", maxLength: 60000, description: "Synthetic or redacted template as HTML or plain text, with its merge tags as written." },
  },
};
const none = { type: "object", additionalProperties: false, properties: {} };

export function registerActions(actions) {
  actions.register({ name: "read_open_draft", effect: "read", inputSchema: none, description: "Read the email draft that is open on this page and run every check on it. Returns the subject, the verdict (HOLD, REVIEW or CHECKS PASSED), each finding with its id and fix, and what a contact with no first name would see. Changes nothing.", execute: () => { const d = assertRedactedTemplate(App.draft()); return { subject:d.subject, ...App.check() }; } });
  actions.register({ name: "apply_safe_fixes", effect: "write", inputSchema: { type: "object", additionalProperties: false, properties: { ids: { type: "array", items: { type: "string", maxLength: 2100 }, maxItems: 60, description: "Finding ids to fix. Leave out to apply every safe fix." } } }, description: "Apply the fixes that need no judgement to the draft on this page: default names, https, tracking values the other links already use, and the unsubscribe tag. The visitor can undo it. Returns what changed and what is left. Never sends the email.", execute: ({ ids }) => { assertRedactedTemplate(App.draft()); return App.fix(ids?.length ? ids : null); } });
  actions.register({ name: "check_email_draft", effect: "read", inputSchema: DRAFT, description: "Check an email draft given as text, not the one open on the page. Returns the verdict, each finding with its fix, and what a contact with no first name would see. Opens no links and sends nothing.", execute: (args) => review(assertRedactedTemplate(args)) });
}
