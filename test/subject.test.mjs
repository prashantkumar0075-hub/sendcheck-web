import test from 'node:test';
import assert from 'node:assert/strict';
import {samples} from '../site/lib/samples.mjs';
import {review,applyFixes} from '../site/lib/rules.mjs';
import {Desk,sends} from '../site/desk/desk.mjs';
for(const tag of ['{{first_name','{{lead.First Name}', '%%FirstName%', '*|FNAME*','{{contact.firstname','{{lead.First Name:default=there']) {
 test('hold malformed subject '+tag,()=>{
 const draft={...samples.books,subject:'Dear '+tag};
 const a=review(draft);
 assert.equal(a.decision,'HOLD');
 assert.ok(a.issues.some(i=>i.id==='broken-tag'&&i.reason.includes('subject')));
 assert.equal(review(applyFixes(draft).draft).decision,'HOLD');
 const s=sends[0];Desk.show=()=>{};Object.assign(s,{answer:a,busy:false,locked:false,error:''});assert.equal(Desk.lock(s.id).ok,false);
 });
}
for(const subject of ['January picks','Save 20% today','{{lead.First Name:default=there}}'])test('allow '+subject,()=>assert.equal(review({...sends[0].draft,subject}).decision,'CHECKS PASSED'));
