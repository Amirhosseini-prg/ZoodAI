'use strict';
const fs=require('fs'),p=require('path'),{save}=require('./room.cjs');
const file=root=>p.join(root,'profiles-count.json');
function count(root){
 if(!fs.existsSync(file(root)))return 3;
 const n=JSON.parse(fs.readFileSync(file(root),'utf8'));
 if(!Number.isSafeInteger(n)||n<3)throw Error('Invalid profile count.');
 return n
}
function allocate(root,current){
 if(count(root)!==current)throw Error('Profile list changed. Reopen the app.');
 save(file(root),JSON.stringify(current+1));
 return current+1
}
module.exports={count,allocate};
