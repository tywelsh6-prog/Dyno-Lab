import {CAR_DONORS} from '../data/car-donors.js';
import * as cars from './cars.js';
import * as l from './layout.js';
import * as slots from './slots.js';
import * as perf from './perf.js';
import * as dyno from './dyno.js';

// These templates are provided by the MIT-licensed upstream editor. Exactly
// one canonical donor per vehicle type; no traffic or sponsor variants.
export const stockDonors = [...cars.buildCarIndex(cars.parseCarDatabase(CAR_DONORS)).values()].sort((a,b)=>a.name.localeCompare(b.name));

export function garageDonors(data) {
  return Array.from({length:l.slotCount(data)},(_,i)=>i)
    .filter(i=>slots.isCarBought(data,i)&&slots.getCarTypeHash(data,i)!==0)
    .map(i=>({slot:i,hash:slots.getCarTypeHash(data,i),bytes:data.slice(l.slotBase(i),l.slotBase(i)+l.SLOT_RECORD_END_REL)}));
}

function targetBase(data,slot){
  const base=l.checkedSlotBase(data,slot);
  // Replacing rather than buying: do not fabricate garage occupancy/counts.
  if(!slots.isCarBought(data,slot))throw Error('Choose an owned car to replace.');
  return base;
}

export function replaceWithStock(data,slot,hash){
  const base=targetBase(data,slot);
  const donor=stockDonors.find(x=>x.hash===hash);
  if(!donor)throw Error('No verified stock template for this vehicle.');
  const out=slots.setSlotCar(data,slot,donor);
  // Reset installed upgrades, unique flags and all five dyno profiles.
  // Retain the target slot handle, lock, mapped ownership/unlock data and
  // opaque purchase bookkeeping instead of fabricating a purchase.
  out.fill(0,base+l.PERF_OFF,base+l.PERF_OFF+perf.PERF_COUNT);
  out.fill(0,base+l.UNIQUE_PERF_OFF,base+l.UNIQUE_PERF_OFF+perf.UNIQUE_PERF_COUNT*4);
  out.fill(100,base+dyno.TUNING_OFF,base+dyno.TUNING_OFF+dyno.SETUP_SIZE*dyno.SETUP_COUNT);
  out[base+l.SLOT_LOCK_REL]=data[base+l.SLOT_LOCK_REL];
  return out;
}

export function replaceWithDonor(data,slot,donor){
  const base=targetBase(data,slot);
  if(!donor||donor.bytes.length!==l.SLOT_RECORD_END_REL||l.dataView(donor.bytes).getUint32(l.CAR_TYPE_HASH_REL,true)!==donor.hash||!donor.bytes[l.SLOT_BOUGHT_REL])throw Error('Invalid owned donor car record.');
  const out=data.slice();
  // Copy complete configuration and purchased subobject but preserve the
  // receiving slot's 8-byte record header/handle and its lock state.
  out.set(donor.bytes,base);
  out[base+l.SLOT_LOCK_REL]=data[base+l.SLOT_LOCK_REL];
  return out;
}
