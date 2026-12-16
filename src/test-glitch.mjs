import fs from 'node:fs';import assert from 'node:assert/strict';import * as c from './core.js';
const [backup,global]=process.argv.slice(2);if(!backup||!global)throw Error('Usage: node test-glitch.mjs backup.zip GLOBALB.LZC');
const archive=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup)));
const ce=archive.entries.find(e=>e.data.length===54966&&c.s.checkSave(e.data).ok);assert(ce);
const prefix=ce.name.slice(0,ce.name.lastIndexOf('/')+1),ge=archive.entries.find(e=>e.name.toLowerCase()===(prefix+'GARAGE.DAT').toLowerCase());assert(ge);
const p=ce.data,g=ge.data,w=c.verifyPair(p,g),db=c.d.parseGameData(new Uint8Array(fs.readFileSync(global)));
let n=0,modeCount=0,after=w;
for(let i=0;i<25;i++){
 if(!c.slots.isCarBought(w,i))continue;
 const m=c.modelFor(db,w,i);if(!m)continue;
 for(let j=0;j<5;j++){
  const a=c.getSetup(w,i,j);
  for(const kind of ['ecu','turbo']){
   const off=c.curveOff(kind),pts=c.nativeCurveLimits(m,a,kind);if(!pts)continue;
   for(const split of [1,2,3,4,5,6,7,8]){
    const preset=c.nativeGlitchPreset(m,a,kind,split);
    assert(c.nativeRangeCurve(m,preset,kind));
    assert(preset.every((v,idx)=>idx>=off&&idx<off+9||v===a[idx]));
    for(let k=0;k<9;k++){assert.equal(preset[off+k],k<split?pts[k].nativeMin:pts[k].nativeMax);assert(preset[off+k]<=200)}
    n++;
   }
   const preset=c.nativeGlitchPreset(m,a,kind,5);
   for(let k=0;k<9;k++){const edited=c.nativeGlitchPoint(m,preset,kind,k,255);assert.equal(edited[off+k],pts[k].nativeMax);assert(edited.every((v,idx)=>idx===off+k||v===preset[idx]));n++;}
  }
  if(m.curve(a,'ecu')&&m.curve(a,'turbo')){after=c.setSetup(after,i,j,c.nativeGlitchBoth(m,a));modeCount++;}
 }
}
const out=c.exportPair(after,g);assert.deepEqual(c.verifyPair(out.career,out.garage).slice(28),after.slice(28));
console.log('PASS:',n,'native-range preset and independent point cases;',modeCount,'combined setups export verified.');
