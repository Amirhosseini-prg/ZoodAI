'use strict';
if(window.chrome?.webview){
 const host=window.chrome.webview;
 const lights=$('.lights');
 lights.removeAttribute('aria-hidden');
 for(const action of ['Close','Minimize','Maximize']){
  const b=document.createElement('button');
  b.title=action;b.setAttribute('aria-label',action);
  b.onclick=()=>{if(action!=='Close'||leaveEditor())host.postMessage('window'+action)};
  lights.append(b);
 }
 const moveLights=()=>{const dest=$('aside').offsetWidth?$('.brand'):$('header');if(lights.parentNode!==dest)dest.prepend(lights)};
 new ResizeObserver(moveLights).observe($('aside'));moveLights();
 for(const [i,edge] of ['w','e','n','nw','ne','s','sw','se'].entries()){
  const handle=document.createElement('div');
  handle.className='resizeEdge '+edge;
  handle.style.cursor=edge+'-resize';
  handle.onmousedown=e=>{if(e.button===0)host.postMessage('windowResize:'+(10+i))};
  document.body.appendChild(handle)
 }
 let drag=null;
 document.addEventListener('mousedown',e=>{
  drag=null;
  if(e.button!==0||!e.target.closest('header,.brand')||e.target.closest('button,input,select'))return;
  if(e.detail===2)host.postMessage('windowMaximize');
  else drag=[e.clientX,e.clientY]
 });
 document.addEventListener('mousemove',e=>{
  if(drag&&(e.buttons&1)&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>=3){
   drag=null;host.postMessage('windowDrag')
  }
 });
 document.addEventListener('mouseup',()=>drag=null)
}
const panelButton=$('#panelToggle');
function setPanel(open){
 document.body.classList.toggle('detailsOpen',open);
 panelButton.setAttribute('aria-expanded',String(open));
 panelButton.innerHTML=icon(open?'panel-right-close':'panel-right-open');
}
const wideDesk=matchMedia('(min-width:1120px)');
setPanel(false);
panelButton.onclick=()=>setPanel(!document.body.classList.contains('detailsOpen'));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.querySelector('dialog[open]'))setPanel(false)
});
let panelTask='';
document.querySelectorAll('nav button').forEach(b=>b.title=b.textContent.trim());
function taskNeighbours(r){
 const local=document.body.dataset.page==='codex'&&libraryId;
 const list=local||!r.list.length?(typeof indexRows==='undefined'?[]:indexRows.filter(x=>!x.archived)):r.list;
 const at=list.findIndex(x=>x.id===(local||r.selected));
 return {prevTask:list[at+1],nextTask:list[at-1],action:local||!r.list.length?'openCodex':'select'}
}
for(const key of ['prevTask','nextTask']){
 $('#'+key).onclick=()=>{
  const choices=taskNeighbours(rooms[active]);
  if(choices[key])act(choices.action,active,choices[key].id).catch(e=>toast(e.message))
 }
}
function renderDesk(r){
 const choices=taskNeighbours(r);
 for(const key of ['prevTask','nextTask'])$('#'+key).disabled=!choices[key];

 const task=JSON.stringify([active,r.selected,r.cwd]);
 if(task!==panelTask){panelTask=task;setPanel(false)}

 const localTitle=document.body.dataset.page==='codex'&&libraryId&&indexRows.find(x=>x.id===libraryId)?.title;
 const title=localTitle||r.list.find(x=>x.id===r.selected)?.title||r.messages.find(m=>m.role==='user')?.text||'New Task';
 $('#taskTitle').textContent=$('#taskTitle').title=title.slice(0,200);
 update($('#folderChip'),icon('folder')+'<span>'+esc(projectName())+'</span>');
 input.placeholder=r.messages.length?'Ask for follow-up changes':'Write code, explore a project, or type / for commands…';
}
function renderChanges(r){
 const tools=r.messages.filter(m=>m.role==='tool'),files=new Map();
 let plus=0,minus=0;
 for(const m of tools){
  if(m.kind!=='fileChange'||m.status!=='completed')continue;
  let file;
  for(const line of (m.text||'').split('\n')){
   if(line.startsWith('--- ')){
    const path=line.slice(4).trim();
    if(!files.has(path))files.set(path,{plus:0,minus:0,id:m.id});
    file=files.get(path);file.id=m.id;
   }else if(file&&line.startsWith('+')&&!line.startsWith('+++ ')){file.plus++;plus++}
   else if(file&&line.startsWith('-')){file.minus++;minus++}
  }
 }
 const counts=(a,b)=>'<span class="delta">+'+a+' <em>−'+b+'</em></span>';
 const done=tools.filter(m=>m.status==='completed').length;
 const goal=r.messages.find(m=>m.role==='user')?.text||$('#taskTitle').textContent;
 const rows=tools.slice(-8).map(m=>{
  const ok=m.status==='completed',live=m.status==='inProgress';
  return '<button class="step '+(ok?'done':live?'live':'failed')+'" data-log="'+esc(m.id)+'">'+icon(ok?'circle-check':live?'loader-circle':'circle-stop')+'<span dir="auto">'+esc((m.command||m.label||'').slice(0,120))+'</span></button>'
 }).join('');
 const total=counts(plus,minus);
 update($('#inspector'),'<div>Workspace</div><button id="review">'+icon('file-text')+'Chat changes'+total+'</button><button id="browseProject">'+icon('folder-open')+'<span>'+esc(projectName())+'</span></button><hr>Goal<p dir="auto">'+esc(goal.slice(0,240)||'New Task')+'</p><small>'+done+'/'+tools.length+' actions completed</small><hr>Progress'+(rows||'<p>No tool activity yet</p>'));
 if(files.size){
  const card=document.createElement('section');card.className='changes';
  card.innerHTML='<strong>'+files.size+' file'+(files.size===1?'':'s')+' changed '+total+'</strong>'+Array.from(files,([path,f])=>'<button data-log="'+esc(f.id)+'" title="'+esc(path)+'">'+fileGlyph(path)+'<span>'+esc(shortPath(path))+'</span>'+counts(f.plus,f.minus)+'</button>').join('');
  $('#messages').append(card);
 }
 $('#review').disabled=!files.size;
 $('#review').onclick=()=>{if(!wideDesk.matches)setPanel(false);$('.changes')?.scrollIntoView({block:'center'})};
 $('#browseProject').onclick=()=>page('files').catch(e=>toast(e.message));
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-log]');
 if(!button)return;
 const log=Array.from(document.querySelectorAll('#messages details')).find(x=>x.dataset.key===button.dataset.log);
 if(log){const group=log.closest('.toolGroup');if(group)group.open=true;if(!wideDesk.matches)setPanel(false);log.open=true;log.scrollIntoView({block:'center'})}
});
