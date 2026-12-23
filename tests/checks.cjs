'use strict';
const {Room}=require('../src/app/room.cjs'),fs=require('fs'),assert=require('node:assert/strict'),p=require('path');
const root=fs.mkdtempSync(p.join(fs.realpathSync.native(require('os').tmpdir()),'zood-sim-'));
class Fake{
 constructor(root,i,cb){this.cb=cb;this.i=i;this.user='owner'+i;this.calls=[]}
 async request(method,q){
 this.calls.push(method);if(method==='thread/start')this.opts=q;if(method==='turn/start')this.turnOpts=q;
 switch(method){
 case 'account/read':return {userId:this.user,account:this.user?{email:this.user+'@example.com',type:'chatgpt',planType:'plus'}:null};
 case 'mcpServerStatus/list':return {data:[{name:'trio_notes',tools:{read_shared_note:{}}}]};
 case 'model/list':return {data:[{model:'test'}]};
 case 'account/rateLimits/read':return {rateLimits:{primary:{usedPercent:this.i===3?100:17,windowDurationMins:300},secondary:{usedPercent:85,windowDurationMins:10080}}};
 case 'thread/start':return {thread:{id:'thread'+this.i}};
 case 'thread/resume':return {};
 case 'turn/start':return {turn:{id:'t'}};
 case 'turn/interrupt':this.cb('turn/completed',{threadId:q.threadId,turn:{id:'t',status:'interrupted'}});return {};
 case 'account/logout':this.user=null;return {};
 default:throw Error(method)
 }}}
(async()=>{
 const rooms=[1,2,3].map(i=>new Room(root,i,Fake));await Promise.all(rooms.map(r=>r.boot()));
 const [one,two,three]=rooms;
 assert.equal(one.state.limits[0].usedPercent,17);assert.equal(three.state.blocked,true);
 await assert.rejects(three.start('test'));assert.equal(one.chats.length,0);assert.equal(two.chats.length,0);
 await one.start('one');const post=(m,x)=>one.rpc.cb(m,{threadId:'thread1',...x});
 post('item/agentMessage/delta',{itemId:'a',delta:'hi'});assert.equal(one.current.messages[1].text,'hi');
 post('item/completed',{item:{type:'agentMessage',id:'a',text:'hello'}});
 post('turn/completed',{turn:{id:'t',status:'completed'}});
 assert.deepEqual(one.current.messages.map(x=>x.text),['one','hello']);assert.equal(two.chats.length,0);
 const fresh=new Room(root,1,Fake);await fresh.boot();assert.equal(fresh.current.messages[1].text,'hello');
 await fresh.start('next');assert(fresh.rpc.calls.includes('thread/resume'));await fresh.stop();assert(!fresh.state.busy);
 const photos=['first','second'].map(name=>({name:name+'.png',type:'image/png',dataUrl:'data:image/png;base64,'+Buffer.from(name).toString('base64')}));
 await fresh.start('',null,null,photos);
 const pics=fresh.rpc.turnOpts.input.filter(x=>x.type==='localImage');
 assert.deepEqual(pics.map(x=>fs.readFileSync(x.path,'utf8')),['first','second']);
 assert.deepEqual(fresh.current.messages.at(-1).attachments,photos);
 await fresh.stop();
 assert(pics.every(x=>!fs.existsSync(x.path)));
 await assert.rejects(fresh.start('',null,null,[]));
 await fresh.start('legacy',null,null,photos[0]);
 assert.equal(fresh.rpc.turnOpts.input.filter(x=>x.type==='localImage').length,1);
 await fresh.stop();
 console.log('PASS: multiple photos, image-only message, cleanup, legacy photo');
 await fresh.logout();assert(!fresh.current);assert.equal(fresh.chats.length,0);
 fresh.rpc.user='different';await fresh.identity();assert.equal(fresh.chats.length,0);
 const ws=require('../src/app/workspace.cjs');
 ws.bind(two,root);
 assert.throws(()=>ws.run(two,{cwd:root,command:'echo bad'}));
 ws.access(two,{cwd:root,full:true});
 await two.start('hello');assert.equal(two.rpc.opts.sandbox,'danger-full-access');assert.equal(two.rpc.turnOpts.sandboxPolicy.type,'dangerFullAccess');
 const emit=(m,x)=>two.rpc.cb(m,{threadId:'thread2',turnId:'t',...x});
 emit('item/started',{item:{type:'reasoning',id:'r',content:['not for display']}});
 assert.equal(two.state.activity,'Thinking');assert(!JSON.stringify(two.snapshot()).includes('not for display'));
 emit('item/started',{item:{type:'commandExecution',id:'test',command:'echo hello',cwd:root}});
 assert.equal(two.state.activity,'Run command');
 emit('item/commandExecution/outputDelta',{itemId:'test',delta:'hello'});
 assert.equal(two.current.messages.at(-1).text,'hello');
 emit('item/completed',{item:{id:'test',type:'commandExecution',status:'completed',exitCode:0,durationMs:230}});
 assert.equal(two.current.messages.at(-1).code,0);
 emit('turn/completed',{turn:{id:'t',status:'completed'}});
 ws.access(two,{cwd:root,full:false});await two.start('read only');assert.equal(two.rpc.turnOpts.sandboxPolicy.type,'readOnly');
 await two.stop();
 console.log('PASS: permissions, progress, tool output');
 console.log('PASS: isolated accounts, limits, stop, stream, history, resume, logout, no rollover');
})().catch(e=>{console.error(e);process.exitCode=1});


