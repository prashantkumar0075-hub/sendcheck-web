const slug = "2027q1_ops_webinar_followup";
const landing = "https://harborline.example/resources/ops-webinar";
const demo = "https://harborline.example/request-a-demo";
const tracking = (source, placement) => `utm_source=${source}&utm_medium=email&utm_campaign=${slug}&utm_content=${placement}`;
const common =
"Thanks for joining our Ops Visibility webinar. If you missed part of the session, the recording covers routing exception alerts and building a weekly operations scorecard.\n\nWatch the replay using the primary button. If you'd like to walk through an example for your team, request a 20-minute demo using the secondary link.\n\nMaya | Harborline Systems";
const demoCampaign = {
  label:"Ops Visibility webinar follow-up",
  id:"HL-2027-014",
  segment:"Webinar registrants who attended or requested a recording",
  sendWindow:"Tuesday · 10:00 a.m. recipient local time",
  audience:1842,
  brand:"Harborline Systems (fictional)"
};
const samples = {
  review: {
    subject:"Your Ops Visibility webinar recording is ready",
    body:`Hi {{first_name}},\n\n${common}\n\nManage email preferences: {{unsubscribe_url}}`,
    urls:`${landing}?${tracking("webinar_ops","replay_button")}\n${demo}?${tracking("webinar_ops","demo_button")}`,
    fallback:false
  },
  blocked: {
    subject:"Your Ops Visibility webinar recording is ready",
    body:`Hi {{first_name}},\n\n${common}`,
    urls:`${landing.replace("https:","http:")}?${tracking("webinar_ops","replay_button")}\n${demo}?utm_source=webinar_ops&utm_medium=email&utm_content=demo_button`,
    fallback:false
  },
  clean: {
    subject:"Your Ops Visibility webinar recording is ready",
    body:`Hi {{first_name}},\n\n${common}\n\nManage email preferences: {{unsubscribe_url}}`,
    urls:`${landing}?${tracking("webinar_ops","replay_button")}\n${demo}?${tracking("webinar_ops","demo_button")}`,
    fallback:true
  }
};

const findings = (agent) => ({ agent, rows: [], add(id, severity, reason, fix) { this.rows.push({id, severity, reason, fix}); } });
function checkContent(input) {
  const f = findings("content_review");
  if (!input.subject.trim()) f.add("subject-empty", "block", "No subject line.", "Add a subject.");
  else if (Array.from(input.subject.trim()).length > 60) f.add("subject-length", "review", "Subject is over the 60-character demo threshold.", "Preview on mobile and shorten if needed.");
  if (!input.body.trim()) f.add("body-empty", "block", "No email body.", "Add the copy to review.");
  if (/\{\{\s*(first_name|firstname|given_name)\s*\}\}|%%\s*FirstName\s*%%/i.test(input.body) && !input.fallback)
    f.add("fallback", "review", "A first-name token has no confirmed fallback.", "Set a fallback and preview a contact with no first name.");
  if (!/\{\{\s*unsubscribe_url\s*\}\}|%%\s*unsub_center_url\s*%%/i.test(input.body))
    f.add("footer", "block", "The sample has no recognized unsubscribe placeholder.", "Verify your ESP footer configuration. Add the correct placeholder for this demo.");
  return f.rows;
}
function checkLinks(input) {
  const f = findings("tracking_review");
  const entries = input.urls.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if (!entries.length) f.add("no-links", "review", "No campaign URLs were supplied.", "Paste the tracked campaign links, or verify that there are none.");
  if (entries.length > 20) f.add("too-many", "block", "More than 20 links were supplied.", "Split the list into batches of 20.");
  entries.slice(0,20).forEach((s,i) => {
    const n=i+1; let url;
    try { url = new URL(s); } catch { f.add(`url-${n}`, "block", `Link ${n} is not an absolute URL.`, "Paste a complete HTTPS URL."); return; }
    if (url.protocol !== "https:" || url.username || url.password) { f.add(`scheme-${n}`, "block", `Link ${n} is not an HTTPS URL without embedded credentials.`, "Use the approved HTTPS landing page URL."); return; }
    const keys=["utm_source","utm_medium","utm_campaign"];
    const missing=keys.filter(k=>!url.searchParams.get(k)?.trim());
    if (missing.length) f.add(`utm-${n}`, "review", `Link ${n} is missing ${missing.join(", ")}.`, "Set the approved tracking values.");
    if (keys.some(k=>url.searchParams.getAll(k).length>1)) f.add(`utm-repeat-${n}`, "review", `Link ${n} repeats a tracking parameter.`, "Keep one value per tracking key.");
  });
  return f.rows;
}
const order={block:0,review:1};
function report(input) {
  if (!input || typeof input!=="object" || ["subject","body","urls"].some(k=>typeof input[k]!=="string") || typeof input.fallback!=="boolean") throw new TypeError("Invalid campaign draft.");
  if(input.subject.length>300 || input.body.length>12000 || input.urls.length>6000) throw new RangeError("Draft exceeds the demo input limits.");
  const content=checkContent(input), tracking=checkLinks(input);
  const issues=[...content,...tracking].sort((a,b)=>order[a.severity]-order[b.severity]);
  return {decision:issues.some(x=>x.severity==="block")?"HOLD":issues.length?"REVIEW":"CHECKS PASSED", issues, trace:[{agent:"release_review",step:"route"},{agent:"content_review",findings:content.length},{agent:"tracking_review",findings:tracking.length},{agent:"release_review",step:"consolidate"}]};
}
function registerActions(actions) {
  actions.register({name:"review_campaign_draft",effect:"read",description:"Run deterministic pre-send checks. Does not send email, open links, or change a campaign.",inputSchema:{type:"object",additionalProperties:false,required:["subject","body","urls","fallback"],properties:{subject:{type:"string",maxLength:300},body:{type:"string",maxLength:12000},urls:{type:"string",maxLength:6000},fallback:{type:"boolean"}}},execute(args){return report(args);}});
}

export class ReviewSampleDraft {
  invoke({sample = "blocked"} = {}) {
    if (!Object.hasOwn(samples, sample)) return {error: "Use blocked, review, or clean."};
    return {sample, ...report(samples[sample])};
  }
}
