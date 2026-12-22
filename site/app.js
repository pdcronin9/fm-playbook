/* App behaviour for the playbook. TABS (all content) is defined in content.js. */
{
const $=i=>document.getElementById(i), main=$("main"), nav=$("tabs"), q=$("q"), clearBtn=$("clearBtn"), dock=$("dock");
const ORDER=["start-here","new-to-fm","how-do-i","contact-centres","compliance","commonly-missed","health-safety","fire-safety","water-hygiene","electrical-gas","asbestos","building-safety","security","soft-fm","environment","property","finance","maintenance","fm-models","scotland","whats-changing","resources"];
const rank=t=>(ORDER.indexOf(t.id)+100)%100;
TABS.splice(0,TABS.length,...TABS.filter(t=>t.ready&&t.topics?.length).sort((a,b)=>rank(a)-rank(b)));
const WNAME={stat:"Statutory",acop:"Approved Code of Practice",guide:"Guidance",std:"Standard / industry"};
const ALL=TABS.flatMap(tab=>tab.topics.map(tp=>({tp,tab}))), BY=new Map(ALL.map(x=>[x.tp.id,x]));
const esc=s=>s.replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

/* Saved entries stay on this device. */
let saves=new Set(store.get("fmplaybook-saved",[])), recent=store.get("fmplaybook-recent",[]), prompter=null, ready=false;
const isSaved=id=>saves.has(id), savedList=()=>ALL.filter(x=>saves.has(x.tp.id));
function toggleSave(id){
  const on=!saves.has(id);
  on?saves.add(id):saves.delete(id);
  store.set("fmplaybook-saved",[...saves]);paintSaves();toast(on?"Saved on this device":"Removed from saved");
}
function paintSaves(){main.querySelectorAll("[data-save]").forEach(b=>{const on=isSaved(b.dataset.save);b.setAttribute("aria-pressed",on);b.textContent=on?"Saved":"Save"})}
let toastT;function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2200)}

/* Search: drops filler words, ignores plurals, knows common FM shorthand, ranks titles first. */
const STOP=new Set("a an and are as at be by can do does doing for from have how i if in is it many me much my need needs of often on or our should that the there this to us we what whats when where which who whos why with you your".split(" "));
const SYN={lift:["loler"],elevator:["lift","loler"],accident:["riddor"],injury:["riddor"],ladder:["height"],roof:["height"],chemical:["coshh"],bleach:["coshh"],screen:["dse"],workstation:["dse"],aircon:["air conditioning","f-gas","f gas"],ac:["air conditioning"],pat:["portable appliance"],wiring:["eicr","fixed wiring"],electric:["electrical"],legionnaire:["legionella"],tap:["water","legionella"],loo:["toilet"],disabled:["peep","accessib"],evacuate:["evacuation"],cold:["temperature"],hot:["temperature"],heat:["temperature"],heating:["temperature"],refurb:["refurbishment","cdm"],fitout:["fit-out","cdm"],dilap:["dilapidation"],rate:["rates"],rubbish:["waste"],bin:["waste"],generator:["ups"],headset:["acoustic"],bike:["lithium"],scooter:["lithium"],scottish:["scotland"],mould:["damp"],cctv:["surveillance"]};
const plain=s=>s.toLowerCase().replace(/[’]/g,"'");
const stem=w=>w.length>3&&/[^s]s$/.test(w)?w.slice(0,-1):w;
const rx=(w,f="")=>new RegExp("(?<![a-z0-9])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),f);
const INDEX=ALL.map(x=>{const p=x.tp;return{...x,f:[[12,plain(p.t)],[6,plain(p.tags.join(" "))],[5,plain(p.one)],[3,plain((p.table?p.table.rows.flat():[]).join(" "))],[1,plain([p.what,p.who,p.freq,p.scot,...p.covers,...p.missed,...p.links.map(l=>l.t)].join(" "))]]}});
function find(term){
  const raw=plain(term).split(/[^a-z0-9.\-&]+/).filter(Boolean), kept=raw.filter(w=>!STOP.has(w));
  const words=[...new Set((kept.length?kept:raw).map(stem))];
  const tests=words.map(w=>({own:rx(w),alt:(SYN[w]||[]).map(s=>rx(s))}));
  let hits=INDEX.map(x=>{
    let n=0,score=0;
    for(const t of tests){
      let s=0;
      for(const [v,text] of x.f){if(t.own.test(text))s+=v;else if(t.alt.some(r=>r.test(text)))s+=v*.7}
      if(s){n++;score+=s}
    }
    return{...x,n,score};
  }).filter(h=>h.n);
  const best=Math.max(0,...hits.map(h=>h.n));
  hits=hits.filter(h=>h.n===best).sort((a,b)=>b.score-a.score);
  return{hits,words,partial:best<words.length};
}
function snippet(tp,words){
  const lines=[...(tp.table?tp.table.rows.map(r=>`<b>${r[0]}</b>: ${r.slice(1).join(" · ")}`):[]),...tp.covers,...tp.missed];
  let top=null,max=0;
  for(const l of lines){const p=plain(l),n=words.filter(w=>rx(w).test(p)).length;if(n>max){max=n;top=l}}
  if(!top)return"";
  const r=new RegExp("(?<![a-z0-9&/<])("+words.filter(w=>w.length>1).map(w=>rx(w).source.replace("(?<![a-z0-9])","")).join("|")+")","gi");
  return`<p class="snip">${words.some(w=>w.length>1)?top.replace(r,"<mark>$1</mark>"):top}</p>`;
}

function topicHTML(tp,{label="",open=false,snip=""}={}){
  const extra=tp.tags.filter(t=>!/^(Statutory|Guidance)$/.test(t)).join(" · "), li=a=>a.map(x=>`<li>${x}</li>`).join("");
  return`<details class="topic w-${tp.w}" data-id="${tp.id}"${open?" open":""}>
<summary>${label?`<p class="result-head">${label}</p>`:""}
<div class="sumrow"><h3>${tp.t}</h3><span class="chev" aria-hidden="true">&#8250;</span></div>
<div class="meta"><span class="dot"></span><span>${WNAME[tp.w]}${extra?" · "+extra:""}</span></div>
<p class="one">${tp.one}</p>${feed?.changed?.[tp.id]?.length?'<p class="flag">Source updated: double-check</p>':""}${snip}</summary>
<div class="body">
${staleHTML(tp.id)}<div class="acts"><button type="button" data-save="${tp.id}" aria-pressed="${isSaved(tp.id)}">${isSaved(tp.id)?"Saved":"Save"}</button><button type="button" data-copy="${tp.id}">Copy summary</button></div>
<div class="facts"><div class="sec"><h4>Who's responsible</h4><p>${tp.who}</p></div><div class="sec"><h4>How often</h4><p>${tp.freq}</p></div></div>
<div class="sec"><h4>What it is</h4><p>${tp.what}</p></div>
<div class="sec"><h4>What it covers in practice</h4><ul>${li(tp.covers)}</ul></div>
${tp.table?`<div class="sec"><h4>${tp.table.title||"At a glance"}</h4><div class="tbl"><table><thead><tr>${tp.table.head.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${tp.table.rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`:""}
<div class="sec rule missed"><h4>Often missed</h4><ul>${li(tp.missed)}</ul></div>
<div class="sec rule scot"><h4>Scotland</h4><p>${tp.scot}</p></div>
<div class="sec"><h4>Sources</h4><div class="links">${tp.links.map(l=>`<a href="${l.u}" target="_blank" rel="noopener"><b>${l.t}</b><small>${l.k}</small></a>`).join("")}</div></div>
</div></details>`;
}
const rows=a=>`<div class="rows">${a.map(([id,t,s=""])=>`<a href="#${id}"><span>${t}</span><span>${s||"&#8250;"}</span></a>`).join("")}</div>`;
const sections=()=>rows(TABS.map(t=>[t.id,t.name,String(t.topics.length)]));
const ASK=[["fire-alarm","How often do we test the fire alarm?"],["riddor","Do we have to report this accident?"],["loler","How often do lifts need examining?"],["workplace-regs","Is it too cold to work in here?"],["managed-vs-leased","Is this us or the landlord?"],["cdm","Does this job come under CDM?"],["nf-glossary","What does that acronym mean?"],["sc-summary","Is it different in Scotland?"]];

/* Daily updates: updates.json is written by the scheduled check. Everything in it is outside text, so it is escaped. */
let feed=null, filter="All";
const lastVisit=store.get("fmplaybook-visit",""), day=d=>new Date(d).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
const link=u=>/^https:\/\/(www\.gov\.uk|www\.legislation\.gov\.uk|press\.hse\.gov\.uk|www\.gov\.scot)\//.test(u)?esc(u):"#updates";
const isNew=i=>lastVisit&&i.date>lastVisit;
function newsHTML(items){
  return`<div class="news">${items.map(i=>{const t=TABS.find(t=>i.sections.includes(t.id));return`<article class="kind-${esc(i.kind)}"><div class="meta"><span class="dot"></span><span>${esc(i.kind)}</span><span>${day(i.date)}</span><span>${esc(i.source)}</span>${i.scotland?"<span>Scotland</span>":""}${isNew(i)?'<span class="new">New</span>':""}</div><h3><a href="${link(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a></h3>${i.summary?`<p>${esc(i.summary)}</p>`:""}${t?`<a class="rel" href="#${t.id}">Playbook: ${t.name}</a>`:""}</article>`}).join("")}</div>`;
}
function checkedLine(){
  if(!feed?.checkedAt)return"";
  const old=Date.now()-new Date(feed.checkedAt)>3*864e5, down=feed.sources.filter(s=>!s.ok).map(s=>s.name);
  return`<p class="hint">${old?'<span class="flag">Not checked recently.</span> ':""}Sources last checked ${day(feed.checkedAt)}.${down.length?` Couldn't reach ${esc(down.join(" or "))} that day.`:""}</p>`;
}
const flagged=()=>ALL.filter(x=>feed?.changed?.[x.tp.id]?.length);
function latest(){
  if(!feed?.items?.length)return`<section class="block"><h2>Latest for FMs</h2><p class="hint">${feed===null?"Checking for updates.":"No updates stored yet. Open the app with signal to fetch them."}</p></section>`;
  const f=flagged();
  return`<section class="block"><h2>New regulations</h2>${newsHTML(feed.items.filter(i=>i.kind==="Law").slice(0,3))}</section><section class="block"><h2>Guidance and news</h2>${newsHTML([...feed.items.filter(i=>["Guidance","Consultation"].includes(i.kind)).slice(0,2),...feed.items.filter(i=>i.kind==="News").slice(0,2)].sort((a,b)=>b.date.localeCompare(a.date)))}<a class="more" href="#updates">See all updates</a>${checkedLine()}</section>${f.length?`<section class="block"><h2>Entries to double-check</h2><p class="hint">An official source has changed since these were written.</p>${rows(f.slice(0,5).map(x=>[x.tp.id,x.tp.t]))}${f.length>5?`<a class="more" href="#updates">See all ${f.length}</a>`:""}</section>`:""}`;
}
function updates(){
  const items=feed?.items??[], kinds=["All",...["Law","Guidance","Consultation","News","Enforcement"].filter(k=>items.some(i=>i.kind===k)),...(items.some(i=>i.scotland)?["Scotland"]:[])];
  if(!kinds.includes(filter))filter="All";
  const list=items.filter(i=>filter==="All"||i.kind===filter||(filter==="Scotland"&&i.scotland)), f=flagged();
  show(`<div class="intro"><h2>Updates</h2></div>${checkedLine()}${items.length?`<div class="chips">${kinds.map(k=>`<button type="button" data-kind="${k}" aria-pressed="${k===filter}">${k}</button>`).join("")}</div>${newsHTML(list)}`:'<p class="hint">No updates stored yet. Open the app with signal to fetch them.</p>'}${f.length?`<section class="block" style="margin-top:32px"><h2>Entries to double-check</h2><p class="hint">An official source has changed since these were written.</p>${rows(f.map(x=>[x.tp.id,x.tp.t]))}</section>`:""}`,"updates");
}
function staleHTML(id){
  const c=feed?.changed?.[id];if(!c?.length)return"";
  return`<div class="stale"><p><strong>A source has changed since this entry was checked.</strong> Read it before you rely on this.</p><ul>${c.map(s=>`<li><a href="${link(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>${s.gone?": page removed":`, updated ${day(s.date)}`}${s.note?`. ${esc(s.note)}`:""}</li>`).join("")}</ul></div>`;
}
async function loadFeed(){
  try{const r=await fetch("updates.json");if(!r.ok)throw 0;const j=await r.json();if(JSON.stringify(j)===JSON.stringify(feed))return;feed=j;store.set("fmplaybook-visit",new Date().toISOString())}catch{feed??={}}
  refresh();
}

let view="home";
function mark(){
  nav.innerHTML=[["home","Home"],["updates","Updates"],["saved","Saved"],...TABS.map(t=>[t.id,t.name])].map(([id,n])=>`<a href="#${id}"${id===view?' aria-current="page"':""}>${n}</a>`).join("");
  const d=["home","updates","saved"].includes(view)?view:view==="search"?"search":"topics";
  dock.querySelectorAll("[data-v]").forEach(a=>a.dataset.v===d?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
}
function show(html,v){view=v;main.innerHTML=html;mark()}
const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
function banner(){
  if(standalone&&store.get("fmplaybook-seen",false)&&ready)return"";
  const how=standalone?"":prompter?'<div class="install"><button type="button" id="installBtn">Install app</button></div>':apple?" To add it to your phone, tap Share in Safari, then Add to Home Screen. Then open it once from the icon while you still have signal.":" To install it, use your browser's menu, then Install or Add to Home screen.";
  return`<div class="offline${ready?" ok":""}" role="status"><span class="dot"></span><div><p>${ready?"Ready to use offline.":"serviceWorker" in navigator?"Saving a copy to this device. Keep this open for a moment.":"This browser can't store the app for offline use."}${typeof how==="string"&&!how.startsWith("<")?how:""}</p>${how.startsWith("<")?how:""}</div></div>`;
}
function home(){
  const s=savedList(), r=recent.filter(id=>BY.has(id)).slice(0,5);
  show(`${banner()}${latest()}<section class="block"><h2>Someone's just asked</h2><div class="two">${rows(ASK.filter(a=>BY.has(a[0])).slice(0,4))}${rows(ASK.filter(a=>BY.has(a[0])).slice(4))}</div></section>
${s.length?`<section class="block"><h2>Saved</h2>${rows(s.slice(0,6).map(x=>[x.tp.id,x.tp.t]))}</section>`:""}
${r.length?`<section class="block"><h2>Recently opened</h2>${rows(r.map(id=>[id,BY.get(id).tp.t]))}</section>`:""}
<section class="block"><h2>All topics</h2>${sections()}</section>
`,"home");
}
function saved(){
  const s=savedList();
  show(`<div class="intro"><h2>Saved</h2></div>${s.length?`<div class="list">${s.map(x=>topicHTML(x.tp,{label:x.tab.name})).join("")}</div>`:`<p class="hint">Nothing saved yet. Open any entry and press Save to keep it here.</p>`}`,"saved");
}
function section(t){
  show(`<div class="intro"><h2>${t.name}</h2><p>${t.intro}</p></div><div class="toolbar"><button type="button" data-all="1">Expand all</button><button type="button" data-all="">Collapse all</button></div><div class="list">${t.topics.map(p=>topicHTML(p)).join("")}</div>`,t.id);
}
function search(){
  const term=q.value.trim();clearBtn.hidden=!q.value;
  if(!term)return route();
  const {hits,words,partial}=find(term), n=hits.length;
  show(`<div class="intro"><h2>${n} result${n===1?"":"s"} for “${esc(term)}”</h2>${partial&&n?"<p>No entry matches every word, so these are the closest.</p>":""}</div><div class="list">${hits.map(h=>topicHTML(h.tp,{label:h.tab.name,snip:snippet(h.tp,words)})).join("")||'<p class="empty">Nothing matches. Try a shorter word, such as lift, fire or asbestos.</p>'}</div>`,"search");
}
function route(){
  const h=location.hash.slice(1), t=TABS.find(t=>t.id===h), one=BY.get(h);
  if(t)return section(t);
  if(one){show(`<a class="back" href="#${one.tab.id}">&#8249; ${one.tab.name}</a><div class="list">${topicHTML(one.tp,{open:true})}</div>`,one.tab.id);return}
  if(h==="saved")return saved();
  if(h==="updates")return updates();
  if(h==="topics")return show(`<div class="intro"><h2>All topics</h2></div>${sections()}`,"topics");
  home();
}
function go(){q.value="";clearBtn.hidden=true;route();scrollTo(0,0)}
function refresh(){if(["home","saved","updates"].includes(view)&&!main.querySelector("details[open]")&&!q.value)route();else paintSaves()}

q.addEventListener("input",()=>{search();scrollTo(0,0)});
$("searchForm").addEventListener("submit",e=>{e.preventDefault();q.blur()});
clearBtn.addEventListener("click",()=>{go();q.focus()});
addEventListener("hashchange",go);
document.addEventListener("click",e=>{
  const a=e.target.closest('a[href^="#"]');
  if(a&&a.getAttribute("href")===(location.hash||"#home")){e.preventDefault();go()}
});
$("findBtn").addEventListener("click",()=>{scrollTo(0,0);q.focus();q.select()});
addEventListener("keydown",e=>{
  if(e.key==="/"&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)&&!e.ctrlKey&&!e.metaKey){e.preventDefault();q.focus();q.select()}
  if(e.key==="Escape"&&document.activeElement===q&&q.value)go();
});
main.addEventListener("toggle",e=>{
  const id=e.target.dataset?.id;
  if(id&&e.target.open){recent=[id,...recent.filter(x=>x!==id)].slice(0,8);store.set("fmplaybook-recent",recent)}
},true);
main.addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.kind){filter=b.dataset.kind;updates()}
  if(b.dataset.save)toggleSave(b.dataset.save);
  if("all" in b.dataset)main.querySelectorAll("details").forEach(d=>d.open=!!b.dataset.all);
  if(b.dataset.copy){
    const p=BY.get(b.dataset.copy).tp;
    try{await navigator.clipboard.writeText(`${p.t}\n\n${p.one}\n\n• Who's responsible: ${p.who}\n• How often: ${p.freq}\n• Scotland: ${p.scot}\n\nSources:\n${p.links.map(l=>`• ${l.t}: ${l.u}`).join("\n")}`);toast("Copied")}
    catch{toast("Your browser blocked copying. Select the text instead.")}
  }
  if(b.id==="installBtn"&&prompter){const p=prompter;prompter=null;p.prompt();await p.userChoice.catch(()=>{});refresh()}
});

/* Theme: follows the device until the user picks one. */
const root=document.documentElement, dark=matchMedia("(prefers-color-scheme: dark)");
const isDark=()=>root.dataset.theme?root.dataset.theme==="dark":dark.matches;
const paint=()=>{const d=isDark();$("themeIcon").textContent=d?"☀":"☾";$("themeLabel").textContent=d?"Light":"Dark"};
try{const s=localStorage.getItem("fmplaybook-theme");if(s)root.dataset.theme=s}catch{}
$("themeBtn").addEventListener("click",()=>{root.dataset.theme=isDark()?"light":"dark";try{localStorage.setItem("fmplaybook-theme",root.dataset.theme)}catch{}paint()});
dark.addEventListener("change",paint);paint();

route();

/* Source links need a connection, so say so rather than opening an error page. */
document.addEventListener("click",e=>{
  if(!navigator.onLine&&e.target.closest('a[href^="http"]')){e.preventDefault();toast("No signal. Source links need a connection.")}
});
loadFeed();
/* Coming back to the app: look for a newer app version and newer updates. */
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&navigator.onLine){loadFeed();navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{})}});
addEventListener("beforeinstallprompt",e=>{e.preventDefault();prompter=e;refresh()});
if("serviceWorker" in navigator){
  navigator.serviceWorker.register("sw.js").catch(()=>toast("Couldn't store the app for offline use. Reload to try again."));
  navigator.serviceWorker.ready.then(()=>{ready=true;refresh();if(standalone)store.set("fmplaybook-seen",true);navigator.storage?.persist?.().catch(()=>{})});
}
}
