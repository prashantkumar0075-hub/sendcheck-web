const slug = "2027q1_ops_webinar_followup";
const landing = "https://harborline.example/resources/ops-webinar";
const demo = "https://harborline.example/request-a-demo";
const tracking = (source, placement) => `utm_source=${source}&utm_medium=email&utm_campaign=${slug}&utm_content=${placement}`;
const common =
"Thanks for joining our Ops Visibility webinar. If you missed part of the session, the recording covers routing exception alerts and building a weekly operations scorecard.\n\nWatch the replay using the primary button. If you'd like to walk through an example for your team, request a 20-minute demo using the secondary link.\n\nMaya | Harborline Systems";
export const demoCampaign = {
  label:"Ops Visibility webinar follow-up",
  id:"HL-2027-014",
  segment:"Webinar registrants who attended or requested a recording",
  sendWindow:"Tuesday · 10:00 a.m. recipient local time",
  audience:1842,
  brand:"Harborline Systems (fictional)"
};
export const samples = {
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
