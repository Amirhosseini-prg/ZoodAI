'use strict';
const fs=require('fs'),p=require('path'),assert=require('node:assert/strict');
const {Room}=require('../src/app/room.cjs');
const ws=require('../src/app/workspace.cjs');
const {Original}=require('../src/app/original.cjs');
const profiles=require('../src/app/profiles.cjs');
const {teams}=require('../src/app/teams.cjs');
const {readAssignments}=require('../src/app/team-runner.cjs');
const root=fs.mkdtempSync(p.join(fs.realpathSync.native(require('os').tmpdir()),'zood-workbench-'));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let seq=0,peak=0,working=0;
class Driver{
 constructor(home,i,cb){Object.assign(this,{i,cb,user:'owner'+i,inputs:[]})}
 async request(method,q){
  switch(method){
   case 'account/read':return this.user?{account:{email:this.user+'@example.com',type:'chatgpt'},userId:this.user}:{};
   case 'account/login/start':return {loginId:String(++seq),authUrl:'https://auth.openai.com/'};
   case 'model/list':return {data:[{model:'m'+this.i}]};
   case 'thread/read':return {thread:{id:q.threadId,cwd:root}};
   case 'thread/start':return {thread:{id:'t'+(++seq)}};
   case 'turn/start':{
    const id='turn'+(++seq);
    this.inputs.push(q);
    const prompt=q.input[0].text;
    let answer='Result from '+this.i;
    if(prompt.startsWith('Act as the team lead'))answer=JSON.stringify({jobs:[{slot:1,model:'m2',task:'Review files'},{slot:2,model:'m4',task:'Review style'}]});
    working++;peak=Math.max(peak,working);
    setTimeout(()=>{
     working--;
     const threadId=q.threadId,turnId=id;
     this.cb('item/completed',{threadId,turnId,item:{type:'agentMessage',id:'a'+id,text:answer}});
     this.cb('turn/completed',{threadId,turn:{id,status:'completed'}})
    },50);
    return {turn:{id}}
   }
   case 'turn/interrupt':this.cb('turn/completed',{threadId:q.threadId,turn:{id:q.turnId,status:'interrupted'}});return {};
   default:return {}
  }
 }
}
async function boot(i){
 const r=new Room(root,i,Driver);r.state.cwd=root;await r.boot();return r
}
async function waitUntil(fn){
 for(let tries=0;tries<120;tries++){if(fn())return;await delay(25)}
 throw Error('Timed out')
}
(async()=>{
 assert.equal(profiles.count(root),3);
 for(let i=3;i<7;i++)assert.equal(profiles.allocate(root,i),i+1);
 assert.equal(profiles.count(root),7);
 const a=await boot(1);
 ws.access(a,{cwd:root,full:true});
 await a.start('First task');await waitUntil(()=>!a.state.busy);
 const id=a.current.id;
 a.choose(null);assert.equal(a.state.full,false);
 await a.start('Second task');await waitUntil(()=>!a.state.busy);
 const next=a.current.id;
 a.choose(id);assert.equal(a.state.full,true);
 assert.throws(()=>ws.access(a,{cwd:root,full:false,thread:next}));
 const reloaded=await boot(1);
 reloaded.choose(id);assert.equal(reloaded.state.full,true);
 reloaded.choose(next);assert.equal(reloaded.state.full,false);
 reloaded.choose(id);ws.access(reloaded,{cwd:root,full:false});
 const reopened=await boot(1);reopened.choose(id);assert.equal(reopened.state.full,false);
 const library={list:async()=>[{id:'native',cwd:root}],read:async()=>({messages:[]})};
 const original=new Original(library,root,Driver);
 await original.open('native');ws.access(original,{cwd:root,full:true});
 const again=new Original(library,root,Driver);
 await again.open('native');assert.equal(again.state.full,true);
 again.rpc.user='other';await again.open('native');assert.equal(again.state.full,false);
 console.log('PASS chat access survives restart, revoke, new chat isolation, native and account isolation');
 const login=await boot(7);login.rpc.user=null;await login.identity();await login.login();
 const stale=login.loginId;assert(login.state.pending);await login.cancel();assert(!login.state.pending);
 await login.login();login.event('account/login/completed',{loginId:stale,success:false});assert(login.state.pending);await login.cancel();
 console.log('PASS dynamic profiles, login cancel, retry and stale callbacks');
 const members=[await boot(2),await boot(4)],rooms=[reopened,members[0],null,again,members[1]];
 const team=teams(()=>rooms);
 const launch={leader:0,members:[1,4],cwd:root,prompt:'Review project',model:'m1'};
 assert.throws(()=>team.start({...launch,members:[0]},root));
 assert.throws(()=>readAssignments('{"jobs":[]}',[{id:1,models:['m2']}]));
 team.start(launch,root);assert.throws(()=>team.start(launch,root));
 await waitUntil(()=>!team.snapshot().running);
 const result=team.snapshot();assert.equal(result.phase,'completed',JSON.stringify(result));
 assert.equal(peak,2);assert.equal(reopened.rpc.inputs.length,2);
 assert.match(reopened.rpc.inputs[1].input[0].text,/Result from 4/);
 assert.equal(members[0].rpc.inputs[0].model,'m2');
 assert.equal(members[1].rpc.inputs[0].model,'m4');
 assert.notEqual(result.members[0].thread,result.members[1].thread);
 assert.equal(members[1].state.full,false);
 assert.equal(members[0].current.messages[0].text,'Review files');
 team.start({...launch,full:true},root);await waitUntil(()=>team.snapshot().phase==='working');
 assert(members[0].state.full&&!reopened.state.full);
 await team.stop();await waitUntil(()=>!team.snapshot().running);assert.equal(team.snapshot().phase,'stopped');
 assert(!members[0].accountForTeam);
 console.log('PASS leader planning, concurrent member chats, model routing, review, stop, permission separation');
 for(const room of [...rooms.filter(Boolean),a,reloaded,login,original])clearTimeout(room.poll)
})().catch(err=>{console.error(err);process.exitCode=1});
