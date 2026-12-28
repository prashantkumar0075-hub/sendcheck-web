import { Desk, sends } from "./desk.mjs";
const id = { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", enum: sends.map((s) => s.id), description: "The send's id from list_sends." } } };
export function registerActions(actions) {
  actions.register({ name: "list_sends", effect: "read", inputSchema: { type: "object", additionalProperties: false, properties: {} }, description: "Read this week's planned sends: id, day, time, list size, owner, subject and check status. Changes nothing.", execute: () => Desk.list() });
  actions.register({ name: "check_send", effect: "read", inputSchema: id, description: "Hand one send's email to Dear FirstName, a partner site, and show its answer on the calendar. Asks the visitor first. Returns the verdict, the findings and what a contact with no first name would read.", execute: (a) => Desk.check(a.id) });
  actions.register({ name: "lock_send", effect: "write", inputSchema: id, description: "Lock a checked send on the calendar, or unlock a locked one. Requires a current CHECKS PASSED verdict with no findings; refuses HOLD, REVIEW, failed or unverified checks. Sends nothing.", execute: (a) => Desk.lock(a.id) });
}
