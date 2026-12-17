import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as c from './core.js';
const [backup,global]=process.argv.slice(2);if(!backup||!global)throw Error('Usage: node src/test-legal-power.mjs backup.zip GLOBALB.LZC');
const a=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup))),p=c.g.findBackupProfiles(a.entries)[0];
const career=a.entries[p.careerEntry].data,garage=a.entries[p.garageEntry].data,w=c.verifyPair(career,garage);
const db=c.d.parseGameData(new Uint8Array(fs.readFileSync(global)));
let out=w, tested=0, improved=0, bothImproved=0, skipped=0, start=Date.now();
for(let s=0;s<c.l.slotCount(w);s++){
 if(!c.slots.isCarBought(w,s))continue;
 const m=c.modelFor(db,w,s);if(!m?.ecuTunable||!m?.turboTunable){skipped++;continue;}
 for(const mode of [0,1,2,3,4]){
  const orig=c.getSetup(w,s,mode), neutral=c.tunePreset(orig,'neutral'), glitched=c.nativeGlitchBoth(m,orig);
  const r=c.maxLegalPowerPreset(m,glitched);
  assert.deepEqual(r.setup.slice(0,23),orig.slice(0,23));
  assert(c.protectedUpperBands(r.setup));assert(c.protectedLowBands(r.setup));
  for(const kind of ['ecu','turbo']){
   assert(c.legalCurve(m,r.setup,kind));assert(c.legalPowerCurve(m,r.setup,kind));assert(c.nativeRangeCurve(m,r.setup,kind));
   const pts=m.curve(r.setup,kind), off=c.curveOff(kind);
   const residual=pts.reduce((total,p,i)=>total+(r.setup[off+i]===100?0:c.d.DynoModel.curveValue(p,r.setup[off+i])-p.stock),0);
   assert(Math.abs(residual)<0.49);
   assert(pts.every((p,i)=>r.setup[off+i]===100||(r.setup[off+i]>=p.minByte&&r.setup[off+i]<=p.maxByte)));
  }
  assert.equal(r.after.peakPower,m.evaluate(r.setup).peakPower);
  assert.equal(r.after.peakTorque,m.evaluate(r.setup).peakTorque);
  assert(r.after.peakTorque>=r.before.peakTorque);
  assert(c.balancedPowerScore(r.before,r.after)>=1);
  if(r.after.peakPower>r.before.peakPower+1e-5&&r.after.peakTorque>r.before.peakTorque+1e-5)bothImproved++;
  assert(r.after.peakPower>=m.enginePeaks(neutral).peakPower);
  if(r.after.peakPower>r.before.peakPower+1e-5)improved++;
  if(tested===0)assert.deepEqual(c.maxLegalPowerPreset(m,glitched),r);
  out=c.setSetup(out,s,mode,r.setup);
  assert.deepEqual(c.getSetup(out,s,mode),r.setup);
  tested++;
  console.log('Slot',s+1,m.car.name,'mode',mode, (r.before.peakPower*c.d.KW_TO_HP).toFixed(1),'→',(r.after.peakPower*c.d.KW_TO_HP).toFixed(1),'hp', (r.before.peakTorque*c.d.NM_TO_LBFT).toFixed(1),'→',(r.after.peakTorque*c.d.NM_TO_LBFT).toFixed(1),'lb-ft',Array.from(r.setup.slice(23)).join(','));
 }
}
const e=c.exportPair(out,garage),reimport=c.verifyPair(e.career,e.garage);
assert.deepEqual(reimport.slice(c.l.PROFILE_SIZE),out.slice(c.l.PROFILE_SIZE));
assert(tested>0);assert(improved>0);
console.log({tested,improved,bothImproved,skipped,ms:Date.now()-start});
