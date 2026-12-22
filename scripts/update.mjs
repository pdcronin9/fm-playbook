// Checks official UK sources for changes that matter to facilities managers and writes site/updates.json.
// It never edits playbook entries. It flags any entry whose official source has changed since the entry was checked.
import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {pathToFileURL} from "node:url";

const SITE = new URL("../site/", import.meta.url), OUT = new URL("updates.json", SITE);
const KEEP_DAYS = 365, MAX_ITEMS = 150, DAY = 864e5;
const HOSTS = ["www.gov.uk", "www.legislation.gov.uk", "press.hse.gov.uk", "www.gov.scot"];

// Which playbook section an item belongs to. The first match is the main one.
export const RULES = [
  ["asbestos", /asbestos/i],
  ["water-hygiene", /legionell|water fittings|drinking water|workplace water/i],
  ["fire-safety", /fire safety|fire risk|fire door|fire alarm|fire precaution|sprinkler|evacuation plan|e-?(bike|scooter|cycle)s? .*batter|lithium/i],
  ["security", /martyn.?s law|protection of premises|\bcctv\b|video surveillance/i],
  ["electrical-gas", /electrical (safety|installation|equipment)|electricity at work|gas safety|f-?gas|fluorinated|pressure (systems|equipment)|air conditioning/i],
  ["building-safety", /building safety|building regulations|building control|building standards|approved document|building \(scotland\)|higher-risk building/i],
  ["property", /business rates|non-domestic rat|rateable value|commercial (lease|rent|propert|tenan)|business tenanc|landlord and tenant act 1954/i],
  ["environment", /energy performance of buildings|energy performance certificate|non-domestic.*energy|\bmees\b|energy savings opportunity|\besos\b|\bsecr\b|sustainability reporting|heat network|net zero.*building/i],
  ["soft-fm", /simpler recycling|workplace recycling|business waste|commercial waste|waste duty of care|waste carrier|waste transfer|digital waste tracking|sexual harassment/i],
  ["fm-models", /\btupe\b|transfer of undertakings|modern slavery statement/i],
  ["health-safety", /health and safety|workplace (safety|health|temperature|ventilation)|work(ing)? at height|riddor|lifting equipment|\bcoshh\b|hazardous substances|construction \(design and management\)|\bcdm\b|work-related|first.?aid|display screen|manual handling|lone work|\bhse\b/i]
];
const NOISE = /pension|firefighter|fire and rescue (service|authorit).*(pay|appoint|inspect)|air navigation|road|traffic|parking|harbour|railway|vessel|shipping|offshore|nuclear|mobile homes|council tax|social housing rent|school meals|appointed|appointment|vacanc|accounts 20|annual report|northern ireland|dwelling|domestic (landlord|propert|premises)(?<!non-domestic (landlord|propert|premises))|high-rise residential|social housing|home energy model|homeowner|leaseholder|live tables|collected by councils|national non-domestic rates (return|collected)|retained business rates|\bnndr|safety levy|in defence|legionellosis in|building safety fund|cladding|remediation|energy performance of build\w+ certificates|marketing, sale and let|community wealth|\(wales\)|crown premises|efficiency scheme|agency arrangements|in education|landlord sentenced|carnival/i;
export function sections(text) { return NOISE.test(text) ? [] : RULES.filter(([, r]) => r.test(text)).map(([id]) => id); }

const ENT = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", pound: "£"};
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] !== "#" ? ENT[e] ?? m : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)));
export function clean(s = "", max = 260) {
  let t = decode(decode(String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") + "…" : t;
}
export function safeUrl(u) {
  try { const x = new URL(u); if (x.protocol === "http:") x.protocol = "https:"; return x.protocol === "https:" && HOSTS.includes(x.hostname) ? x.href : null; } catch { return null; }
}
const iso = d => { const t = new Date(d); return isNaN(t) ? null : t.toISOString(); };
export function feed(xml) {
  const tag = (b, ...n) => { for (const k of n) { const m = b.match(new RegExp(`<${k}(?:\\s[^>]*)?>([\\s\\S]*?)</${k}>`, "i")); if (m) return m[1]; } return ""; };
  return [...xml.matchAll(/<(entry|item)[\s>][\s\S]*?<\/\1>/gi)].map(([b]) => {
    const links = [...b.matchAll(/<link\b([^>]*?)\/?>/gi)].map(m => m[1]);
    const alt = links.find(l => /href=/.test(l) && (!/rel=/.test(l) || /rel="(alternate|self)"/.test(l)) && !/type="application/.test(l)) ?? links.find(l => /href=/.test(l));
    return {title: clean(tag(b, "title"), 300), summary: clean(tag(b, "summary", "description", "content")), date: iso(clean(tag(b, "published", "pubDate", "updated", "dc:date"))),
      url: alt ? decode(alt.match(/href="([^"]*)"/)?.[1] ?? "") : clean(tag(b, "link", "id", "guid"), 600)};
  });
}
async function get(url, type = "text") {
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, {headers: {"user-agent": "fm-playbook-updater", accept: type === "json" ? "application/json" : "*/*"}, signal: AbortSignal.timeout(30000)});
      if (r.status === 404 || r.status === 410) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r[type]();
    } catch (e) { err = e; await new Promise(f => setTimeout(f, 1500 * (i + 1))); }
  }
  throw err;
}

// Four requests at a time, to be quick without leaning on public sites.
async function each(list, fn) {
  const q = [...list], out = [];
  await Promise.all(Array.from({length: 4}, async () => { while (q.length) out.push(...await fn(q.shift())); }));
  return out;
}
const GOV_QUERIES = ["fire safety", "building safety", "building regulations", "asbestos", "legionella", "health and safety at work", "business rates", "energy performance of buildings", "ESOS", "simpler recycling workplace", "waste duty of care", "Martyn's Law", "fluorinated gas", "sustainability reporting standards", "commercial property lease", "heat networks", "sexual harassment workplace"];
const KIND = t => /consultation|call_for_evidence/.test(t) ? "Consultation" : /guid|statutory|regulation|form|manual|answer|notice/.test(t) ? "Guidance" : "News";
export function govItems(json) {
  return (json?.results ?? []).map(r => ({title: clean(r.title, 300), summary: clean(r.description), date: iso(r.public_timestamp), url: "https://www.gov.uk" + r.link, kind: KIND(r.content_store_document_type ?? r.format ?? ""), source: "GOV.UK"}));
}
export const LAW_TERMS = ["fire safety", "building safety", "building regulations", "building (scotland)", "asbestos", "health and safety", "non-domestic rat", "energy performance", "water fittings", "fluorinated", "protection of premises", "waste", "lifting", "electricity at work", "business tenancies"];
export const SOURCES = [
  {name: "GOV.UK", async run() {
    return each(GOV_QUERIES, async q => govItems(await get(`https://www.gov.uk/api/search.json?q=${encodeURIComponent(`"${q}"`)}&order=-public_timestamp&count=20&fields=title,description,link,public_timestamp,format,content_store_document_type`, "json")));
  }},
  {name: "HSE", async run() {
    return feed(await get("https://press.hse.gov.uk/feed/") ?? "").map(x => ({...x, source: "HSE", kind: /fined|sentenc|jailed|prison|prosecut|suspended|court|guilty/i.test(x.title + x.summary) ? "Enforcement" : "News"}));
  }},
  {name: "legislation.gov.uk", async run() {
    const y = new Date().getFullYear();
    return each([y, y - 1].flatMap(year => LAW_TERMS.map(t => [year, t])), async ([year, t]) => feed(await get(`https://www.legislation.gov.uk/all/${year}/data.feed?title=${encodeURIComponent(t)}`) ?? "").map(x => ({...x, summary: "", title: x.title.split(" / ")[0], source: "legislation.gov.uk", kind: "Law"})));
  }}
];

export function merge(old, fresh, now) {
  const by = new Map(), min = now - KEEP_DAYS * DAY;
  for (const i of [...old, ...fresh]) {
    const url = safeUrl(i.url); if (!url || !i.title || !i.date) continue;
    const t = +new Date(i.date); if (t < min || t > now + DAY) continue;
    const text = i.title + " " + (i.summary ?? ""), s = sections(text);
    if (i.source === "HSE" && !NOISE.test(text) && !s.length) s.push("health-safety");
    if (!s.length) continue;
    const scot = /scotland|scottish/i.test(text) || /\/(ssi|asp)\//.test(url) || url.includes("gov.scot");
    by.set(url, {title: i.title, summary: i.summary ?? "", url, date: i.date, source: i.source, kind: i.kind, sections: s.slice(0, 3), ...(scot ? {scotland: true} : {})});
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
}

// Has an official page moved on since the entry was checked?
export async function sourceDate(url, getter = get) {
  const u = new URL(url);
  if (u.hostname === "www.gov.uk") {
    const j = await getter("https://www.gov.uk/api/content" + u.pathname, "json");
    return j ? {date: iso(j.public_updated_at), note: clean(j.details?.change_history?.at?.(0)?.note ?? "", 200)} : {gone: true};
  }
  return null;
}
async function changed(tabs, checked) {
  const uses = new Map();
  for (const t of tabs) for (const p of t.topics) for (const l of p.links) if (l.u.startsWith("https://www.gov.uk/")) uses.set(l.u, [...(uses.get(l.u) ?? []), [p.id, p.checked ?? checked, l.t]]);
  const out = {}; let ok = 0, bad = 0; const queue = [...uses];
  await Promise.all(Array.from({length: 4}, async () => {
    for (let n; n = queue.shift();) {
      try {
        const r = await sourceDate(n[0]); ok++;
        for (const [id, since, title] of n[1]) if (r?.gone || (r?.date && r.date.slice(0, 10) > since)) (out[id] ??= []).push({title, url: n[0], ...(r.gone ? {gone: true} : {date: r.date, note: r.note})});
      } catch { bad++; }
    }
  }));
  if (!ok && bad) throw new Error("no source pages could be read");
  return {out, watched: uses.size, unread: bad};
}

async function main() {
  const now = Date.now(), old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {items: [], sources: [], changed: {}};
  const {TABS, CHECKED} = new Function(readFileSync(new URL("content.js", SITE), "utf8") + ";return {TABS, CHECKED}")();
  const fresh = [], sources = []; let up = 0;
  for (const s of SOURCES) {
    const was = old.sources.find(x => x.name === s.name);
    try {
      const got = await s.run(); if (!got.length) throw new Error("returned nothing");
      fresh.push(...got); up++; sources.push({name: s.name, ok: true, at: new Date(now).toISOString()}); console.log(s.name, got.length, "read");
    } catch (e) { console.error(`::warning::${s.name} could not be checked: ${e.message}`); sources.push({name: s.name, ok: false, at: was?.at ?? null}); }
  }
  if (!up) throw new Error("No source could be reached. Keeping yesterday's list.");
  let flags = old.changed ?? {};
  try { const c = await changed(TABS, CHECKED); if (!c.unread) flags = c.out; else flags = {...flags, ...c.out}; console.log("watched", c.watched, "unread", c.unread, "entries flagged", Object.keys(c.out).length); }
  catch (e) { console.error("::warning::Entry sources could not be checked: " + e.message); }
  const items = merge(old.items, fresh, now);
  writeFileSync(OUT, JSON.stringify({checkedAt: new Date(now).toISOString(), sources, items, changed: flags}, null, 1));
  console.log("items", items.length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
