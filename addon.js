(function(){var st=document.createElement("style");st.textContent=".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}\n.grid .card{margin:0;cursor:pointer;transition:border-color .15s,transform .15s}\n.grid .card:hover{border-color:#9fb5c8;transform:translateY(-1px)}\n.sheet-bg{position:fixed;inset:0;background:rgba(20,35,48,.45);z-index:20;display:flex;align-items:flex-end;justify-content:center}\n.sheet{background:#fff;width:100%;max-width:560px;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:22px 22px calc(22px + env(safe-area-inset-bottom,0px))}\n@media(min-width:760px){.sheet-bg{align-items:center}.sheet{border-radius:16px}}\n.lnk{border:0;background:none;color:#365a78;font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:0}";(document.head||document.documentElement).appendChild(st);if(!document.getElementById("sheet")){var d=document.createElement("div");d.id="sheet";(document.body||document.documentElement).appendChild(d)}})();
var openId=null,prof=null,names={},pickups=[],demand=[],smart=true,smartRows=null,smartT=null,consent=null;
try{consent=localStorage.getItem("lbf_consent")}catch(e){}
function er(x){toast(x.message||"Something went wrong")}
function askConsent(){consent=confirm("Study consent: with your permission the library records your search words, the results shown and the books you request, anonymously, to improve search (Nigeria Data Protection Act 2023). OK = allow, Cancel = do not record.")?"yes":"no";try{localStorage.setItem("lbf_consent",consent)}catch(e){}}
function logEv(o){if(consent!=="yes"||!authUser)return;supabaseClient.from("search_events").insert(o).then(function(){})}
async function embedText(t){var r=await supabaseClient.functions.invoke("quick-task",{body:{text:t}});if(r.error)throw r.error;return r.data.embedding}
async function embedBook(id,g){var t=[g.title,g.author,g.cat,(g.tags||[]).join(" "),g.desc].filter(Boolean).join(". ");var r=await supabaseClient.from("books").update({embedding:JSON.stringify(await embedText(t))}).eq("id",id);if(r.error)throw r.error}
async function reembedAll(){for(var i=0;i<books.length;i++){var b=books[i];await embedBook(b.id,{title:b.title,author:b.author,cat:b.cat,tags:b.course_tags,desc:b.description});if(i%5===4)toast("Indexed "+(i+1)+" of "+books.length)}toast("Search index rebuilt")}
async function runSmart(){var s=q.trim();if(!s){smartRows=null;fillList();return}
  try{var r=await supabaseClient.rpc("search_books",{p_query:s,p_embedding:JSON.stringify(await embedText(s)),p_mode:"hybrid_avail",p_limit:10});if(r.error)throw r.error;
    if(s!==q.trim())return;smartRows=r.data;logEv({mode:"hybrid_avail",query:s,result_ids:smartRows.map(function(x){return x.book_id})})}
  catch(x){smartRows=null;toast("Smart search unavailable, showing classic results")}fillList()}

/* data: merge the extra columns, requests and names after every reload */
var _load=loadLibraryData;
loadLibraryData=async function(){await _load();
  try{var r=await Promise.all([supabaseClient.from("book_copies").select("id,held_until"),supabaseClient.from("books").select("id,e_link,course_tags,description").eq("active",true),
      supabaseClient.from("pickup_requests").select("id,status,hold_until,profiles!pickup_requests_student_id_fkey(matric_number),pickup_items(book_id,copy_id)").order("created_at",{ascending:false}).limit(150)]);
    var hold={},ex={},now=new Date();
    if(!r[0].error)r[0].data.forEach(function(c){hold[c.id]=!!(c.held_until&&new Date(c.held_until)>now)});
    if(!r[1].error)r[1].data.forEach(function(b){ex[b.id]=b});
    books.forEach(function(b){var e=ex[b.id]||{};b.e_link=e.e_link||"";b.course_tags=e.course_tags||[];b.description=e.description||"";b.copies.forEach(function(c){c.held=!!hold[c.id]})});
    if(!r[2].error)pickups=r[2].data.map(function(x){return{id:x.id,s:x.status,until:x.hold_until,m:x.profiles?.matric_number||"",items:x.pickup_items||[]}});
    if(role==="lib"){var p=await supabaseClient.from("profiles").select("matric_number,full_name").eq("role","student");if(!p.error){names={};p.data.forEach(function(x){names[x.matric_number]=x.full_name})}
      var d=await supabaseClient.rpc("demand_report");if(!d.error)demand=d.data||[]}
  }catch(e){console.warn(e)}render()};

function isA(c){return c.st==="available"&&!c.held}
function bTitle(id){var b=getB(id);return b?b.title:"Book"}
function activeReq(m){return pickups.filter(function(x){return x.m===m&&(x.s==="pending"||x.s==="ready")&&new Date(x.until)>new Date()})}
function slots(m){var n=loansOf(m).length;activeReq(m).forEach(function(x){n+=x.items.length});return MAXB-n}
function whyNot(b){
  if(b.ref)return"Reference books are used inside the library.";
  if(loansOf(me).some(function(x){return days(x[1].due)<0}))return"Return your overdue book first.";
  if(unpaid(me)>0)return"Clear your fines at the desk first.";
  if(loansOf(me).some(function(x){return x[0].id===b.id})||activeReq(me).some(function(x){return x.items.some(function(i){return i.book_id===b.id})}))return"You already have or requested this book.";
  if(slots(me)<1)return"Limit reached: "+MAXB+" books at a time (borrowed + requested).";return""}
function availBadge(b){var a=nAvail(b);if(b.ref)return'<span class="badge wn">Reference only</span>';return a>0?'<span class="badge ok">Available · '+a+' of '+b.copies.length+'</span>':'<span class="badge no">All copies borrowed</span>'}
function bookCard(b,sub){return'<div class="card" data-open="'+b.id+'" role="button" tabindex="0">'+hd(b)+availBadge(b)+(sub?'<div class="meta" style="margin-top:10px">Try instead: <b>'+esc(sub.title)+'</b></div>':"")+'</div>'}
function mlink(m){return'<button class="lnk" data-prof="'+esc(m)+'">'+(names[m]?esc(names[m])+" · ":"")+esc(m)+'</button>'}
function linkify(s){return s.replace(/(Student |requested by |borrowed by | · )(\d{9})(?=<|,)/g,function(_,p,m){return p+mlink(m)})}

function render(){var h="";document.body.dataset.role=role?(role==="student"?"s":"l"):"";$("who").textContent=role?(role==="student"?"Student":"Librarian desk"):"";
  if(!role)h=landing();else h='<div class="top"><span class="role">'+(role==="student"?"Signed in as "+esc(me):"Librarian: "+esc(staff))+'</span><button class="b" style="margin:0" data-act="out">Switch user</button></div>'+(role==="student"?student():(prof?profilePage(prof):librarian()));
  $("app").innerHTML=h;if(role==="student"&&tab==="find")fillList();if(role==="lib"&&tab==="loans"&&!prof)fillLoans();showSheet()}

/* STUDENT: grid + detail sheet */
var _stu=student;
student=function(){var h=_stu();
  h=h.replace(/<p class="sub">Check availability[^<]*<\/p>/,'<p class="sub">Tap a book to see details and request it. You can request '+Math.max(slots(me),0)+' more (limit '+MAXB+', borrowed + requested).</p>');
  h=h.replace('<input id="q" type="search" placeholder="Search by title, author or ISBN"','<div class="row"><button class="chip'+(smart?" on":"")+'" data-sm="1">Smart search</button><button class="chip'+(smart?"":" on")+'" data-sm="0">Classic</button></div><input id="q" type="search" placeholder="'+(smart?"Search by course or topic, e.g. CSC 333 research methods":"Search by title, author or ISBN")+'"');
  if(tab==="mine"){var a=activeReq(me);h=h.replace('<h2>Books I have borrowed</h2>','<h2>My borrow requests</h2>'+(a.length?a.map(function(x){return'<div class="card"><h3>'+x.items.map(function(i){return esc(bTitle(i.book_id))}).join(", ")+'</h3><span class="badge '+(x.s==="ready"?"ok":"wn")+'">'+(x.s==="ready"?"Ready: collect it":"Waiting for the librarian")+' · held until '+new Date(x.until).toLocaleString()+'</span><div><button class="b d" data-act="pcancel" data-id="'+x.id+'">Cancel request</button></div></div>'}).join(""):'<div class="empty">No active requests. Tap a book to request it.</div>')+'<h2>Books I have borrowed</h2>')}
  return h};
function fillList(){var l=$("list");if(!l)return;var s=q.trim().toLowerCase();
  if(!books.length){l.innerHTML='<div class="empty">The catalogue is empty. Ask the librarian to add books.</div>';return}
  function pf(b){if(cat&&b.cat!==cat)return false;if(st==="avail"&&nAvail(b)<1)return false;if(st==="out"&&nAvail(b)>0)return false;return true}
  var out=(smart&&s&&smartRows)?smartRows.map(function(r){return getB(r.book_id)}).filter(Boolean).filter(pf):books.filter(function(b){return(!s||(b.title+" "+b.author+" "+(b.isbn||"")+" "+(b.course_tags||[]).join(" ")).toLowerCase().indexOf(s)>-1)&&pf(b)});
  if(!out.length){l.innerHTML='<div class="empty">No book found. Try another word, or use <b>Request a book</b>.</div>';return}
  var sub=null;if(smart&&s&&smartRows&&!out[0].ref&&nAvail(out[0])<1)sub=out.slice(1).filter(function(b){return!b.ref&&nAvail(b)>0})[0]||null;
  l.innerHTML='<div class="grid">'+out.map(function(b,i){return bookCard(b,i===0?sub:null)}).join("")+'</div>'}
function showSheet(){var s=$("sheet"),b=openId&&getB(openId);if(!b||role!=="student"){s.innerHTML="";return}
  var a=nAvail(b),why=whyNot(b),due=b.copies.filter(function(c){return c.st==="borrowed"}).map(function(c){return c.due}).sort()[0],
  h='<div class="sheet-bg" data-close="1"><div class="sheet" role="dialog">'+hd(b)+availBadge(b)+'<p class="meta">'+(b.ref?"Use it inside the library.":a>0?"Collect it from shelf "+esc(b.shelf)+". Your copy is held for 24 hours after you request it.":due?"Next copy back by "+fmt(due)+".":"No copy on the shelf.")+'</p>';
  if(!b.ref){if(a>0)h+='<button class="b p" data-act="rborrow" data-id="'+b.id+'"'+(why?" disabled":"")+'>Request to borrow</button>'+(why?'<p class="meta">'+esc(why)+'</p>':'<p class="meta">You can request '+Math.max(slots(me),0)+' more book(s).</p>');
    else if(b.res.indexOf(me)>-1)h+='<span class="badge wn">You are in the queue</span>';else h+='<button class="b p" data-act="res" data-id="'+b.id+'">Reserve (join the queue)</button>';
    if(a>0)h+='<button class="b" data-act="flag" data-id="'+b.id+'">Not on the shelf?</button>'}
  if(b.e_link&&/^https:\/\//.test(b.e_link))h+='<p><a class="badge ok" href="'+esc(b.e_link)+'" target="_blank" rel="noopener">Free e-copy: no trip needed</a></p>';
  s.innerHTML=h+'<div><button class="b" data-act="sclose">Close</button></div></div></div>'}

/* LIBRARIAN: new tabs, clickable students, forms with course tags */
function LT(){return[["books","Books"],["loans","Borrowers"],["fines","Fines"],["reqs","Requests ("+openReqs().length+")"],["pick","Borrow requests ("+pickups.filter(function(x){return x.s==="pending"||x.s==="ready"}).length+")"],["dem","Demand"],["add","Add / import"],["stock","Stock-take"],["log","History"]]}
var _lib=librarian;
librarian=function(){
  if(tab==="pick"||tab==="dem")return'<h1>Librarian desk</h1><p class="sub">Every action here is written to the history log.</p>'+tabs(LT())+(tab==="pick"?pickTab():demTab());
  var np=pickups.filter(function(x){return x.s==="pending"||x.s==="ready"}).length;
  return linkify(_lib()).replace(/<button class="tab( on)?" data-tab="add">/,'<button class="tab" data-tab="pick">Borrow requests ('+np+')</button><button class="tab" data-tab="dem">Demand</button>$&')};
var _fl=fillLoans;fillLoans=function(){_fl();var l=$("loanlist");if(l)l.innerHTML=linkify(l.innerHTML)};
var _bf=bookForm;bookForm=function(p,b,act,txt,edit){b=b||{};return _bf(p,b,act,txt,edit).replace('</select></div></div><button','</select></div>'+fld(p+"k","Course tags (comma-separated, e.g. CSC 333)",(b.course_tags||[]).join(", "))+fld(p+"d","Short description / topics",b.description)+fld(p+"l","Free e-copy link (https://...)",b.e_link)+'</div><button')};
var _rf=readForm;readForm=function(p){var g=_rf(p);g.tags=$(p+"k").value.split(",").map(function(x){return x.trim()}).filter(Boolean);g.desc=$(p+"d").value.trim();g.link=$(p+"l").value.trim();return g};
async function saveBook(id,g){var f={title:g.title,author:g.author,edition:g.edition||null,isbn:g.isbn||null,subject:g.cat,shelf_code:g.shelf,is_reference:g.ref,course_tags:g.tags,description:g.desc||null,e_link:/^https:\/\//.test(g.link)?g.link:null},bid=id,have=0;
  if(id){var r=await supabaseClient.from("books").update(f).eq("id",id);if(r.error)throw r.error;have=getB(id).copies.length}
  else{f.created_by=authUser.id;var r2=await supabaseClient.from("books").insert(f).select("id").single();if(r2.error)throw r2.error;bid=r2.data.id}
  if(g.n>0){var rows=[];for(var i=0;i<g.n;i++)rows.push({book_id:bid,copy_label:g.shelf+"-"+("0"+(have+i+1)).slice(-2)});var c=await supabaseClient.from("book_copies").insert(rows);if(c.error)throw c.error}
  try{await embedBook(bid,g)}catch(x){toast("Saved, but the search index failed: "+x.message)}await loadLibraryData()}
function pickTab(){var act=pickups.filter(function(x){return x.s==="pending"||x.s==="ready"});
  return act.length?act.map(pickCard).join(""):'<div class="empty">No borrow requests.</div>'}
function pickCard(x){var exp=new Date(x.until)<new Date();
  return'<div class="card"><h3>'+mlink(x.m)+'</h3><div class="meta">'+x.items.map(function(i){var b=getB(i.book_id),c=b&&b.copies.filter(function(k){return k.id===i.copy_id})[0];return'<span>'+esc(bTitle(i.book_id))+(c?" ("+esc(c.no)+")":"")+'</span>'}).join("")+'</div><span class="badge '+(exp?"no":x.s==="ready"?"ok":"wn")+'">'+(exp?"Hold expired":x.s==="ready"?"Ready":"Pending")+' · until '+new Date(x.until).toLocaleString()+'</span><div>'+(x.s==="pending"&&!exp?'<button class="b" data-act="pready" data-id="'+x.id+'">Mark ready</button>':"")+(exp?"":'<button class="b p" data-act="pcollect" data-id="'+x.id+'">Collected: issue all</button>')+'<button class="b d" data-act="pcancel" data-id="'+x.id+'">Cancel and release</button></div></div>'}
function demTab(){var fl=demand.filter(function(d){return d.flags>0}).length,sh=demand.filter(function(d){return d.on_shelf>0}).length;
  return'<div class="stats"><div class="stat"><b>'+fl+'</b>titles flagged not on shelf</div><div class="stat"><b>'+(sh?Math.round(fl/sh*100):0)+'%</b>catalogue vs shelf mismatch</div></div><div class="card"><h3>Course enrolment</h3><p class="meta">Matches the course tags on books (e.g. CSC 333).</p><div class="g2">'+fld("dc","Course code","")+fld("de","Students enrolled","",'type="number" min="0"')+'</div><button class="b p" data-act="csave">Save</button><button class="b" data-act="reembed">Rebuild search index</button></div><h2>Buy first (students + waitlist per copy)</h2>'+
  demand.slice(0,30).map(function(d){return'<div class="card"><h3>'+esc(d.title)+'</h3><div class="meta"><span>'+d.copies+' copies</span><span>'+d.on_shelf+' on shelf</span><span>'+d.waitlist+' waiting</span><span>'+d.enrolled+' enrolled</span><span><b>'+d.pressure+' per copy</b></span></div>'+(d.flags?'<span class="badge no">'+d.flags+' not-on-shelf report(s)</span><button class="b" data-act="rflag" data-id="'+d.book_id+'">Shelf checked</button>':"")+'</div>'}).join("")}
function profilePage(m){var l=loansOf(m),hist=loans.filter(function(x){return x.m===m&&x.s!=="active"}),mf=fines.filter(function(f){return f.m===m}),pk=pickups.filter(function(x){return x.m===m&&(x.s==="pending"||x.s==="ready")}),mq=reqs.filter(function(r){return r.m===m}),mr=books.filter(function(b){return b.res.indexOf(m)>-1}),od=l.filter(function(x){return days(x[1].due)<0}).length;
  function sec(t,a,f){return'<h2>'+t+'</h2>'+(a.length?a.map(f).join(""):'<div class="empty">None.</div>')}
  return'<button class="b" style="margin:0 0 18px" data-act="pback">← Back to desk</button><h1>'+esc(names[m]||"Student")+'</h1><p class="sub">Matric number '+esc(m)+'</p><div class="stats"><div class="stat"><b>'+l.length+'</b>borrowed now</div><div class="stat"><b>'+od+'</b>overdue</div><div class="stat"><b>'+hist.length+'</b>returned</div><div class="stat"><b>'+naira(unpaid(m))+'</b>unpaid fines</div></div>'+(od||unpaid(m)>0?al("no","Cannot borrow",od?"Has an overdue book.":"Has unpaid fines."):"")+
  sec("Borrow requests",pk,pickCard)+
  sec("Currently borrowed",l,function(x){var d=days(x[1].due);return'<div class="card"><h3>'+esc(x[0].title)+'</h3><div class="meta">Copy '+esc(x[1].no)+'</div><span class="badge '+(d<0?"no":d<=3?"wn":"ok")+'">'+(d<0?"Overdue since ":"Due ")+fmt(x[1].due)+'</span></div>'})+
  sec("Returned",hist,function(x){return'<div class="card"><h3>'+esc(x.title)+'</h3><div class="meta"><span>Borrowed '+fmtd(x.issued)+'</span></div>'+loanBadge(x)+'</div>'})+
  sec("Fines",mf,function(f){return'<div class="card"><h3>'+naira(f.amt)+'</h3><div class="meta">'+esc(f.note)+'</div><span class="badge '+(f.paid?"ok":"no")+'">'+(f.paid?"Paid":"Unpaid")+'</span>'+(f.paid?"":'<div><button class="b p" data-act="pay" data-id="'+f.id+'">Mark as paid</button></div>')+'</div>'})+
  sec("Reservations",mr,function(b){return'<div class="card"><h3>'+esc(b.title)+'</h3><div class="meta">Queue place '+(b.res.indexOf(m)+1)+'</div></div>'})+
  sec("Book requests",mq,function(r){return'<div class="card"><h3>'+esc(r.t)+'</h3><div class="meta">'+(r.a?esc(r.a)+" · ":"")+(r.s==="open"?"Waiting":"Handled")+'</div>'+(r.s==="open"?'<button class="b p" data-act="dis" data-id="'+r.id+'">Accept and mark as handled</button>':"")+'</div>'})}

/* EVENTS */
window.addEventListener("click",function(e){var t=e.target.closest("button");if(!t)return;var a=t.dataset.act;
  if(a==="out"){prof=null;openId=null}
  if(a==="rsend"&&reqs.filter(function(r){return r.m===me&&r.s==="open"}).length>=3){e.stopImmediatePropagation();toast("You have 3 open requests. Wait for the librarian.");return}
  if(a!=="esave"&&a!=="addb")return;e.stopImmediatePropagation();
  var g=readForm(a==="esave"?"e":"n");if(!g.title||!g.shelf){toast("Title and shelf code are required");return}if(a==="addb"&&g.n<1){toast("Enter the number of copies");return}
  saveBook(a==="esave"?t.dataset.id:null,g).then(function(){editId=null;if(a==="addb")tab="books";render();toast("Book saved")}).catch(er)},true);
document.addEventListener("input",function(e){if(e.target.id==="q"){clearTimeout(smartT);smartT=setTimeout(function(){if(smart)runSmart();else if(q.trim())logEv({mode:"classic",query:q.trim()})},500)}});
document.addEventListener("click",function(e){var t=e.target.closest("button"),a=t&&t.dataset.act,id=t&&t.dataset.id,b=id?getB(id):null;
  var c=e.target.closest("[data-close]");if(c&&e.target===c){openId=null;showSheet();return}
  var o=e.target.closest("[data-open]");if(o&&!t&&!e.target.closest("a")){openId=o.dataset.open;showSheet();return}
  if(!t)return;
  if(t.dataset.sm){smart=t.dataset.sm==="1";if(consent===null)askConsent();render();if(smart&&q.trim())runSmart();return}
  if(t.dataset.prof){prof=t.dataset.prof;openId=null;render();window.scrollTo(0,0);return}
  if(a==="sclose"){openId=null;showSheet()}
  else if(a==="pback"){prof=null;render()}
  else if(a==="res"&&b)logEv({action:"reserve",clicked_book:b.id,mode:smart?"hybrid_avail":"classic",query:q.trim()});
  else if(a==="rborrow"&&b){var w=whyNot(b);if(w){toast(w);return}logEv({action:"request",clicked_book:b.id,mode:smart?"hybrid_avail":"classic",query:q.trim()});
    dbRpc("create_pickup",{p_book_ids:[b.id]}).then(function(){openId=null;showSheet();toast("Requested. Held for you for 24 hours.")}).catch(er)}
  else if(a==="flag"&&b)dbRpc("flag_not_on_shelf",{p_book_id:b.id}).then(function(){toast("Thanks. The librarian will check the shelf.")}).catch(er);
  else if(a==="pcancel")dbRpc("cancel_pickup",{p_id:id}).then(function(){toast("Request cancelled")}).catch(er);
  else if(a==="pready")dbRpc("set_pickup_ready",{p_id:id}).then(function(){toast("Marked ready")}).catch(er);
  else if(a==="pcollect")dbRpc("collect_pickup",{p_id:id}).then(function(){toast("Books issued to student")}).catch(er);
  else if(a==="rflag")dbRpc("resolve_flags",{p_book_id:id}).then(function(){toast("Flags cleared")}).catch(er);
  else if(a==="reembed")reembedAll().catch(er);
  else if(a==="csave"){var cc=$("dc").value.trim().toUpperCase(),en=parseInt($("de").value,10);if(!cc||isNaN(en)||en<0){toast("Enter course code and enrolment");return}
    supabaseClient.from("course_demand").upsert({course_code:cc,enrolled:en}).then(function(r){if(r.error)throw r.error;return loadLibraryData()}).then(function(){toast("Enrolment saved")}).catch(er)}
});

/* ===== v2 additions ===== */

/* 1. consent prompt right after student sign-in + load analytics on Demand tab */
var _render2=render;
render=function(){_render2();
  if(role==="student"&&consent===null)setTimeout(function(){if(consent===null)askConsent()},400);
  if(role==="lib"&&tab==="dem"&&!prof)loadSearchStats()};

/* 2. estimated wait when every copy is out */
function waitText(b){
  var dues=b.copies.filter(function(c){return c.st==="borrowed"&&c.due}).map(function(c){return c.due}).sort();
  if(!dues.length)return"";
  var pos=b.res.indexOf(me)>-1?b.res.indexOf(me)+1:b.res.length+1;
  var wave=Math.floor((pos-1)/dues.length),due=dues[(pos-1)%dues.length];
  var d=new Date(due+"T00:00:00"),t=new Date();t.setHours(0,0,0,0);
  if(d<t)d=new Date(t);
  d.setDate(d.getDate()+wave*LOAN);
  return"Estimated wait: about "+Math.max(Math.round((d-t)/864e5),0)+" day(s) (around "+d.toLocaleDateString(undefined,{day:"numeric",month:"short"})+") for place "+pos+" in the queue."}
var _ss2=showSheet;
showSheet=function(){_ss2();var b=openId&&getB(openId);
  if(!b||role!=="student"||b.ref||nAvail(b)>0)return;
  var m=document.querySelector("#sheet .sheet p.meta"),w=waitText(b);
  if(m&&w)m.insertAdjacentHTML("afterend",'<p class="meta"><b>'+esc(w)+'</b></p>')};

/* 3. placeholder: paste an assignment question */
var _stu3=student;
student=function(){return _stu3().replace(/placeholder="Search by course or topic[^"]*"/,'placeholder="Type a topic or course code, or paste your assignment question"')};

/* 4. smart vs classic stats for the librarian */
async function loadSearchStats(){var el=$("sq");if(!el)return;
  try{var r=await supabaseClient.from("search_events").select("mode,query,action").limit(1000);
    if(r.error)throw r.error;
    var rows=r.data||[],top={},m={};
    rows.forEach(function(x){var k=x.mode||"?";m[k]=m[k]||{s:0,r:0};
      if(x.action==="request")m[k].r++;
      else if(!x.action){m[k].s++;var qq=(x.query||"").trim().toLowerCase();if(qq)top[qq]=(top[qq]||0)+1}});
    var tl=Object.keys(top).sort(function(a,b){return top[b]-top[a]}).slice(0,10);
    var h=Object.keys(m).map(function(k){var o=m[k];return'<div class="card"><h3>'+(k==="classic"?"Classic search":"Smart search")+'</h3><div class="meta"><span>'+o.s+' searches</span><span>'+o.r+' requests</span><span><b>'+(o.s?Math.round(o.r/o.s*100):0)+'% led to a borrow request</b></span></div></div>'}).join("");
    h+=tl.length?'<div class="card"><h3>Top searches</h3><div class="meta">'+tl.map(function(k){return'<span>'+esc(k)+' ('+top[k]+')</span>'}).join("")+'</div></div>':'<div class="empty">No consented searches logged yet.</div>';
    el.innerHTML=h}catch(x){el.innerHTML='<div class="empty">Search analytics are not available for this account.</div>'}}
var _dt=demTab;
demTab=function(){return _dt()+'<h2>Smart vs classic search (from consented logs)</h2><div id="sq"><div class="empty">Loading…</div></div>'};

/* ===== v3: student marks a book as returned, librarian confirms or rejects ===== */
(function(){var s=document.createElement("style");s.textContent=".lrow .hd{align-items:center}.lrow .badge{margin:0}.lrow .acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px}.lrow .acts button.b{margin:0}.lrow .acts .meta{margin:0}.lrow .al{margin:14px 0 0}.lrow .meta span+span:before{content:'·';margin-right:12px}";(document.head||document.documentElement).appendChild(s)})();

var retReqs=[];
var _load3=loadLibraryData;
loadLibraryData=async function(){await _load3();
  try{var r=await supabaseClient.from("return_requests").select("id,loan_id,status,note,created_at,profiles!return_requests_student_id_fkey(matric_number)").order("created_at",{ascending:false}).limit(200);
    if(!r.error)retReqs=r.data.map(function(x){return{id:x.id,loan:x.loan_id,s:x.status,note:x.note||"",t:x.created_at,m:x.profiles?.matric_number||""}});
    else console.warn(r.error)}catch(e){console.warn(e)}
  render()};
function pendingRet(id){return retReqs.filter(function(r){return r.loan===id&&r.s==="pending"})[0]}
function rejectedRet(id){var l=retReqs.filter(function(r){return r.loan===id})[0];return l&&l.s==="rejected"?l:null}
function nPendingRet(){return retReqs.filter(function(r){return r.s==="pending"}).length}

/* student: cleaner borrowed list with "I have returned it" */
function loanRow(x){var b=x[0],c=x[1],d=days(c.due),late=d<0,pr=c.loanId&&pendingRet(c.loanId),rj=c.loanId&&rejectedRet(c.loanId),
  canRenew=!late&&!c.ren&&!b.res.length&&!pr,
  why=late?"Overdue books cannot be renewed.":c.ren?"Already renewed once.":b.res.length?"Another student has reserved it.":"";
  var badge=pr?'<span class="badge wn">Return sent · waiting for the librarian</span>':'<span class="badge '+(late?"no":d<=3?"wn":"ok")+'">'+(late?"Overdue since ":"Due back ")+fmt(c.due)+'</span>';
  var h='<div class="card lrow"><div class="hd"><div><h3>'+esc(b.title)+'</h3><div class="meta"><span>Copy '+esc(c.no)+'</span><span>Due '+fmt(c.due)+'</span></div></div>'+badge+'</div>';
  if(rj&&!pr)h+=al("wn","Return not confirmed",rj.note||"The librarian could not find this book. Take it to the desk.");
  if(pr)h+='<div class="acts"><span class="meta">The librarian will confirm when they see the book.'+(late?" The fine keeps counting until then.":"")+'</span></div>';
  else h+='<div class="acts">'+(c.loanId?'<button class="b p" data-act="rreq" data-loan="'+c.loanId+'">I have returned it</button>':"")+'<button class="b" data-act="renew" data-id="'+b.id+'" data-no="'+esc(c.no)+'"'+(canRenew?"":" disabled")+'>Renew</button>'+(canRenew||!why?"":'<span class="meta">'+why+'</span>')+'</div>';
  return h+'</div>'}
var _stu4=student;
student=function(){var h=_stu4();if(tab!=="mine")return h;
  var i=h.indexOf("<h2>Books I have borrowed</h2>"),j=h.indexOf("<h2>Borrow history</h2>");if(i<0||j<0)return h;
  var l=loansOf(me);
  return h.slice(0,i)+"<h2>Books I have borrowed</h2>"+(l.length?l.map(loanRow).join(""):'<div class="empty">None right now.</div>')+h.slice(j)};

/* librarian: Returns tab */
LT=function(){return[["books","Books"],["loans","Borrowers"],["fines","Fines"],["reqs","Requests ("+openReqs().length+")"],["ret","Returns ("+nPendingRet()+")"],["pick","Borrow requests ("+pickups.filter(function(x){return x.s==="pending"||x.s==="ready"}).length+")"],["dem","Demand"],["add","Add / import"],["stock","Stock-take"],["log","History"]]};
function retCard(r){var x=loans.filter(function(l){return l.id===r.loan})[0]||{},pend=r.s==="pending",d=x.due?days(x.due):0;
  var st=pend?(x.due?'<span class="badge '+(d<0?"no":"ok")+'">'+(d<0?"Overdue by "+(-d)+" day"+(d<-1?"s":"")+" · fine "+naira(-d*FINE):"Due "+fmt(x.due))+'</span>':""):'<span class="badge '+(r.s==="confirmed"?"ok":"no")+'">'+(r.s==="confirmed"?"Confirmed":"Not confirmed")+'</span>';
  return'<div class="card lrow"><div class="hd"><div><h3>'+esc(x.title||"Book")+'</h3><div class="meta"><span>'+mlink(r.m)+'</span>'+(x.no?'<span>Copy '+esc(x.no)+'</span>':"")+'<span>Sent '+new Date(r.t).toLocaleString()+'</span></div></div>'+st+'</div>'+
  (pend?'<div class="acts"><button class="b p" data-act="rconfirm" data-id="'+r.id+'">Confirm return</button><button class="b d" data-act="rreject" data-id="'+r.id+'">Not received</button></div>':(r.note?'<div class="meta" style="margin-top:10px">'+esc(r.note)+'</div>':""))+'</div>'}
function retTab(){var p=retReqs.filter(function(r){return r.s==="pending"}),old=retReqs.filter(function(r){return r.s!=="pending"}).slice(0,10);
  return'<h2 style="margin-top:0">Waiting for you</h2>'+(p.length?p.map(retCard).join(""):'<div class="empty">No return requests.</div>')+(old.length?'<h2>Recently decided</h2>'+old.map(retCard).join(""):"")}
var _lib4=librarian;
librarian=function(){
  if(tab==="ret")return'<h1>Librarian desk</h1><p class="sub">Students tell the system they returned a book. Check it is physically there, then confirm.</p>'+tabs(LT())+retTab();
  var o=_lib4();if(tab==="pick"||tab==="dem")return o;
  return o.replace('<button class="tab" data-tab="pick">','<button class="tab" data-tab="ret">Returns ('+nPendingRet()+')</button><button class="tab" data-tab="pick">')};

document.addEventListener("click",function(e){var t=e.target.closest("button"),a=t&&t.dataset.act;if(!a)return;
  if(a==="rreq")dbRpc("request_return",{p_loan_id:t.dataset.loan}).then(function(){toast("Sent. The librarian will confirm when they see the book.")}).catch(er);
  else if(a==="rconfirm")dbRpc("decide_return",{p_request_id:t.dataset.id,p_confirm:true,p_note:null}).then(function(){toast("Return confirmed and recorded")}).catch(er);
  else if(a==="rreject"){var n=prompt("Why not confirmed? (optional, the student will see this)");if(n===null)return;dbRpc("decide_return",{p_request_id:t.dataset.id,p_confirm:false,p_note:n.trim()||null}).then(function(){toast("Marked as not returned")}).catch(er)}
});

/* ===== v4: recommender, Telegram alerts, barcode scan desk ===== */
var TG_BOT="LasulibraryBot"; /* Telegram bot username without @, e.g. LASULibraryBot */
var mySet=null,recRows=null,recLogged=null,recFrom=null;
var scMode="ret",scMat="",scShelf="",scSet={},scLog=[],camObj=null,camLast="",camT=0;

/* ---- data: Telegram status + recommendations after every reload ---- */
async function refreshSettings(){try{var r=await supabaseClient.rpc("my_telegram");if(!r.error&&r.data&&r.data.length){mySet=r.data[0];mySet._uid=authUser.id}}catch(e){}}
var _load5=loadLibraryData;
loadLibraryData=async function(){await _load5();
  if((role==="student"||role==="lib")&&authUser){
    if(mySet&&mySet._uid!==authUser.id){mySet=null;recRows=null}
    if(!mySet)await refreshSettings();
    if(role==="student"){try{var rr=await supabaseClient.rpc("recommend_books",{p_limit:6});recRows=rr.error?[]:(rr.data||[])}catch(e){recRows=[]}}
    render()}};

/* ---- Telegram notifications (sent by the 'telegram' edge function) ---- */
function bookOfCopy(id){return books.filter(function(b){return b.copies.some(function(c){return c.id===id})})[0]}
function bookByLabel(no){return books.filter(function(b){return b.copies.some(function(c){return c.no===no})})[0]}
async function notifyBook(id,ev){try{var r=await supabaseClient.functions.invoke("telegram",{body:{action:"notify",event:ev,book_id:id}});if(!r.error&&r.data&&r.data.sent)toast("Telegram alerts sent: "+r.data.sent)}catch(e){console.warn(e)}}
var _dbRpc=dbRpc;
dbRpc=async function(name,args){var pre=null;
  if(role==="lib"){
    if(name==="return_book")pre=bookOfCopy(args.p_copy_id);
    else if(name==="decide_return"&&args.p_confirm){var rq=retReqs.filter(function(r){return r.id===args.p_request_id})[0],ln=rq&&loans.filter(function(l){return l.id===rq.loan})[0];pre=ln&&bookByLabel(ln.no)}}
  var out=await _dbRpc(name,args);
  if(pre)notifyBook(pre.id,"returned");
  return out};
var _sb=saveBook;
saveBook=async function(id,g){await _sb(id,g);
  if(!id){var nb=books.filter(function(b){return b.title===g.title&&b.shelf===g.shelf})[0];if(nb)notifyBook(nb.id,"added")}};

function tgCard(){if(!mySet)return"";
  if(mySet.linked)return'<div class="card"><h3>Telegram: connected</h3><p class="meta" style="margin:0">'+(role==="lib"?"Open the bot and use the menu buttons to manage the library from Telegram.":"You get due-date reminders, and a message when a book you requested or reserved is ready. You can also search and request books in the bot.")+'</p></div>';
  return'<div class="card"><h3>Get alerts on Telegram</h3><p class="meta">Free. Tap Connect, press Start in Telegram, then come back and tap Done.</p><button class="b p" style="margin:0 8px 0 0" data-act="tgopen">Connect Telegram</button><button class="b" style="margin:0" data-act="tglink">Done, I pressed Start</button></div>'}

/* ---- recommendations ---- */
function recCard(b,r){return bookCard(b,null).replace(/<\/div>$/,'<div class="meta" style="margin-top:10px">'+esc(r.reason||"")+'</div></div>')}
function showRecs(){var el=$("recs");if(!el)return;
  if(q.trim()||!recRows||!recRows.length){el.innerHTML="";return}
  var cards=recRows.map(function(r){var b=getB(r.book_id);return b?recCard(b,r):""}).join("");
  el.innerHTML=cards?'<h2 style="margin-top:0">Recommended for you</h2><div class="grid">'+cards+'</div><h2>All books</h2>':"";
  if(cards&&recLogged!==recRows){recLogged=recRows;logEv({action:"rec_shown",mode:"recommender",result_ids:recRows.map(function(r){return r.book_id})})}}
document.addEventListener("input",function(e){if(e.target.id==="q")showRecs();else if(e.target.id==="scm")scMat=e.target.value});
document.addEventListener("change",function(e){if(e.target.id==="scs")scShelf=e.target.value});
document.addEventListener("click",function(e){var o=e.target.closest("[data-open]");if(o&&!e.target.closest("button"))recFrom=e.target.closest("#recs")?o.dataset.open:null;
  var t=e.target.closest("button");if(t&&t.dataset.act==="rborrow"&&recFrom&&t.dataset.id===recFrom)logEv({action:"rec_request",clicked_book:recFrom,mode:"recommender"})});

var _stu5=student;
student=function(){var h=_stu5();
  if(tab==="find")h=h.replace('<div id="list"></div>','<div id="recs"></div><div id="list"></div>');
  if(tab==="mine")h=h.replace('<h2>My borrow requests</h2>',tgCard()+'<h2>My borrow requests</h2>');
  return h};

/* ---- librarian: recommender stats ---- */
async function loadRecStats(){var el=$("rs");if(!el)return;
  try{var r=await supabaseClient.from("search_events").select("action").in("action",["rec_shown","rec_request"]).limit(2000);if(r.error)throw r.error;
    var s=0,n=0;r.data.forEach(function(x){if(x.action==="rec_shown")s++;else n++});
    el.innerHTML='<div class="card"><h3>Recommender</h3><div class="meta"><span>'+s+' times shown</span><span>'+n+' borrow requests from a recommendation</span><span><b>'+(s?Math.round(n/s*100):0)+'% of times shown</b></span></div></div>'}
  catch(x){el.innerHTML='<div class="empty">Recommender stats are not available for this account.</div>'}}
var _dt2=demTab;
demTab=function(){return _dt2()+'<h2>Recommender (consented logs)</h2><div id="rs"><div class="empty">Loading…</div></div>'};

/* ---- librarian: barcode scan desk ---- */
function shelves(){var s=[];books.forEach(function(b){if(b.shelf&&s.indexOf(b.shelf)<0)s.push(b.shelf)});return s.sort()}
function findCopy(code){code=String(code).trim().toUpperCase();for(var i=0;i<books.length;i++){var c=books[i].copies.filter(function(x){return String(x.no).toUpperCase()===code})[0];if(c)return[books[i],c]}return null}
function scLogHtml(){return scLog.map(function(t){return'<div class="card" style="padding:12px 16px;margin-bottom:8px">'+esc(t)+'</div>'}).join("")}
function scNote(t){scLog.unshift(t);scLog=scLog.slice(0,30);var el=$("sclog");if(el)el.innerHTML=scLogHtml();var n=$("camn");if(n)n.textContent=t}
async function handleScan(code){var f=findCopy(code);if(!f){scNote("✗ "+code+": no copy with this label");return}
  var b=f[0],c=f[1];
  try{
    if(scMode==="ret"){if(c.st!=="borrowed"){scNote("• "+c.no+" ("+b.title+") is not marked as borrowed. Status: "+c.st);return}
      await dbRpc("return_book",{p_copy_id:c.id,p_damaged:false,p_reason:null});scNote("✓ Returned "+c.no+" · "+b.title)}
    else if(scMode==="iss"){if(!MAT.test(scMat.trim())){scNote("✗ Enter the student's 9-digit matric number first");return}
      if(!isA(c)){scNote("✗ "+c.no+" cannot be issued. Status: "+c.st+(c.held?" (held for a student)":""));return}
      await dbRpc("issue_book",{p_copy_id:c.id,p_student_matric:scMat.trim()});scNote("✓ Issued "+c.no+" · "+b.title+" to "+scMat.trim())}
    else{scSet[c.no]=1;scNote("＋ Scanned "+c.no+" · "+b.title+" ("+Object.keys(scSet).length+" total)")}
  }catch(x){scNote("✗ "+(x.message||"Failed"))}}
async function finishAudit(){var sh=scShelf||shelves()[0];if(!sh){toast("No shelf selected");return}
  var bs=books.filter(function(b){return b.shelf===sh}),miss=[],extra=[],exp=0,found=0;
  bs.forEach(function(b){var cnt=0;
    b.copies.forEach(function(c){var seen=!!scSet[c.no];if(c.st==="available"){exp++;if(seen){found++;cnt++}else miss.push(c.no)}else if(seen)extra.push(c.no+" (system says "+c.st+")")});
    supabaseClient.rpc("record_stock_count",{p_book_id:b.id,p_counted_available:cnt,p_note:"Barcode shelf audit"}).then(function(){})});
  Object.keys(scSet).forEach(function(no){var b=bookByLabel(no);if(b&&b.shelf!==sh)extra.push(no+" (belongs to shelf "+b.shelf+")")});
  scLog=["Shelf "+sh+": expected "+exp+" on the shelf, found "+found+". "+(miss.length?"Missing: "+miss.join(", ")+". ":"Nothing missing. ")+(extra.length?"Not expected here: "+extra.join(", ")+".":"")];
  scSet={};await loadLibraryData()}
function scanTab(){
  var chips=[["ret","Return"],["iss","Issue"],["aud","Shelf audit"]].map(function(x){return'<button class="chip'+(scMode===x[0]?" on":"")+'" data-sc="'+x[0]+'">'+x[1]+'</button>'}).join(""),extra="";
  if(scMode==="iss")extra='<label for="scm">Student matric number</label><input id="scm" inputmode="numeric" maxlength="9" placeholder="9 digits" value="'+esc(scMat)+'">';
  if(scMode==="aud"){var sh=shelves();if(!scShelf||sh.indexOf(scShelf)<0)scShelf=sh[0]||"";
    extra='<label for="scs">Shelf being audited</label><select id="scs">'+sh.map(function(s){return'<option'+(s===scShelf?" selected":"")+'>'+esc(s)+'</option>'}).join("")+'</select>'}
  return'<div class="card"><h3>Scan desk</h3><p class="meta">Click the box and scan with a handheld barcode scanner, or use the phone camera. You can also type a copy label and press Enter.</p><div class="row">'+chips+'</div>'+extra+'<label for="scin">Copy barcode</label><input id="scin" placeholder="e.g. CS-A1-02" autocomplete="off"><div><button class="b" data-act="scam">Use camera</button>'+(scMode==="aud"?'<button class="b p" data-act="afin">Finish audit</button>':"")+'<button class="b" data-act="plabels">Print barcode labels</button></div></div><div id="sclog">'+scLogHtml()+'</div>'}
function printLabels(){var w=window.open("","_blank");if(!w){toast("Allow pop-ups to print labels");return}
  var cells=[];books.forEach(function(b){b.copies.forEach(function(c){cells.push('<div class="l"><svg class="bc" jsbarcode-value="'+esc(c.no)+'" jsbarcode-format="CODE128" jsbarcode-height="38" jsbarcode-width="1.6" jsbarcode-fontSize="12" jsbarcode-margin="2"></svg><div class="t">'+esc(b.title.slice(0,38))+'</div></div>')})});
  w.document.write('<!doctype html><title>Barcode labels</title><style>body{font-family:sans-serif;margin:12px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.l{border:1px dashed #999;padding:6px;text-align:center;break-inside:avoid}.t{font-size:10px;margin-top:2px}svg{max-width:100%}</style><div class="g">'+cells.join("")+'</div><script src="https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.11.6/JsBarcode.all.min.js"><\/script><script>window.onload=function(){JsBarcode(".bc").init()}<\/script>');w.document.close()}
function ensureCam(){if($("camov"))return;var d=document.createElement("div");d.id="camov";d.style.cssText="position:fixed;inset:0;background:rgba(20,35,48,.92);z-index:30;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px";
  d.innerHTML='<div id="camr" style="width:100%;max-width:420px;background:#000;border-radius:12px;overflow:hidden"></div><div id="camn" style="color:#fff;font-size:.9rem;text-align:center;min-height:1.4em"></div><button class="b p" data-act="camclose" style="margin:0">Close camera</button>';document.body.appendChild(d)}
async function startCam(){ensureCam();
  if(!window.Html5Qrcode){await new Promise(function(res,rej){var s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js";s.onload=res;s.onerror=function(){rej(new Error("Could not load the camera scanner. Use a handheld scanner or type the label."))};document.head.appendChild(s)})}
  $("camov").style.display="flex";camLast="";camT=0;
  camObj=new Html5Qrcode("camr",{formatsToSupport:[Html5QrcodeSupportedFormats.CODE_128],verbose:false});
  await camObj.start({facingMode:"environment"},{fps:10,qrbox:{width:300,height:110}},function(txt){var n=Date.now();if(txt===camLast&&n-camT<3000)return;camLast=txt;camT=n;handleScan(txt)})}
async function stopCam(){try{if(camObj){await camObj.stop();camObj.clear()}}catch(e){}camObj=null;var o=$("camov");if(o)o.style.display="none"}

LT=function(){return[["books","Books"],["scan","Scan desk"],["loans","Borrowers"],["fines","Fines"],["reqs","Requests ("+openReqs().length+")"],["ret","Returns ("+nPendingRet()+")"],["pick","Borrow requests ("+pickups.filter(function(x){return x.s==="pending"||x.s==="ready"}).length+")"],["dem","Demand"],["add","Add / import"],["stock","Stock-take"],["log","History"]]};
var _lib5=librarian;
librarian=function(){
  if(tab==="scan")return'<h1>Librarian desk</h1><p class="sub">Scan copy barcodes to return, issue or audit a shelf.</p>'+tabs(LT())+tgCard()+scanTab();
  var o=_lib5();if(tab==="ret"||tab==="pick"||tab==="dem")return o;
  if(tab==="books")o=o.replace('<div class="stats">',tgCard()+'<div class="stats">');
  return o.replace('<button class="tab" data-tab="ret">','<button class="tab" data-tab="scan">Scan desk</button><button class="tab" data-tab="ret">')};

var _render5=render;
render=function(){_render5();
  if(role==="student"&&tab==="find")showRecs();
  if(role==="lib"&&tab==="dem"&&!prof)loadRecStats();
  if(role==="lib"&&tab==="scan"){var i=$("scin");if(i&&document.activeElement!==i)i.focus()}};

document.addEventListener("keydown",function(e){if(e.target.id==="scin"&&e.key==="Enter"){e.preventDefault();var v=e.target.value.trim();e.target.value="";if(v)handleScan(v)}});
document.addEventListener("click",function(e){var t=e.target.closest("button");if(!t)return;var a=t.dataset.act;
  if(t.dataset.sc){scMode=t.dataset.sc;scSet={};scLog=[];render();return}
  if(a==="tgopen")window.open("https://t.me/"+TG_BOT+"?start="+encodeURIComponent(mySet?mySet.link_code:""),"_blank");
  else if(a==="tglink")supabaseClient.functions.invoke("telegram",{body:{action:"link"}}).then(function(r){if(r.error)throw r.error;if(r.data&&r.data.linked){return refreshSettings().then(function(){render();toast("Telegram connected")})}toast("Not found yet. Open the bot chat, press Start, then tap Done again.")}).catch(er);
  else if(a==="scam")startCam().catch(function(x){toast(x.message||"Camera unavailable")});
  else if(a==="camclose")stopCam();
  else if(a==="afin")finishAudit().catch(er);
  else if(a==="plabels")printLabels()});

/* ===== v5: Telegram for students ===== */

/* 1. Connected card gets a Disconnect button */
var _tgCard5=tgCard;
tgCard=function(){
  var h=_tgCard5();
  if(mySet&&mySet.linked)h=h.replace('</p></div>','</p><button class="b" style="margin:10px 0 0" data-act="tgunlink">Disconnect Telegram</button></div>');
  return h};

/* 2. Students who have not linked yet see the Connect card at the top of "Find a book" */
var _stu6=student;
student=function(){var h=_stu6();
  if(tab==="find"&&mySet&&!mySet.linked)h=h.replace('<div class="row"><button class="chip','<div style="margin-bottom:14px">'+tgCard()+'</div><div class="row"><button class="chip');
  return h};

/* 3. Disconnect */
document.addEventListener("click",function(e){var t=e.target.closest("button");if(!t||t.dataset.act!=="tgunlink")return;
  if(!confirm("Disconnect Telegram from your library account?"))return;
  supabaseClient.functions.invoke("telegram",{body:{action:"unlink"}})
    .then(function(r){if(r.error)throw r.error;return refreshSettings()})
    .then(function(){render();toast("Telegram disconnected")}).catch(er)});

/* 4. When the librarian acts in the web app, tell the student on Telegram too */
var _dbRpc6=dbRpc;
dbRpc=async function(name,args){var out=await _dbRpc6(name,args),ev=null;
  if(role==="lib"){
    if(name==="set_pickup_ready")ev={event:"pickup_ready",id:args.p_id};
    else if(name==="decide_return")ev={event:"return_decided",id:args.p_request_id};
    else if(name==="mark_fine_paid")ev={event:"fine_paid",id:args.p_fine_id};
    else if(name==="handle_book_request")ev={event:"request_handled",id:args.p_request_id}}
  if(ev)supabaseClient.functions.invoke("telegram",{body:Object.assign({action:"notify_user"},ev)}).catch(function(){});
  return out};

/* ===== v6: tell the librarian on Telegram when a student requests from the website ===== */
var _dbRpc7=dbRpc;
dbRpc=async function(name,args){var out=await _dbRpc7(name,args);
  if(role==="student"){
    var ev=name==="create_pickup"?"pickup":name==="create_book_request"?"book_request":null;
    if(ev)supabaseClient.functions.invoke("telegram",{body:{action:"student_event",event:ev}}).catch(function(){})}
  return out};

render();
