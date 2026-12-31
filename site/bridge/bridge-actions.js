// What other sites' agents may call. The check reads only the draft they pass in, so it is
// shared with every site. It cannot see this page or what a visitor typed here.
import { review } from "../lib/rules.mjs";
import { assertRedactedTemplate } from "../lib/privacy.mjs";

export function registerActions(actions) {
  actions.register({
    name: "check_email_draft", effect: "read", availability: "bridge", callerOrigins: ["*"],
    description: "Check an email draft before it is sent. Pass only a synthetic or redacted template as HTML or text with placeholders and merge tags. No contact identifiers or credentials. Returns the verdict (HOLD, REVIEW or CHECKS PASSED), each finding with its fix, and what a contact with no first name would see. Opens no links and sends nothing.",
    inputSchema: { type: "object", additionalProperties: false, required: ["subject", "content"], properties: { subject: { type: "string", maxLength: 300, description: "The subject line." }, content: { type: "string", maxLength: 60000, description: "A synthetic or redacted template as HTML or plain text." } } },
    execute: (args) => review(assertRedactedTemplate(args)),
  });
}
