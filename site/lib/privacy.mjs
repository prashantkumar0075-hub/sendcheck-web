// Guard agent-facing boundaries, not the offline local editor. It detects common
// direct identifiers/secrets; it cannot prove that arbitrary prose is anonymous.
const patterns = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}\b/i,
  /(?:\+\d{1,3}[ .-]?)\d{2,4}[ .-]?\d{3,4}[ .-]?\d{3,5}\b/,
  /\b(?:phone|mobile|tel|telephone)\s*[:=]\s*\+?[\d ().-]{7,}/i,
  /\b(?:password|passcode|access[_ -]?token|api[_ -]?key|authorization|subscriber[_ -]?id|customer[_ -]?id)\s*[:=]\s*["']?[A-Za-z0-9_%+./=-]{5,}/i,
  /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{30,})\b/,
  /(?:[?&]|&amp;)(?:token|access_token|api_key|password|subscriberid|email|customerid)=[^&#\s"'<>]{3,}/i,
];
export const PRIVACY_MESSAGE = 'Use a synthetic or redacted template with placeholders only. Remove contact identifiers and credentials before using an agent. The offline editor still works.';
function decoded(s) {
  return s.replace(/&#(x[0-9a-f]{1,6}|[0-9]{1,7});/gi,(_,n)=>{
    const cp=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);
    return cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):' ';
  }).replace(/&commat;/gi,'@').replace(/%40/gi,'@').replace(/%3d/gi,'=').replace(/%26/gi,'&');
}
export function hasSensitiveLiteral(draft) {
  if (!draft || typeof draft.subject!=='string'||typeof draft.content!=='string') return true;
  const raw=draft.subject+'\n'+draft.content, value=decoded(raw);
  return patterns.some(p=>p.test(raw)||p.test(value));
}
export function assertRedactedTemplate(draft) {
  if(hasSensitiveLiteral(draft)) throw new Error(PRIVACY_MESSAGE);
  return draft;
}
