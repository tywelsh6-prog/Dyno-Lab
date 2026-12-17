import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as c from './core.js';
const [backup,global]=process.argv.slice(2);if(!backup||!global)throw Error('Usage: node src/test-batch-legal-power.mjs backup.zip GLOBALB.LZC');
const a=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup))),p=c.g.findBackupProfiles(a.entries)[0];
const career=a.entries[p.careerEntry].data,garage=a.entries[p.garageEntry].data,w=c.verifyPair(career,garage);
const db=c.d.parseGameData(new Uint8Array(fs.readFileSync(global)));
const owned=Array.from({length:c.l.slotCount(w)},(_,i)=>i).filter(i=>c.slots.isCarBought(w,i));
let source=w.slice();
// Use native glitched inputs; the batch must normalize them, not preserve them.
for(const s of owned){
 const m=c.modelFor(db,source,s);
 if(m?.ecuTunable&&m?.turboTunable)for(let j=0;j<5;j++)source=c.setSetup(source,s,j,c.nativeGlitchBoth(m,c.getSetup(source,s,j)));
}
const saved=source.slice(),updates=[];
const r=await c.batchMaxLegalPower(db,source,owned,x=>updates.push(x.completed));
assert.deepEqual(source,saved,'input bytes must never be mutated');
assert.equal(r.applied.length+r.skipped.length,owned.length);assert.equal(r.profiles,r.applied.length*5);
assert.equal(updates[0],0);assert.equal(updates.at(-1),owned.length*5);assert(updates.every((x,i)=>i===0||x>=updates[i-1]));
const allowed=new Set();
for(const s of r.applied){
 const m=c.modelFor(db,source,s);
 for(let j=0;j<5;j++){
  const orig=c.getSetup(source,s,j),after=c.getSetup(r.working,s,j);
  assert.deepEqual(after.slice(0,23),orig.slice(0,23));
  for(const k of ['ecu','turbo'])assert(c.legalPowerCurve(m,after,k));
  assert(c.protectedUpperBands(after));assert(c.protectedLowBands(after));
  const peak=m.enginePeaks(after),stock=m.enginePeaks(c.tunePreset(orig,'neutral'));
  assert(peak.peakPower>=stock.peakPower&&peak.peakTorque>=stock.peakTorque);
  const off=c.d.setupOffset(s,j);for(let k=23;k<41;k++)allowed.add(off+k);
 }
}
assert(r.working.every((v,i)=>v===source[i]||allowed.has(i)),'only ECU/turbo bytes of applied slots may change');
const e=c.exportPair(r.working,garage),roundtrip=c.verifyPair(e.career,e.garage);
for(const s of r.applied)for(let j=0;j<5;j++)assert.deepEqual(c.getSetup(roundtrip,s,j),c.getSetup(r.working,s,j));
console.log('PASS all occupied slots:',r.applied.length,'cars,',r.profiles,'modes,',r.skipped.length,'skipped; native budgets, protected upper and low donor bands, non-decreasing HP and torque, checksums, exact byte isolation.');
// Replace one selected car with stock to simulate a car missing tuning upgrades.
const eligible=r.applied[0],stockSlot=r.applied[1],excluded=r.applied[2];
const stock=c.replacements.replaceWithStock(source,stockSlot,c.replacements.stockDonors[0].hash);
const snapshot=stock.slice(),subset=await c.batchMaxLegalPower(db,stock,[eligible,stockSlot,eligible,-1,999]);
assert.deepEqual(subset.applied,[eligible]);assert.equal(subset.skipped.length,1);assert.equal(subset.skipped[0].slot,stockSlot);assert.equal(subset.profiles,5);
assert.deepEqual(stock,snapshot);
for(let j=0;j<5;j++){
 assert.deepEqual(c.getSetup(subset.working,stockSlot,j),c.getSetup(stock,stockSlot,j));
 assert.deepEqual(c.getSetup(subset.working,excluded,j),c.getSetup(stock,excluded,j));
}
let calls=0;
await assert.rejects(()=>c.batchMaxLegalPower(db,source,owned,()=>{if(++calls===3)throw Error('Cancelled');}),/Cancelled/);
assert.deepEqual(source,saved);
await assert.rejects(()=>c.batchMaxLegalPower(null,source,owned),/database/);
await assert.rejects(()=>c.batchMaxLegalPower(db,source,[]),/owned/);
console.log('PASS subset, duplicate selection, skip unupgraded, cancel, no unintended changes.');
