// Optional, read-only independent publication inspection. No draft content goes to the inspector.
import { ActionBridgeClient } from './runtime/action-transport.js';
import { PARTNER } from './partner.mjs';
export const INSPECTOR = 'https://montbaga.github.io/agent-customs/';
export const BRIDGE = `${INSPECTOR}bridge/action-bridge.html`;
export const TTL = 5 * 60 * 1000;
const verdicts = new Set(['CLEARED','CONDITIONS','HOLD','DENIED','INVALID']);
const countFields = ['critical','high','medium','low'];
const invalid = () => new Error('Independent inspection could not be verified. No clearance recorded.');
export function validateReport(result) {
  const r = result?.report;
  if (result?.ok !== true || !r || r.network !== PARTNER.network || r.host !== new URL(PARTNER.network).host || r.protocol !== 'open-agentic-web' || r.deepCheck !== false || !verdicts.has(r.verdict) || !/^[a-f0-9]{12}$/i.test(r.fingerprint)) throw invalid();
  if (!r.counts || countFields.some(k => !Number.isSafeInteger(r.counts[k]) || r.counts[k] < 0 || r.counts[k] > 100000)) throw invalid();
  const m = /^(\d{1,4})\/(\d{1,4}) checks passed$/.exec(r.conformance || '');
  if (!m || Number(m[2]) < 1 || Number(m[1]) > Number(m[2])) throw invalid();
  if (r.verdict === 'CLEARED' && (r.counts.critical || r.counts.high || r.counts.medium || m[1] !== m[2])) throw invalid();
  // Derive link locally. Never render remote HTML, instructions, URLs, or arbitrary strings.
  return Object.freeze({verdict:r.verdict, fingerprint:r.fingerprint.toLowerCase(), counts:Object.freeze(Object.fromEntries(countFields.map(k=>[k,r.counts[k]]))), passed:Number(m[1]), total:Number(m[2]), checkedAt:Date.now()});
}
export function clearance(audit, now=Date.now()) {
  if (!audit.required) return true;
  const r=audit.receipt;
  return !audit.busy && !!r && r.verdict === 'CLEARED' && now >= r.checkedAt && now-r.checkedAt < TTL;
}
export async function inspectPublishedEngine({consent, makeClient = () => new ActionBridgeClient(BRIDGE, 'Agent Customs')}={}) {
  if (consent !== true) throw new Error('Inspection not authorized. No request was made.');
  const client=makeClient();
  try {
    await client.connect();
    const list=await client.request('catalog');
    if (!Array.isArray(list) || list.length > 100) throw invalid();
    const matches=list.filter(a=>a?.name==='inspect_agent_network');
    if (matches.length !== 1 || matches[0].effect !== 'read' || matches[0].availability !== 'bridge') throw invalid();
    const result=await client.request('execute',{name:'inspect_agent_network',args:{url:PARTNER.network,deep:false},requestId:crypto.randomUUID(),slyData:{}});
    return validateReport(result);
  } finally { client.dispose(); }
}
