// The whole rule set. No network, no DOM, no dependencies: the page, the page's agent
// actions and the pinned coded tool that other sites run all use this one file.

const NAME = /first[\s_.-]*name|given[\s_.-]*name|\bfname\b|^name$|last[\s_.-]*name|surname|\blname\b|full[\s_.-]*name/i;
const FIRST = /first[\s_.-]*name|given[\s_.-]*name|\bfname\b|^name$|full[\s_.-]*name/i;

// Merge-tag dialects. `add` writes the platform's own default-value syntax.
export const PLATFORMS = {
  marketo: { label: "Marketo", unsub: "{{system.unsubscribeLink}}", add: (t) => `{{${t.field}:default=there}}` },
  sfmc: { label: "Salesforce Marketing Cloud", unsub: "%%unsub_center_url%%", add: (t) => `%%=IIF(Empty(${t.field.replace(/\s+/g, "_")}),"there",${t.field.replace(/\s+/g, "_")})=%%` },
  hubspot: { label: "HubSpot", unsub: "{{ unsubscribe_link }}", add: (t) => `{{ ${t.field}|default("there", true) }}` },
  liquid: { label: "Liquid / Handlebars", unsub: "{{unsubscribe_url}}", add: (t) => `{{ ${t.field} | default: "there" }}` },
  mailchimp: { label: "Mailchimp", unsub: "*|UNSUB|*", add: (t) => `*|IF:${t.field}|**|${t.field}|**|ELSE:|*there*|END:IF|*` },
  pardot: { label: "Account Engagement (Pardot)", unsub: "{{Unsubscribe}}", add: (t) => `{{#if ${t.field}}}{{${t.field}}}{{else}}there{{/if}}` },
};

const clean = (s) => s.replace(/<[^>]*>/g, "").trim();
const nonRendered = (s) => s.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|head|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "");

// The offline checker cannot execute arbitrary email CSS, but it can avoid
// treating explicitly hidden markup or its descendants as visible opt-outs.
function footerMarkup(content) {
  const html = nonRendered(content);
  const hiddenRules = [...content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)]
    .flatMap((m) => [...m[1].matchAll(/([^{}]+)\{([^{}]+)\}/g)]
      .filter((r) => /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s|;|$))/i.test(r[2]))
      .flatMap((r) => r[1].split(",").map((x) => x.trim())))
    .filter((x) => /^(?:[a-z][\w-]*)?[.#][\w-]+$/i.test(x));
  const voids = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
  const stack = [], positions = new Map();
  let hiddenDepth = 0;
  const hidden = () => hiddenDepth > 0;
  const tokens = /<\/?([a-z][\w:-]*)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'<>])*>/gi;
  let out = "", at = 0;
  for (const m of html.matchAll(tokens)) {
    if (!hidden()) out += html.slice(at, m.index);
    at = m.index + m[0].length;
    const name = m[1].toLowerCase();
    if (m[0][1] === "/") {
      const wasHidden = hidden();
      const i = positions.get(name)?.at(-1);
      if (i !== undefined) {
        while (stack.length > i) {
          const popped = stack.pop();
          if (popped.hidden) hiddenDepth--;
          const list = positions.get(popped.name);
          list.pop();
          if (!list.length) positions.delete(popped.name);
        }
      }
      if (!wasHidden && !hidden()) out += m[0];
      continue;
    }
    const attrs = Object.create(null);
    for (const a of m[0].slice(m[1].length + 1, -1).matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
      const key = a[1].toLowerCase();
      if (!(key in attrs)) attrs[key] = a[2] ?? a[3] ?? a[4] ?? "";
    }
    const cssHidden = hiddenRules.some((r) => {
      const mm = /^(?:([a-z][\w-]*))?([.#])([\w-]+)$/i.exec(r);
      return (!mm[1] || mm[1].toLowerCase() === name) &&
        (mm[2] === "#" ? attrs.id === mm[3] : (attrs.class || "").split(/\s+/).includes(mm[3]));
    });
    const ownHidden = Object.hasOwn(attrs, "hidden") || /^true$/i.test(attrs["aria-hidden"] || "") ||
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s|;|$)|font-size\s*:\s*0(?:px|em|rem|pt)?(?:\s|;|$))(?:\s*!important)?/i.test(attrs.style || "") || cssHidden;
    if (!hidden() && !ownHidden) out += m[0];
    if (!voids.has(name) && !/\/>$/.test(m[0])) {
      if (!positions.has(name)) positions.set(name, []);
      positions.get(name).push(stack.length);
      stack.push({ name, hidden: ownHidden });
      if (ownHidden) hiddenDepth++;
    }
  }
  if (!hidden()) out += html.slice(at);
  return out;
}


/** Find every merge tag, say which platform it belongs to and what a blank contact gets. */
export function findTokens(text) {
  const found = [];
  const taken = [];
  const free = (a, b) => !taken.some(([x, y]) => a < y && b > x);
  const scan = (re, make) => {
    for (const m of text.matchAll(re)) {
      const a = m.index, b = a + m[0].length;
      if (!free(a, b)) continue;
      const t = make(m);
      if (!t) continue;
      taken.push([a, b]);
      found.push({ raw: m[0], index: a, fallback: null, ...t });
    }
  };
  // Whole conditional blocks first, so the tag inside one is not counted alone.
  scan(/\*\|IF:([A-Z0-9_]+)\|\*([\s\S]*?)(?:\*\|ELSE:\|\*([\s\S]*?))?\*\|END:IF\|\*/g, (m) => ({ platform: "mailchimp", field: m[1], fallback: m[3] ?? "" }));
  scan(/\{\{#if\s+([\w.]+)\s*\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/gi, (m) => ({ platform: /^(recipient|sender|account)\./i.test(m[1]) ? "pardot" : "liquid", field: m[1], fallback: m[3] ?? "" }));
  scan(/%%=\s*IIF\(\s*Empty\(\s*@?([\w ]+?)\s*\)\s*,\s*["']([^"']*)["'][\s\S]*?\)=%%/gi, (m) => ({ platform: "sfmc", field: m[1], fallback: m[2] }));
  scan(/%%=\s*v\(\s*@?(\w+)\s*\)\s*=%%/gi, (m) => {
    const set = new RegExp(`set\\s+@${m[1]}\\s*=\\s*IIF\\(\\s*Empty\\([^)]*\\)\\s*,\\s*["']([^"']*)["']`, "i").exec(text);
    return { platform: "sfmc", field: m[1], fallback: set ? set[1] : null };
  });
  scan(/%%([A-Za-z][\w .-]{0,48})%%/g, (m) => ({ platform: "sfmc", field: m[1].trim() }));
  scan(/\*\|([A-Z][A-Z0-9_:]*)\|\*/g, (m) => ({ platform: "mailchimp", field: m[1] }));
  scan(/\{\{\s*((?:lead|company|system|my|campaign|program)\.[^{}:|]+?)\s*(?::default=([^{}]*))?\}\}/gi, (m) => ({ platform: "marketo", field: m[1].trim(), fallback: m[2] ?? null }));
  scan(/\{\{\s*((?:contact|company|owner|content)\.\w+|unsubscribe_link|unsubscribe_link_all)\s*(?:\|\s*default\(\s*["']([^"']*)["'][^)]*\)\s*)?\}\}/gi, (m) => ({ platform: "hubspot", field: m[1], fallback: m[2] ?? null }));
  scan(/\{\{\{?\s*((?:Recipient|Sender|Account)\.\w+|Unsubscribe|EmailPreferenceCenter|View_Online)\s*\}?\}\}/g, (m) => ({ platform: "pardot", field: m[1] }));
  scan(/\{\{\s*\$?\{?([\w.]+)\}?\s*(?:\|\s*default\s*:?\s*\(?\s*["']([^"']*)["']\s*\)?\s*)?\}\}/g, (m) => ({ platform: "liquid", field: m[1], fallback: m[2] ?? null }));
  for (const t of found) {
    t.isName = NAME.test(t.field.replace(/^.*\./, ""));
    t.isFirst = FIRST.test(t.field.replace(/^.*\./, ""));
    t.isSystem = /unsub|preference|view_?(online|email|as)|profile_center|member_|system\.|^my\.|emailaddr|subscriberkey|_url$|_link$/i.test(t.field) && !t.isName;
  }
  return found.sort((x, y) => x.index - y.index);
}

/** The platform most of the tags belong to, or "" when there are none. */
export function detectPlatform(tokens) {
  const n = {};
  for (const t of tokens) n[t.platform] = (n[t.platform] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}

/** Render text for one contact. A blank field shows its fallback, or nothing at all. */
export function renderFor(text, contact = {}) {
  const tokens = findTokens(text);
  const main = detectPlatform(tokens);
  let out = "", at = 0;
  for (const t of tokens) {
    out += text.slice(at, t.index);
    at = t.index + t.raw.length;
    if (t.platform !== main) { out += t.raw; continue; } // another platform's tag is sent as typed
    const value = t.isFirst ? contact.first : /last|sur|lname/i.test(t.field) ? contact.last : contact[t.field];
    if (t.isSystem) out += /unsub/i.test(t.field) ? "https://preferences.example/unsubscribe" : `[${t.field}]`;
    else out += value || (t.fallback ?? "");
  }
  return out + text.slice(at);
}

/** What a reader sees: tags stripped, entities decoded, blocks on their own lines. */
export function visibleText(content) {
  if (!isHtml(content)) return content.trim();
  return content
    .replace(/<!--[\s\S]*?(?:-->|$)|<(style|script|head|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/%%\[[\s\S]*?\]%%/g, "")
    .replace(/<br\s*\/?>|<\/(p|div|h\d|li|tr|table)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const isHtml = (s) => /<(a|p|div|table|br|html|body|td|span|img|h\d)\b/i.test(s);

/** Links in reading order: href values from HTML, bare addresses from plain text. */
export function findLinks(content) {
  const out = [];
  if (isHtml(content)) {
    // Scan each opening anchor independently; quoted attributes may contain ">".
    // Unquoted hrefs are valid browser markup, and a missing closing anchor must
    // not silently hide the destination. Ignore comments and non-rendered blocks.
    const source = nonRendered(content);
    const anchors = [...source.matchAll(/<a(?=\s|>)(?:"[^"]*"|'[^']*'|[^"'<>])*?>/gi)];
    for (let i = 0; i < anchors.length; i++) {
      const m = anchors[i], attrs = m[0].slice(2, -1);
      let href;
      for (const a of attrs.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
        if (a[1].toLowerCase() === "href") { href = a[2] ?? a[3] ?? a[4] ?? ""; break; }
      }
      if (href === undefined) continue;
      const stop = anchors[i + 1]?.index ?? source.length, body = source.slice(m.index + m[0].length, stop).split(/<\/a\s*>/i)[0];
      const url = href.trim().replace(/&(?:amp|#0*38|#x0*26);/gi, "&").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, n) => {
        const cp = n[0].toLowerCase() === "x" ? parseInt(n.slice(1), 16) : Number(n);
        return Number.isInteger(cp) && cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : "\uFFFD";
      });
      out.push({ url, raw: href, label: clean(body).slice(0, 60) || "image link" });
    }
  } else {
    for (const m of content.matchAll(/\bhttps?:\/\/[^\s<>"')\]]+/gi)) out.push({ url: m[0].replace(/[.,;]+$/, ""), raw: m[0].replace(/[.,;]+$/, ""), label: m[0].replace(/^https?:\/\//, "").split(/[/?]/)[0] });
  }
  return out;
}

const UTM = ["utm_source", "utm_medium", "utm_campaign"];
const isTag = (u) => /^(\{\{|\{%|%%|\*\|)/.test(u);
const dynamicLink = (u) => /\{\{|\{%|%%|\*\|/i.test(u);
const knownOptOutTag = (value) => {
  const normalized = value.replace(/\s+/g, "").toLowerCase();
  return Object.values(PLATFORMS).some((p) => normalized === p.unsub.replace(/\s+/g, "").toLowerCase()) ||
    /^(?:\{\{unsubscribe_link_all\}\}|\{%unsubscribe%\})$/.test(normalized);
};
const LEFTOVER = [
  [/\b(dear|hi|hello|hey)\s+(\[?\(?\s*(first\s?name|firstname|fname|name)\s*\)?\]?|x{2,})(?=[\s,!.:]|$)/i, "The greeting still has the template's own placeholder."],
  [/lorem ipsum/i, "Lorem ipsum filler text is still in the copy."],
  [/\b(TBC|TBD|TODO)\b|\[(insert|add|date|company|link)[^\]]{0,30}\]/i, "A note to self is still in the copy."],
];
const SEVERITY = { block: 0, review: 1 };

export function checkContent(d) {
  const rows = [], add = (id, severity, reason, fix, extra) => rows.push({ id, agent: "content_review", severity, reason, fix, ...extra });
  const subject = d.subject.trim(), text = visibleText(d.content);
  const length = Array.from(renderAll(d, { first: "Maya", last: "Fernandes" }).subject.trim()).length; // as a reader gets it
  if (!subject) add("subject-empty", "block", "There is no subject line.", "Write a subject before anything else.");
  else if (length > 60) add("subject-length", "review", `The subject is ${length} characters. Many phones cut it near 40 to 60.`, "Move the point to the front or shorten it.");
  if (!text) { add("body-empty", "block", "The email has no body.", "Paste the copy or the HTML."); return rows; }

  const all = findTokens(d.subject + "\n" + nonRendered(d.content)), main = detectPlatform(all);
  for (const t of all.filter((t, i) => t.isName && t.platform === main && (t.fallback === null || !t.fallback.trim()) && all.findIndex((x) => x.raw === t.raw) === i)) {
    const inSubject = d.subject.includes(t.raw);
    add(`fallback:${t.raw}`, "review", `${t.raw} has no default${inSubject ? ", and it is in the subject line" : ""}. A contact with a blank field sees a gap.`, `Use ${PLATFORMS[main].label}'s own default syntax.`, { auto: "fallback", token: t.raw, find: t.raw, change: PLATFORMS[main].add(t) });
  }
  const foreign = [...new Set(all.filter((t) => t.platform !== main).map((t) => t.raw))];
  if (foreign.length) add("mixed-tags", "block", `${foreign.slice(0, 3).join(", ")} ${foreign.length > 1 ? "are" : "is"} not ${PLATFORMS[main].label} syntax, so readers will see the code itself.`, `Rewrite with ${PLATFORMS[main].label} tags. This usually comes from a copied template.`, { find: foreign[0] });
  // Check each field independently, including an unfinished tag at the end.
  const incomplete = /\{\{[^{}\n]{0,50}(?:\}(?!\})|(?=[\n<]|$))|(?<!\{)\{[a-z_. ]*name[a-z_. ]*\}(?!\})|\*\|[A-Z_]{2,20}\*(?!\|)|%%[A-Za-z_]{2,30}%(?!%)/;
  const subjectFault = subject.match(incomplete);
  const broken = subjectFault || nonRendered(d.content).match(incomplete);
  if (broken) add("broken-tag", "block", `The merge tag “${broken[0].trim()}” in the ${subjectFault ? "subject" : "body"} looks incomplete. Readers may see raw code.`, "Check the closing characters against your email platform’s syntax.", { find: broken[0].trim() });
  const shown = renderFor(d.subject, {}) + "\n" + text;
  for (const [re, reason] of LEFTOVER) { const m = re.exec(shown); if (m) { add("leftover", "block", `“${m[0].trim()}”. ${reason}`, "Replace it with a merge tag or real copy.", { find: m[0].trim() }); break; } }

  const html = isHtml(d.content);
  const visibleMarkup = footerMarkup(d.content);
  const links = findLinks(html ? visibleMarkup : d.content);
  const footerURL = (value) => {
    try {
      const u = new URL(value);
      if (!["http:", "https:"].includes(u.protocol)) return false;
      return /unsubscribe|preferences|opt[-_]?out/i.test(u.pathname) ||
        [...u.searchParams].some(([k,v]) => /^(unsubscribe|preferences|opt[-_]?out)$/i.test(k) || (/^(action|mode)$/i.test(k) && /^(unsubscribe|preferences|opt[-_]?out)$/i.test(v)));
    } catch { return false; }
  };
  const visibleFooterToken = findTokens(html ? visibleText(visibleMarkup) : nonRendered(d.content)).some((t) => knownOptOutTag(t.raw)) ||
    /\{%\s*unsubscribe\s*%\}/i.test(html ? visibleText(visibleMarkup) : nonRendered(d.content));
  const unsub = links.some((l) => knownOptOutTag(l.url) || footerURL(l.url)) || (!html && visibleFooterToken);
  const labelled = visibleFooterToken || links.some((l) => /unsubscribe|preferences|opt[-_]?out/i.test(l.label));
  if (!unsub && labelled) add("footer-destination", "review", "An unsubscribe label is present but its destination cannot be identified as a preference or opt-out link.", "Confirm the destination is the actual unsubscribe page before sending.");
  else if (!unsub) add("footer", "block", "There is no unsubscribe link or tag.", `Add ${PLATFORMS[main || "liquid"].label}'s unsubscribe tag, or confirm your footer adds it.`, { auto: "footer", change: PLATFORMS[main || "liquid"].unsub });

  const bare = [...d.content.matchAll(/<img\b[^>]*>/gi)].filter((m) => !/\balt\s*=\s*("[^"]+"|'[^']+'|""|'')/i.test(m[0])).length;
  if (bare) add("alt", "review", `${bare} image${bare > 1 ? "s have" : " has"} no alt text. With images off, that part is blank.`, "Describe the image, or use alt=\"\" if it is decoration.");
  return rows;
}

export function checkLinks(d) {
  const rows = [], add = (id, severity, reason, fix, extra) => rows.push({ id, agent: "tracking_review", severity, reason, fix, ...extra });
  const links = findLinks(d.content);
  if (!links.length) { if (visibleText(d.content)) add("no-links", "review", "There are no links to check.", "Add the call to action, or confirm this email has none."); return rows; }
  const parsed = [];
  if (links.length > 200) add("link-limit", "block", `This draft has ${links.length} links; only the first 200 can be checked here.`, "Split or simplify the draft and recheck every link before sending.");
  links.slice(0, 200).forEach((l) => {
    const name = `“${l.label}”`;
    if (knownOptOutTag(l.url)) return;
    if (isTag(l.url) || dynamicLink(l.url)) {
      // Unknown or compound merge expressions cannot be certified offline.
      // A reviewer must render with sample contacts and verify the final URL.
      add(`dynamic:${l.label}`, "review", `${name} uses an unresolved merge expression in its address.`, "Render with sample contacts and verify the final destination and tracking before sending.", { find: l.label });
      return;
    }
    if (/^(mailto|tel|sms):/i.test(l.url)) return;
    if (!l.url || l.url === "#" || /^javascript:/i.test(l.url)) { add(`dead:${l.label}`, "block", `${name} goes nowhere.`, "Add the landing page address.", { find: l.label }); return; }
    let u; try { u = new URL(l.url); } catch { add(`url:${l.url}`, "block", `${name} is not a full address: ${l.url.slice(0, 60)}`, "Start it with https://", { find: l.label }); return; }
    if (u.username || u.password) { add(`login:${l.url}`, "block", `${name} carries a login in the address.`, "Remove the user name and password from the link.", { find: l.label }); return; }
    if (/^(www\.)?(example\.(com|org|net)|yoursite\.com|domain\.com)$|(^|\.)(staging|dev|test|localhost)\b/i.test(u.hostname)) add(`staging:${l.url}`, "block", `${name} still points to ${u.hostname}.`, "Swap in the live page.", { find: l.label });
    if (u.protocol !== "https:" && u.protocol !== "http:") { add(`scheme:${l.url}`, "block", `${name} uses a non-web or unsafe address scheme.`, "Replace it with the intended secure web address.", { find: l.label }); return; }
    if (u.protocol === "http:") add(`http:${l.url}`, "block", `${name} uses http. Browsers warn readers before opening it.`, "Use https.", { ...( /^http:/i.test(l.raw) ? { auto: "https", url: l.raw, change: l.raw.replace(/^http:/i, "https:") } : {}), find: l.label });
    parsed.push({ l, u, name });
  });
  const tracked = parsed.filter(({ u, l }) => !/unsubscribe|preferences|privacy/i.test(l.label + u.pathname));
  const common = {};
  for (const k of UTM) { const v = [...new Set(tracked.map(({ u }) => u.searchParams.get(k)?.trim()).filter(Boolean))]; if (v.length === 1) common[k] = v[0]; }
  if (!common.utm_medium && !tracked.some(({ u }) => u.searchParams.get("utm_medium"))) common.utm_medium = "email";
  for (const { l, u, name } of tracked) {
    const missing = UTM.filter((k) => !u.searchParams.get(k)?.trim());
    if (missing.length) {
      const can = missing.every((k) => common[k]) && (!isHtml(d.content) || d.content.includes(`"${l.raw}"`) || d.content.includes(`'${l.raw}'`));
      add(`utm:${l.url}`, "review", `${name} is missing ${missing.join(", ")}. Clicks will not count toward this campaign.`, can ? "Copy the values the other links use." : "Set your approved tracking values.", { find: l.label, ...(can ? { auto: "utm", url: l.raw, values: Object.fromEntries(missing.map((k) => [k, common[k]])), change: missing.map((k) => `${k}=${common[k]}`).join("&") } : {}) });
    }
    if (UTM.some((k) => u.searchParams.getAll(k).length > 1)) add(`utm-twice:${l.url}`, "review", `${name} sets the same tracking key twice.`, "Keep one value per key.", { find: l.label });
  }
  const camps = [...new Set(tracked.map(({ u }) => u.searchParams.get("utm_campaign")).filter(Boolean))];
  if (camps.length > 1) add("utm-mixed", "review", `Two campaigns in one email: ${camps.slice(0, 3).join(" and ")}.`, "Use one utm_campaign. An old value usually means a copied link.");
  return rows;
}

function valid(d) {
  if (!d || typeof d !== "object" || typeof d.subject !== "string" || typeof d.content !== "string") throw new TypeError("A draft needs a subject and content.");
  if (d.subject.length > 300 || d.content.length > 60000) throw new RangeError("The draft is over the size limit: 300 characters of subject, 60,000 of content.");
}

/** Run every check. Block findings hold the send, review findings ask a person to look. */
export function review(d) {
  valid(d);
  const issues = [...checkContent(d), ...checkLinks(d)].map((x, i) => ({ ...x, i })).sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || a.i - b.i).map(({ i, ...x }) => x);
  const platform = detectPlatform(findTokens(d.subject + "\n" + d.content));
  return {
    decision: issues.some((x) => x.severity === "block") ? "HOLD" : issues.length ? "REVIEW" : "CHECKS PASSED",
    platform: platform ? PLATFORMS[platform].label : "No merge tags found",
    blankContact: blankView(d), issues,
    checked: { links: findLinks(d.content).length, tags: findTokens(d.subject + "\n" + d.content).length },
  };
}

/** The subject and opening line a contact with no first name would get. */
export function blankView(d, contact = {}) {
  // Tags become text before the HTML is stripped, so "<b>{{first_name}}</b>" works too.
  const body = visibleText(renderAll(d, contact).content);
  return { subject: renderAll(d, contact).subject.trim(), opening: body.split("\n").find((l) => l.trim())?.trim().slice(0, 140) || "" };
}

/** Render subject and content together, so both follow the same main platform. */
export function renderAll(d, contact = {}) {
  const cut = "\u0001";
  const [subject, ...rest] = renderFor(d.subject + cut + d.content, contact).split(cut);
  return { subject, content: rest.join(cut) };
}

/** Apply the fixes that need no judgement. Returns a new draft and what changed. */
export function applyFixes(d, ids = null) {
  valid(d);
  let { subject, content } = d;
  const changed = [];
  for (const x of review(d).issues) {
    if (!x.auto || (ids && !ids.includes(x.id))) continue;
    if (x.auto === "fallback") { subject = subject.split(x.token).join(x.change); content = content.split(x.token).join(x.change); }
    if (x.auto === "https") content = content.split(x.url).join(x.change);
    if (x.auto === "utm") {
      const amp = isHtml(content) && /&amp;/.test(content) ? "&amp;" : "&";
      const now = content.includes(x.url) ? x.url : x.url.replace(/^http:/i, "https:");
      const [path, hash] = now.split("#");
      const keep = path.replace(/([?&](?:amp;)?)(utm_source|utm_medium|utm_campaign)=(?=&|$)/g, (m, sep) => (sep === "?" ? "?" : ""));
      const next = keep.replace(/[?&]$/, "") + (keep.replace(/[?&]$/, "").includes("?") ? amp : "?") + Object.entries(x.values).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join(amp) + (hash ? "#" + hash : "");
      content = content.split(`"${now}"`).join(`"${next}"`).split(`'${now}'`).join(`'${next}'`);
      if (!isHtml(content)) content = content.replace(new RegExp(now.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=[\\s.,;)]|$)", "g"), next);
    }
    if (x.auto === "footer") {
      const html = `<p style="font-size:12px;color:#666">No longer want these emails? <a href="${x.change}">Unsubscribe</a></p>`;
      content = isHtml(content) ? (/<\/body>/i.test(content) ? content.replace(/<\/body>/i, html + "\n</body>") : content.trimEnd() + "\n" + html) : content.trimEnd() + `\n\nUnsubscribe: ${x.change}`;
    }
    changed.push({ id: x.id, change: x.change });
  }
  return { draft: { subject, content }, changed };
}
