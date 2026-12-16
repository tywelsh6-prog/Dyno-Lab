import fs from 'node:fs';import assert from 'node:assert/strict';import * as c from './core.js';
const [backup,global]=process.argv.slice(2);if(!backup||!global)throw Error('Usage: node test-native.mjs backup.zip GLOBALB.LZC');
const archive=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup)));
const ce=archive.entries.find(e=>e.data.length===54966&&c.s.checkSave(e.data).ok);assert(ce);
const prefix=ce.name.slice(0,ce.name.lastIndexOf('/')+1);
const ge=archive.entries.find(e=>e.name.toLowerCase()===(prefix+'GARAGE.DAT').toLowerCase());assert(ge);
const p=ce.data,g=ge.data,w=c.verifyPair(p,g),db=c.d.parseGameData(new Uint8Array(fs.readFileSync(global)));
let n=0,exact=0,unchanged=0,limited=0,locked=0;
let failures=[];
for(let i=0;i<25;i++){
 if(!c.slots.isCarBought(w,i))continue;const m=c.modelFor(db,w,i);
 for(let j=0;j<5;j++)for(const k of ['ecu','turbo']){
   const start=c.resetCurve(c.getSetup(w,i,j),k);if(!c.nativeCurveLimits(m,start,k)){locked++;continue}
   assert(c.legalCurve(m,start,k));const off=c.curveOff(k);
   let bytes=start;
   for(let pass=0;pass<3;pass++)for(let b=0;b<9;b++){
     const pt=c.nativeCurveLimits(m,bytes,k)[b],target=pass%2?pt.editableMax:pt.editableMin,prior=bytes[off+b];
     const result=c.standardPoint(m,bytes,k,b,target);assert(c.legalCurve(m,result,k));
     assert(result.every((v,z)=>z>=off&&z<off+9||v===bytes[z]));
     assert(result[off+b]<=200);n++;
     if(prior===target)unchanged++;
     else if(result[off+b]===target)exact++;
     else{limited++;if(result[off+b]===prior)failures.push([i+1,j,k,b+1,prior,target,result[off+b]])}
     bytes=result
   }
 }
}
console.log({n,exact,unchanged,limited,locked,failures:failures.slice(0,15)});
const selected=Array.from({length:25},(_,i)=>i).find(i=>c.slots.isCarBought(w,i)&&c.modelFor(db,w,i)?.curve(c.getSetup(w,i,1),'ecu'));if(selected===undefined)throw Error('No occupied tuneable car');const m=c.modelFor(db,w,selected),reset=c.resetCurve(c.getSetup(w,selected,1),'ecu');let result=reset;for(let i=0;i<9;i++){const pt=c.nativeCurveLimits(m,result,'ecu')[i],desired=pt.editableMin;result=c.standardPoint(m,result,'ecu',i,desired);assert.equal(result[c.curveOff('ecu')+i],desired)}
const changed=c.setSetup(w,selected,1,result);const out=c.exportPair(changed,g);assert.deepEqual(c.verifyPair(out.career,out.garage).slice(28),changed.slice(28));console.log('Selected car sequential minimum adjustments and export PASSED.');
