import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as c from './core.js';
import {parseVisualData,readVisual} from './model/visual.js';
import {TRAFFIC_CARS} from './data/traffic-cars.js';

const [backup,global,nativeFile]=process.argv.slice(2);
if(!backup||!global||!nativeFile)throw Error('Usage: node src/test-car-manager.mjs backup-with-open-slots.zip GLOBALB.LZC five-slot-profile-with-open-slot');
const archive=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup)));
const profile=c.g.findBackupProfiles(archive.entries)[0];
const garage=archive.entries[profile.garageEntry].data;
const extended=c.verifyPair(archive.entries[profile.careerEntry].data,garage);
const native=c.verifyPair(new Uint8Array(fs.readFileSync(nativeFile)),null);
const raw=new Uint8Array(fs.readFileSync(global)),game=c.d.parseGameData(raw),visual=parseVisualData(raw,game.cars);
const all=c.replacements.catalogCars(game),traffic=new Set(TRAFFIC_CARS.map(x=>x.hash));
assert.equal(all.length,game.cars.filter(x=>x.hash&&!traffic.has(x.hash)).length);
assert(all.every(x=>!traffic.has(x.hash)));
function isolated(before,after,slot){
 const base=c.l.slotBase(slot),end=base+c.l.SLOT_RECORD_END_REL;
 assert.equal(after.length,before.length);
 assert.deepEqual(after.slice(0,base),before.slice(0,base),'all preceding bytes, including slot handle');
 assert.deepEqual(after.slice(end),before.slice(end),'all succeeding bytes');
 assert.equal(c.s.getMoney(after),c.s.getMoney(before));
}
function validateStock(before,after,slot,hash,expectedCount){
 isolated(before,after,slot);
 assert(c.slots.isCarBought(after,slot));
 assert.equal(c.slots.getCarTypeHash(after,slot),hash);
 const n=Array.from({length:c.l.slotCount(after)},(_,i)=>i).filter(i=>c.slots.isCarBought(after,i)).length;
 assert.equal(n,expectedCount);
 const info=c.d.readSlotDyno(after,slot);
 assert(info.installed.every(x=>!x));
 assert(info.uniques.every(x=>x===0));
 assert(info.setups.every(p=>p.every(x=>x===100)));
 const refs=readVisual(after,slot);
 for(let i=0;i<refs.length;i++)if(refs[i])assert(visual.options(hash,i).some(p=>p.hash===refs[i]),'incompatible visual '+i+' '+hash.toString(16));
 for(const i of [0,1,2,5,9,14,15,29,30,63,169])assert(refs[i],'required visual '+i+' missing');
 assert.equal(c.l.dataView(after).getUint32(c.l.slotBase(slot)+c.l.CAR_KEY_REL,true),refs[169]);
 assert.equal(c.l.dataView(after).getUint32(c.l.slotBase(slot)+12,true),1);
 assert(c.modelFor(game,after,slot));
}
let addTests=0,replaceTests=0,donorTests=0,roundTrips=0;
for(const [input,garageFile] of [[extended,garage],[native,null]]){
 const used=Array.from({length:c.l.slotCount(input)},(_,i)=>i).filter(i=>c.slots.isCarBought(input,i));
 const empty=Array.from({length:c.l.slotCount(input)},(_,i)=>i).filter(i=>!c.slots.isCarBought(input,i)&&!c.slots.isSlotLocked(input,i));
 assert(used.length&&empty.length,'fixture requires an owned car and unlocked empty slot');
 const open=empty.at(-1),owned=used[0],actualDonor=c.replacements.garageDonors(input)[0];
 for(const car of all){
  const add=c.replacements.addFromCatalog(input,open,car.hash,game,visual);
  validateStock(input,add,open,car.hash,used.length+1);addTests++;
  const rep=c.replacements.replaceFromCatalog(input,owned,car.hash,game,visual);
  validateStock(input,rep,owned,car.hash,used.length);replaceTests++;
  assert.throws(()=>c.replacements.addFromCatalog(rep,owned,car.hash,game,visual),/empty slot/);
  assert.throws(()=>c.replacements.replaceFromCatalog(input,open,car.hash,game,visual),/owned car/);
 }
 for(const stock of c.replacements.stockDonors){
  const add=c.replacements.addWithStock(input,open,stock.hash);
  isolated(input,add,open);assert(c.slots.isCarBought(add,open));assert.equal(c.slots.getCarTypeHash(add,open),stock.hash);
  const info=c.d.readSlotDyno(add,open);assert(info.installed.every(x=>!x));assert(info.uniques.every(x=>x===0));assert(info.setups.every(x=>x.every(y=>y===100)));
 }
 for(const slot of empty){
  const clone=c.replacements.addWithDonor(input,slot,actualDonor),base=c.l.slotBase(slot);
  isolated(input,clone,slot);assert(c.slots.isCarBought(clone,slot));
  assert.deepEqual(clone.slice(base,base+c.l.SLOT_RECORD_END_REL),actualDonor.bytes);
  const exported=c.exportPair(clone,garageFile),restored=c.verifyPair(exported.career,exported.garage);
  assert.deepEqual(restored.slice(c.l.HEADER_SIZE),clone.slice(c.l.HEADER_SIZE));roundTrips++;
  donorTests++;
 }
 const locked=c.slots.setSlotLocked(input,open,true);
 assert.throws(()=>c.replacements.addWithDonor(locked,open,actualDonor),/Unlock/);
 assert.throws(()=>c.replacements.addWithStock(locked,open,c.replacements.stockDonors[0].hash),/Unlock/);
 assert.throws(()=>c.replacements.addFromCatalog(locked,open,all[0].hash,game,visual),/Unlock/);
 assert.throws(()=>c.replacements.addWithDonor(input,owned,actualDonor),/empty slot/);
 assert.throws(()=>c.replacements.addFromCatalog(input,open,0,game,visual),/supported/);
 assert.throws(()=>c.replacements.addFromCatalog(input,open,TRAFFIC_CARS[0].hash,game,visual),/supported/);
 assert.throws(()=>c.replacements.addWithStock(input,c.l.slotCount(input),c.replacements.stockDonors[0].hash),/Slot must/);
 const specific=all.filter(x=>['SOLST','FALCONXR8','VITZ'].includes(x.internal));
 for(const car of specific){
  const next=c.replacements.addFromCatalog(input,open,car.hash,game,visual);
  const exported=c.exportPair(next,garageFile);
  assert(Object.values(c.s.verifyChecksums(exported.career)).every(Boolean));
  const restored=c.verifyPair(exported.career,exported.garage);
  assert.deepEqual(restored.slice(c.l.HEADER_SIZE),next.slice(c.l.HEADER_SIZE));roundTrips++;
 }
}
console.log({databaseRecords:game.cars.length,nonTrafficCatalog:all.length,addTests,replaceTests,donorTests,roundTrips,retailTemplateAddTests:2*c.replacements.stockDonors.length});
console.log('PASS: non-traffic catalog; all stock additions/replacements; valid part references; occupied/locked safeguards; neutral tuning; cash and other slots unchanged; donor copies; career CRC and garage fingerprint round trips.');
