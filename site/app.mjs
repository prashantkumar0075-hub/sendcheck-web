import { samples } from "./checks.mjs";
import { Engine } from "./runtime/engine.js";
import { validateData } from "./runtime/actions.js";
const form=document.querySelector("#check-form"), result=document.querySelector("#result");
const field=(id)=>document.getElementById(id);
const versions={
 blocked:["Draft v1 · issues introduced","The original draft has no unsubscribe placeholder, uses HTTP for the replay, and omits the campaign UTM on the demo CTA."],
 review:["Draft v2 · fallback unchecked","Links and footer have been fixed. Confirm the first-name fallback before release."],
 clean:["Draft v3 · repaired","Same campaign and audience. The HTTPS link, UTM, footer and fallback are fixed."]
};
let mode="blocked";
function fill(name){
 mode=name;const x=samples[name];for(const k of ["subject","body","urls"])field(k).value=x[k];
 field("fallback").checked=x.fallback;field("revision").textContent=versions[name][0];
 field("result-metadata").hidden=true;field("trace").hidden=true;
 result.replaceChildren(el("div","Draft loaded. Run the preflight to see the new findings.","empty"));
}
document.querySelectorAll("[data-sample]").forEach(el=>el.addEventListener("click",()=>fill(el.dataset.sample)));
const el=(name,text,c)=>{const n=document.createElement(name);n.textContent=text;if(c)n.className=c;return n;};
fill("blocked");
let localAction;
try {
 const base=new URL("./",location.href).href;
 const engine=new Engine({originUrl:base,sandboxWorkerUrl:new URL("./runtime/sandbox-worker.js",base).href});
 const {network}=await engine.loadTop();
 if(network.findFrontMan()!=="release_review") throw new Error("Unexpected front agent.");
 const scope={base:engine.top.base,network:network.name};
 const listed=engine.actions.catalog(scope).find(x=>x.name==="review_campaign_draft" && x.effect==="read");
 localAction=listed && engine.actions.entries.get(listed.ref);
 if(!localAction) throw new Error("Read-only campaign review action is unavailable.");
 field("run").disabled=false;
} catch(e) {result.replaceChildren(el("div","Network could not be loaded: "+e.message,"empty"));}
form.addEventListener("input",()=>{mode="custom";field("revision").textContent="Custom edits · not yet checked";field("trace").hidden=true;field("result-metadata").hidden=true;result.replaceChildren(el("div","Draft edited. Run the preflight again to refresh the findings.","empty"));});
form.addEventListener("submit",async e=>{
 e.preventDefault();
 if(!localAction)return;
 try{
  const data={subject:field("subject").value,body:field("body").value,urls:field("urls").value,fallback:field("fallback").checked};
  validateData(localAction.inputSchema,data);
  const x=await localAction.execute(data);
  const header=el("div",x.decision,"verdict");header.dataset.type=x.decision;
  result.replaceChildren(header);
  if(!x.issues.length)result.append(el("p","No issues in the configured checks. A human still owns the send.","note"));
  for(const item of x.issues){
    const card=el("div","","issue");card.append(el("span",item.severity+" · "+item.id),el("p",item.reason),el("p",item.fix,"note"));result.append(card);
  }
  field("trace-steps").replaceChildren(...x.trace.map(t=>el("li",t.agent+" · "+(t.step??t.findings+" finding(s)"))));
  field("trace").hidden=false;
  field("result-metadata").hidden=false;
  field("change-summary").textContent=mode==="custom"?"Edited draft. No email was sent.":versions[mode][1];
 }catch(err){result.replaceChildren(el("div",err.message,"empty"));}
});
