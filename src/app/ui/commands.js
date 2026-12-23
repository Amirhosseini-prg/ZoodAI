'use strict';
const palette=$('#commands'),query=$('#query'),items=$('#items');
const definitions=[
 ['team','Create a team or view its activity','layers'],
 ['settings','Appearance and accounts','settings'],
 ['codex','Local Codex chats','layers'],
 ['projects','Codex folders and local projects','folder-open'],
 ['files','Project files','files'],
 ['terminal','Open terminal','square-terminal'],
 ['access','Chat access','shield-check'],
 ['chat','Go to chat','message-square'],
 ['usage','Usage and reset times for all accounts','circle-check'],
 ['switch','Choose an account','refresh-cw'],
 ['login','Sign in with ChatGPT','log-in'],
 ['new','New chat','square-pen'],
 ['mcp','Shared notes and connection status','notebook-pen'],
 ['skills','Codex skills for this project','sparkles'],
 ['plugins','Codex plugins and apps','layers'],
 ['model','Choose model','code-xml'],
 ['history','Search chats','search'],
 ['file','Attach images or files','file-text'],
 ['stop','Stop the current response','square'],
 ['refresh','Refresh account status','refresh-cw'],
 ['theme','Toggle light and dark theme','sun'],
 ['cancel','Cancel pending sign-in','x'],
 ['logout','Sign out with confirmation','log-out'],
 ['help','Commands help','circle-help']
];
const digits='۰۱۲۳۴۵۶۷۸۹',arabic='٠١٢٣٤٥٦٧٨٩';
const normalize=value=>value.trim().toLowerCase().replace(/[۰-۹]/g,x=>digits.indexOf(x)).replace(/[٠-٩]/g,x=>arabic.indexOf(x)).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ');
const isCommand=value=>/^\/(?!\/)/.test(value.trimStart());
let choice=0,rows=[];
function available(){
 const list=[];
 for(const [cmd,desc,ic] of definitions){
  list.push({cmd,desc,ic});
  if(['switch','login','logout','cancel'].includes(cmd)){
   for(const i of profileSlots()){const r=rooms[i];
    if(cmd==='login'&&(r.account||r.pending)||cmd==='logout'&&!r.account||cmd==='cancel'&&!r.pending)continue;
    const detail=cmd==='switch'?(r.account?.email||'Not signed in'):cmd==='login'?'Sign in to account':cmd==='cancel'?'Cancel sign-in':'Sign out';
    list.push({cmd:cmd+' '+profileNumber(i),desc:name(i)+' · '+detail,ic,i})
   }
  }
 }
 return list
}
function mark(){
 const list=items.querySelectorAll('button');
 list.forEach((el,i)=>el.setAttribute('aria-selected',String(choice===i)));
 if(list[choice]){
  query.setAttribute('aria-activedescendant',list[choice].id);
  list[choice].scrollIntoView({block:'nearest'});
 }else query.removeAttribute('aria-activedescendant');
}
function filter(){
 const q=normalize(query.value).replace(/^\/\s*/,'');
 const all=available(),cmd=q.split(' ')[0];
 rows=all.filter(row=>{
  if(row.i!=null)return q&&(cmd===row.cmd.split(' ')[0]&&row.cmd.startsWith(q)||normalize(row.desc).includes(q));
  return row.cmd.startsWith(q)||normalize(row.desc).includes(q)
 });
 if(['login','switch','logout','cancel'].includes(q))rows=rows.filter(r=>r.i!=null);
 choice=0;
 items.innerHTML=rows.map(({cmd,desc,ic,i},j)=>
  '<button type="button" tabindex="-1" role="option" id="cmd'+j+'" data-choice="'+j+'" style="--tone:'+tone(i??active)+'">'+
  icon(ic)+'<span dir="auto">'+esc(desc)+'</span><code dir="ltr">/'+esc(cmd)+'</code></button>').join('')||
  '<div class="no-match">'+(cmd==='login'?'No account is available to sign in.':cmd==='logout'?'You are not signed in.':cmd==='cancel'?'No sign-in is in progress.':'No command found. Clear the search to see the list.')+'</div>';
 items.scrollTop=0;mark()
}
function openCommands(seed=''){
 if(modal.open)return;
 query.value=seed;
 $('#scope').textContent=name(active);
 if(!palette.open)palette.showModal();
 query.focus();query.setSelectionRange(seed.length,seed.length);filter()
}
function usage(){
 const rows=profileSlots().map(i=>{const r=rooms[i],limits=r.limits||[],primary=limits[0],weekly=limits[1],left=w=>w?Math.max(0,Math.round(100-(w.usedPercent||0))):null;return '<section class="usagePopoverCard" style="--tone:'+tone(i)+'"><div class="usagePopHead"><span class="avatar">'+num(profileNumber(i))+'</span><div><b>'+name(i)+'</b><small dir="ltr">'+esc(r.account?.email||'Not signed in')+'</small></div><span class="usageStatus">'+(r.account?'Connected':'Signed out')+'</span></div>'+(r.account?'<div class="usageSource">Usage source: '+esc(r.account.planType||'Your plan')+'</div><div class="usageLine"><span>5-hour limit</span><strong>'+(left(primary)==null?'—':num(left(primary))+'% left')+'</strong></div><div class="usageBar"><i style="width:'+(left(primary)||0)+'%"></i></div><div class="usageLine"><span>Weekly limit</span><strong>'+(left(weekly)==null?'—':num(left(weekly))+'% left')+'</strong></div><div class="usageBar"><i style="width:'+(left(weekly)||0)+'%"></i></div><div class="usageLine credits"><span>Credits</span><strong>0 credits</strong></div>':'<div class="usageSignedOut">Sign in to view limits</div>')+'</section>'}).join('');
 show('Usage', '<div class="usagePopover">'+rows+'<button class="manageUsage" data-act="refresh" data-i="'+active+'">Refresh usage</button></div>','usage');
}
async function dispatchCommand(value){
 const q=normalize(value).replace(/^\/\s*/,'');
 if(!q)return openCommands();
 const [cmd,arg,extra]=q.split(' ');
 const takesId=['login','logout','switch','cancel','usage'].includes(cmd);
 if(!definitions.some(d=>d[0]===cmd)||extra||arg&&(!takesId||!/^[1-9]\d*$/.test(arg)||Number(arg)>profileSlots().length))return openCommands('/'+q);
 const i=arg?profileSlots()[Number(arg)-1]:active;
 if(['login','switch','logout','cancel'].includes(cmd)&&!arg)return openCommands('/'+cmd+' ');
 switch(cmd){
  case 'codex':case 'chat':case 'files':case 'terminal':return page(cmd);
  case 'usage':if(arg)detail(i);else usage();break;
  case 'switch':await act('switch',i);input.focus();toast(name(i)+' selected');break;
  case 'login':if(rooms[i].account)detail(i);else await act('login',i);break;
  case 'logout':if(!rooms[i].account)throw Error('وارد این Account نشدی.');await act('confirmout',i);break;
  case 'cancel':if(!rooms[i].pending)throw Error('No sign-in is in progress.');await act('cancel',i);break;
  case 'refresh':{
   const inUsage=modal.open&&dialogType==='usage';
   const el=inUsage?$('#content button'):null;
   if(el){el.disabled=true;el.textContent='Checking…'}
   try{await act('refresh',i)}finally{if(inUsage&&modal.open&&dialogType==='usage')usage()}
   break
  }
  case 'mcp':await act('note',i);break;
  case 'skills':return catalog('skills');
  case 'plugins':return catalog('plugins');
  case 'history':
   document.body.classList.remove('collapsed');
   if(innerWidth<=780)document.body.classList.add('opened');
   foldSection('history',true);$('#find').hidden=false;$('#find').focus();historyList();break;
  case 'model':await act('models',i);break;
  case 'stop':if(!rooms[i].busy)throw Error('No response is running.');await api('stop',{},i);await sync();break;
  case 'help':
   show('Commands help','<p>Press / in an empty composer or Ctrl + / anywhere to open Commands. Use a profile number to choose an account. For example, <bdi>/switch 2</bdi> selects the second account. Prefix text that starts with / with //.</p>'+definitions.map(([c,t])=>'<div class="helprow">'+esc(t)+'<code dir="ltr">/'+c+(['login','switch','logout','cancel'].includes(c)?' 1':'')+'</code></div>').join(''));break;
  default:await act(cmd,i)
 }
}
async function composerCommand(){
 const raw=input.value;drafts[active]='';input.value='';resize();
 return dispatchCommand(raw)
}
function runChoice(i){
 if(!rows[i])return;
 const cmd=rows[i].cmd;
 palette.close();dispatchCommand(cmd).catch(e=>toast(e.message))
}
query.oninput=filter;
query.onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'){e.preventDefault();if(!e.repeat)runChoice(choice);return}
 if(e.key==='Tab'&&!e.shiftKey&&rows.length){e.preventDefault();query.value='/'+rows[choice].cmd;filter();return}
 if(['ArrowDown','ArrowUp'].includes(e.key)&&rows.length){
  e.preventDefault();choice=(choice+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;mark()
 }
};
items.onclick=e=>{const b=e.target.closest('button[data-choice]');if(b)runChoice(Number(b.dataset.choice))};
$('#dismiss').onclick=()=>palette.close();
palette.addEventListener('click',e=>{if(e.target===palette){const b=palette.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)palette.close()}});
document.addEventListener('keydown',e=>{
 if(document.querySelector(".imageLightbox[open]")||modal.open||e.isComposing||e.repeat)return;
 if(e.ctrlKey&&e.code==='Slash'){e.preventDefault();if(palette.open)palette.close();else openCommands();return}
 if(!palette.open&&e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&((e.target===input&&!input.value)||e.target===document.body)){
  e.preventDefault();openCommands('/')
 }
});
query.addEventListener('input',()=>{
 if(query.value==='//'&&!input.value){
  palette.close();input.value='//';input.dispatchEvent(new Event('input'));input.focus()
 }
});
$('#suggest').innerHTML=[['files','Project files','folder-code'],['terminal','Run command','terminal'],['commands','All commands','command']].map(([cmd,title,ic],i)=>'<button data-act="'+cmd+'" style="--tone:'+tone(i)+'">'+icon(ic)+title+'</button>').join('');

