'use strict';
const fs=require('fs'),p=require('path'),http=require('http'),crypto=require('crypto'),{spawn}=require('child_process');
const {Room,save,readable}=require('./room.cjs');
const root=process.argv.includes('--test')?p.resolve('test-profiles'):p.join(process.env.LOCALAPPDATA,'TrioDesk','data'),note=p.join(root,'shared.txt');
fs.mkdirSync(root,{recursive:true});
const token=crypto.randomBytes(32).toString('hex'),profiles=require('./profiles.cjs'),rooms=Array.from({length:profiles.count(root)},(_,i)=>new Room(root,i+1));
const ws=require('./workspace.cjs'),testing=process.argv.includes('--test'),native=process.argv.includes('--native');
const folders=ws.discovery(root,testing?p.resolve('test-project'):null);
const library=require('./library.cjs').create(testing?p.join(root,'library-fixture'):undefined);
const original=new (require('./original.cjs').Original)(library,testing?p.join(root,'library-fixture'):undefined);
original.accessRoot=root;
// Keep the existing Codex Local slot stable when adding profiles.
const slots=()=>[...rooms.slice(0,3),original,...rooms.slice(3)];
const team=require('./teams.cjs').teams(slots);
const uiFile=p.join(root,'appearance.json');
function preferences(value){
 return {theme:['dark','light','system'].includes(value?.theme)?value.theme:'system',chats:value?.chats!==false,tasks:value?.tasks!==false}
}
let appearance=preferences();
try{appearance=preferences(JSON.parse(fs.readFileSync(uiFile,'utf8')))}catch{}
const prefs=p.join(root,'zoodai-projects.json');let remembered=[];
try{remembered=JSON.parse(fs.readFileSync(prefs,'utf8'))}catch{}
for(const room of rooms){
 const projects=folders.list();
 room.state.cwd=projects.find(x=>x.dir===remembered[room.i-1])?.dir||projects[0]?.dir;
}
async function bootAccounts(){
 const {Bridge}=require('./bridge.cjs');
 if(!testing){
  try{
   const rpc=await original.connect();
   Bridge.installed=await rpc.request('plugin/installed',{cwds:[]},15000);
  }catch{Bridge.catalogWarning='Could not refresh local Codex plugins. Restart to retry.'}
 }
 if(!closing)rooms.forEach(r=>r.boot())
}
function remember(){try{save(prefs,JSON.stringify(rooms.map(r=>r.state.cwd)))}catch{}}
let host,last=Date.now(),closing=false,loginLock=false;
const mime={js:'text/javascript',css:'text/css',html:'text/html',webp:'image/webp',woff2:'font/woff2',svg:'image/svg+xml'};
async function handle(b){
 const room=slots()[b.i];if(!Number.isInteger(b.i)||!room)throw Error('حساب نامعتبر است.');
 if(room.accountForTeam){
  if(b.action==='stop'){await team.stop();return {ok:true}}
  if(!['state','appearance','stopTeam','projects','files','readFile','codexIndex','codexRead','addAccount','catalog','note','save'].includes(b.action))throw Error('This account is working on a team. Stop the team first.')
 }
 if(room===original&&['login','cancel','logout','remove','organize','select','chooseFolder'].includes(b.action))throw Error('این عملیات فقط برای پروفایل‌های ZoodAI است.');
 if(room===original&&['send','run','writeFile','access','stop'].includes(b.action)&&((!original.current&&!['send','access'].includes(b.action))||b.thread!==original.state.selected||original.opening&&b.action!=='stop'))throw Error('گفتگو تغییر کرده. دوباره تلاش کن.');
 switch(b.action){
  case 'nativeNew':{
   const dir=folders.list().find(x=>x.dir===b.cwd)?.dir;
   if(!dir&&b.cwd!==room.state.cwd)throw Error('Select an existing project.');
   return original.blank(dir||room.state.cwd)
  }
  case 'appearance':{
   const next=preferences(b.settings);
   save(uiFile,JSON.stringify(next));appearance=next;break
  }
  case 'catalog':return room.catalogs();
  case 'state':return slots().map((r,i)=>({...r.snapshot(i===b.i?b.rev:r.rev),...(i===b.i?{team:team.snapshot()}:{})}));
  case 'addAccount':{
   const next=new Room(root,profiles.allocate(root,rooms.length));
   next.state.cwd=room.state.cwd||folders.list()[0]?.dir;
   rooms.push(next);remember();next.boot();
   return {index:slots().indexOf(next)}
  }
  case 'startTeam':return team.start(b,room.state.cwd);
  case 'stopTeam':await team.stop();break;
  case 'continueCodex':return original.open(b.id);
  case 'continueInCodex':{if(room===original)throw Error('این گفت‌وگو از قبل در Codex است.');const c=room.chats.find(x=>x.id===b.id)||room.current;if(!c)throw Error('گفت‌وگو پیدا نشد.');return original.importChat({...c,account:room.state.account});}
  case 'olderCodex':await original.older(b.id);break;
  case 'codexIndex':return library.list();
  case 'codexRead':return library.read(b.id,b.before);
  case 'projects':return folders.list();
  case 'chooseFolder':{
   room.free();const dir=folders.remember(b.path);ws.bind(room,dir);remember();return {dir}
  }
  case 'access':ws.access(room,b);break;
  case 'files':return ws.ls(room,b);
  case 'readFile':if(room.state.cwd!==b.cwd)throw Error('پروژه تغییر کرد.');return ws.preview(room,b.rel);
  case 'writeFile':return ws.writeFile(room,b);
  case 'run':ws.run(room,b);break;
  case 'clearConsole':room.free();room.console=[];room.changed();break;
  case 'organize':{
   room.free();const c=room.chats.find(x=>x.id===b.id);if(!c)throw Error('گفتگو پیدا نشد.');
   c.title=String(b.title||c.title).trim().slice(0,95)||c.title;c.pin=!!b.pin;c.group=String(b.group||'').trim().slice(0,42);
   room.persist();room.changed();break
  }
  case 'refresh':await Promise.all([...rooms,original].filter(r=>!r.accountForTeam).map(r=>r.refresh()));break;
  case 'login':
   if(loginLock||rooms.some(r=>r.state.pending&&r!==room))throw Error('اول ورود قبلی را تمام یا لغو کن.');
   loginLock=true;
   try{
    if(room.state.pending)await room.cancel();
    const url=await room.login();
    if(native){
     const cp=spawn(p.join(process.env.SystemRoot,'System32','rundll32.exe'),['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'});
     cp.once('error',()=>{room.state.error='مرورگر باز نشد. ورود رو لغو کن و دوباره تلاش کن.'});cp.unref();
     return {opened:true}
    }
    return {url}
   }finally{loginLock=false}
  case 'cancel':await room.cancel();break;
  case 'logout':await room.logout();team.forget(b.i);break;
  case 'send':if(b.thread!==room.state.selected)throw Error('Chat changed. Try again.');if(!room.state.cwd||room.state.cwd!==b.cwd||!!room.state.full!==!!b.full)throw Error('پوشه یا دسترسی پروژه تغییر کرده. دوباره بررسی کن.');await room.start(b.text,b.model,b.effort,b.attachments??b.attachment,b.extensions);break;
  case 'stop':await room.stop();break;
  case 'select':room.choose(b.id);remember();break;
  case 'remove':room.remove(b.id);break;
  case 'note':return {text:fs.existsSync(note)?fs.readFileSync(note,'utf8'):''};
  case 'save':
   if(typeof b.text!=='string'||b.text.length>18000)throw Error('اندازهٔ یادداشت نامعتبر است.');
   save(note,b.text);break;
  default:throw Error('درخواست ناشناخته');
 }
 return {ok:true}
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'");
 const deny=()=>{res.writeHead(403);res.end()};
 if(req.headers.host!==host)return deny();
 if(req.method==='GET'){
  const name=req.url==='/'?'index.html':req.url.substring(1),type=mime[p.extname(name).slice(1)];
  if(!/^[a-z0-9_.-]+$/.test(name)||!type||!fs.existsSync(p.join(__dirname,'ui',name)))return deny();
  res.setHeader('Content-Type',type);
  if(name==='index.html'){
   const html=fs.readFileSync(p.join(__dirname,'ui',name),'utf8');
   res.end(html.replace('<body ', '<body data-theme="'+appearance.theme+'" data-chats="'+appearance.chats+'" data-tasks="'+appearance.tasks+'" '));return
  }
  fs.createReadStream(p.join(__dirname,'ui',name)).pipe(res);return
 }
 if(req.method!=='POST'||req.url!=='/api'||req.headers.origin!=='http://'+host||req.headers['x-zoodai']!==token)return deny();
 last=Date.now();res.setHeader('Content-Type','application/json; charset=utf-8');
 try{
  let body='';req.setEncoding('utf8');
  for await(const chunk of req){body+=chunk;if(body.length>42000000)return deny()}
  res.end(JSON.stringify(await handle(JSON.parse(body))))
 }catch(e){res.end(JSON.stringify({error:readable(e)}))}
});
function close(){
 if(closing)return;closing=true;library.close();original.rpc?.close();
 for(const r of rooms){try{r.persist();r.rpc?.close()}catch{}}
 server.close();setTimeout(()=>process.exit(0),1700)
}
process.on('SIGINT',close);process.on('SIGTERM',close);
function launch(){
 const url='http://'+host+'/#'+token;
 if(testing||native){console.log(url);return}
 const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).map(x=>p.join(x,'Microsoft','Edge','Application','msedge.exe')).find(x=>fs.existsSync(x));
 if(edge)spawn(edge,['--app='+url,'--window-size=1290,850'],{windowsHide:false,stdio:'ignore',detached:true}).unref();
 else spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'}).unref()
}
server.listen(0,'127.0.0.1',()=>{
 host='127.0.0.1:'+server.address().port;
 if(native){launch();bootAccounts();process.stdin.resume();process.stdin.once('end',close);setInterval(()=>{for(const r of [...rooms,original])if(r.key)r.limits()},180000);return}
 const lock=p.join(root,'zoodai-running.json');
 if(fs.existsSync(lock)){
  try{const old=JSON.parse(fs.readFileSync(lock));process.kill(old.pid,0);
   if(old.pid!==process.pid&&old.id){fs.writeFileSync(p.join(root,'zoodai-show'),old.id);return close()}
  }catch{}
 }
 const id=crypto.randomUUID();save(lock,JSON.stringify({id,pid:process.pid}));
 launch();bootAccounts();
 setInterval(()=>{
   const f=p.join(root,'zoodai-show');
   if(fs.existsSync(f)&&fs.readFileSync(f,'utf8')===id){fs.unlinkSync(f);last=Date.now();launch()}
   if(Date.now()-last>130000&&!original.state.busy&&!rooms.some(r=>r.state.busy||r.state.pending)){
    try{fs.unlinkSync(lock)}catch{}close()
   }
 },1200);
 setInterval(()=>{for(const r of [...rooms,original])if(r.key)r.limits()},180000)
});


