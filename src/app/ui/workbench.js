'use strict';
function groupToolRuns(container,expanded){
 const children=[...container.children];
 let index=0;
 while(index<children.length){
  const first=children[index++];
  if(!first.matches('details.log'))continue;
  const logs=[first];
  while(children[index]?.matches('details.log'))logs.push(children[index++]);
  if(logs.length<2)continue;
  const group=document.createElement('details'),head=document.createElement('summary');
  const errors=logs.filter(el=>el.classList.contains('bad')).length;
  const running=logs.filter(el=>el.classList.contains('running')).length;
  const key='batch/'+first.dataset.key;
  group.className='toolGroup';
  group.dataset.key=key;
  group.open=expanded.has(key);
  head.innerHTML=icon('chevron-right')+icon('square-terminal')+'<span>'+logs.length+' actions</span>'+
   (running?'<small>'+running+' running</small>':'')+
   (errors?'<small class="failureCount">'+errors+' failed</small>':'');
  first.before(group);
  group.append(head,...logs)
 }
}
function rememberFeed(feed){
 const edge=feed.getBoundingClientRect().top;
 const messages=Array.from(feed.querySelectorAll('#messages > *'));
 const index=messages.findIndex(el=>el.getBoundingClientRect().bottom>edge);
 return {index,offset:index>=0?messages[index].getBoundingClientRect().top-edge:0,top:feed.scrollTop}
}
function restoreFeed(feed,saved){
 const node=feed.querySelector('#messages').children[saved.index];
 feed.scrollTop=node?feed.scrollTop+node.getBoundingClientRect().top-feed.getBoundingClientRect().top-saved.offset:saved.top
}

function foldSection(id,open){
 const button=$('[aria-controls="'+id+'"]');
 button.setAttribute('aria-expanded',String(open));
 $('#'+id).hidden=!open;
 if(id==='history'&&!open)$('#find').hidden=true
}
let savingAppearance=Promise.resolve();
function saveAppearance(){
 const settings={theme:appearance(),chats:!$('#history').hidden,tasks:!$('#projects').hidden};
 savingAppearance=savingAppearance.then(()=>api('appearance',{settings})).catch(e=>toast(e.message))
}
foldSection('history',document.body.dataset.chats!=='false');
foldSection('projects',document.body.dataset.tasks!=='false');
document.querySelectorAll('.fold').forEach(button=>button.onclick=()=>{
 foldSection(button.getAttribute('aria-controls'),button.getAttribute('aria-expanded')!=='true');saveAppearance()
});
const accountMenu=$('#accountMenu');
function hideAccounts(){
 accountMenu.hidden=true;
 $('#accountSelect').setAttribute('aria-expanded','false')
}
$('#accountSelect').onclick=()=>{
 if(!accountMenu.hidden)return hideAccounts();
 accountMenu.hidden=false;
 $('#accountSelect').setAttribute('aria-expanded','true');
 renderAccounts();
 accountMenu.querySelector('.current')?.focus({preventScroll:true});accountMenu.querySelector('.current')?.scrollIntoView({block:'nearest'})
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#accountSelect,#accountMenu'))hideAccounts()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideAccounts()});
accountMenu.onclick=e=>{if(e.target.closest('button'))hideAccounts()};
function statusFor(r){
 return r.starting?'Connecting…':r.pending?'Waiting for browser':r.busy?'Working':r.blocked?'Limit reached':r.account?'Connected':r.original?'Local history':'Signed out'
}
function badge(i){
 return '<span class="profileBadge" style="--tone:'+tone(i)+'">'+(i===3?icon('laptop'):profileNumber(i))+'</span>'
}
function profileInfo(i){
 const r=rooms[i];
 return badge(i)+'<span class="profileInfo"><strong>'+name(i)+'</strong><small>'+esc(r.account?.email||statusFor(r))+'</small></span>'
}
function renderNotice(r){
 const waiting=rooms.findIndex(x=>x.pending);
 let html=esc(r.error||(r.blocked?'This account has reached its limit. Open settings to see usage.':''));
 if(waiting!==-1)html='<span>'+name(waiting)+' · Waiting for browser</span>'+btn('login','Retry','sub',waiting,'refresh-cw')+btn('cancel','Cancel','sub',waiting,'x');
 const notice=$('#notice');
 update(notice,html)
}
function renderAccounts(){
 const r=rooms[active];
 update($('#accountSelect'),badge(active)+'<span>'+name(active)+'</span>'+icon('chevron-down'));
 if(!accountMenu.hidden){
  update(accountMenu,'<div class="menuCaption">Switch account</div><div class="profiles">'+[...profileSlots(),3].map(i=>
   '<button class="profileRow '+(active===i?'current':'')+'" data-act="switch" data-i="'+i+'">'+profileInfo(i)+(active===i?icon('check'):rooms[i].busy?icon('loader-circle'):'')+'</button>').join('')+'</div><div class="menuFoot">'+btn('addAccount','Add account','quiet',active,'plus')+btn('settings','Settings','quiet',active,'settings')+'</div>')
 }
 const team=r.team;
 $('#teamState').textContent=team?.running?team.phase:'';
 if(modal.open&&dialogType==='settings')drawSettings();
 if(modal.open&&dialogType==='teamStatus'&&team)drawTeam(team)
}
async function addAccount(){
 if(addAccount.pending)return;
 addAccount.pending=true;
 try{
  const result=await api('addAccount');
  await sync();accountSettings();
  const added=$('#profile-'+result.index);
  added?.scrollIntoView({block:'nearest'});
  added?.classList.add('newlyAdded')
 }finally{addAccount.pending=false}
}
function accountSettings(){
 show('Settings','<div class="settingsBody"><section class="settingsBlock"><h3>Appearance</h3><div class="themeOptions">'+
  [['system','monitor'],['light','sun'],['dark','moon']].map(([mode,glyph])=>'<button data-theme="'+mode+'" aria-pressed="'+(appearance()===mode)+'">'+icon(glyph)+mode+'</button>').join('')+
  '</div></section><div class="sectionTitle"><h3>Accounts</h3>'+btn('addAccount','Add account','quiet',active,'plus')+'</div><div id="profileList"></div></div>','settings');
 $('.themeOptions').onclick=e=>{
  const mode=e.target.closest('button')?.dataset.theme;
  if(!mode)return;
  changeTheme(mode);
  $('.themeOptions').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===mode)))
 };
 drawSettings()
}
function drawSettings(){
 update($('#profileList'),profileSlots().map(i=>{
  const r=rooms[i];
  const actions=r.starting?'<small>Connecting…</small>':r.pending?btn('login','Retry','quiet',i)+btn('cancel','Cancel','quiet',i):
   r.account?btn('detail','Manage','quiet',i,'chevron-right'):btn('login','Sign in','quiet',i,'log-in');
  return '<section class="profileRow" id="profile-'+i+'">'+profileInfo(i)+
   (r.account?'<small class="statusDot">'+statusFor(r)+'</small>':'')+actions+'</section>'
 }).join(''))
}
function availableForTeam(){
 return profileSlots().filter(i=>{
  const r=rooms[i];
  return r.account&&!r.busy&&!r.starting&&!r.blocked&&!r.pending&&r.models.length
 })
}
function teamDialog(configure=false){
 const current=row().team;
 if(current&&!configure){
  show('Team activity','<div id="teamStatus"></div>','teamStatus');drawTeam(current);return
 }
 const available=availableForTeam();
 if(!row().cwd||available.length<2){
  show('Team','<p>Choose a project and sign in to at least two available accounts. Each needs a model list and remaining usage.</p>'+btn('settings','Manage accounts','secondary')+btn('projects','Choose project','secondary'),'teamSetup');return
 }
 const lead=available.includes(active)?active:available[0];
 show('New team','<div class="teamForm"><div class="teamProject">'+icon('folder')+esc(projectName())+'</div>'+
  '<div class="teamFields"><label>Leader<select id="leader">'+available.map(i=>'<option value="'+i+'" '+(i===lead?'selected':'')+'>'+name(i)+' · '+esc(rooms[i].account.email||'')+'</option>').join('')+'</select></label>'+
  '<label>Leader model<select id="leaderModel"></select></label></div>'+
  '<div class="sectionTitle"><h3>Members</h3><label>Count <select id="memberCount">'+available.slice(1).map((_,j)=>'<option>'+(j+1)+'</option>').join('')+'</select></label></div>'+
  '<div id="members"></div><small>The leader assigns a task and selects a model for each member. Each gets a new chat in this project.</small>'+
  '<label>Prompt for the leader<textarea id="teamPrompt" dir="auto" maxlength="60000" rows="4" placeholder="Describe the work and expected result…"></textarea></label>'+
  '<label class="teamPermission"><input id="teamAccess" type="checkbox">Allow full access for member chats</label><small>Full access permits unsandboxed commands and edits, including outside this project. The leader stays read-only.</small>'+
  '<button class="primary" id="startTeam">'+icon('play')+'Start team</button></div>','teamSetup');
 const candidates=()=>available.filter(i=>i!==Number($('#leader').value));
 const fill=()=>{
  const i=Number($('#leader').value);
  $('#leaderModel').innerHTML=rooms[i].models.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===models[i]||!models[i]&&m.default?'selected':'')+'>'+esc(m.name||m.id)+'</option>').join('');
  $('#members').innerHTML=candidates().map((id,j)=>'<label class="profileRow"><input type="checkbox" value="'+id+'" '+(j<Number($('#memberCount').value)?'checked':'')+'>'+profileInfo(id)+'</label>').join('')
 };
 $('#leader').onchange=fill;
 $('#memberCount').onchange=()=>{
  const boxes=[...document.querySelectorAll('#members input')];
  const sorted=boxes.sort((a,b)=>Number(b.checked)-Number(a.checked));
  sorted.forEach((b,j)=>b.checked=j<Number($('#memberCount').value))
 };
 const checked=()=>Array.from(document.querySelectorAll('#members input:checked'),x=>Number(x.value));
 $('#members').onchange=()=>{$('#memberCount').value=String(checked().length)};
 fill();
 const cwd=row().cwd;
 $('#startTeam').onclick=async e=>{
  const prompt=$('#teamPrompt').value.trim(),members=checked(),leader=Number($('#leader').value);
  if(!prompt||!members.length)return toast('Enter a prompt and select at least one member.');
  if(!leaveEditor())return;
  const start=e.currentTarget;start.disabled=true;
  try{
   await api('startTeam',{prompt,members,leader,model:$('#leaderModel').value,full:$('#teamAccess').checked,cwd});
   modal.close();await page('chat');navigate(leader);await sync();teamDialog()
  }catch(err){toast(err.message)}finally{start.disabled=false}
 }
}
function drawTeam(team){
 const el=$('#teamStatus');
 const people=[team.leader,...team.members];
 update(el,'<div class="sectionTitle"><b>'+icon('layers')+' '+esc(team.phase)+'</b>'+(!team.running?'<button class="quiet" id="newTeam">New team</button>':'<button class="quiet" id="stopTeam">Stop team</button>')+'</div>'+
  '<p dir="auto">'+esc(team.prompt.slice(0,320))+'</p>'+people.map((p,j)=>
  '<button class="teamMember" data-person="'+j+'" '+(p.thread?'':'disabled')+'>'+badge(p.id)+'<span><b>'+(j?name(p.id):'Leader · '+name(p.id))+'</b><small>'+esc(p.model||'Awaiting model')+' · '+esc(p.status)+'</small><span dir="auto">'+esc(p.error||p.task||'')+'</span></span>'+icon('chevron-right')+'</button>').join('')+(team.error?'<p class="failureCount">'+esc(team.error)+'</p>':''));
 el.onclick=async e=>{
  try{
   const b=e.target.closest('button');if(!b)return;
   if(b.id==='newTeam')return teamDialog(true);
   if(b.id==='stopTeam'){await api('stopTeam');await sync();return}
   const actor=people[Number(b.dataset.person)];
   if(!actor?.thread||!leaveEditor())return;
   if(rooms[actor.id].selected!==actor.thread)await api('select',{id:actor.thread},actor.id);
   modal.close();await page('chat');navigate(actor.id);await sync()
  }catch(err){toast(err.message)}
 }
}
