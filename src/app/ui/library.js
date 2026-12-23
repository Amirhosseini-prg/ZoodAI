'use strict';
let indexRows=[],idxError='',libraryId='',older=null,shown=[],libSearch='',bucket='all',librarySeq=0,libScroll=0,lastIndex=0,loadingPage=false;
const dateFmt=new Intl.DateTimeFormat('fa-IR',{month:'short',day:'numeric',year:'numeric'});
const localDate=s=>s?dateFmt.format(new Date(s*1000)):'';
const matches=(x,q)=>normalize([x.title,x.cwd,x.section].join(' ')).includes(normalize(q));
function recentList(){
 if(!$('#recentCodex'))return;
 const q=$('#find').value;
 update($('#recentCodex'),indexRows.filter(x=>!x.archived&&matches(x,q)).slice(0,30).map(x=>'<button class="localRecent '+(libraryId===x.id&&view==='codex'?'current':'')+'" title="'+esc(englishTitle(x.title))+'" data-act="openCodex" data-id="'+esc(x.id)+'">'+icon('message-square')+'<span dir="auto">'+esc(x.title)+'</span></button>').join('')+(idxError?'<button class="sub" data-act="reloadCodex">Retry</button>':''))
}
async function refreshLocal(force=false){
 const seq=++lastIndex;
 const reload=$('#libReload');if(force&&reload)reload.classList.add('spin');
 try{
  const data=await api('codexIndex');
  if(seq!==lastIndex)return;
  indexRows=data;idxError='';
  if($('#codexCount'))if($('#codexCount'))$('#codexCount').textContent=num(data.length);recentList();if(typeof historyList==='function')historyList();window.chrome?.webview?.postMessage('count='+data.length);
  if(view==='codex'&&libraryId&&force){await readLocal(false)}
  else if(view==='codex'&&!libraryId)drawIndex();
 }catch(e){
  if(seq!==lastIndex)return;
  idxError=e.message;if($('#codexCount'))if($('#codexCount'))$('#codexCount').textContent='!';recentList();if(typeof historyList==='function')historyList();
  if(view==='codex'&&!libraryId)drawIndex();if(force)toast(e.message)
 }finally{if(reload)reload.classList.remove('spin')}
}
function drawIndex(){
 if(!$('#libraryList'))return;
 const filtered=indexRows.filter(x=>(bucket==='all'||(bucket==='archive'?x.archived:!x.archived))&&matches(x,libSearch));
 const archived=indexRows.filter(x=>x.archived).length;
 update($('#libBuckets'),[['all','All',indexRows.length],['current','Current',indexRows.length-archived],['archive','Archived',archived]].map(([id,label,n])=>'<button class="'+(bucket===id?'selected':'')+'" data-bucket="'+id+'">'+label+'<small>'+num(n)+'</small></button>').join(''));
 const groups=new Map();for(const x of filtered){const g=x.section||shortPath(x.cwd)||'Unnamed project';if(!groups.has(g))groups.set(g,[]);groups.get(g).push(x)} const body=[...groups].map(([g,rows])=>'<section class="libGroup"><div class="libGroupHead"><span>'+icon('folder')+esc(g)+'</span><small>'+num(rows.length)+' chats</small></div><div class="libGrid">'+rows.map(x=>'<button data-act="openCodex" data-id="'+esc(x.id)+'" class="librow"><i>'+icon(x.archived?'archive':x.pinned?'pin':'message-square-text')+'</i><div><strong dir="auto">'+esc(englishTitle(x.title||'Untitled'))+'</strong><small dir="ltr" title="'+esc(x.cwd)+'">'+esc(localDate(x.updated))+'</small></div><time>'+esc(localDate(x.updated))+'</time></button>').join('')+'</div></section>').join(''); update($('#libraryList'),(idxError?'<p>'+esc(idxError)+'</p>':'')+(body||'<p>'+(lastIndex&&!idxError&&!indexRows.length&&$('#codexCount').textContent==='…'?'Reading history…':idxError?'':'Chatیی پیدا نشد.')+'</p>'))
}
function drawLibrary(){
 librarySeq++;loadingPage=false;
 work.innerHTML='<div class="panehead"><h2>Codex chats</h2><span class="localChip">'+icon('hard-drive')+'Local</span><button class="icon end" title="Refresh" id="libReload" data-act="reloadCodex">'+icon('refresh-cw')+'</button></div><div class="librarySearch">'+icon('search')+'<input id="libQuery" placeholder="Searchی Title، پروژه یا مسیر…" autocomplete="off"></div><div id="libBuckets"></div><section id="libraryList"></section>';
 $('#libQuery').value=libSearch;
 $('#libQuery').oninput=e=>{libSearch=e.target.value;libScroll=0;drawIndex();$('#libraryList').scrollTop=0};
 $('#libBuckets').onclick=e=>{const b=e.target.closest('button[data-bucket]');if(b){bucket=b.dataset.bucket;libScroll=0;drawIndex();$('#libraryList').scrollTop=0}};
 libraryId='';shown=[];drawIndex();$('#libraryList').scrollTop=libScroll;recentList();refreshLocal()
}
async function showLocal(id){
 if(!leaveEditor())return;
 const x=indexRows.find(t=>t.id===id);if(!x)return refreshLocal(true);
 if($('#libraryList'))libScroll=$('#libraryList').scrollTop;
 if(view!=='codex')await page('codex');
 document.body.classList.remove('opened');
 libraryId=id;renderDesk(row());shown=[];older=null;loadingPage=false;recentList();
 work.innerHTML='<div class="panehead localHead"><button class="icon" data-act="backCodex" title="Back to chats">'+icon('arrow-right')+'</button><div><strong dir="auto">'+esc(x.title)+'</strong><small dir="ltr" title="'+esc(x.cwd)+'">'+esc(x.cwd||'Codex')+'</small></div><button class="icon end" title="Refresh messages" id="libReload" data-act="reloadCodex">'+icon('refresh-cw')+'</button><button class="primary continueBtn" data-act="continueCodex" data-id="'+esc(x.id)+'">Continue in ZoodAI</button></div><section id="localFeed"><div id="localBody"></div></section><div class="localFooter">'+icon('shield-check')+'This local Codex copy is read-only. Continue to open this thread live.</div>';
 await readLocal(false)
}
function localMessage(m,i){
 const ai=m.role==='assistant';
 const html=ai?DOMPurify.sanitize(marked.parse(m.text||'',{breaks:true}),{ALLOWED_TAGS:['p','b','strong','em','del','pre','code','blockquote','ul','ol','li','h1','h2','h3','h4','h5','h6','hr','br','table','thead','tbody','tr','th','td','a'],ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false}):esc(m.text);
 const media=mediaAttachment(m);return '<article class="localMessage '+(ai?'answer':'question')+'"><div class="byline">'+(ai?'Codex':'You')+'<button class="icon" title="Copy text" data-act="localCopy" data-id="'+i+'">'+icon('copy')+'</button></div><div dir="auto" class="msg">'+media+html+'</div></article>'
}
async function readLocal(more){
 if(view!=='codex'||!libraryId||loadingPage)return;
 loadingPage=true;
 const gen=++librarySeq,id=libraryId,el=$('#localBody'),pane=$('#localFeed');
 if(!more)el.innerHTML='<div class="loadingLocal"><i class="pulse"></i>Reading messages…</div>';
 try{
  const r=await api('codexRead',{id,before:more?older:null});
  if(view!=='codex'||gen!==librarySeq||id!==libraryId)return;
  const oldHeight=pane.scrollHeight,oldTop=pane.scrollTop;
  older=r.next;
  const old=more?shown.length:0;
  if(!more){el.innerHTML='';shown=[]}
  el.querySelector('.moreLocal')?.remove();
  el.insertAdjacentHTML('afterbegin',(older!==null?btn('moreCodex','Older messages','sub moreLocal'):'')+r.messages.map((m,i)=>localMessage(m,old+i)).join(''));
  shown.push(...r.messages);
  if(!shown.length)el.innerHTML='<p class="loadingLocal">No messages were found for this title in local Codex history.</p>';
  pane.scrollTop=more?oldTop+pane.scrollHeight-oldHeight:pane.scrollHeight
 }catch(e){if(gen===librarySeq){if(!more)el.textContent=e.message;else toast(e.message)}}
 finally{if(gen===librarySeq)loadingPage=false}
}
async function continueCodex(id){
 const x=indexRows.find(t=>t.id===id);
 if(!x)return;
 const b=document.querySelector('.continueBtn');if(b)b.disabled=true;
 try{
  const data=await api('continueCodex',{id},3);
  rooms[3]=data;navigate(3);attachment();libraryId='';view='chat';document.body.dataset.page='chat';
  document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('chosen',el.dataset.page==='chat'));
  work.hidden=true;feed.hidden=false;input.value='';drafts[3]='';render();toast(data.forkedFrom?'Codex Loading  استفاده بود. Live continuation opened with the same context':'The Codex chat is ready to continue');
 }catch(e){toast(e.message)}finally{if(b)b.disabled=false}
}
refreshLocal();
setInterval(()=>{if(!document.hidden)refreshLocal()},18000);
window.addEventListener('focus',()=>{if(view==='codex'&&!libraryId)refreshLocal()});


