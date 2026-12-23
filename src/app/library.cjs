'use strict';
const os=require('os'),path=require('path'),fs=require('fs'),{fork}=require('child_process');
const home=path.join(os.homedir(),'.codex');
function dbFile(dir,re){
 const file=fs.readdirSync(dir).filter(x=>re.test(x)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))[0];
 if(!file)throw Error('پایگاه دادهٔ محلی Codex پیدا نشد.');
 return path.join(dir,file)
}
function query(dir,re,task){
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(dbFile(dir,re),{readOnly:true});
 try{db.exec('PRAGMA query_only=ON;PRAGMA busy_timeout=1800;PRAGMA trusted_schema=OFF;');return task(db)}
 finally{db.close()}
}
const state=(dir,task)=>query(dir,/^state_\d+\.sqlite$/,task);
function list(dir){
 return state(dir,db=>db.prepare("SELECT t.id, substr(coalesce(nullif(t.name,''),nullif(t.title,''),nullif(t.preview,''),'بدون عنوان'),1,210) as title,t.cwd,t.updated_at as updated,t.archived,t.is_pinned as pinned, s.name as section FROM threads t LEFT JOIN thread_sections s ON s.id=t.thread_section_id WHERE t.source IN ('vscode','cli','appServer','app_server','exec','unknown') ORDER BY t.is_pinned DESC, t.updated_at DESC, t.id DESC").all().map(x=>({...x,title:x.title.replace(/\s+/g,' ').trim()})))
}
function extract(item){
 if(item.type==='agentMessage')return {role:'assistant',text:String(item.text||'')};
 if(item.type!=='userMessage')return null;
 const content=item.content||[],images=content.filter(x=>['image','input_image','localImage'].includes(x.type));
 const attachments=images.map(image=>{let data=image.image_url||image.url||image.data;if(typeof data==='string'&&data.startsWith('data:'))return {name:'Image',type:data.slice(5,data.indexOf(';'))||'image/png',dataUrl:data};if(typeof data==='string'&&fs.existsSync(data)){try{return {name:path.basename(data),type:'image/'+(path.extname(data).slice(1)||'png'),dataUrl:'data:image/'+(path.extname(data).slice(1)||'png')+';base64,'+fs.readFileSync(data).toString('base64')}}catch{}}return null}).filter(Boolean);
 const text=content.map(x=>{
  if(x.type==='text'||x.type==='input_text')return String(x.text||'');
  if(['image','input_image','localImage'].includes(x.type))return attachments.length?'':'[Image]';
  if(['audio','localAudio'].includes(x.type))return '[صدا]';
  return x.name?String(x.name):''
 }).join('\n').trim();
 return {role:'user',text,...(attachments.length?{attachments}:{})}
}
async function fallback(dir,relative){
 if(!relative||!fs.existsSync(relative))return [];
 const full=fs.realpathSync.native(relative);
 if(!full.endsWith('.jsonl')||!['sessions','archived_sessions'].some(n=>full.toLowerCase().startsWith((path.join(dir,n)+path.sep).toLowerCase())))return [];
 const rows=[],events=[];
 const it=require('readline').createInterface({input:fs.createReadStream(full),crlfDelay:Infinity});
 for await(const line of it){
  let x;try{x=JSON.parse(line)}catch{continue}
  const m=x.payload;
  if(!m)continue;
  if(x.type==='event_msg'&&['user_message','agent_message'].includes(m.type)&&typeof m.message==='string')
   events.push({role:m.type==='user_message'?'user':'assistant',text:m.message});
  if(x.type==='response_item'&&m.type==='message'&&['user','assistant'].includes(m.role)){
   const text=(m.content||[]).map(c=>['input_text','output_text'].includes(c.type)?String(c.text||''):'').join('\n').trim();
   if(text&&!/^(<environment_context>|# AGENTS\.md instructions|<permissions instructions>|<developer_instructions>)/i.test(text))rows.push({role:m.role,text})
  }
 }
 return events.length?events:rows
}
async function read(dir,id,before){
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))throw Error('شناسهٔ گفتگو نامعتبر است.');
 const match=state(dir,db=>db.prepare("SELECT rollout_path FROM threads WHERE id=? AND source IN ('vscode','cli','appServer','app_server','exec','unknown')").get(id));
 if(!match)throw Error('گفتگو دیگر در فهرست Codex نیست.');
 const end=before==null?Number.MAX_SAFE_INTEGER:before;
 if(!Number.isSafeInteger(end)||end<0)throw Error('شمارهٔ صفحه معتبر نیست.');
 const size=60;
 const rows=query(dir,/^thread_history_\d+\.sqlite$/,db=>db.prepare("SELECT rollout_ordinal AS n,item_json AS item FROM thread_items WHERE thread_id=? AND rollout_ordinal < ? AND item_type IN ('userMessage','agentMessage') ORDER BY rollout_ordinal DESC LIMIT ?").all(id,end,size+1));
 if(!rows.length&&before==null){
  const messages=await fallback(dir,match.rollout_path);
  return {messages,next:null}
 }
 const data=rows.slice(0,size).reverse();
 const messages=data.map(x=>{try{return extract(JSON.parse(x.item))}catch{return {role:'info',text:'پیام خوانده نشد.'}}}).filter(Boolean);
 return {messages,next:rows.length>size?data[0].n:null}
}
function create(dir=home){
 let worker,seq=0;const pending=new Map();
 function start(){
  const child=fork(__filename,[dir],{execArgv:['--experimental-sqlite','--no-warnings'],stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
  child.on('message',m=>{const job=pending.get(m.seq);if(!job)return;pending.delete(m.seq);clearTimeout(job.t);if(m.error)job.reject(Error(m.error));else job.resolve(m.data)});
  const down=()=>{if(worker!==child)return;worker=null;for(const job of pending.values()){clearTimeout(job.t);job.reject(Error('ارتباط با تاریخچهٔ Codex قطع شد.'))}pending.clear()};
  child.on('error',down);child.on('exit',down);return child
 }
 function send(method,id,before){
  if(!worker)worker=start();
  const n=++seq;
  return new Promise((resolve,reject)=>{
   const t=setTimeout(()=>{pending.delete(n);reject(Error('خواندن تاریخچه طول کشید. دوباره تلاش کن.'))},30000);
   pending.set(n,{t,resolve,reject});worker.send({method,id,before,seq:n})
  })
 }
 return {list:()=>send('list'),read:(id,before)=>send('read',id,before),close:()=>worker?.kill()}
}
if(require.main===module&&process.send){
 process.on('disconnect',()=>process.exit(0));
 process.on('message',async({method,id,before,seq})=>{
  try{const data=method==='list'?list(process.argv[2]):await read(process.argv[2],id,before);if(process.connected)process.send({seq,data})}
  catch(e){if(process.connected)process.send({seq,error:/[\u0600-\u06ff]/.test(e.message)?e.message:'خواندن تاریخچهٔ محلی Codex ممکن نشد. دوباره تلاش کن.'})}
 })
}
module.exports={create,list,read};
