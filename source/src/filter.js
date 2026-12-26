// Tidies typed chat. Bad words are starred out everywhere. In realms, where the others are strangers, messages with links,
// contact details or personal questions are not sent or shown at all. It runs on both ends, so a changed game cannot
// get around it. No filter catches everything, which is why there is also mute, report and an off switch.
const list = (b) => atob(b).split(' ').map((w) => squash(w));
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
function squash(s) { return plain(s).replace(/[013457@$!|+8]/g, (c) => LEET[c]).replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1'); }
// Stored scrambled, so nobody has to read them here.
const ANYWHERE = list('ZnVjayBmdWsgc2hpdCBiaXRjaCBjdW50IG5pZ2dlciBuaWdnYSBmYWdnb3Qgd2hvcmUgc2x1dCB3YW5rIGJvbGxvY2sgYXNzaG9sZSBhcnNlaG9sZSBtb3RoZXJmIGRpY2toZWFkIGNvY2tzdWNrIGphY2tvZmYgYmxvd2pvYiBoYW5kam9iIHBvcm4gaGVudGFpIHJldGFyZCB0cmFubnkgcHVzc3kgZGlsZG8gcGVuaXMgdmFnaW5hIG1hc3R1cmJhdCBreXMga2lseW91cnNlbGY='), WORDS = new Set(list('YXNzIGFyc2UgY29jayBkaWNrIHByaWNrIHR3YXQgcGlzcyBjcmFwIGJhc3RhcmQgZGFtbiBmYWcgZHlrZSBzcGljIGNoaW5rIGtpa2UgcGFraSBjb29uIGdvb2sgbmF6aSBoaXRsZXIgcmFwZSByYXBlZCByYXBpbmcgc2V4IHNleHkgbnVkZSBudWRlcyBib29iIGJvb2JzIHRpdCB0aXRzIGN1bSBob3JueSBhbmFsIGFudXMgbWlsZiBob2Ugc3RmdSB3dGYgZmNrIGZ1YyBzaDF0IGJpY2ggYmlhdGNoIHdhbmtlciB0b3NzZXIgYmVsbGVuZCBzbGFnIHN1aWNpZGUgcmFwaXN0IGF6eg=='));
const FINE = new Set(['shitake', 'shitakemushroom', 'scunthorpe', 'ases', 'bas', 'as'].map(squash)), OK = /^(as|ases|bas|clas|pas|mas|gras)$/;
const RAW_ASS = /^[a@4]+[s$5]{2,}(es)?$/i;
const bad = (w) => { const q = squash(w); if (!q || FINE.has(q) && !RAW_ASS.test(plain(w))) return RAW_ASS.test(plain(w)); if (ANYWHERE.some((b) => q.includes(b))) return true; if (OK.test(q)) return RAW_ASS.test(plain(w)); return WORDS.has(q) || (q.endsWith('s') && WORDS.has(q.slice(0, -1)) && q.length > 4); };

export function starOut(text) {
  const out = text.split(' ').map((w) => (bad(w) ? '*'.repeat(Math.min(6, Math.max(3, w.length))) : w));
  // letters typed one by one, like "a b c d"
  for (let i = 0; i < out.length; i++) { let j = i; while (j < out.length && [...out[j]].length === 1) j++; if (j - i > 2) { if (bad(out.slice(i, j).join(''))) out.splice(i, j - i, '****'); } if (j > i) i = j; }
  return out.join(' ');
}

const DIGIT = 'zero|one|two|three|four|five|six|seven|eight|nine|oh';
const PRIVATE = [
  [/https?:|www\.|\b[a-z0-9-]{2,}\s*(\.|\(dot\)|\[dot\]|\bdot\b)\s*(com|net|org|gg|io|co|uk|me|tv|ly|xyz|app|dev|info|link|site|online|ru|de|fr|be)\b/, 'link'],
  [/\S+\s*(@|\(at\)|\[at\])\s*\S+/, 'contact'], [/@\w{2,}/, 'contact'],
  [/(\d[\s().,_+-]*){6,}/, 'contact'], [new RegExp(`(\\b(${DIGIT}|\\d)\\b[\\s,.-]*){6,}`), 'contact'],
  [/\b(snapchat|insta(gram)?|ig|whats\s?app|discord|telegram|tik\s?tok|face\s?time|kik|skype|signal app|roblox name|onlyfans|facebook)\b/, 'contact'],
  [/\b(my|on|add|got|have|ur|your) snap\b/, 'contact'],
  [/\b(my|ur|your|whats?|gimme|send|give me)\b.{0,14}\b(number|phone|email|e-mail|address|post\s?code|zip\s?code|password|pass\s?word)\b/, 'personal'],
  [/\b(where|what (street|town|city|school))\b.{0,12}\b(u|you|ya)\b.{0,8}\b(live|from|go|at)\b/, 'personal'], [/\b(what|which|wat|ur|your|my)\b.{0,12}\bschool\b/, 'personal'], [/\bi live (in|at|on|near)\b/, 'personal'],
  [/\bhow old (are|r)\b/, 'personal'], [/\b(i ?a?'?m|im|age)\s+(only\s+|just\s+)?\d{1,2}\s*(yo\b|years?\b|yrs?\b|y\/o)/, 'personal'], [/\b(i ?a?'?m|im|age)\s+(only\s+|just\s+)?\d{1,2}\s*[mf]?\s*([.,!?]|$|and\b|u\b|hbu\b)/, 'personal'], [/\ba\s?\/?\s?s\s?\/?\s?l\b/, 'personal'], [/\b(ur|your|whats?|my) (real name|full name|last name|surname|age)\b/, 'personal'],
  [/\b(send|show|share|swap)\b.{0,12}\b(pics?|photos?|pictures?|selfies?)\b/, 'personal'], [/\bmeet (up|me) (irl|in real life)\b|\birl\b/, 'personal'],
];
const CODE = /\b(?=[2-9A-HJ-NP-Z]*\d)[2-9A-HJ-NP-Z]{8}\b|\b[2-9A-HJ-NP-Z]{4}\s?-\s?[2-9A-HJ-NP-Z]{4}\b/;
// Why this cannot be said to strangers, or nothing if it can.
export function tooPrivate(text) { const t = text.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'"); if (CODE.test(text)) return 'code'; for (const [re, why] of PRIVATE) if (re.test(t)) return why; return ''; }
export const WHY_NOT = { link: 'Links cannot be sent in realms.', contact: 'To keep everyone safe, phone numbers, emails and other accounts cannot be shared in realms.', personal: 'To keep everyone safe, personal details and personal questions cannot be sent in realms.', code: 'Crew codes cannot be sent in realms. Ask them to be friends instead.' };
