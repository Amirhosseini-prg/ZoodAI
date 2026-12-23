'use strict';
const shortPath=path=>path?.split(/[\\/]/).filter(Boolean).pop()||'';
const row=()=>rooms[active],work=$('#workspace');
const pathButton=(x,n)=>'<button class="project '+(x.dir===row().cwd?'here':'')+'" data-act="chooseDir" data-id="'+esc(x.dir)+'" title="'+esc(x.dir)+'">'+icon(x.source==='codex'?'folder-code':x.source==='custom'?'folder':'folder-open')+'<span dir="auto">'+esc(englishTitle(x.name))+'</span>'+(n?'<small class="end">'+(x.source==='custom'?'Local':'Codex')+'</small>':'')+'</button>';
let projects=[],view='chat',browse='',offset=0,queryFile='',kind='',epoch=0,preview=null,lastView='',consoleDraft=['','','',''],previous='',shell='powershell';
const projectName=()=>projects.find(x=>x.dir===row().cwd)?.name||shortPath(row().cwd)||'Select a project';
const clockText=t=>{const secs=Math.max(0,Math.floor((Date.now()-t)/1000));return Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')};
const clockTick=()=>document.querySelectorAll('time[data-at]').forEach(t=>t.textContent=clockText(+t.dataset.at));
setInterval(clockTick,1000);
function toolRow(m,open=false){
 const live=m.status==='inProgress',failed=['declined','failed','interrupted'].includes(m.status);
 const change=m.kind==='fileChange',run=m.kind==='commandExecution';
 const glyph=live?'loader-circle':change?'pencil':run?'square-terminal':m.kind==='webSearch'?'search':'circle-check';
 const name=live?m.label:change?'Updated':run?'Ran':m.kind==='webSearch'?'Explored':m.label;
 const command=change?String(m.command||'').split(', ').map(path=>fileGlyph(path)+esc(shortPath(path))).join(' , '):esc(m.command);
 const seconds=m.duration==null?'':(m.duration/1000).toFixed(1)+'s';
 return '<details class="log '+(live?'running':failed?'bad':'')+'" data-key="'+esc(m.id)+'" '+(open?'open':'')+'><summary><i>'+icon(glyph)+'</i><b>'+esc(name)+'</b><span class="'+(change?'fileNames':'')+'" dir="ltr">'+command+'</span>'+(live?'<time data-at="'+m.at+'"></time>':failed?'<u>Failed</u>':'')+'</summary><div class="logbody" dir="ltr"><small>'+esc(m.cwd)+' '+(m.code!=null?'exit '+esc(m.code)+' · ':'')+esc(seconds)+'</small><pre><b>'+esc(m.command)+'</b>\n'+esc(m.text)+'</pre></div></details>'
}
async function loadProjects(){
 projects=await api('projects');studioRender(row());if(typeof renderProjectTree==='function')renderProjectTree();
 if(modal.open&&dialogType==='projects')update($('#projectList'),projects.map(x=>pathButton(x,true)).join(''))
}
function studioRender(r){
 $('#folderChip').title=r.cwd||'Select project';
 if(typeof renderProjectTree==='function')renderProjectTree();
 update($('#heroFolder'),icon('folder-open')+'<bdi>'+esc(projectName())+'</bdi>'+icon('chevron-down'));
 update($('#access'),icon(r.full?'shield-alert':'hand')+(r.full?'Full access':'Read only')+icon('chevron-down'));
 $('#access').classList.toggle('full',!!r.full);
 document.body.classList.toggle('agentEnabled',!!r.full);
 $('#agentMode').title=r.full?'Disable full agent access':'Enable full agent access';
 update($('#agentMode'),icon(r.full?'zap':'shield-check')+(r.full?'Agent with full access':'Agent access')+icon('chevron-down'));
 const cb=$('#continueCodexBtn');if(cb){cb.hidden=active===3||!r.account||!r.selected||!r.messages?.length;cb.dataset.i=active;cb.title='فرستادن این Chat به Codex'}
 const msg=r.busy?r.activity:r.starting?'Connecting':r.error?'Connection error':r.account?'Ready':'Not signed in';
 $('#accountSelect').title=name(active)+' · '+msg;
 if(view==='terminal')drawConsole();
 $('#history').classList.toggle('emptyLocal',!r.list.length);
 const identity=active+'|'+r.cwd;
 if(identity!==lastView){
  lastView=identity;
  if(view==='files'&&!preview){browse='';offset=0;loadFiles().catch(e=>toast(e.message))}
 }
}
function leaveEditor(){
 if(preview&&$('#editor')&&$('#editor').value!==preview.original&&!confirm('Unsaved changes. Leave the editor?'))return false;
 preview=null;return true
}
async function page(next){
 if(preview&&!leaveEditor())return;
 if(view==='terminal'&&$('#cmd'))consoleDraft[active]=$('#cmd').value;
 view=next;epoch++;document.body.dataset.page=view;
 document.body.classList.remove('opened');
 document.querySelectorAll('[data-page]').forEach(el=>{if(el.tagName==='BUTTON')el.classList.toggle('chosen',el.dataset.page===next)});
 work.hidden=view==='chat';work.innerHTML='';
 if(view==='chat'){input.focus();return}
 if(view==='codex')return drawLibrary();
 if(view==='files'){
  work.innerHTML='<div class="panehead"><h2>Files</h2><button class="sub" data-act="projects">'+icon('folder-open')+esc(projectName())+'</button><button class="icon end" data-act="reloadFiles" title="Refresh">'+icon('refresh-cw')+'</button></div><div id="crumb"></div><div class="filters"><input id="filter" placeholder="Search this folder…" autocomplete="off"><select id="kinds">'+Object.entries({all:'All  Files',code:'Code',docs:'Documents',media:'Media',data:'Data و Settings',other:'Other'}).map(([k,v])=>'<option value="'+(k==='all'?'':k)+'">'+v+'</option>').join('')+'</select></div><div id="entries"></div><div id="pagination"></div>';
  $('#kinds').value=kind;$('#filter').value=queryFile;
  let t;
  $('#filter').oninput=e=>{queryFile=e.target.value;offset=0;clearTimeout(t);t=setTimeout(()=>loadFiles().catch(e=>toast(e.message)),130)};
  $('#kinds').onchange=e=>{kind=e.target.value;offset=0;loadFiles().catch(e=>toast(e.message))};
  await loadFiles();return
 }
 work.innerHTML='<div class="panehead"><h2>Terminal</h2><button class="sub" data-act="projects">'+icon('folder-open')+esc(projectName())+'</button><button class="icon end" data-act="clearConsole" title="Clear output">'+icon('trash-2')+'</button></div><div id="terminalOutput"></div><div id="terminalControl"><div class="line"><select id="shell"><option value="powershell">PowerShell</option><option value="cmd">CMD</option></select><button data-act="access" id="termAccess" class="end"></button></div><div dir="ltr" class="line"><b>›</b><input id="cmd" placeholder="Enter a command…" spellcheck="false" autocomplete="off"><button id="execute" title="Run or stop" data-act="execute"></button></div></div>';
 $('#shell').value=shell;$('#shell').onchange=e=>shell=e.target.value;
 $('#cmd').value=consoleDraft[active];$('#cmd').oninput=e=>consoleDraft[active]=e.target.value;
 $('#cmd').onkeydown=e=>{if(e.key==='Enter'&&!e.repeat&&!row().busy)$('#execute').click();
  if(e.key==='ArrowUp'&&!e.target.value)e.target.value=row().console?.at(-1)?.command||''};
 $('#cmd').focus();drawConsole()
}
function drawConsole(){
 const r=row(),el=$('#terminalOutput');if(!el)return;
 const logs=r.console||[],atBottom=el.scrollHeight-el.scrollTop<el.clientHeight+85;
 update(el,logs.length?logs.map(x=>toolRow(x,true)).join(''):'<div class="consoleEmpty">'+icon('square-terminal')+'<h3>Run a command in the project</h3><bdi dir="ltr">'+esc(r.cwd||'')+'</bdi><p>Each command runs in a separate process. Output appears here.</p><button class="sub" data-act="demo">Show current path</button></div>');
 if(atBottom)el.scrollTop=el.scrollHeight;
 update($('#termAccess'),icon(r.full?'shield-alert':'shield-check')+(r.full?'Full access':'Read only'));
 update($('#execute'),icon(r.runningLocal?'square':'arrow-up'));
 $('#execute').disabled=!!r.busy&&!r.runningLocal;
}
async function loadFiles(){
 if(view!=='files'||preview||!$('#entries'))return;
 const gen=++epoch,cwd=row().cwd;
 if(!cwd){$('#entries').textContent='Choose a project.';return}
 const path=browse.split('\\').filter(Boolean);
 update($('#crumb'),'<button data-act="browse" data-id="">'+esc(projectName())+'</button>'+path.map((v,i)=>icon('chevron-right')+'<button data-act="browse" data-id="'+esc(path.slice(0,i+1).join('\\'))+'">'+esc(v)+'</button>').join(''));
 let res;
 try{res=await api('files',{cwd,rel:browse,kind,q:queryFile,offset})}catch(e){if(gen===epoch)$('#entries').textContent=e.message;return}
 if(gen!==epoch||preview||view!=='files')return;
 if(offset>=res.total&&offset){offset=0;return loadFiles()}
 const iconMap={dir:'folder',docs:'file-text',code:'file-code',media:'file-image',data:'braces',other:'file'};
 const labels={dir:'Folder',docs:'Document',code:'Code',media:'Media',data:'Data',other:'Other'};
 const html=res.files.map(x=>'<div class="entry '+x.kind+'"><button dir="ltr" data-act="'+(x.kind==='dir'?'browse':'preview')+'" data-id="'+esc(x.rel)+'">'+icon(iconMap[x.kind])+'<span>'+esc(x.name)+'</span></button><small>'+labels[x.kind]+'</small>'+(x.kind==='dir'?'<button class="icon" data-act="chooseDir" title="Open as project" data-id="'+esc(cwd+'\\'+x.rel)+'">'+icon('folder-code')+'</button>':'<button title="Attach to chat" class="icon" data-act="include" data-id="'+esc(x.rel)+'">'+icon('plus')+'</button>')+'</div>').join('');
 update($('#entries'),html||'<p>Nothing found.</p>');
 update($('#pagination'),'<span>'+num(res.total)+' items</span>'+(offset?btn('prev','Previous','sub'):'')+(offset+150<res.total?btn('next','Next','sub'):'')+'<small class="end">Auto refresh</small>');
}
async function fileView(id,include){
 const cwd=row().cwd,which=active;
 const f=await api('readFile',{cwd,rel:id});
 if(which!==active||row().cwd!==cwd||view!=='files')return;
 if(include){
  if(f.text.length>59000)throw Error('This file is too large to attach as text.');
  addDraftFiles(active,[{name:id,text:f.text}]);return page('chat')
 }
 preview={...f,cwd};epoch++;
 work.innerHTML='<div class="panehead"><button class="icon" data-act="files" title="Back">'+icon('arrow-right')+'</button><bdi dir="ltr">'+esc(f.rel)+'</bdi><button class="sub end" data-act="reloadEditor">Reload</button><button class="sub" data-act="'+(row().full?'saveFile':'access')+'">'+(row().full?'Save':'Enable editing')+'</button></div><textarea id="editor" dir="ltr" spellcheck="false"></textarea><div class="editorStatus"><span>UTF-8</span><span>'+num(f.size)+' bytes</span><span id="dirty"></span></div>';
 const ed=$('#editor');ed.readOnly=!row().full;ed.value=f.text;preview.original=ed.value;
 ed.oninput=()=>$('#dirty').textContent=ed.value!==preview.original?'Unsaved':'';
 ed.onkeydown=e=>{if(e.ctrlKey&&e.code==='KeyS'){e.preventDefault();if(!ed.readOnly)studioAction('saveFile').catch(e=>toast(e.message))}}
}
function promptAccess(){
 const r=row();
 show('AI assistant access','<div class="agentExplain">'+icon('terminal')+'<div><strong>Agent with full access</strong><p>The model can run PowerShell and CMD, read and edit files, and test results.</p></div></div><div dir="ltr" class="details">'+esc(r.cwd)+'</div><p>Full access allows commands, file changes outside this folder and network access without further approval. Only enable it for trusted work.</p><p>This choice is saved for this chat and project. A new chat starts in read-only mode.</p>'+btn('restrict','Read only','secondary')+btn('grant','Enable full access','primary'),'access');
 $('#content').dataset.cwd=r.cwd;$('#content').accessThread=r.selected
}
async function studioAction(action,id){
 const r=row(),cwd=r.cwd;
 switch(action){
  case 'codex':case 'terminal':case 'files':case 'chat':return page(action);
  case 'continueInCodex':return continueInCodex();
  case 'openCodex':return showLocal(id);
  case 'continueCodex':return continueCodex(id);
  case 'moreCodex':return readLocal(true);
  case 'reloadCodex':return refreshLocal(true);
  case 'localCopy':return copyLocal(id);
  case 'backCodex':libraryId='';return page('codex');
  case 'projects':
   show('Local projects','<div id="projectList">'+projects.map(x=>pathButton(x,true)).join('')+'</div><p>Codex folders are read from disk. You can enter another folder path.</p><input id="folderPath" dir="ltr" placeholder="C:\\Projects\\MyApp">'+(window.chrome?.webview?btn('nativeFolder','Choose from Windows','secondary',active,'folder-plus'):'')+btn('manualFolder','Open path','primary'),'projects');
   $('#folderPath').onkeydown=e=>{if(e.key==='Enter')$('#content [data-act=manualFolder]').click()};return loadProjects();
  case 'nativeFolder':window.chrome.webview.postMessage('folder');return;
  case 'manualFolder':return studioAction('chooseDir',$('#folderPath').value.trim().replace(/^"|"$/g,''));
  case 'chooseDir':if(active===3)return nativeNew(id);
   if(!leaveEditor())return;
   try{await api('chooseFolder',{path:id})}catch(e){if(view==='files'&&$('#editor'))await page('files');throw e}
   if(view==='terminal'&&$('#cmd'))$('#cmd').value='';modal.close();browse='';offset=0;kind=queryFile='';document.body.classList.remove('opened');
   await sync();await loadProjects();await page(view);return;
  case 'access':return promptAccess();
  case 'grant':case 'restrict':{
   await api('access',{thread:$('#content').accessThread,cwd:$('#content').dataset.cwd,full:action==='grant'});modal.close();await sync();
   if(preview){$('#editor').readOnly=!row().full;const b=$('.panehead .sub:last-child');b.dataset.act=row().full?'saveFile':'access';b.textContent=row().full?'Save':'Enable editing'}
   return toast(action==='grant'?'Full access enabled for this chat':'Read-only mode enabled')
  }
  case 'demo':$('#cmd').value=shell==='cmd'?'cd':'Get-Location';$('#cmd').focus();return;
  case 'execute':{
   if(r.runningLocal){await api('stop');return}
   if(!r.full)return promptAccess();
   const command=$('#cmd').value.trim();if(!command)return;
   const i=active;await api('run',{cwd,shell,command},i);
   consoleDraft[i]='';if(i===active&&$('#cmd'))$('#cmd').value='';return sync()
  }
  case 'clearConsole':await api('clearConsole');return sync();
  case 'browse':browse=id;offset=0;queryFile='';$('#filter').value='';$('#entries').scrollTop=0;return loadFiles();
  case 'prev':case 'next':offset+=action==='next'?150:-150;$('#entries').scrollTop=0;return loadFiles();
  case 'reloadFiles':return loadFiles();
  case 'include':case 'preview':return fileView(id,action==='include');
  case 'reloadEditor':{const rel=preview.rel;if($('#editor').value!==preview.original&&!confirm('Unsaved changes. Reload the file from disk?'))return;return fileView(rel,false);return}
  case 'saveFile':{
   const now=preview,ed=$('#editor'),text=ed.value;
   const saved=await api('writeFile',{cwd:now.cwd,text,rel:now.rel,stamp:now.stamp});
   if(now===preview){now.stamp=saved.stamp;now.original=text;ed.oninput();toast('File saved')}return
  }
  case 'organize':{
   const c=r.list.find(x=>x.id===id);if(!c)return;
   show('Manage chat','<label>Title<input class="edit" id="rename" maxlength="95" value="'+esc(c.title)+'"></label><label>Group<input id="group" class="edit" list="tags" maxlength="42" placeholder="Default, project name" value="'+esc(c.group)+'"></label><datalist id="tags">'+[...new Set(r.list.map(x=>x.group).filter(Boolean))].map(t=>'<option value="'+esc(t)+'">').join('')+'</datalist><label><input type="checkbox" id="pin" '+(c.pin?'checked':'')+'> Pin to top</label>'+btn('rename','Save','primary')+btn('remove','Remove from list','danger'));
   $('#content').querySelectorAll('button').forEach(x=>x.dataset.id=id);return
  }
  case 'rename':await api('organize',{id,title:$('#rename').value,group:$('#group').value,pin:$('#pin').checked});modal.close();return sync()
 }
}
window.addEventListener('beforeunload',e=>{if(preview&&$('#editor')&&$('#editor').value!==preview.original){e.preventDefault();e.returnValue=''}});
window.chrome?.webview?.addEventListener('message',e=>{if(modal.open&&dialogType==='projects')studioAction('chooseDir',e.data).catch(e=>toast(e.message))});
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>page(b.dataset.page).catch(e=>toast(e.message)));
document.addEventListener('keydown',e=>{
 if(modal.open||palette.open||!e.ctrlKey)return;
 if(e.code==='Backquote'){e.preventDefault();page(view==='terminal'?'chat':'terminal').catch(e=>toast(e.message))}
});
setInterval(()=>{if(!document.hidden&&view==='files'&&!preview)loadFiles().catch(()=>{})},2200);
setInterval(()=>{if(!document.hidden)loadProjects().catch(()=>{})},15000);
setTimeout(()=>document.body.classList.remove('booting'),10000);
render();poll();loadProjects().then(()=>window.chrome?.webview?.postMessage('ready')).catch(e=>toast(e.message));

async function continueInCodex(){const r=row();if(active===3||!r.selected||!r.messages?.length)throw Error('Open an active chat first.');const b=$('#continueCodexBtn');if(b)b.disabled=true;try{const x=await api('continueInCodex',{id:r.selected},active);toast('Chat به Codex منتقل شد. شناسهٔ جدید: '+String(x.id).slice(0,8))}finally{if(b)b.disabled=false}}
