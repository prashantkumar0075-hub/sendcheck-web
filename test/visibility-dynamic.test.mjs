import test from "node:test";
import assert from "node:assert/strict";
import {review, applyFixes, PLATFORMS} from "../site/lib/rules.mjs";
const CTA='<p>Campaign update</p><a href="https://campaign.example.com/go?utm_source=news&utm_medium=email&utm_campaign=winter">Details</a>';
const STATIC='<a href="https://campaign.example.com/unsubscribe">Unsubscribe</a>';
const TAG='<a href="{{unsubscribe_url}}">Unsubscribe</a>';
const draft=content=>({subject:'Campaign update',content});
const gate=content=>review(draft(content));
const has=(r,p)=>r.issues.some(x=>x.id.startsWith(p));
const noPass=(content,kind)=>{const r=gate(content);assert.notEqual(r.decision,'CHECKS PASSED');assert.ok(has(r,kind),JSON.stringify(r.issues));};
test('footer token in closed HTML comment cannot prove an opt-out',()=>noPass(CTA+'<!-- {{unsubscribe_url}} -->','footer'));
test('incomplete HTML comment cannot prove an opt-out',()=>noPass(CTA+'<!-- '+TAG,'footer'));
test('script variable and head-only footer not visible',()=>{noPass(CTA+'<script>let tag="{{unsubscribe_url}}"</script>','footer');noPass('<html><head>'+TAG+'</head><body>'+CTA+'</body></html>','footer')});
test('template-only opt-out cannot prove a visible link',()=>noPass(CTA+'<template>'+TAG+'</template>','footer'));
test('hidden attribute on an anchor or ancestor cannot prove an opt-out',()=>{noPass(CTA+'<a hidden href="{{unsubscribe_url}}">Unsubscribe</a>','footer');noPass(CTA+'<div hidden><p>'+TAG+'</p></div>','footer')});
test('hidden inline styles and aria-hidden ancestor cannot prove opt-out',()=>{for(const attr of ['style="display:none !important"','style="visibility: hidden"','style="opacity:0"','aria-hidden="true"','style="font-size:0px"'])noPass(CTA+`<div ${attr}>${STATIC}</div>`,'footer')});
test('simple style rule hiding an ID/class cannot prove opt-out',()=>{noPass('<style>.gone{display:none}</style>'+CTA+'<div class="gone">'+TAG+'</div>','footer');noPass('<style>#footer{visibility:hidden}</style>'+CTA+'<div id="footer">'+STATIC+'</div>','footer')});
test('unrelated hidden preheader does not block a visible real opt-out',()=>assert.equal(gate('<p style="display:none">Preview message</p>'+CTA+STATIC).decision,'CHECKS PASSED'));
test('raw tag in visible HTML requires a real labelled destination',()=>noPass(CTA+'<p>{{unsubscribe_url}}</p>','footer-destination'));
test('exact supported platform unsubscribe hrefs are accepted',()=>{for(const {unsub} of Object.values(PLATFORMS))assert.equal(gate(CTA+`<a href="${unsub}">Unsubscribe</a>`).decision,'CHECKS PASSED',unsub)});
test('unsupported whole URL expressions, compound tokens, and dynamic path are review',()=>{for(const v of ['{{destination}}','%%=unknown function()=%%','{{destination}}/staging','https://campaign.example.com/{{path}}?utm_source=x&utm_medium=email&utm_campaign=winter','&#123;&#123;destination&#125;&#125;'])noPass(CTA+STATIC+`<a href="${v}">Download</a>`,'dynamic:')});
test('an unsupported unsubscribe-looking merge field does not pass as opt-out',()=>noPass(CTA+'<a href="{{customer.unsubscribe_comment}}">Unsubscribe</a>','footer-destination'));
test('mailto opt-out is manual review, not assumed standard destination',()=>noPass(CTA+'<a href="mailto:unsubscribe@campaign.example.com">Unsubscribe</a>','footer-destination'));
test('visible plain-text unsubscribe tag remains supported',()=>assert.equal(gate('Campaign update\nhttps://campaign.example.com/go?utm_source=news&utm_medium=email&utm_campaign=winter\nUnsubscribe: {{unsubscribe_url}}').decision,'CHECKS PASSED'));
test('automatic footer remedy creates an actual visible opt-out',()=>{const d=draft(CTA+'<!-- '+TAG+' -->');const fixed=applyFixes(d);assert.equal(review(fixed.draft).decision,'CHECKS PASSED')});

test('dynamic mailto does not get a free pass',()=>noPass(CTA+STATIC+'<a href="mailto:{{recipient.email}}">Contact</a>','dynamic:'));
test('deeply nested hidden markup is evaluated within bounded input',()=>{
 const body=CTA+'<div hidden>'+('<div>'.repeat(3400))+TAG+('</div>'.repeat(3400))+'</div>';
 assert.ok(body.length<60000);const t=performance.now();noPass(body,'footer');assert.ok(performance.now()-t<1500);
});
test('send desk rejects hidden footer and dynamic link receipts', async()=>{
 const {Desk,sends}=await import('../site/desk/desk.mjs');Desk.show=()=>{};Desk.allowed=true;
 const s=sends[0];
 const fake=fn=>({top:{manifest:{},base:'test'},resolveRemote:async()=>({base:'test',network:{name:'test'}}),actions:{catalog:()=>[{name:'check_email_draft',ref:'check'}],prepare:x=>x,execute:fn}});
 for(const [body,accept] of [[CTA+'<!-- '+TAG+' -->',false],[CTA+STATIC+'<a href="{{destination}}">Download</a>',false],[CTA+STATIC,true]]){
   const r=gate(body);Object.assign(s,{answer:null,locked:false,busy:false,error:'',draft:draft(body)});Desk.engine=fake(async()=>[{status:'succeeded',result:r}]);
   const receipt=await Desk.check(s.id);assert.equal(receipt.decision,r.decision);assert.equal(Desk.lock(s.id).locked===true,accept);
 }
});
