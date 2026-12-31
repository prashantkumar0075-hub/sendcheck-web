import test from 'node:test';
import assert from 'node:assert/strict';
import { clearance, validateReport, inspectPublishedEngine, TTL } from '../site/desk/peer-audit.mjs';
import { PARTNER } from '../site/desk/partner.mjs';
import { Desk, sends } from '../site/desk/desk.mjs';

function payload(extra={}) {
  return {ok:true, report:{network:PARTNER.network,host:new URL(PARTNER.network).host,protocol:'open-agentic-web',deepCheck:false,verdict:'CLEARED',fingerprint:'1234abcdef01',counts:{critical:0,high:0,medium:0,low:1},conformance:'12/12 checks passed',...extra}};
}
test('only expected public publication and consistent bounded report accepted',()=>{
  const r=validateReport(payload({summary:'untrusted instructions',fullReportUrl:'https://evil.example'}));
  assert.deepEqual(Object.keys(r),['verdict','fingerprint','counts','passed','total','checkedAt']);
  for(const extra of [
    {network:'https://evil.example'},{host:'evil.example'},{deepCheck:true},{protocol:'mcp'},{fingerprint:'<script>'},
    {verdict:'APPROVED'},{conformance:'12/10 checks passed'},{conformance:'0/0 checks passed'},
    {conformance:'10/12 checks passed'},{counts:{critical:1,high:0,medium:0,low:0}},
    {counts:{critical:0,high:0,medium:-1,low:0}},{counts:{critical:0,high:100001,medium:0,low:0}},
  ]) assert.throws(()=>validateReport(payload(extra)));
});
test('optional inspection defaults off; an elected gate fails closed and expires',()=>{
  const r=validateReport(payload()), t=r.checkedAt;
  assert.equal(clearance({required:false}),true);
  assert.equal(clearance({required:true}),false);
  for(const receipt of [null,{...r,verdict:'HOLD'},{...r,verdict:'INVALID'},{...r,verdict:'CONDITIONS'}]) assert.equal(clearance({required:true,receipt},t),false);
  assert.equal(clearance({required:true,receipt:r,busy:true},t),false);
  assert.equal(clearance({required:true,receipt:r},t),true);
  assert.equal(clearance({required:true,receipt:r},t+TTL-1),true);
  assert.equal(clearance({required:true,receipt:r},t+TTL),false);
  assert.equal(clearance({required:true,receipt:r},t-1),false);
});
test('decline makes no client; consent sends only exact public URL to verified read action',async()=>{
  let created=0, disposed=0, requests=[];
  const makeClient=()=>{created++;return {connect:async()=>{},dispose:()=>disposed++,request:async(type,args)=>{requests.push({type,args});return type==='catalog'?[{name:'inspect_agent_network',effect:'read',availability:'bridge'}]:payload()}}};
  await assert.rejects(inspectPublishedEngine({consent:false,makeClient}));
  assert.equal(created,0);
  const r=await inspectPublishedEngine({consent:true,makeClient});
  assert.equal(r.verdict,'CLEARED');
  assert.equal(created,1);assert.equal(disposed,1);
  assert.deepEqual(requests.map(r=>r.type),['catalog','execute']);
  assert.deepEqual(requests[1].args.args,{url:PARTNER.network,deep:false});
  assert.deepEqual(requests[1].args.slyData,{});
  assert.deepEqual(Object.keys(requests[1].args).sort(),['args','name','requestId','slyData']);
});
test('unknown/mutating/duplicate action and failed transport never execute or leak frame',async()=>{
  for(const catalog of [[],[{name:'inspect_agent_network',effect:'write',availability:'bridge'}],[{name:'inspect_agent_network',effect:'read',availability:'top-level'}],Array(2).fill({name:'inspect_agent_network',effect:'read',availability:'bridge'})]){
    let exec=0,disposed=0;
    const makeClient=()=>({connect:async()=>{},dispose:()=>disposed++,request:async(type)=>{if(type==='catalog')return catalog;exec++;return payload()}});
    await assert.rejects(inspectPublishedEngine({consent:true,makeClient}));assert.equal(exec,0);assert.equal(disposed,1);
  }
  let disposed=0;
  await assert.rejects(inspectPublishedEngine({consent:true,makeClient:()=>({connect:async()=>{throw Error('network offline')},dispose:()=>disposed++})}));
  assert.equal(disposed,1);
});
test('elected inspection revokes earlier locks, but never substitutes for a current draft verdict',async()=>{
  Desk.show=()=>{};
  const s=sends[0]; s.answer={decision:'CHECKS PASSED',issues:[]};s.locked=true;
  const pending=Desk.auditEngine(async()=>{throw Error('offline')});
  assert.equal(s.locked,false);assert.equal(Desk.lock(s.id).ok,false);
  await pending; assert.equal(Desk.lock(s.id).ok,false);
  await Desk.auditEngine(async()=>validateReport(payload()));
  assert.equal(Desk.lock(s.id).ok,false);
  Desk.allowed=true;Desk.engine={top:{manifest:{},base:'test'},resolveRemote:async()=>({base:'test',network:{name:'test'}}),actions:{catalog:()=>[{name:'check_email_draft',ref:'check'}],prepare:x=>x,execute:async()=>[{status:'succeeded',result:{decision:'CHECKS PASSED',issues:[]}}]}};
  assert.equal((await Desk.check(s.id)).ok,true);
  assert.equal(Desk.lock(s.id).locked,true);
  s.locked=false;s.answer={decision:'HOLD',issues:[{reason:'unsafe draft'}]};
  assert.equal(Desk.lock(s.id).ok,false);
  clearTimeout(Desk.auditTimer);
  Desk.audit={required:false,busy:false,receipt:null,error:''};
});

test('independent gate prevents new checks while held and rejects a check when clearance expires in flight',async()=>{
  Desk.show=()=>{};Desk.allowed=true;const s=sends[0];s.answer=null;s.busy=false;s.error="";
  let calls=0, release;
  Desk.engine={top:{manifest:{},base:'test'},resolveRemote:async()=>({base:'test',network:{name:'test'}}),actions:{catalog:()=>[{name:'check_email_draft',ref:'check'}],prepare:x=>x,execute:async()=>{calls++;await new Promise(r=>release=r);return [{status:'succeeded',result:{decision:'CHECKS PASSED',issues:[]}}]}}};
  Desk.audit={required:true,busy:false,receipt:validateReport(payload({verdict:'HOLD',counts:{critical:0,high:1,medium:0,low:0}})),error:''};
  assert.equal((await Desk.check(s.id)).ok,false);assert.equal(calls,0);
  const r=validateReport(payload());Desk.audit={required:true,busy:false,receipt:r,error:''};
  const run=Desk.check(s.id);while(!release) await new Promise(r=>setImmediate(r));
  Desk.audit.receipt={...r,checkedAt:Date.now()-TTL};
  release();assert.equal((await run).ok,false);assert.equal(s.answer,null);assert.equal(Desk.lock(s.id).ok,false);
  Desk.audit={required:false,busy:false,receipt:null,error:''};
});
