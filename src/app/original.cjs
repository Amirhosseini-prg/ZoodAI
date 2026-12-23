'use strict';
const {Room}=require('./room.cjs'),{real,same}=require('./workspace.cjs'),{Bridge}=require('./bridge.cjs');
const os=require('os'),p=require('path');
class Original extends Room{
 constructor(library,home=p.join(os.homedir(),'.codex'),Driver=Bridge){
  super(home,0,Driver);this.library=library;this.native=true;this.state={original:true,starting:false,models:[],busy:false,full:false};
 }
 // The Codex server owns persistence. Never write this display cache to a profile.
 persist(){}
 async connect(){
  if(!this.rpc||this.rpc.down){
   this.loaded.clear();
   const rpc=this.rpc=new this.Driver(this.root,0,(m,x)=>{if(this.rpc===rpc)this.event(m,x)});
   await rpc.ready
  }
  return this.rpc
 }
 async who(){
  const {account,userId}=await (await this.connect()).request('account/read',{refreshToken:false});
  if(!account||account.type!=='chatgpt')throw Error('برای ادامه، اول در خود Codex با حساب مربوط به گفتگو وارد شو.');
  return {account,key:userId||account.email}
 }
 async release(){
  if(this.attached&&this.rpc&&!this.rpc.down){
   const id=this.attached;this.attached=null;
   try{await this.rpc.request('thread/unsubscribe',{threadId:id},5000)}catch{}
  }
  this.loaded.clear()
 }
 async open(id){
  this.free();
  if(this.opening)throw Error('لطفاً تا پایان باز شدن گفتگو صبر کن.');
  this.opening=true;
  try{
   const info=(await this.library.list()).find(x=>x.id===id);
   if(!info)throw Error('این گفتگو در Codex پیدا نشد.');
   const cwd=real(info.cwd);
   const {account,key}=await this.who();
   const {thread}=await this.rpc.request('thread/read',{threadId:id,includeTurns:false});
   if(thread.id!==id||!same(real(thread.cwd),cwd))throw Error('مسیر یا شناسهٔ پروژه تغییر کرده. فهرست را تازه کن.');
   if(thread.status?.type==='active')throw Error('این گفتگو در Codex در حال اجراست. بعد از اتمام پاسخ دوباره امتحان کن.');
   const {messages,next}=await this.library.read(id);
   if(this.attached!==id)await this.release();
   if(this.state.selected!==id||this.key!==key){this.console=[];this.state.full=false}
   this.key=key;this.chats=[{id,title:info.title,cwd,messages}];
   Object.assign(this.state,{selected:id,title:info.title,cwd,account,original:true,selectedModel:thread.model||'',before:next,blocked:false,limits:null,limitError:false,updated:null,models:[],error:'',busy:false});
   this.restoreAccess();this.changed();
   this.rpc.request('model/list',{limit:100}).then(x=>{if(this.key===key)this.state.models=x.data.filter(v=>!v.hidden).map(v=>({id:v.model,name:v.displayName,default:v.isDefault}))}).catch(()=>{});
   this.limits();
   return this.snapshot()
  }finally{this.opening=false}
 }
 async older(id){
  if(this.state.selected!==id||this.opening||this.state.before==null)return;
  const cursor=this.state.before;
  const batch=await this.library.read(id,cursor);
  if(this.state.selected===id&&this.state.before===cursor){
   this.current.messages.unshift(...batch.messages);this.state.before=batch.next;this.changed()
  }
 }
 async importChat(source){
  this.free();if(!source?.cwd)throw Error('مسیر پروژهٔ این گفتگو پیدا نشد.');
  const {account}=await this.who();const cwd=real(source.cwd);
  const rows=(source.messages||[]).filter(x=>['user','assistant'].includes(x.role)&&x.text).slice(-80);
  const transcript=rows.map(x=>(x.role==='user'?'کاربر':'Codex')+':\n'+String(x.text).slice(0,12000)).join('\n\n');
  if(!transcript)throw Error('متنی برای انتقال در این گفتگو وجود ندارد.');
  const prompt='این گفتگو از ZoodAI به Codex منتقل شده است. تاریخچهٔ زیر را به‌عنوان حافظهٔ مکالمه در نظر بگیر و از همین‌جا ادامه بده.\n\n'+transcript+'\n\nکاربر، ادامهٔ کار را در Codex انجام بده.';
  const opts={cwd,approvalPolicy:'never',sandbox:'read-only',developerInstructions:'Continue the imported ZoodAI conversation. Preserve its context and work in the selected project.'};
  const {thread}=await (await this.connect()).request('thread/start',opts);
  await this.rpc.request('turn/start',{threadId:thread.id,cwd,approvalPolicy:'never',sandboxPolicy:{type:'readOnly',networkAccess:false},input:[{type:'text',text:prompt,text_elements:[]}]});
  return {id:thread.id,title:source.title||'گفت‌وگوی منتقل‌شده از ZoodAI',cwd,account,sourceId:source.id};
 }
 async blank(dir){
  this.free();
  if(this.opening)throw Error('Codex is busy.');
  this.opening=true;
  try{
   const cwd=real(dir),{account,key}=await this.who();
   await this.release();
   this.key=key;this.chats=[];this.console=[];
   Object.assign(this.state,{account,cwd,selected:null,full:false,busy:false,models:[],limits:null,blocked:false,before:null,error:'',title:''});
   this.changed();
   this.rpc.request('model/list',{limit:100}).then(r=>{if(this.key===key)this.state.models=r.data.filter(x=>!x.hidden).map(x=>({id:x.model,name:x.displayName,default:x.isDefault}))}).catch(()=>{});
   this.limits();
   return this.snapshot()
  }finally{this.opening=false}
 }
 async start(...args){
  this.free();
  if(this.opening||!this.state.cwd)throw Error('گفتگو رو دوباره از فهرست Codex باز کن.');
  this.opening=true;
  try{
   const {key}=await this.who();
   if(key!==this.key)throw Error('حساب Codex تغییر کرده. گفتگو رو دوباره باز کن تا حساب فعال رو ببینی.');
   return await super.start(...args)
  }finally{this.opening=false}
 }
 async resume(c,opts){
  // Keep native model, instructions, thread memory and provider. Change permissions only for this run.
  let thread,cwd;
  try{
   ({thread,cwd}=await this.rpc.request('thread/resume',{threadId:c.id,excludeTurns:true,cwd:c.cwd,sandbox:opts.sandbox,approvalPolicy:'never'},60000));
  }catch(e){
   if(!/active writer|already has an active writer/i.test(String(e.message||e)))throw e;
   const fork=await this.rpc.request('thread/fork',{threadId:c.id,excludeTurns:true,cwd:c.cwd,sandbox:opts.sandbox,approvalPolicy:'never'},60000);
   thread=fork.thread;cwd=thread.cwd;
   const parentId=c.id;c.id=thread.id;c.title=(c.title||'گفت‌وگوی Codex')+' · ادامه در ZoodAI';
   this.state.selected=thread.id;this.state.forkedFrom=parentId;if(this.state.full)this.rememberAccess(true);
  }
  if(thread.id!==c.id&&!this.state.forkedFrom)throw Error('Codex گفت‌وگوی متفاوتی برگرداند. پیامی ارسال نشد.');
  if(!same(real(cwd||thread.cwd),real(c.cwd)))throw Error('Codex مسیر پروژهٔ متفاوتی برگرداند. پیامی ارسال نشد.');
  this.attached=c.id;
  if(thread.status?.type==='active')throw Error('این گفتگو هنوز در Codex مشغول است. کمی بعد تلاش کن.')
 }
 event(m,x){
  super.event(m,x);
  if(m==='offline')this.attached=null;
 }
 async refresh(){if(this.key&&!this.state.busy)await this.limits()}
}
module.exports={Original};




