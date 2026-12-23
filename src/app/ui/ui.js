'use strict';
const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>icons[n]||'',num=x=>Number(x).toLocaleString('en-US'),tone=i=>'var(--'+['a','b','c','accent'][i%4]+')',name=i=>i===3?'Codex Local':'Account '+num(profileNumber(i));
const profileNumber=i=>i<3?i+1:i;
const profileSlots=()=>rooms.map((_,i)=>i).filter(i=>i!==3);
const englishTitle=x=>x;
const key=location.hash.slice(1)||sessionStorage.trio;sessionStorage.trio=key;history.replaceState(null,'','/');
const modal=$('#modal'),input=$('#input'),feed=$('#feed');
let active=0,rooms=[0,1,2,3].map(()=>({starting:true,list:[],models:[],messages:[]})),serial=0,renderId='',toastId,dialogType='',dialogI=0;
let drafts=['','','',''],files=[null,null,null,null],models=['','','',''],efforts=['','','',''],sending=[false,false,false,false];
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
function art(){
 const ctx=$('canvas').getContext('2d');
 ctx.scale(2,2);
 const g=ctx.createLinearGradient(145,32,234,146);
 ['#d0e8ff','#719afc','#7de4ed','#b5ffed'].forEach((x,i)=>g.addColorStop(i/3,x));
 ctx.lineCap='round';
 for(let i=0;i<44;i++){
  const n=i/43;
  ctx.strokeStyle=g;ctx.lineWidth=.93;ctx.globalAlpha=.26+.64*Math.cos(n*4)**2;
  ctx.beginPath();ctx.moveTo(143+n*17,39+n*19);
  ctx.bezierCurveTo(184+n*9,33+n*20,261-26*n,24+22*n,240-31*n,54+14*n);
  ctx.lineTo(184-31*n,109+12*n);
  ctx.bezierCurveTo(165-40*n,133+20*n,224-20*n,113+33*n,252-18*n,116+24*n);
  ctx.stroke();
 }
 ctx.globalAlpha=.97;for(let i=0;i<13;i++){ctx.beginPath();ctx.moveTo(219-i,82+i);ctx.lineTo(249-i,82+i);ctx.stroke()}
 for(let j=0;j<430;j++){
  const t=j*2.39996,r=12.5*Math.sqrt(j),x=198+Math.cos(t)*r,y=90+Math.sin(t)*r*.44;
  if(Math.abs(x-198)<70)continue;
  ctx.globalAlpha=.6*Math.max(0,1-r/208);ctx.fillStyle='#96baff';ctx.fillRect(x,y,1.3,1.3)
 }
}
art();
const systemTheme=matchMedia('(prefers-color-scheme: light)');
function appearance(){
 return document.body.dataset.theme||localStorage.theme||'system'
}
function applyTheme(mode=appearance()){
 const light=mode==='system'?systemTheme.matches:mode==='light';
 document.body.classList.toggle('light',light);
 document.documentElement.style.colorScheme=light?'light':'dark';
 $('#theme').innerHTML=icon(mode==='system'?'monitor':light?'sun':'moon');
 $('#theme').title='Appearance · '+mode;
 if($('#appearance'))$('#appearance').value=mode
}
function changeTheme(mode){
 document.body.dataset.theme=mode;localStorage.theme=mode;applyTheme(mode);saveAppearance()
}
systemTheme.addEventListener('change',()=>{if(appearance()==='system')applyTheme()});
applyTheme();
async function api(action,data={},i=active){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-ZoodAI':key},body:JSON.stringify({action,i,thread:rooms[i]?.selected,...data})});
 if(!res.ok)throw Error('Connection failed. برنامه را again باز کن.');
 const out=await res.json();if(out.error)throw Error(out.error);return out
}
function toast(t){
 clearTimeout(toastId);if(modal.open){const el=$('#dialogerror');if(el){el.textContent=t;return}}
 $('#toast').textContent=t;$('#toast').hidden=false;toastId=setTimeout(()=>$('#toast').hidden=true,4300)
}
function show(title,body,type='',i=active){
 $('#title').textContent=title;$('#content').innerHTML=body+'<div id="dialogerror" style="color:var(--bad);margin-top:8px"></div>';
 modal.dataset.kind=type;dialogType=type;dialogI=i;if(!modal.open)modal.showModal()
}
function label(w,i){
 const d=w?.windowDurationMins;
 if(d===10080)return 'Weekly';
 if(d)return d%60===0?num(d/60)+' hour window':num(d)+' minute window';
 return w?'Window '+num(i+1):['5 hour window','Weekly'][i]
}
function meter(w,j,full=false){
 const n=w?Math.min(100,Math.max(0,100-w.usedPercent)):null;
 const time=w?.resetsAt?new Date(w.resetsAt*1000).toLocaleString('en-US',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'Unknown';
 return '<div class="meter" title="Reset '+esc(time)+'"><div class="line">'+label(w,j)+'<b>'+(n==null?'—':num(n)+'%' )+'</b></div><div class="track"><div style="width:'+(n||0)+'%;'+(n!==null&&n<=10?'background:var(--bad)':'')+'"></div></div>'+(full?'<small>Reset '+esc(time)+'</small>':'')+'</div>'
}
function btn(action,title,cls='secondary',i=active,ic=''){return '<button data-act="'+action+'" data-i="'+i+'" class="'+cls+'">'+icon(ic)+esc(title)+'</button>'}
function update(el,html){if(el.__html!==html){el.innerHTML=html;el.__html=html}}
function projectForPath(cwd){
 if(!cwd||typeof projects==='undefined'||!Array.isArray(projects))return '';
 const path=String(cwd).replace(/^\\\\\?\\/,'').replace(/[\\/]+$/,'').toLowerCase();
 let best='';
 for(const project of projects){
  const root=String(project.dir||'').replace(/^\\\\\?\\/,'').replace(/[\\/]+$/,'').toLowerCase();
  if(root&&(path===root||path.startsWith(root+'\\')||path.startsWith(root+'/'))&&root.length>best.length)best=root;
 }
 return best?projects.find(x=>String(x.dir||'').replace(/^\\\\\?\\/,'').replace(/[\\/]+$/,'').toLowerCase()===best)?.name||'':''
}
function projectChats(){
 const groups=new Map();
 if(typeof indexRows==='undefined')return groups;
 for(const chat of indexRows.filter(x=>!x.archived)){
  const key=projectForPath(chat.cwd)||chat.section||shortPath(chat.cwd)||'Codex';
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(chat);
 }
 if(typeof projects!=='undefined'&&Array.isArray(projects)){
  const known=new Set(projects.map(x=>x.name)),fallback=groups.get('Codex')||[];
  for(const [key,rows] of [...groups])if(!known.has(key)&&key!=='Codex'){fallback.push(...rows);groups.delete(key)}
  if(fallback.length)groups.set('Codex',fallback);
 }
 return groups
}
let projectTreeOpen=new Set();
function taskTime(timestamp){
 if(!timestamp)return '';
 const minutes=Math.max(0,Math.floor((Date.now()-(timestamp>1e12?timestamp:timestamp*1000))/60000));
 return minutes<60?minutes+'m':minutes<1440?Math.floor(minutes/60)+'h':Math.floor(minutes/1440)+'d'
}
function renderProjectTree(){
 const el=$('#projects');if(!el||typeof projects==='undefined'||!Array.isArray(projects))return;
 const groups=projectChats(),activeCwd=rooms[active]?.cwd||'';
 if(!el.__treeBound){
  try{projectTreeOpen=new Set(JSON.parse(localStorage.projectTreeOpen||'[]'))}catch{}
  el.addEventListener('click',e=>{
   const head=e.target.closest('summary.projectTreeHead');
   if(!head)return;
   e.preventDefault();
   if(e.target.closest('button'))return;
   const d=head.parentElement;
   d.open=!d.open;
   if(d.open)projectTreeOpen.add(d.dataset.dir);else projectTreeOpen.delete(d.dataset.dir);
   try{localStorage.projectTreeOpen=JSON.stringify([...projectTreeOpen])}catch{}
  });
  el.__treeBound=true
 }
 if(!localStorage.projectTreeOpen&&activeCwd)projectTreeOpen.add(activeCwd);
 const html=projects.map((project,i)=>{
  const rows=groups.get(project.name)||[];
  const selected=project.dir===activeCwd;
  return '<details class="projectTree" data-dir="'+esc(project.dir)+'"><summary class="projectTreeHead '+(selected?'selected':'')+'"><span class="treeChevron">'+icon('chevron-right')+'</span>'+icon('folder-open')+'<span class="projectTreeName">'+esc(englishTitle(project.name))+'</span><small>'+num(rows.length)+'</small><button class="treeNew" data-act="newProjectChat" data-id="'+esc(project.dir)+'" title="New chat in project">'+icon('square-pen')+'</button><button class="treeOpen" data-act="chooseDir" data-id="'+esc(project.dir)+'" title="Open project">'+icon('external-link')+'</button></summary><div class="projectChats">'+(rows.length?rows.map(chat=>'<button class="projectChat '+(libraryId===chat.id||rooms[active]?.selected===chat.id?'current':'')+'" data-act="openCodex" data-id="'+esc(chat.id)+'" dir="auto">'+icon('message-square')+'<span>'+esc(englishTitle(chat.title||'Untitled'))+'</span><small>'+taskTime(chat.updated)+'</small></button>').join(''):'<div class="projectEmpty">No chats in this project yet</div>')+'</div></details>'
 }).join('');
 if(el.__treeHtml===html)return;
 const top=el.scrollTop;
 const template=document.createElement('template');
 template.innerHTML=html||'<div class="projectEmpty">No projects found</div>';
 const old=new Map([...el.children].map(d=>[d.dataset.dir,d]));
 let cursor=el.firstElementChild;
 for(const next of [...template.content.children]){
  let node=old.get(next.dataset.dir);
  if(!node||!next.dataset.dir)node=next;
  else{
   node.firstElementChild.className=next.firstElementChild.className;
   if(node.firstElementChild.innerHTML!==next.firstElementChild.innerHTML)node.firstElementChild.replaceWith(next.firstElementChild);
   if(node.lastElementChild.innerHTML!==next.lastElementChild.innerHTML)node.lastElementChild.replaceWith(next.lastElementChild)
  }
  if(node.dataset.dir)node.open=projectTreeOpen.has(node.dataset.dir);
  if(node!==cursor)el.insertBefore(node,cursor);
  cursor=node.nextElementSibling;
 }
 while(cursor){const n=cursor.nextElementSibling;cursor.remove();cursor=n}
 el.__treeHtml=html;el.scrollTop=top;

}
function historyList(){
 if(typeof recentList==='function')recentList();
 renderProjectTree();
 const r=rooms[active],q=$('#find').value.trim().toLowerCase(),groups=new Map();
 for(const x of r.list.filter(x=>[x.title,x.cwd,x.group].join(' ').toLowerCase().includes(q)).sort((a,b)=>Number(!!b.pin)-Number(!!a.pin))){const label=x.pin?'Pinned':x.group||shortPath(x.cwd)||'General';if(!groups.has(label))groups.set(label,[]);groups.get(label).push(x)}
 const accountRows=[...groups].map(([label,list])=>'<details open><summary>'+esc(englishTitle(label))+' <small>'+num(list.length)+'</small></summary>'+list.map(x=>'<div class="history '+(r.selected===x.id?'selected':'')+'"><button data-act="select" data-id="'+esc(x.id)+'" dir="auto">'+esc(englishTitle(x.title))+'</button><button class="icon" data-act="organize" data-id="'+esc(x.id)+'" title="Edit group">'+icon('ellipsis')+'</button></div>').join('')+'</details>').join('');
 const recent=typeof indexRows!=='undefined'?indexRows.filter(x=>!x.archived&&matches(x,q)).sort((a,b)=>(b.updated||0)-(a.updated||0)).slice(0,20):[];const recentHtml=recent.length?'<details class="recentChats" '+(q||!accountRows?'open':'')+'><summary>'+icon('clock')+'Recent chats <small>'+num(recent.length)+'</small></summary>'+recent.map(x=>'<button class="recentChat" data-act="openCodex" data-id="'+esc(x.id)+'" dir="auto">'+icon('message-square')+'<span>'+esc(englishTitle(x.title||'Untitled'))+'</span><small>'+esc(projectForPath(x.cwd)||x.section||shortPath(x.cwd)||'Codex')+'</small></button>').join('')+'</details>':'<div class="empty">'+icon('message-square')+'Recent chats will appear here</div>';update($('#history'),accountRows+recentHtml);
}
function mediaAttachment(m){
 const list=m.attachments||(m.attachment?[m.attachment]:[]);
 if(!list.length)return '';
 return '<div class="mediaGrid">'+list.map(filePreview).join('')+'</div>'
}
function filePreview(file){
 const title=esc(file.name||'Attachment');
 if(!file.dataUrl?.startsWith('data:image/'))return '<span class="fileAttachment">'+icon('file-text')+title+'</span>';
 return '<button class="chatAttachmentButton" data-act="openImage" data-name="'+title+'" title="'+title+'"><img class="chatAttachment" loading="lazy" src="'+esc(file.dataUrl)+'" alt="'+title+'"><span>Open image</span></button>'
}
function render(){
 renderExtensions();
 const r=rooms[active];
 const usage=r.limits?.find(Boolean);
 const percent=usage?Math.round(Math.max(0,Math.min(100,usage.usedPercent||0))):0;
 $('#usageRing').style.setProperty('--usage',percent);
 $('#composerUsage').title=usage?percent+'% used · View usage':'View account usage';
 renderAccounts();historyList();
 $('#lamp').className=r.mcp==null?'':r.mcp?'ready':'failed';
 renderNotice(r);
 $('#model span').textContent=models[active]||r.models.find(m=>m.default)?.id||'Codex';const effortLabels={'':'Default',low:'Low',medium:'Medium',high:'High',xhigh:'Max'};
 $('#effort span').textContent=effortLabels[efforts[active]]||efforts[active];
 const stop=r.busy&&!r.runningLocal;update($('#send'),icon(stop?'square':'arrow-up'));const participating=r.team?.running&&[r.team.leader,...r.team.members].some(a=>a.id===active);
 $('#send').title=participating?'Stop team':stop?'Stop':'Send message';
 if(participating)update($('#send'),icon('square'));
 studioRender(r);renderDesk(r);const has=r.messages.length>0||stop;document.body.classList.toggle('chat',has);feed.hidden=!has;
 const id=[active,r.selected,r.rev,stop,r.activity].join('|');
 if(renderId!==id){
  const fresh=!renderId.startsWith(active+'|'+r.selected+'|');
  const pin=fresh||feed.scrollHeight-feed.scrollTop-feed.clientHeight<48;
  const saved=pin?null:rememberFeed(feed);
  renderId=id;
  const opened=new Set([...document.querySelectorAll('#messages details[open]')].map(e=>e.dataset.key));
  if(fresh)opened.clear();
  const previous=$('#messages').querySelectorAll('.msg').length;
  $('#messages').innerHTML=r.messages.map((m,i)=>{
   if(m.role==='tool')return toolRow(m,opened.has(m.id));
   if(m.role!=='assistant')return '<div class="msg '+m.role+'"><div dir="auto">'+mediaAttachment(m)+esc(m.text||'')+'</div></div>';
   const html=DOMPurify.sanitize(marked.parse(m.text||'',{breaks:true}),{ALLOWED_TAGS:['p','b','strong','em','del','pre','code','blockquote','ul','ol','li','h1','h2','h3','h4','h5','h6','hr','br','table','thead','tbody','tr','th','td','a'],ALLOWED_ATTR:['href'],ALLOW_DATA_ATTR:false});
   return '<div class="msg assistant"><div dir="auto">'+mediaAttachment(m)+html+'</div><button data-act="copy" data-i="'+i+'" class="icon" title="Copy">'+icon('copy')+'</button></div>'
  }).join('')+(stop?'<div class="activity"><span class="pulse"></span><bdi>'+esc(r.activity)+'</bdi><time data-at="'+(r.since||Date.now())+'"></time></div>':'');
  document.querySelectorAll('.msg a').forEach(a=>{if(!/^https?:\/\//i.test(a.getAttribute('href')))a.removeAttribute('href');a.target='_blank';a.rel='noreferrer noopener'});
  const rendered=$('#messages').querySelectorAll('.msg');
  groupToolRuns($('#messages'),opened);
  if(!fresh&&rendered.length>previous)rendered[rendered.length-1]?.classList.add('arriving');
  renderChanges(r);
  if(pin)feed.scrollTop=feed.scrollHeight;else restoreFeed(feed,saved);
 }
}
async function sync(){
 const i=active,s=++serial,before=rooms;
 const data=await api('state',{rev:before[i].rev},i);if(s!==serial||i!==active)return;
 data.forEach((r,j)=>{
  if(!before[j]){
   before[j]={messages:[],console:[]};models[j]=efforts[j]=drafts[j]=consoleDraft[j]='';files[j]=null;sending[j]=false;reading[j]=0
  }
  if(!r.console)r.console=before[j].console||[];
  if(j!==i){r.rev=-1;r.messages=before[j].messages||[]}
  else if(!r.messages)r.messages=before[j].messages;
  if(r.account?.email!==before[j].account?.email){models[j]='';if(before[j].account){drafts[j]='';files[j]=null;if(j===active){input.value='';resize();attachment()}}}
  if(r.account&&!before[j].account&&before[j].pending)toast(name(j)+' connected');
 });
 rooms=data;render();
 if(!rooms[active].starting||rooms[active].account)document.body.classList.remove('booting')
}
async function poll(){
 try{await sync()}catch(e){document.body.classList.remove('booting');$('#notice').__html=null;$('#notice').textContent=e.message||'Connection lost. Reopen ZoodAI.'}
 setTimeout(poll,rooms.some(x=>x.busy||x.pending||x.starting)||sending.some(Boolean)?240:document.hidden?6000:1800)
}
function resize(){input.style.height='auto';input.style.height=input.scrollHeight+'px'}
function attachment(){
 const list=files[active]||[],area=$('#attachment');
 area.hidden=!list.length;
 area.innerHTML=list.map((file,n)=>'<div class="draftFile">'+filePreview(file)+'<button class="icon" title="Remove '+esc(file.name)+'" data-act="detach" data-id="'+n+'">'+icon('x')+'</button></div>').join('')
}
function addDraftFiles(i,items){
 const next=[...(files[i]||[]),...items];
 if(next.reduce((n,f)=>n+(f.size??new Blob([f.text||'']).size),0)>20*1024*1024)throw Error('Attachments must total 20 MB or less.');
 files[i]=next;
 if(active===i)attachment()
}
function navigate(i){
 if(view==='terminal'&&$('#cmd'))consoleDraft[active]=$('#cmd').value;
 drafts[active]=input.value;active=i;input.value=drafts[i];resize();attachment();$('#find').value='';$('#find').hidden=true;document.body.classList.remove('opened');
}
async function login(i){
 if(rooms[i].account)return;

 if(rooms[i].starting)throw Error('Wait a moment while connecting to Codex.');
 if(!leaveEditor())return;
 if(modal.open)modal.close();
 page('chat');navigate(i);const native=!!window.chrome?.webview;const win=native?null:window.open('about:blank','_blank');
 if(win)win.opener=null;
 try{
  const {url}=await api('login',{},i);
  if(win&&url){
   const watch=setInterval(()=>{
    if(!rooms[i]?.pending||win.closed){
     clearInterval(watch);
     if(win.closed&&rooms[i]?.pending)api('cancel',{},i).then(sync).catch(e=>toast(e.message))
    }
   },1200)
  }
  if(native){if(url)window.open(url,'_blank');}else if(win&&!win.closed)win.location.replace(url);
  else show('Sign in به '+name(i),'<p>Choose the account you want on the official OpenAI sign-in page.</p><a rel="noreferrer noopener" target="_blank" href="'+esc(url)+'">Open sign-in page</a>')
 }catch(e){win?.close();throw e}finally{await sync()}
}
function detail(i){
 const r=rooms[i],a=r.account;
 const body='<div class="details" style="--tone:'+tone(i)+'">'+(a?'<div dir="ltr">'+esc(a.email)+'</div><b>'+esc(a.planType)+'</b>':'This account is not signed in.')+'</div>'+
 (a?'<b>Remaining usage</b><div class="details" style="--tone:'+tone(i)+'">'+(r.limits?.map((w,j)=>meter(w,j,true)).join('')||'Usage information is unavailable.')+'</div>'+(r.updated?'<small>Last checked '+new Date(r.updated).toLocaleTimeString('en-US')+'</small>':'')+(r.limitError?'<p>The refresh failed. Previous values may be outdated.</p>':''):'<p>Sign in on the official OpenAI page. Choose the email for that subscription. Your draft will stay here.</p>')+
 (a?btn('refresh','Refresh Usage','secondary',i,'refresh-cw')+btn('confirmout','Sign out','danger',i,'log-out'):btn(r.pending?'cancel':'login',r.pending?'Cancel sign-in':'Sign in with ChatGPT','primary',i,'log-in'));
 show(name(i),body,'detail',i)
}
async function note(){
 const x=await api('note');
 show('Shared notes','<p>All accounts can read this note through MCP. Do not add private information or passwords.</p><textarea dir="auto" id="note" maxlength="18000" placeholder="Project summary, decisions, and next step…"></textarea><div class="details">'+rooms.map((r,i)=>'<div class="line">'+name(i)+'<span class="end" style="color:'+(r.mcp?'var(--ok)':'var(--muted)')+'">'+(r.mcp==null?'Checking':r.mcp?'MCP متصل':'Disconnected')+'</span></div>').join('')+'</div>'+btn('save','Save note','primary'));$('#note').value=x.text
}
async function send(){
 const i=active,r=rooms[i];
 if(r.team?.running&&[r.team.leader,...r.team.members].some(a=>a.id===i)){
  if(input.value.trim())return teamDialog();
  await api('stopTeam');return
 }
 if(isCommand(input.value)){await composerCommand();return}
 if(r.runningLocal)throw Error('فرمان ترمینال هنوز در حال اجراست.');if(r.busy){await api('stop');return}
 if(sending[i])return;
 if(!r.account){if(r.pending)return login(i);detail(i);return}
 if(reading[i])throw Error('Please wait for the attachments to finish loading.');
 const f=files[i]||[],draft=input.value;
 const text=draft.trim().replace(/^\/\//,'/')+f.filter(x=>x.text!=null).map(x=>'\n\n--- file '+x.name+' ---\n'+x.text).join('');
 const attachments=f.filter(x=>x.dataUrl);
 if(f.reduce((n,x)=>n+(x.size??new Blob([x.text||'']).size),0)>20*1024*1024)throw Error('Attachments must total 20 MB or less.');
 if(!text&&!attachments.some(x=>x.type.startsWith('image/'))){input.focus();if(f.length)toast('Add a message with this file.');return}
 if(text.length>20000000)throw Error('This message exceeds 20 million characters.');
 const picks=selectedExtensions();sending[i]=true;drafts[i]='';input.value='';files[i]=null;attachment();resize();
 try{await api('send',{text,attachments,extensions:picks.map(x=>x.id),model:models[i],effort:efforts[i],cwd:r.cwd,full:r.full,thread:r.selected},i);picks.length=0;renderExtensions()}
 catch(e){
  if(r.account?.email!==rooms[i].account?.email)throw e;
  drafts[i]=draft+(draft&&drafts[i]?'\n':'')+drafts[i];
  files[i]=[...f,...(files[i]||[])];
  if(active===i){input.value=drafts[i];resize();attachment()}
  throw e
 }
 finally{sending[i]=false;await sync()}
}
function closeInlineMenu(){document.querySelectorAll('.inlineMenu').forEach(x=>x.remove())}
function inlineMenu(kind,items){
 const wasOpen=$('.inlineMenu.'+kind);
 closeInlineMenu();
 if(wasOpen)return;
 const box=document.createElement('div'),isModel=kind==='model';
 box.className='inlineMenu liquidGlass '+kind;
 box.innerHTML=items.map((x,j)=>{
  const checked=x.id===(isModel?models:efforts)[active];
  return '<button data-act="'+(isModel?'pick':'pickEffort')+'" title="'+esc(x.id)+'" data-i="'+j+'"><span>'+esc(x.name||x.id)+'</span>'+(checked?icon('check'):'')+'</button>'
 }).join('');
 $('#composer').appendChild(box);
 requestAnimationFrame(()=>box.classList.add('open'))
}
function usageInline(){const existing=document.querySelector('.inlineUsageMenu');if(existing){closeInlineMenu();return}closeInlineMenu();const r=rooms[active],left=w=>w?Math.max(0,Math.round(100-(w.usedPercent||0))):null,limits=r.limits||[];const box=document.createElement('div');box.className='inlineMenu inlineUsageMenu liquidGlass open';box.innerHTML='<div class="inlineUsageTitle"><b>'+name(active)+'</b><small>Selected account usage</small></div><div class="inlineUsageRow"><span>5-hour limit</span><strong>'+(left(limits[0])==null?'—':left(limits[0])+'% left')+'</strong></div><div class="inlineUsageBar"><i style="width:'+(left(limits[0])||0)+'%"></i></div><div class="inlineUsageRow"><span>Weekly limit</span><strong>'+(left(limits[1])==null?'—':left(limits[1])+'% left')+'</strong></div><div class="inlineUsageBar"><i style="width:'+(left(limits[1])||0)+'%"></i></div><button data-act="quick" data-id="usage">All accounts</button>';$('#composer').appendChild(box)}
async function act(a,i,id,extra){
 switch(a){
 case 'sidebar':document.body.classList.toggle(innerWidth<=780?'opened':'collapsed');return;
 case 'theme':changeTheme(document.body.classList.contains('light')?'dark':'light');return;
 case 'switch':hideAccounts();closeInlineMenu();if(i===3&&!rooms[3].cwd)return nativeNew(rooms[active].cwd);if(!leaveEditor())return;await page('chat');navigate(i);await sync();return;
 case 'detail':detail(i);return;
 case 'team':return teamDialog();
 case 'addAccount':return addAccount();
 case 'settings':accountSettings();return;
 case 'refresh':
  if($('#refresh'))$('#refresh').classList.add('spin');
  try{await api('refresh');await sync();if(modal.open&&dialogType==='detail')detail(dialogI);else toast('Account usage refreshed')}finally{if($('#refresh'))$('#refresh').classList.remove('spin')}return;
 case 'login':await login(i);return;
 case 'cancel':modal.close();await api('cancel',{},i);break;
 case 'confirmout':show('Sign out of '+name(i),'خروج فقط مربوط به همین پروفایل در ZoodAI است. Chatsی Local برای Sign in Next با همین Account باقی می‌مونن.'+btn('logout','خروج','danger',i));return;
 case 'logout':await api('logout',{},i);modal.close();break;
 case 'close':modal.close();return;
 case 'new':case 'select':if(active===3)return id?continueCodex(id):nativeNew(rooms[3].cwd);if(!leaveEditor())return;await page('chat');await api('select',{id:id||null});document.body.classList.remove('opened');input.focus();break; case 'newProjectChat':if(active===3)return nativeNew(id);if(!leaveEditor())return;await api('chooseFolder',{path:id});await api('select',{id:null});document.body.classList.remove('opened');await sync();await loadProjects();await page('chat');input.focus();break;
 case 'remove':show('Remove from list','This chat will be removed from the ZoodAI list. Internal Codex files will not be deleted.'+btn('delete','Remove from list','danger'));$('#content button').dataset.id=id;return;
 case 'delete':await api('remove',{id});modal.close();break;
 case 'extensions':return catalog('skills');
 case 'commands':openCommands();return;
 case 'quick':return dispatchCommand(id);
 case 'usageInline':usageInline();return;
 case 'openImage':openImage(extra?.image||id,extra?.name||'Image');return;
 case 'search':foldSection('history',true);$('#find').hidden=!$('#find').hidden;$('#find').value='';$('#find').focus();historyList();return;
 case 'note':await note();return;
 case 'save':await api('save',{text:$('#note').value});modal.close();toast('Shared note saved');return;
 case 'file':$('#file').click();return;
 case 'detach':files[active]?.splice(Number(id),1);attachment();return;
 case 'models':{
  const r=rooms[active];if(!r.account){detail(active);return}
  inlineMenu('model',[{id:'',name:'Codex default'},...r.models]);return
 }
 case 'pick':{const opts=[{id:'',name:'Codex default'},...rooms[active].models];models[active]=opts[i]?.id||'';document.querySelector('.inlineMenu')?.remove();render();return;}
 case 'efforts':{const opts=[['','Default'],['low','Low'],['medium','Medium'],['high','High'],['xhigh','Max']];inlineMenu('effort',opts.map(x=>({id:x[0],name:x[1]})));return}
 case 'pickEffort':{const opts=['','low','medium','high','xhigh'];efforts[active]=opts[i]??'';document.querySelector('.inlineMenu')?.remove();render();return;}
 case 'copy':await navigator.clipboard.writeText(rooms[active].messages[i].text);toast('Copied');return;
 case 'send':{
  const team=row().team;
  if(team?.running&&[team.leader,...team.members].some(a=>a.id===active)){await api('stopTeam');return}
  await send();return
 }
 default:return studioAction(a,id);
 }
 await sync()
}

document.addEventListener('pointerdown',e=>{if(!e.target.closest('.inlineMenu,#effort,#model,#composerUsage'))closeInlineMenu()});
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-act]');if(!t)return;
 act(t.dataset.act,Number(t.dataset.i??active),t.dataset.id,{image:t.querySelector("img.chatAttachment")?.src,name:t.dataset.name}).catch(e=>toast(e.message))
});
const reading=[0,0,0,0];
async function readAttachment(f){
 const binary=!!f.type&&!/^text\//i.test(f.type)&&!/\.(txt|md|js|ts|py|lua|json|css|html|csv|xml|log|sql|yaml|toml|ini|cfg|conf)$/i.test(f.name);
 const file={name:f.name,size:f.size,type:f.type||'text/plain'};
 if(binary){
  file.dataUrl=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(Error('Could not read '+f.name));
   reader.readAsDataURL(f)
  })
 }else{
  file.text=await f.text();
  if(file.text.includes('\0'))throw Error('Unsupported binary file: '+f.name)
 }
 return file
}
async function attachFiles(selection,i=active){
 const incoming=Array.from(selection);
 if(!incoming.length)return;
 if(incoming.reduce((size,f)=>size+f.size,0)>20*1024*1024)return toast('Attachments must total 20 MB or less.');
 const owner=rooms[i].account?.email;
 reading[i]++;
 try{
  const loaded=await Promise.all(incoming.map(readAttachment));
  if(owner===rooms[i].account?.email)addDraftFiles(i,loaded)
 }catch(e){toast(e.message)}
 finally{reading[i]--}
}
$('#file').onchange=e=>{attachFiles(e.target.files);e.target.value=''};
const composer=$('#composer');
composer.addEventListener('dragover',e=>{e.preventDefault();composer.classList.add('dragging')});
composer.addEventListener('dragleave',e=>{if(!composer.contains(e.relatedTarget))composer.classList.remove('dragging')});
composer.addEventListener('drop',e=>{
 e.preventDefault();composer.classList.remove('dragging');attachFiles(e.dataTransfer.files)
});
document.addEventListener('paste',e=>{
 if(e.clipboardData?.files?.length&&!document.querySelector('dialog[open]')){
  e.preventDefault();attachFiles(e.clipboardData.files)
 }
});
input.oninput=()=>{drafts[active]=input.value;resize()};
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if((!rooms[active].busy||isCommand(input.value))&&!e.repeat)send().catch(e=>toast(e.message))}};
$('#find').oninput=historyList;
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeInlineMenu();if(e.ctrlKey&&e.code==='KeyK'&&!document.querySelector('dialog[open]')){e.preventDefault();act('new',active).catch(e=>toast(e.message))}});
modal.onclick=e=>{if(e.target===modal&&e.clientX!==0){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}};









