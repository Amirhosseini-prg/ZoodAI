'use strict';
const fs=require('fs'),p=require('path'),os=require('os'),crypto=require('crypto'),{StringDecoder}=require('string_decoder');
const {execFileSync}=require('child_process');
let DatabaseSync;
try{({DatabaseSync}=require('node:sqlite'))}catch{}
const json=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch{return d}};
const small=s=>String(s).toLowerCase(),same=(a,b)=>small(a)===small(b);
function real(dir){
 if(typeof dir==='string'&&dir.startsWith(String.fromCharCode(92,92,63,92)))dir=dir.slice(4);
 if(typeof dir!=='string'||!(/^[a-z]:[\\]/i.test(dir))||dir.includes('\0'))throw Error('مسیر مطلق یک پوشهٔ محلی را وارد کن.');
 const x=fs.realpathSync.native(dir);
 if(!fs.statSync(x).isDirectory())throw Error('مسیر پوشه نیست.');
 return x
}
function checked(root,path,full=false){
 if(typeof path!=='string'||path.includes('\0')||path.includes(':')||p.isAbsolute(path))throw Error('مسیر درست نیست.');
 const file=fs.realpathSync.native(p.resolve(root,path||'.'));
 const rel=p.relative(root,file);
 if(!full&&(rel==='..'||rel.startsWith('..\\')||p.isAbsolute(rel)))throw Error('مسیر خارج از پوشهٔ پروژه است.');
 return file
}
function kind(name){
 const ext=p.extname(name).slice(1).toLowerCase();
 if(/^(js|cjs|mjs|ts|tsx|jsx|java|kt|php|css|scss|html|py|c|cpp|cs|go|h|rs|lua|sh|bat|cmd|ps1|sql|vue|svelte|rb|swift|dart|xml)$/.test(ext))return 'code';
 if(/^(svg|jpg|jpeg|png|gif|ico|bmp|wav|webp|mp4|mp3|mov|webm|ogg|mkv|avif|dds|dff|txd)$/.test(ext))return 'media';
 if(/^(pdf|md|docx?|txt|rtf|xlsx?|pptx?|log|rst|odt)$/.test(ext))return 'docs';
 if(/^(json|jsonl|ndl|yaml|yml|toml|ini|db|cfg|conf|csv|tsv|sqlite|map|lock)$/.test(ext))return 'data';
 return 'other'
}
function discovery(root,fixture){
 const home=os.homedir();
 let docs=p.join(home,'Documents');
 if(!fixture)try{
 const result=execFileSync(p.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',"[Console]::OutputEncoding=[Text.Encoding]::UTF8;[Environment]::GetFolderPath('MyDocuments')"],{windowsHide:true,timeout:3500,encoding:'utf8'}).trim();
 if(p.isAbsolute(result))docs=result
 }catch{}
 const from=fixture||p.join(docs,'Codex');
 const store=p.join(root,'zoodai-folders.json'),state=fixture?p.join(root,'test-state.json'):p.join(home,'.codex','.codex-global-state.json');
 const added=json(store,[]);
 function list(){
  const found=new Map();
  function add(path,name,source){
   try{
    const dir=real(path);
    if(!found.has(small(dir)))found.set(small(dir),{dir,name:name||p.basename(dir)||dir,source});
   }catch{}
  }
  add(from,'Codex','documents');
  const config=json(state,{});
  for(const project of Object.values(config['local-projects']||{})){
   const roots=Array.isArray(project?.rootPaths)?project.rootPaths:project?.rootPaths?[project.rootPaths]:[];
   for(const path of roots)add(path,project.name,'codex')
  }
  const saved=Array.isArray(config['electron-saved-workspace-roots'])?config['electron-saved-workspace-roots']:[];
  for(const path of saved)add(path,null,'codex');
  if(!fixture&&DatabaseSync){
   const codexDir=p.join(home,'.codex');
   const sqlite=fs.readdirSync(codexDir,{withFileTypes:true})
    .filter(x=>x.isFile()&&/^state_\d+\.sqlite$/i.test(x.name))
    .map(x=>x.name).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0];
   if(sqlite)try{
    const db=new DatabaseSync(p.join(codexDir,sqlite),{readOnly:true});
    const rows=db.prepare(`SELECT projects.name, projects.position, projects.updated_at_ms, project_roots.path
      FROM projects LEFT JOIN project_roots ON project_roots.project_id=projects.id
      WHERE project_roots.path IS NOT NULL AND project_roots.path<>''
      ORDER BY projects.position DESC, projects.updated_at_ms DESC`).all();
    for(const row of rows)add(row.path,row.name,'codex');
    db.close()
   }catch{}
  }
  for(const path of added)add(path,null,'custom');
  return [...found.values()]
 }
 function remember(path){
  const dir=real(path);if(!list().some(x=>same(x.dir,dir))){added.unshift(dir);fs.writeFileSync(store,JSON.stringify(added.slice(0,80)))}
  return dir
 }
 return {list,remember}
}
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
function preview(r,rel){
 const path=checked(r.state.cwd,rel),s=fs.statSync(path);
 if(!s.isFile()||s.size>1024*1024)throw Error('پیش‌نمایش فقط برای فایل‌های متنی تا یک مگابایت است.');
 const buf=fs.readFileSync(path);
 if(buf.includes(0))throw Error('این فایل متنی نیست.');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{throw Error('فقط فایل متنی UTF-8 پشتیبانی می‌شود.')}
 return {rel,text,stamp:digest(buf),size:s.size,bom:buf[0]===239&&buf[1]===187&&buf[2]===191,crlf:text.includes('\r\n')}
}
function writeFile(r,b){
 r.free();
 if(!r.state.full)throw Error('ابتدا دسترسی کامل را برای پروژه فعال کن.');
 if(!same(r.state.cwd,b.cwd))throw Error('پروژه تغییر کرده است.');
 const old=preview(r,b.rel);
 if(old.stamp!==b.stamp)throw Error('فایل روی دیسک تغییر کرده. نسخهٔ جدید را باز کن تا تغییرات از بین نرود.');
 if(typeof b.text!=='string'||b.text.includes('\0'))throw Error('متن معتبر نیست.');
 const data=(old.bom?'\uFEFF':'')+(old.crlf?b.text.replace(/\r?\n/g,'\r\n'):b.text);
 if(Buffer.byteLength(data)>1024*1024)throw Error('فایل بزرگ‌تر از یک مگابایت است.');
 const path=checked(r.state.cwd,b.rel);
 const tmp=path+'.zoodai-'+crypto.randomUUID()+'.tmp';
 fs.writeFileSync(tmp,data,{flag:'wx'});
 try{fs.renameSync(tmp,path)}catch(e){try{fs.unlinkSync(tmp)}catch{}throw e}
 return preview(r,b.rel)
}
function ls(r,b){
 const base=real(r.state.cwd);
 if(!same(base,b.cwd))throw Error('پروژه تغییر کرد.');
 const dir=checked(base,b.rel||'');
 const q=small(b.q||'');
 const all=fs.readdirSync(dir,{withFileTypes:true}).filter(v=>v.isDirectory()||v.isFile())
 .filter(v=>small(v.name).includes(q)&&(!b.kind||v.isDirectory()||kind(v.name)===b.kind))
 .sort((x,y)=>Number(y.isDirectory())-Number(x.isDirectory())||x.name.localeCompare(y.name,'en',{numeric:true}));
 const offset=Math.max(0,Number(b.offset)||0);
 return {total:all.length,rel:p.relative(base,dir),files:all.slice(offset,offset+150).map(v=>({name:v.name,rel:p.relative(base,p.join(dir,v.name)),kind:v.isDirectory()?'dir':kind(v.name)}))}
}
function bind(r,dir){
 r.free();dir=real(dir);
 if(!same(r.state.cwd,dir)){
 r.state.cwd=dir;r.state.full=false;r.console=[];r.state.selected=null;r.loaded.clear();r.changed()
 }
}
function access(r,b){
 r.free();
 if(!r.state.cwd||!same(real(r.state.cwd),b.cwd))throw Error('اول پوشهٔ پروژه را انتخاب کن.');
 if('thread' in b&&b.thread!==r.state.selected)throw Error('Chat changed. Reopen access settings.');
 r.rememberAccess?.(b.full===true);
 r.state.full=b.full===true;
 r.loaded.clear();r.changed()
}
function taskEvent(r,m,x){
 const t=r.local;
 if(!t||x.processId!==t.processId)return;
 const stream=x.stream==='stderr'?'stderr':'stdout';
 t.item.text=(t.item.text+t[stream].write(Buffer.from(x.deltaBase64,'base64'))).slice(-64000);
 if(x.capReached)t.item.text+='\n[… output truncated]';
 r.changed()
}
function run(r,b,cb){
 r.free();
 if(!r.state.full||!same(real(r.state.cwd),b.cwd))throw Error('برای اجرای دستور، دسترسی کامل را در همین پروژه روشن کن.');
 if(typeof b.command!=='string'||!b.command.trim()||b.command.length>8192||b.command.includes('\0'))throw Error('دستور معتبر نیست.');
 const ps=b.shell!=='cmd',cmd=ps?[p.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),'-NoLogo','-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[Text.Encoding]::UTF8; '+b.command]:[p.join(process.env.SystemRoot,'System32','cmd.exe'),'/d','/c','chcp 65001>nul & '+b.command];
 const processId=crypto.randomUUID(),start=Date.now(),item={role:'tool',kind:'commandExecution',id:processId,label:ps?'PowerShell':'CMD',command:b.command,cwd:b.cwd,text:'',status:'inProgress',at:start};
 const task=r.local={item,processId,stdout:new StringDecoder('utf8'),stderr:new StringDecoder('utf8')};
 Object.assign(r.state,{busy:true,runningLocal:true,activity:'Run command',since:start});
 r.console.push(item);r.console=r.console.slice(-25);r.changed();
 const promise=r.rpc.request('command/exec',{command:cmd,processId,cwd:b.cwd,streamStdoutStderr:true,timeoutMs:300000,outputBytesCap:128000,sandboxPolicy:{type:'dangerFullAccess'}},315000).then(x=>{
 item.text+=task.stdout.end()+task.stderr.end()+(x.stdout||'')+(x.stderr||'');item.code=x.exitCode;item.status=task.cancelled?'interrupted':x.exitCode===0?'completed':'failed'
 }).catch(e=>{item.status=task.cancelled?'interrupted':'failed';item.text+='\n'+String(e.message).slice(0,600)})
 .finally(()=>{item.duration=Date.now()-start;r.local=null;r.state.busy=false;r.state.runningLocal=false;r.changed();cb?.()});
 return promise
}
module.exports={discovery,ls,bind,access,preview,writeFile,run,taskEvent,real,same};
