import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as c from './core.js';
const [backup,global,unfinished]=process.argv.slice(2);if(!backup||!global)throw Error('Usage: node test-v04.mjs backup.zip GLOBALB.LZC [unfinished career fixture]');
const a=await c.zip.readZip(new Uint8Array(fs.readFileSync(backup))),p=c.g.findBackupProfiles(a.entries)[0];
const career=a.entries[p.careerEntry].data,garage=a.entries[p.garageEntry].data,w=c.verifyPair(career,garage);
const bytes=new Uint8Array(fs.readFileSync(global)),db=c.d.parseGameData(bytes),cd=c.career.parseCareerDatabase(bytes,db.cars);
assert.equal(c.l.slotCount(w),25);assert.deepEqual(c.exportPair(w,garage),{career,garage});
let src=w.slice(); // simulate an unfinished career without disrupting the rest of this valid profile
let v=c.l.dataView(src);v.setUint32(c.l.CURRENT_STAGE_OFF,2,true);
for(let i=0;i<v.getUint32(c.career.EVENT_COUNT_OFF,true);i++){const o=c.career.EVENT_OFF+i*8;if(cd.events.has(v.getUint32(o,true))||cd.photos.some(x=>x.hash===v.getUint32(o,true)))src[o+6]=0}
for(let i=0;i<6;i++)src[c.career.STAGE_OFF+i*c.career.STAGE_STRIDE+0xfc]=0;
assert.equal(c.career.careerReport(src,cd).completion.percent,0);
let full=c.career.completeCareer(src,cd),r=c.career.careerReport(full,cd);
assert(r.completion.complete);assert.equal(r.completion.percent,100);assert.equal(c.s.getMoney(full),c.s.getMoney(src));assert.deepEqual(full.slice(0,c.career.STAGE_OFF),src.slice(0,c.career.STAGE_OFF));assert.deepEqual(full.slice(c.l.PROFILE_SIZE),src.slice(c.l.PROFILE_SIZE));assert.deepEqual(c.career.completeCareer(full,cd),full);
if(unfinished){let original=new Uint8Array(fs.readFileSync(unfinished));let pre=c.career.careerReport(original,cd),finished=c.career.completeCareer(original,cd);assert(c.career.careerReport(finished,cd).completion.complete);console.log('Real unfinished fixture:',pre.completion.percent.toFixed(2)+'% → 100%');}
console.log('Career completion verified:',r.completion);
let money=c.s.setMoney(full,c.l.MAX_MONEY);assert.equal(c.s.getMoney(money),2147483647);assert.throws(()=>c.s.setMoney(money,2147483648));assert.throws(()=>c.s.setMoney(money,-1));assert.throws(()=>c.s.setMoney(money,1.5));assert(money.every((b,i)=>i>=c.l.MONEY_OFF&&i<c.l.MONEY_OFF+4||b===full[i]));
let donors=c.replacements.garageDonors(w),n=0,clones=0;
const assertIsolated=(before,after,slot)=>{const base=c.l.slotBase(slot);assert(after.every((b,i)=>i>=base&&i<base+c.l.SLOT_RECORD_END_REL||b===before[i]));assert.deepEqual(after.slice(base-8,base),before.slice(base-8,base));};
for(const t of donors){for(const stock of c.replacements.stockDonors){const changed=c.replacements.replaceWithStock(w,t.slot,stock.hash);assertIsolated(w,changed,t.slot);assert.equal(c.slots.getCarTypeHash(changed,t.slot),stock.hash);assert(c.slots.isCarBought(changed,t.slot));assert.equal(c.slots.isSlotLocked(changed,t.slot),c.slots.isSlotLocked(w,t.slot));let stats=c.d.readSlotDyno(changed,t.slot);assert(stats.installed.every(x=>!x));assert(stats.uniques.every(x=>x===0));assert(stats.setups.every(a=>a.every(x=>x===100)));n++}for(const donor of donors){const changed=c.replacements.replaceWithDonor(w,t.slot,donor);assertIsolated(w,changed,t.slot);assert.equal(c.slots.getCarTypeHash(changed,t.slot),donor.hash);assert.equal(c.slots.isSlotLocked(changed,t.slot),c.slots.isSlotLocked(w,t.slot));const base=c.l.slotBase(t.slot);assert(changed.slice(base,base+c.l.SLOT_RECORD_END_REL).every((b,i)=>i===c.l.SLOT_LOCK_REL||b===donor.bytes[i]));clones++}}
console.log('Verified',n,'stock replacements and',clones,'whole-record donor copies across',donors.length,'occupied slots.');
let out=c.replacements.replaceWithStock(money,0,c.replacements.stockDonors[0].hash);out=c.replacements.replaceWithDonor(out,donors.at(-1).slot,donors[1]);let exported=c.exportPair(out,garage);let reimport=c.verifyPair(exported.career,exported.garage);assert.equal(c.s.getMoney(reimport),c.l.MAX_MONEY);assert(c.career.careerReport(reimport,cd).completion.complete);assert.equal(c.slots.getCarTypeHash(reimport,donors.at(-1).slot),donors[1].hash);assert.deepEqual(reimport.slice(c.l.PROFILE_SIZE),out.slice(c.l.PROFILE_SIZE));console.log('Exported CRCs and garage fingerprint revalidated.');
let m=c.modelFor(db,w,0),setup=c.tunePreset(c.getSetup(w,0,1),'neutral');assert(c.legalCurve(m,setup,'ecu'));assert(c.legalCurve(m,setup,'turbo'));const preset=c.nativeGlitchBoth(m,setup);assert(c.nativeRangeCurve(m,preset,'ecu'));assert(c.nativeRangeCurve(m,preset,'turbo'));assert(!('extendedPoint' in c));assert(!('optimizePower' in c));assert.throws(()=>c.tunePreset(setup,'top4'));console.log('Manual native tuning and native glitch presets remain; optimizer and extended edits removed.');
