'use strict';
const {createTeamRunner}=require('./team-runner.cjs');
const {readable}=require('./room.cjs');
const ws=require('./workspace.cjs');

function teams(slots){
 let current=null;
 const room=id=>slots()[id];
 function notify(team,phase,data){
  team.phase=phase;
  if(phase==='working')for(const job of data)Object.assign(team.members.find(m=>m.id===job.id),job);
  if(phase==='failed')team.error=readable(data);
 }
 async function runTurn(team,id,model,prompt,phase){
  const r=room(id),actor=[team.leader,...team.members].find(m=>m.id===id);
  if(!r.accountForTeam||r.key!==r.accountForTeam)throw Error('Team account changed.');
  if(phase!=='review'){
   ws.bind(r,team.cwd);
   r.choose(null);
   if(phase==='work'&&team.full)ws.access(r,{cwd:team.cwd,full:true});
  }
  actor.status=phase==='plan'?'Planning':phase==='work'?'Working':'Reviewing';
  try{
   const offset=r.current?.messages.length||0;
   await r.start(prompt,model);
   actor.thread=r.state.selected;
   if(phase!=='review'&&r.current){
    r.current.title=(phase==='plan'?'Leader · ':'Team · ')+(phase==='plan'?team.prompt:prompt).slice(0,65);
    r.persist()
   }
   while(r.state.busy)await new Promise(resolve=>setTimeout(resolve,150));
   if(team.signal.aborted)throw Error('Stopped');
   if(r.state.error||!r.current||r.state.selected!==actor.thread||r.key!==r.accountForTeam)throw Error('Team session interrupted.');
   const messages=r.current.messages.slice(offset);
   const failure=messages.find(m=>m.role==='error'||m.role==='info');
   if(failure)throw Error(failure.text);
   const reply=messages.filter(m=>m.role==='assistant'&&m.text).at(-1)?.text;
   if(!reply)throw Error('No response received.');
   actor.status=phase==='plan'?'Waiting for members':'Complete';
   return reply
  }catch(e){
   actor.status=team.signal.aborted?'Stopped':'Failed';
   actor.error=readable(e);throw e
  }
 }
 const run=createTeamRunner(runTurn,notify);
 function start(b,cwd){
  if(current?.running)throw Error('A team is already running.');
  if(!cwd||b.cwd!==cwd||typeof b.prompt!=='string'||!b.prompt.trim()||b.prompt.length>60000)throw Error('Choose a project and enter a prompt.');
  if(!Array.isArray(b.members)||!b.members.length)throw Error('Select at least one member.');
  const ids=[b.leader,...b.members],keys=new Set();
  const actors=ids.map(id=>{
   const r=room(id);
   if(!Number.isInteger(id)||!r||r.native||!r.state.account||!r.key||r.state.blocked||r.state.busy||r.state.pending||r.state.starting||!r.state.models?.length)throw Error('Each participant needs an available signed-in account and a model.');
   if(keys.has(r.key))throw Error('Choose different accounts for each participant.');
   keys.add(r.key);
   return {id,status:'Queued',models:r.state.models.map(m=>m.id)}
  });
  const [leader,...members]=actors;
  if(!leader.models.includes(b.model))throw Error('Select an available leader model.');
  leader.model=b.model;
  const team=current={running:true,phase:'planning',leader,members,prompt:b.prompt.trim(),cwd:ws.real(cwd),full:b.full===true,signal:{aborted:false}};
  for(const id of ids)room(id).accountForTeam=room(id).key;
  run(team).catch(e=>{if(!team.signal.aborted)team.error=readable(e)}).finally(()=>{
   team.running=false;
   for(const a of actors){
    const r=room(a.id);delete r.accountForTeam;
    if(!['Complete','Failed'].includes(a.status))a.status=team.signal.aborted?'Stopped':'Not completed'
   }
  });
  return {ok:true}
 }
 async function stop(){
  if(!current?.running)return;
  current.signal.aborted=true;current.phase='stopping';
  await Promise.allSettled([current.leader,...current.members].map(m=>room(m.id).stop()))
 }
 function snapshot(){
  if(!current)return null;
  const {leader,members,phase,error,running,prompt,cwd}=current;
  const describe=({id,model,task,thread,status,error})=>({id,model,task,thread,status,error});
  return {leader:describe(leader),members:members.map(describe),phase,error,running,prompt,cwd}
 }
 function forget(id){
  if(current&&!current.running&&[current.leader,...current.members].some(a=>a.id===id))current=null
 }
 return {start,stop,snapshot,forget}
}
module.exports={teams};
