import {CAR_DONORS} from '../data/car-donors.js';
import {TRAFFIC_CARS} from '../data/traffic-cars.js';
import * as cars from './cars.js';
import * as l from './layout.js';
import * as slots from './slots.js';
import * as perf from './perf.js';
import * as dyno from './dyno.js';

// One canonical, upstream stock template per retail vehicle type.
export const stockDonors = [...cars.buildCarIndex(cars.parseCarDatabase(CAR_DONORS)).values()].sort((a,b)=>a.name.localeCompare(b.name));
const trafficHashes = new Set(TRAFFIC_CARS.map(c=>c.hash));
const knownLabels = {
 SILVIA:'Nissan Silvia S15',M3GTR:'BMW M3 GTR',IMPREZA:'Subaru Impreza',INTEGRA:'Honda Integra',
 LANCER:'Mitsubishi Lancer',NEONC:'Dodge Neon',NSX:'Acura NSX',S2000:'Honda S2000',
 CHARGER:'Dodge Charger',GS300:'Lexus GS 300',CIVICEG:'Honda Civic EG',INFIFX45:'Infiniti FX45',
 CORVETTEC5:'Chevrolet Corvette C5',MRS:'Toyota MR-S',NSX91:'Honda NSX (NA1)',R33:'Nissan Skyline R33',
 '996':'Porsche 911 (996)',LANCEREVO4:'Mitsubishi Lancer Evolution IV',XK8:'Jaguar XK8',E36:'BMW E36',
 EVO9IX:'Mitsubishi Lancer Evolution IX',CELICAT205:'Toyota Celica GT-Four (ST205)',COBRA:'Ford Mustang Cobra',
 '200SXS14A':'Nissan 200SX S14a',G55:'Mercedes-Benz G55',CIVICEK9:'Honda Civic Type R EK9',
 ESCORT:'Ford Escort','300ZX':'Nissan 300ZX',BB6:'Honda Prelude BB6',ELISE:'Lotus Elise',SAVANNA:'Mazda Savanna',
 MR2AW1:'Toyota MR2 AW11',IMPALA:'Chevrolet Impala',SC300Z30:'Lexus SC 300',ECLIPSE03:'Mitsubishi Eclipse (2003)',
 VIPER:'Dodge Viper',LEONCP:'SEAT Leon Cupra',GT86ZN:'Toyota GT86',BOXSTER986:'Porsche Boxster 986',
 SUPRAGA70:'Toyota Supra A70','959':'Porsche 959',CRXSIR:'Honda CR-X SiR',FTOGPR:'Mitsubishi FTO GP-R',
 BMW850:'BMW 850',CRXDS:'Honda CR-X del Sol',FAIRZ:'Nissan Fairlady Z',GTI3:'Volkswagen Golf Mk3 GTI',
 MERC560SE:'Mercedes-Benz 560 SE',ACCORD:'Honda Accord',R5TURBO:'Renault 5 Turbo',STAGEA:'Nissan Stagea',
 JUMBUCK:'Proton Jumbuck',ACTY:'Honda Acty',WRXWAGON:'Subaru Impreza WRX Wagon',CHALLENGER:'Dodge Challenger',
 BNR32:'Nissan Skyline GT-R R32',SOLST:'Pontiac Solstice',FALCONXR8:'Ford Falcon XR8',VITZ:'Toyota Vitz',
 LOCK:'LOCK (internal record; experimental)'
};
const stockByHash=new Map(stockDonors.map(t=>[t.hash,t]));
export function catalogCars(game) {
 return game.cars.filter(car=>car.hash && !trafficHashes.has(car.hash)).map(car=>{
   const retail=stockByHash.get(car.hash);
   return {hash:car.hash,internal:car.name,name:retail?.name??knownLabels[car.name]??car.name,retail:!!retail,experimental:car.name==='LOCK'};
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
export function garageDonors(data) {
  return Array.from({length:l.slotCount(data)},(_,i)=>i)
    .filter(i=>slots.isCarBought(data,i)&&slots.getCarTypeHash(data,i)!==0)
    .map(i=>({slot:i,hash:slots.getCarTypeHash(data,i),bytes:data.slice(l.slotBase(i),l.slotBase(i)+l.SLOT_RECORD_END_REL)}));
}
function targetBase(data,slot,adding){
  const base=l.checkedSlotBase(data,slot);
  if(adding){
    if(slots.isCarBought(data,slot))throw Error('Choose an empty slot to add a car. No occupied slot was overwritten.');
    if(slots.isSlotLocked(data,slot))throw Error('Unlock this empty slot before adding a car.');
  }else if(!slots.isCarBought(data,slot))throw Error('Choose an owned car to replace.');
  return base;
}
function resetStock(out,data,base) {
  out.fill(0,base+l.PERF_OFF,base+l.PERF_OFF+perf.PERF_COUNT);
  out.fill(0,base+l.UNIQUE_PERF_OFF,base+l.UNIQUE_PERF_OFF+perf.UNIQUE_PERF_COUNT*4);
  out.fill(100,base+dyno.TUNING_OFF,base+dyno.TUNING_OFF+dyno.SETUP_SIZE*dyno.SETUP_COUNT);
  out[base+l.SLOT_LOCK_REL]=data[base+l.SLOT_LOCK_REL];
  out[base+l.SLOT_BOUGHT_REL]=1;
  return out;
}
function putStockTemplate(data,slot,hash,adding){
  const base=targetBase(data,slot,adding), donor=stockByHash.get(hash);
  if(!donor)throw Error('No verified retail stock template for this vehicle.');
  return resetStock(slots.setSlotCar(data,slot,donor),data,base);
}
export function replaceWithStock(data,slot,hash){return putStockTemplate(data,slot,hash,false);}
export function addWithStock(data,slot,hash){return putStockTemplate(data,slot,hash,true);}

// Build the car's default references from the matching game's visual catalog,
// rather than transplanting a different car's bumpers, body or collision asset.
// Body/color/key references are indexed by the save's own 170 visual slots.
const defaultSlots=[...Array.from({length:63},(_,i)=>i),...Array.from({length:14},(_,i)=>153+i),169];
const requiredSlots=[0,1,2,5,9,14,15,29,30,63,169];
function readLegacyValue(t,relative){
  const absolute=l.SLOT_BASE+relative;
  const b=t?.blocks.find(b=>absolute>=b.off&&absolute+4<=b.off+b.bytes.length);
  return b?l.dataView(b.bytes).getUint32(absolute-b.off,true):0;
}
function carDefaults(game,visual,hash,donorRecords){
  if(!visual||!game)throw Error('Load a matching GLOBALB with a valid visual catalog first.');
  const car=dyno.findCar(game,hash);
  if(!car||trafficHashes.has(hash))throw Error('Not a supported non-traffic vehicle in the loaded database.');
  const refs=new Uint32Array(l.VISUAL_COUNT);
  for(const i of defaultSlots){
    const opt=visual.options(hash,i).filter(p=>p.level===0);
    refs[i]=opt[0]?.hash??0;
  }
  const collision=visual.options(hash,169).find(p=>p.level===0&&/KIT00/i.test(p.name));
  if(collision)refs[169]=collision.hash;
  const t=stockByHash.get(hash), legacyPaint=readLegacyValue(t,l.VISUAL_OFF+63*4);
  const paints=visual.selectableOptions(hash,63);
  refs[63]=paints.find(p=>p.hash===legacyPaint)?.hash??paints.find(p=>p.name==='GLOSS_L1_COLOR02')?.hash??paints.find(p=>p.level===1)?.hash??0;
  const missing=requiredSlots.filter(i=>!refs[i]);
  if(missing.length)throw Error('Cannot reconstruct '+car.name+': required stock references missing (visual slots '+missing.join(', ')+'). Use a genuine donor backup instead.');
  const same=donorRecords?.find(x=>x.hash===hash&&x.bytes.length===l.SLOT_RECORD_END_REL);
  const record=new Uint8Array(l.VISUAL_OFF+l.VISUAL_COUNT*4),v=l.dataView(record);
  // The first float is present in genuine owned records and upstream templates.
  // Its exact modded initialization is not confirmed; when no actual value is
  // available initialize it with the stock-model top-speed estimate (km/h).
  // Existing real/template values are preferred and no unrelated bytes copied.
  let initial=same?l.dataView(same.bytes).getFloat32(0,true):0;
  if(!(initial>0&&Number.isFinite(initial))&&t){
   const bits=readLegacyValue(t,0);v.setUint32(0,bits,true);initial=v.getFloat32(0,true);
  }
  if(!(initial>0&&Number.isFinite(initial))){
   const m=new dyno.DynoModel(game,car,Array(perf.PERF_COUNT).fill(false),Array(perf.UNIQUE_PERF_COUNT).fill(false));
   const r=m.evaluate(new Uint8Array(dyno.SETUP_SIZE).fill(100));
   initial=r.topSpeed*dyno.MPH_TO_KMH;
   if(!(initial>0&&Number.isFinite(initial)))throw Error('Could not initialize the new stock car. Use an owned donor instead.');
  }
  v.setFloat32(0,initial,true);
  v.setUint32(4,1,true);v.setUint32(8,4,true);v.setUint32(12,1,true);
  v.setUint32(l.CAR_TYPE_HASH_REL,hash,true);
  refs.forEach((h,i)=>v.setUint32(l.VISUAL_OFF+i*4,h,true));
  return record;
}
function putCatalogStock(data,slot,hash,game,visual,donors,adding){
  const base=targetBase(data,slot,adding);
  const record=carDefaults(game,visual,hash,[...garageDonors(data),...(donors??[])]);
  const out=data.slice();out.set(record,base);
  return resetStock(out,data,base);
}
export function addFromCatalog(data,slot,hash,game,visual,donors=[]){return putCatalogStock(data,slot,hash,game,visual,donors,true);}
export function replaceFromCatalog(data,slot,hash,game,visual,donors=[]){return putCatalogStock(data,slot,hash,game,visual,donors,false);}
function putDonor(data,slot,donor,adding){
  const base=targetBase(data,slot,adding);
  if(!donor||donor.bytes.length!==l.SLOT_RECORD_END_REL||!donor.hash||l.dataView(donor.bytes).getUint32(l.CAR_TYPE_HASH_REL,true)!==donor.hash||!donor.bytes[l.SLOT_BOUGHT_REL])throw Error('Invalid owned donor car record.');
  const out=data.slice();
  // Copy the configuration, including purchased parts, but preserve the
  // receiving slot's original 8-byte header/handle and lock state.
  out.set(donor.bytes,base);
  out[base+l.SLOT_LOCK_REL]=data[base+l.SLOT_LOCK_REL];
  return out;
}
export function replaceWithDonor(data,slot,donor){return putDonor(data,slot,donor,false);}
export function addWithDonor(data,slot,donor){return putDonor(data,slot,donor,true);}
