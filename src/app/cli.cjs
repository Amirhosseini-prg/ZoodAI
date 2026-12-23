'use strict';
const p=require('path'),fs=require('fs'),rl=require('readline'),{spawn}=require('child_process');
const {Room,save,readable}=require('./room.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
const clean=x=>String(x??'').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'');
const one=x=>clean(x).replace(/\s+/g,' ');
const args=process.env.ZOODAI_ARGS?JSON.parse(process.env.ZOODAI_ARGS):process.argv.slice(2);
delete process.env.ZOODAI_ARGS;
const tty=!!process.stdout.isTTY;
const paint=(n,x)=>tty&&!process.env.NO_COLOR?'\x1b['+n+'m'+x+'\x1b[0m':x;
const mint=x=>paint('1;96',x),dim=x=>paint('90',x),warn=x=>paint('93',x);
const out=x=>process.stdout.write(x),print=(x='')=>out(x+'\n');
const ws=require('./workspace.cjs');
const commands={
 '/codex':'Show local Codex history. /codex 3 reads the third chat',
 '/projects':'List folders linked to Codex',
 '/project 1':'Select a folder by number or absolute path',
 '/access full':'Enable full Windows user access after confirmation',
 '/access read':'Return to read-only mode',
 '/cmd TEXT':'Run in Command Prompt in the chosen project',
 '/ps TEXT':'Run with PowerShell in the chosen project',
 '/login 1':'Sign in through OpenAI in the browser by profile number',
 '/switch 2':'Select a profile manually',
 '/usage':'Accounts, remaining allowance and reset times',
 '/refresh':'Refresh all profiles',
 '/mcp':'Check the shared notebook connections',
 '/note':'Read the shared note. /note TEXT replaces it',
 '/new':'Start a new conversation on this profile',
 '/history':'List terminal conversations on this profile',
 '/open 1':'Continue a conversation from /history',
 '/model':'List models. /model 1 selects a model, 0 resets',
 '/stop':'Interrupt the active response (also Ctrl+C)',
 '/cancel 1':'Cancel a pending sign-in',
 '/logout 1':'Sign out after confirmation',
 '/clear':'Clear the screen without deleting chats',
 '/help':'Show this list',
 '/exit':'Exit ZoodAI'
};
const keys=Object.keys(commands).map(x=>x.split(' ')[0]);
const faDigits=s=>String(s).replace(/[۰-۹]/g,n=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(n)).replace(/[٠-٩]/g,n=>'٠١٢٣٤٥٦٧٨٩'.indexOf(n));
const profileTotal=require('./profiles.cjs').count(p.join(process.env.LOCALAPPDATA,'TrioDesk','data'));
const profile=t=>{
 const n=Number(faDigits(t));
 if(!Number.isSafeInteger(n)||n<1||n>profileTotal)throw Error('Choose an existing profile.');
 return n-1
};
function help(){
 print(mint('  ZoodAI CLI '+require('./version.json'))+'   |   Chat with Codex from this terminal');
 print('  Type a message and press Enter. Tab completes commands.');
 for(const [key,text] of Object.entries(commands))print('  '+mint(key.padEnd(15))+text);
 print('  Use // to start a message with a literal slash.');
 print('  Startup options: --account 1 | --usage | --help | --version')
}
function allowance(w){
 if(!w)return 'unavailable';
 const m=w.windowDurationMins;
 const label=m===10080?'weekly':m&&m%60===0?m/60+'h':m?m+'m':'limit';
 const n=Math.min(100,Math.max(0,100-w.usedPercent));
 const blocks=Math.round(n/10);
 const reset=w.resetsAt?new Date(w.resetsAt*1000).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'unknown';
 return label.padEnd(7)+' '+(n<=10?warn:mint)('['+'='.repeat(blocks)+'-'.repeat(10-blocks)+'] '+String(n).padStart(3)+'%')+' left   resets '+reset
}
async function main(){
 if(['--help','-h','/help'].includes(args[0]))return help();
 if(args[0]==='--version')return print('ZoodAI CLI '+require('./version.json'));
 const once=['--usage','/usage','--status'].includes(args[0]);
 if(args.length&&!(once&&args.length===1)&&!(args[0]==='--account'&&args.length===2))throw Error('Use ZoodAI-CLI.exe --help');
 let active=args[0]==='--account'?profile(args[1]):0;
 const root=p.join(process.env.LOCALAPPDATA,'TrioDesk','data'),note=p.join(root,'shared.txt');
 fs.mkdirSync(root,{recursive:true});
 const lock=p.join(root,'zoodai-terminal.lock');
 function acquire(){
  try{fs.writeFileSync(lock,String(process.pid),{flag:'wx'})}
  catch(e){
   if(e.code!=='EEXIST')throw e;
   const pid=Number(fs.readFileSync(lock,'utf8'));
   if(!Number.isSafeInteger(pid)||pid<1)throw Error('Could not read terminal lock.');
   try{process.kill(pid,0)}catch(err){if(err.code==='ESRCH'){fs.unlinkSync(lock);fs.writeFileSync(lock,String(process.pid),{flag:'wx'});return}throw err}
   throw Error('ZoodAI CLI is already open. Use /usage in the running window.')
  }
 }
 acquire();
 process.on('exit',()=>{try{if(fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock)}catch{}});
 const rooms=Array.from({length:profileTotal},(_,j)=>j+1).map(i=>{const r=new Room(root,i);r.terminal=true;return r});
 const models=rooms.map(()=>'');
 const folders=ws.discovery(root);
 let projectList=folders.list();
 for(const r of rooms)r.state.cwd=projectList[0]?.dir||r.rpc?.cwd;
 const library=require('./library.cjs').create();let localIndex=[];
 let confirmFull=false;
 let terminal,pendingLogout=-1,watcher,closing=false,waiting=false,runningTurn=null;
 const current=()=>rooms[active];
 const status=r=>r.state.error?'offline':r.state.pending?'waiting for browser':r.state.account?one(r.state.account.email||r.state.account.planType):'signed out';
 const mcp=r=>r.state.mcp==null?'checking':r.state.mcp?'connected':'offline';
 function dashboard(){
  print();print(mint('  Z O O D A I  '+require('./version.json'))+'   '+dim(' /  Codex CLI     •     '+rooms.length+' profiles     •     local MCP'));
  print(dim('  '+'─'.repeat(Math.max(20,Math.min(70,(process.stdout.columns||78)-5)))));
  rooms.forEach((r,i)=>{
   const a=r.state.account;
   print((i===active?mint('  > '):'    ')+paint(['96','95','93'][i],'0'+(i+1))+'   '+status(r)+(a?'  ['+one(a.planType)+']':'')+dim('   ·   MCP '+mcp(r)));
   if(r.state.error)print(warn('         '+one(r.state.error)));
   if(a){
    for(const w of r.state.limits||[])print('         '+allowance(w));
    if(r.state.limitError||!r.state.limits?.length)print(warn('         Usage unavailable or stale. Try /refresh.'));
    if(r.state.blocked)print(warn('         Limit reached. Waiting for reset.'));
   }
  });
  print(dim('  '+'─'.repeat(Math.max(20,Math.min(70,(process.stdout.columns||78)-5)))));
  print('  '+mint('/projects')+'   '+one(current().state.cwd||'Choose a directory')+'   '+warn(current().state.full?'FULL ACCESS':'read-only'));
  print('  '+mint('/login 1')+'    '+mint('/switch 2')+'    '+mint('/usage')+'    '+mint('/help')+'    '+mint('/exit'));print()
 }
 function prompt(){
  if(!terminal||closing||!tty)return;
  terminal.setPrompt(mint('trio')+dim(' / ')+paint(['96','95','93'][active],'0'+(active+1))+(models[active]?dim(' / '+one(models[active])):'')+' > ');
  terminal.prompt(true)
 }
 function report(x){
  if(tty){rl.cursorTo(process.stdout,0);rl.clearLine(process.stdout,0)}
  print(x);if(!waiting)prompt()
 }
 function loginWatch(i){
  clearInterval(watcher);
  watcher=setInterval(()=>{
   const r=rooms[i];if(r.state.pending)return;
   clearInterval(watcher);report('  Profile '+(i+1)+'   '+status(r)+(r.state.error?'   '+one(r.state.error):''));
  },600)
 }
 async function stream(r,start){
  let index=start,offset=0,toolId=null;
  while(true){
   const messages=r.current?.messages||[];
   while(index<messages.length){
    const m=messages[index];
    if(m.role==='user'){index++;continue}
    if(m.role==='tool'){
     if(toolId!==m.id){print(mint('\n  '+one(m.label)+'  ')+one(m.command));toolId=m.id}
     if(m.text.length>offset)out(clean(m.text.slice(offset)));
     offset=m.text.length;
     if(m.status==='inProgress'&&index===messages.length-1&&r.state.busy)break;
     print(dim('\n  '+one(m.status)+(m.code==null?'':'  exit '+m.code)));index++;offset=0;continue
    }
    if(!offset)out(m.role==='assistant'?mint('\n  Codex  '):warn('\n  ZoodAI  '));
    if(m.text.length>offset)out(clean(m.text.slice(offset)));
    offset=m.text.length;
    if(index===messages.length-1&&r.state.busy)break;
    print();index++;offset=0
   }
   if(!r.state.busy)break;
   await sleep(65)
  }
  if(r.state.error)print(warn(one(r.state.error)));
  print()
 }
 async function execute(raw){
  const text=raw.trim();if(!text)return;
  if(confirmFull){
   confirmFull=false;
   if(text!=='YES')return print('  Cancelled.');
   ws.access(current(),{cwd:current().state.cwd,full:true});
   return print(warn('  Full access enabled. /access read to disable.'))
  }
  if(pendingLogout>=0){
   const i=pendingLogout;pendingLogout=-1;
   if(text.toLowerCase()!=='yes')return print('  Sign-out cancelled.');
   await rooms[i].logout();models[i]='';return print('  Profile '+(i+1)+' signed out.')
  }
  const [first,...rest]=text.split(/\s+/),cmd=first.toLowerCase(),arg=rest[0];
  const r=current();
  if(!text.startsWith('/')||text.startsWith('//')){
   if(!r.state.account)throw Error('Sign in first with /login '+(active+1)+'.');
   if(r.state.busy||runningTurn)throw Error('A reply is in progress. Use /stop first.');
   const begin=r.current?.messages.length||0;
   print(dim('  Thinking…    Ctrl+C to stop'));
   const task=(async()=>{await r.start(text.replace(/^\/\//,'/'),models[active]);await stream(r,begin)})();
   runningTurn=task;
   try{await task}finally{runningTurn=null}
   return
  }
  if(!keys.includes(cmd)&&!['/status','/quit','/accounts'].includes(cmd))throw Error('Unknown command. Type /help.');
  if(!['/note','/project','/ps','/cmd'].includes(cmd)&&rest.length>(['/login','/switch','/logout','/cancel','/open','/model','/access','/codex'].includes(cmd)?1:0))throw Error('Invalid arguments. Type /help.');
  switch(cmd){
   case '/help':return help();
   case '/codex':{
    if(!arg||!localIndex.length)localIndex=await library.list();
    if(!arg){print(mint('  Codex • '+localIndex.length+' local threads / read only'));localIndex.forEach((x,i)=>print('  '+(i+1)+'. '+(x.archived?'[archived] ':'')+one(x.title)));return}
    const x=localIndex[Number(faDigits(arg))-1];if(!x)throw Error('Choose a number from /codex.');
    let cursor=null;const pages=[];
    do{const slice=await library.read(x.id,cursor);pages.push(slice.messages);cursor=slice.next}while(cursor!=null);
    print(mint('  '+one(x.title)));let count=0;
    for(const batch of pages.reverse())for(const m of batch){count++;print(mint('\n  '+m.role+'  ')+clean(m.text))}
    if(!count)print('  No saved messages.');return
   }
   case '/projects':projectList=folders.list();projectList.forEach((x,i)=>print('  '+(i+1)+'. '+one(x.name)+'   '+one(x.dir)));return;
   case '/project':{
    const path=text.slice(first.length).trim().replace(/^"|"$/g,'');
    const dir=/^\d+$/.test(faDigits(path))?projectList[+faDigits(path)-1]?.dir:folders.remember(path);
    if(!dir)throw Error('Choose a valid folder with /projects.');
    ws.bind(r,dir);return dashboard()
   }
   case '/access':
    if(arg==='full'){
     confirmFull=true;return print(warn('  Full Windows user access, network and commands outside this project without individual prompts. This permission is saved for the chat. Type YES to allow for '+one(r.state.cwd)+'.'))
    }
    if(arg==='read')ws.access(r,{cwd:r.state.cwd,full:false});
    return print('  '+(r.state.full?'Full access':'Read only. Use /access full to enable commands.'));
   case '/cmd':case '/ps':{
    if(!r.state.full)throw Error('Select a project, then use /access full.');
    const command=text.slice(first.length).trim();
    const promise=ws.run(r,{command,cwd:r.state.cwd,shell:cmd.slice(1)});
    const item=r.local.item;let count=0;
    print(mint('  Run command  ')+one(command));
    while(r.local){out(clean(item.text.slice(count)));count=item.text.length;await sleep(80)}
    await promise;out(clean(item.text.slice(count)));return print(dim('\n  '+one(item.status)+'  exit '+(item.code??'-')+'  '+item.duration+' ms'))
   }
   case '/exit':case '/quit':closing=true;return;
   case '/clear':if(tty)console.clear();return dashboard();
   case '/usage':case '/status':case '/accounts':await Promise.all(rooms.map(x=>x.limits()));return dashboard();
   case '/refresh':await Promise.all(rooms.map(x=>x.refresh()));return dashboard();
   case '/switch':active=profile(arg);print('  Profile '+(active+1)+' selected. '+status(current()));if(current().current)print(dim('  Current chat: '+one(current().current.title)));return;
   case '/login':{
    const i=arg?profile(arg):active,x=rooms[i];
    if(x.state.account)return print('  Already signed in: '+status(x));
    if(rooms.some(a=>a.state.pending))throw Error('Finish or cancel the pending login first.');
    if(x.state.error)await x.refresh();
    const url=await x.login();
    const helper=spawn(p.join(process.env.SystemRoot,'System32','rundll32.exe'),['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'});
    helper.on('error',()=>report(warn('  Could not open the browser. Cancel with /cancel '+(i+1)+'.')));
    helper.unref();active=i;loginWatch(i);
    return print('  Finish sign-in for profile '+(i+1)+' in your browser. Never paste credentials here.')
   }
   case '/cancel':{
    const x=rooms[arg?profile(arg):active];if(!x.state.pending)throw Error('No sign-in in progress.');
    clearInterval(watcher);await x.cancel();return print('  Sign-in cancelled.')
   }
   case '/logout':{
    const i=arg?profile(arg):active;
    if(!rooms[i].state.account)throw Error('Already signed out.');
    pendingLogout=i;return print(warn('  Sign out of '+status(rooms[i])+'? Type yes to confirm, anything else to cancel.'))
   }
   case '/mcp':await Promise.all(rooms.map(x=>x.mcp()));for(const x of rooms)print('  0'+x.i+'   trio_notes  /  read_shared_note   '+mcp(x));return;
   case '/note':{
    if(!arg)return print(clean(fs.existsSync(note)?fs.readFileSync(note,'utf8'):'  Shared notebook is empty.'));
    const data=text.slice(first.length).trim();
    if(data.length>18000)throw Error('Shared note is too long.');
    save(note,data);return print('  Saved to the shared notebook for all profiles.')
   }
   case '/new':r.choose(null);return print('  New conversation. Type your first message.');
   case '/history':if(!r.chats.length)return print('  No terminal conversations yet.');
    r.chats.forEach((c,i)=>print('  '+(c===r.current?'> ':'  ')+(i+1)+'. '+one(c.title)));return;
   case '/open':{
    const c=r.chats[Number(faDigits(arg))-1];if(!c)throw Error('Choose a conversation number from /history.');
    r.choose(c.id);for(const m of c.messages)print(mint('\n  '+m.role+'  ')+clean(m.text));return
   }
   case '/model':{
    const list=r.state.models;
    if(!arg){print('  0. Codex default');list.forEach((m,i)=>print('  '+(i+1)+'. '+one(m.id)));return}
    const n=Number(faDigits(arg));if(!Number.isInteger(n)||n<0||n>list.length)throw Error('Choose a number from /model.');
    models[active]=n?list[n-1].id:'';return print('  Model: '+one(models[active]||'Codex default'))
   }
   case '/stop':if(r.state.busy)await r.stop();else print('  No active turn.');return;
  }
 }
 try{
  print(dim('  Connecting to Codex…'));
  let ticks=0;
  const spinner=tty?setInterval(()=>out('\r  '+mint(['|','/','-','\\'][ticks++%4])+'  Profiles ready: '+rooms.filter(r=>!r.state.starting).length+'/'+rooms.length),160):null;
  try{await Promise.all(rooms.map(r=>r.boot()))}
  finally{clearInterval(spinner);if(tty){rl.cursorTo(process.stdout,0);rl.clearLine(process.stdout,0)}}
  dashboard();
  if(once)return;
  if(current().current)print(dim('  Current chat: '+one(current().current.title)+'   /new to start fresh'));
  const periodic=setInterval(()=>rooms.forEach(r=>r.limits()),180000);periodic.unref();
  terminal=rl.createInterface({input:process.stdin,output:process.stdout,terminal:tty&&!!process.stdin.isTTY,historySize:0,crlfDelay:Infinity,completer:line=>[keys.filter(k=>k.startsWith(line)),line]});
  const interrupt=()=>{
   if(current().state.busy){current().stop().catch(e=>report(warn(one(readable(e)))));return}
   if(terminal.line){terminal.write(null,{ctrl:true,name:'u'});return}
   closing=true;terminal.close()
  };
  terminal.on('SIGINT',interrupt);process.on('SIGINT',interrupt);
  prompt();
  let work=Promise.resolve();
  await new Promise(done=>{
   terminal.on('line',line=>{
    if(current().state.busy&&line.trim()==='/stop'){current().stop().catch(e=>print(warn(one(readable(e)))));return}
    if(tty&&waiting){print(warn('  Please wait, or use Ctrl+C to interrupt.'));return}
    waiting=true;
    work=work.then(async()=>{
     if(closing)return;
     try{await execute(line)}catch(e){print(warn('  '+one(readable(e))))}
     waiting=false;if(closing)terminal.close();else prompt()
    })
   });
   terminal.once('close',done)
  });
  await work
 }finally{
  closing=true;library.close();clearInterval(watcher);
  for(const r of rooms){if(r.state.pending)await r.cancel().catch(()=>{});r.rpc?.close()}
 }
}
main().then(()=>process.exit(0)).catch(e=>{console.error(one(readable(e)));process.exit(1)});

