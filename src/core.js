import * as l from './model/layout.js';
import * as s from './model/save-file.js';
import * as g from './model/nfsu2-web.js';
import * as d from './model/dyno.js';
import * as slots from './model/slots.js';
import * as parts from './data/perf-parts.js';
import * as perf from './model/perf.js';
import * as unlocks from './model/unlocks.js';
import * as zip from './model/zip.js';
import * as career from './model/career.js';
import * as replacements from './model/replacements.js';
export {l,s,g,d,slots,parts,perf,unlocks,zip,career,replacements};
export function verifyPair(career,garage) {
 if(career.length!==l.PROFILE_SIZE || !s.checkSave(career).ok) throw Error('Unsupported career save: expected 54,966-byte 20CM profile.');
 if(!Object.values(s.verifyChecksums(career)).every(Boolean)) throw Error('Career checksum mismatch; load an intact original backup.');
 if(!garage)return career.slice();
 const v=l.dataView(garage);
 if(garage.length!==40712 || String.fromCharCode(...garage.slice(0,4))!=='N2GA'||v.getUint32(4,true)!==2) throw Error('Expected the 40,712-byte N2GA version 2 garage (25-slot mod).');
 if(g.storedGarageFingerprint(garage)!==g.garageFingerprint(career))throw Error('Garage fingerprint does not match this career profile.');
 const data=new Uint8Array(l.EXTENDED_SAVE_SIZE);data.set(career);data.set(garage.slice(32),career.length);return data;
}
export function exportPair(working,garage){
 const career=s.recalculateChecksums(working.slice(0,l.PROFILE_SIZE));
 if (!garage)return {career,garage:null};
 const target=g.buildGarage(garage,working,career);
 verifyPair(career,target);return {career,garage:target};
}
export function modelFor(game,working,slot){
 if(!game)return null;
 const info=d.readSlotDyno(working,slot);const car=d.findCar(game,info.hash);
 return car?new d.DynoModel(game,car,info.installed,info.uniques):null;
}
export function curveOff(kind){return kind==='ecu'?d.ECU_OFF:d.TURBO_OFF}
export function getSetup(working,slot,mode){l.checkedSlotBase(working,slot);return working.slice(d.setupOffset(slot,mode),d.setupOffset(slot,mode)+41)}
export function setSetup(working,slot,mode,setup){l.checkedSlotBase(working,slot);if(setup.length!==41)throw Error('Invalid setup');const data=working.slice();data.set(setup,d.setupOffset(slot,mode));return data}
// Neutral 100 is explicitly accepted by the original game even when float
// quantization puts it just outside the computed min/max byte interval.
function allowedBytes(p){
 const a=[];
 for(let b=Math.max(0,p.minByte);b<=Math.min(d.MAX_TUNE_BYTE,p.maxByte);b++)a.push(b);
 if(!a.includes(100))a.push(100);
 return a.sort((x,y)=>x-y);
}
const cv=(p,b)=>d.DynoModel.curveValue(p,b);
const curveSum=(pts,bytes)=>pts.reduce((sum,p,i)=>sum+cv(p,bytes[i]),0);
const closest=(a,wanted)=>a.reduce((best,b)=>Math.abs(b-wanted)<Math.abs(best-wanted)?b:best,a[0]);
function curveConstraints(model,setup,kind){
 const pts=model.curve(setup,kind);
 if(!pts||pts.some(p=>![p.min,p.max,p.stock,p.minByte,p.maxByte].every(Number.isFinite)||p.min>p.max))return null;
 const allowed=pts.map(allowedBytes);
 const budget=curveSum(pts,Array(9).fill(100));
 const tolerance=Math.max(0.001,...pts.map(p=>Math.abs(p.max-p.min)/100))+0.001;
 const importTolerance=pts.reduce((a,p)=>a+Math.abs(p.max-p.min)/100,0)+0.001;
 return {pts,allowed,budget,tolerance,importTolerance};
}
export function legalCurve(model,setup,kind){
 const c=curveConstraints(model,setup,kind);if(!c)return false;
 const bytes=Array.from(setup.slice(curveOff(kind),curveOff(kind)+9));
 return bytes.every((b,i)=>c.allowed[i].includes(b))&&Math.abs(curveSum(c.pts,bytes)-c.budget)<=c.importTolerance;
}
export function nativeCurveLimits(model,setup,kind){
 const c=curveConstraints(model,setup,kind);if(!c)return null;
 const {pts,allowed,budget,tolerance}=c;
 const mins=pts.map((p,i)=>Math.min(...allowed[i].map(b=>cv(p,b))));
 const maxs=pts.map((p,i)=>Math.max(...allowed[i].map(b=>cv(p,b))));
 return pts.map((p,i)=>{
   const othersMin=mins.reduce((s,v,j)=>s+(j!==i?v:0),0),othersMax=maxs.reduce((s,v,j)=>s+(j!==i?v:0),0);
   const attainable=allowed[i].filter(b=>{const v=cv(p,b);return v+othersMin<=budget+tolerance&&v+othersMax>=budget-tolerance});
   return {...p,nativeMin:allowed[i][0],nativeMax:allowed[i].at(-1),editableMin:attainable[0]??100,editableMax:attainable.at(-1)??100};
 });
}
export function standardPoint(model,setup,kind,i,byte){
 if(!Number.isInteger(i)||i<0||i>=9||!Number.isFinite(byte))throw Error('Invalid curve point.');
 if(!legalCurve(model,setup,kind))throw Error('Reset this imported out-of-range curve before editing in standard mode.');
 const {pts,allowed,budget,tolerance}=curveConstraints(model,setup,kind),off=curveOff(kind);
 const current=Array.from(setup.slice(off,off+9)),dest=closest(allowed[i],Math.round(byte));
 if(dest===current[i])return setup.slice();
 // Start with the upstream neighbour redistribution, then correct its
 // finite-iteration/rounding residual without ever altering the selected band.
 // When the selected band is infeasible, walk toward its previous value.
 const order=Array.from({length:9},(_,j)=>j).filter(j=>j!==i).sort((a,b)=>Math.abs(a-i)-Math.abs(b-i)||b-a);
 const targets=allowed[i].filter(b=>b>=Math.min(dest,current[i])&&b<=Math.max(dest,current[i])).sort((a,b)=>Math.abs(a-dest)-Math.abs(b-dest));
 for(const target of targets){
   if(target===current[i])return setup.slice();
   const candidate=model.withCurvePoint(setup,kind,i,cv(pts[i],target));
   const bytes=Array.from(candidate.slice(off,off+9)).map((b,j)=>closest(allowed[j],b));
   bytes[i]=target;
   for(let pass=0;pass<3;pass++){
     let residual=budget-curveSum(pts,bytes);
     if(Math.abs(residual)<=tolerance)break;
     for(const j of order){
       if(Math.abs(residual)<=tolerance)break;
       const old=bytes[j],value=cv(pts[j],old);
       const next=allowed[j].reduce((best,b)=>{
         const err=Math.abs(residual-(cv(pts[j],b)-value)),bestErr=Math.abs(residual-(cv(pts[j],best)-value));
         return err<bestErr-1e-7||(Math.abs(err-bestErr)<1e-7&&Math.abs(b-old)<Math.abs(best-old))?b:best;
       },old);
       bytes[j]=next;residual-=cv(pts[j],next)-value;
     }
   }
   if(Math.abs(curveSum(pts,bytes)-budget)<=tolerance){
     const out=setup.slice();out.set(bytes,off);return out;
   }
 }
 return setup.slice();
}
// Native-range glitch editing removes only the shared curve budget. Every
// changed byte must still be one of the calculated native values, including
// the original game's neutral-byte exception. No extended range is used.
export function nativeRangeCurve(model,setup,kind){
 const c=curveConstraints(model,setup,kind);if(!c)return false;
 const off=curveOff(kind);
 return c.allowed.every((allowed,i)=>allowed.includes(setup[off+i]));
}
export function nativeGlitchPoint(model,setup,kind,i,byte){
 if(!Number.isInteger(i)||i<0||i>=9||!Number.isFinite(byte))throw Error('Invalid curve point.');
 const c=curveConstraints(model,setup,kind);if(!c)throw Error('Native bounds unavailable: load the correct database and install tuning parts.');
 const out=setup.slice();
 out[curveOff(kind)+i]=closest(c.allowed[i],Math.round(byte));
 return out;
}
export function nativeGlitchPreset(model,setup,kind,split){
 if(!Number.isInteger(split)||split<1||split>8)throw Error('Choose a split from 1 to 8.');
 const c=curveConstraints(model,setup,kind);if(!c)throw Error('Native bounds unavailable for '+kind.toUpperCase()+'.');
 const off=curveOff(kind),out=setup.slice();
 // Apply the low-band changes in the reverse order used by the in-game
 // repeated-dyno technique. This recreates their bounded final byte shape,
 // not the game's intermediate dyno or upgrade-stage transitions.
 for(let i=split-1;i>=0;i--)out[off+i]=c.allowed[i][0];
 for(let i=split;i<9;i++)out[off+i]=c.allowed[i].at(-1);
 return out;
}
export function nativeGlitchBoth(model,setup,ecuSplit=5,turboSplit=6){
 return nativeGlitchPreset(model,nativeGlitchPreset(model,setup,'ecu',ecuSplit),'turbo',turboSplit);
}
export function resetCurve(setup,kind){const out=setup.slice();out.fill(100,curveOff(kind),curveOff(kind)+9);return out}
// This preset never uses the independent native-glitch editor. Search
// standard-mode adjustments only and reject candidates that would invoke
// the model's whole-curve torque restoration (threshold: 1 N·m total).
// Neutral means the unchanged stock value, including the stock-at-cap case.
function legalPowerConstraint(c,setup,kind){
 if(!c)return false;
 const bytes=Array.from(setup.slice(curveOff(kind),curveOff(kind)+9));
 if(!bytes.every((b,i)=>c.allowed[i].includes(b)))return false;
 const actualResidual=c.pts.reduce((sum,p,i)=>sum+(bytes[i]===100?0:cv(p,bytes[i])-p.stock),0);
 return Math.abs(actualResidual)<0.49&&Math.abs(curveSum(c.pts,bytes)-c.budget)<=c.tolerance;
}
export function legalPowerCurve(model,setup,kind){
 return legalPowerConstraint(curveConstraints(model,setup,kind),setup,kind);
}
// Protect the last four bands on both curves from dropping below the
// unchanged stock byte. This is a policy of the balanced preset, not a
// new game limitation; ordinary manual standard tuning is unaffected.
export function protectedUpperBands(setup){
 return ['ecu','turbo'].every(k=>setup.slice(curveOff(k)+5,curveOff(k)+9).every(b=>b>=100));
}
// The two lowest RPM bands may donate torque, but are never boosted.
export function protectedLowBands(setup){
 return ['ecu','turbo'].every(k=>setup.slice(curveOff(k),curveOff(k)+2).every(b=>b<=100));
}
export function balancedPowerScore(before,after){
 return 0.5*(after.peakPower/before.peakPower+after.peakTorque/before.peakTorque);
}
export function maxLegalPowerPreset(model,setup){
 if(!model||setup.length!==41)throw Error('Load the matching game database and select a car.');
 const neutral=resetCurve(resetCurve(setup,'ecu'),'turbo');
 const kinds=['ecu','turbo'];
 const limits=Object.fromEntries(kinds.map(k=>[k,curveConstraints(model,neutral,k)]));
 if(kinds.some(k=>!limits[k]||!legalPowerConstraint(limits[k],neutral,k)))throw Error('Standard ECU and turbo tuning requires both tuning upgrades and valid native ranges.');
 const valid=a=>protectedUpperBands(a)&&protectedLowBands(a)&&kinds.every(k=>legalPowerConstraint(limits[k],a,k)&&legalPowerCurve(model,a,k));
 const before=model.enginePeaks(neutral);
 if(!Number.isFinite(before.peakPower)||before.peakPower<=0||!Number.isFinite(before.peakTorque)||before.peakTorque<=0)throw Error('The engine power model is unavailable for this car.');
 let best=neutral,score=1,upper=0;
 // Compare percentage gains, not raw HP vs N·m. Neither peak is allowed
 // below neutral, so the score cannot trade one metric for a loss in the
 // other. Apply a small weighted donor preference, then favor upper
 // torque when scores tie.
 const upperGain=a=>kinds.reduce((sum,k)=>{
   const off=curveOff(k),pts=limits[k].pts;
   return sum+pts.slice(5).reduce((gain,p,i)=>gain+(a[off+5+i]===100?0:cv(p,a[off+5+i])-p.stock),0);
 },0);
 // Favor extracting torque from lower RPM, with a descending weight.
 const donorGain=a=>kinds.reduce((sum,k)=>{
   const off=curveOff(k),pts=limits[k].pts;
   return sum+pts.slice(0,5).reduce((gain,p,i)=>gain+(a[off+i]===100?0:p.stock-cv(p,a[off+i]))*[5,4,3,2,1][i],0);
 },0)/Math.max(1,before.peakTorque*5);
 const consider=a=>{
   if(!valid(a))return false;
   const r=model.enginePeaks(a);
   if(!Number.isFinite(r.peakPower)||!Number.isFinite(r.peakTorque)||r.peakPower<before.peakPower||r.peakTorque<before.peakTorque)return false;
   const priority=donorGain(a),value=balancedPowerScore(before,r)+0.06*priority,gain=upperGain(a);
   if(value<score-1e-9||(Math.abs(value-score)<=1e-9&&gain<=upper+1e-6))return false;
   best=a;score=value;upper=gain;return true;
 };
 // Start the preset from neutral and transfer torque in donor order.
 // A paired move simultaneously decreases a lower RPM point and increases
 // a later point of the SAME curve. It is accepted only when the two
 // native budgets (raw and clamped) are still satisfied. No independent
 // edits or torque-restoration / glitch paths are used.
 const actual=(p,b)=>b===100?p.stock:cv(p,b);
 function pairedCandidates(start,k,from,to){
   const {pts,allowed}=limits[k],off=curveOff(k);
   const oldFrom=start[off+from],oldTo=start[off+to];
   const decreases=allowed[from].filter(b=>b<oldFrom);
   const increases=allowed[to].filter(b=>b>oldTo);
   if(!decreases.length||!increases.length)return;
   const residual=pts.reduce((sum,p,i)=>sum+actual(p,start[off+i])-p.stock,0);
   const available=actual(pts[from],oldFrom)-actual(pts[from],decreases[0]);
   const feasible=increases.filter(b=>actual(pts[to],b)-actual(pts[to],oldTo)<=available-residual+0.49);
   if(!feasible.length)return;
   // Include both small steps and larger transfers, with nearby quantized
   // alternatives to avoid missing a legal budget match due to rounding.
   const n=feasible.length,indices=new Set([0,1,2,3,n-1,n-2,n-3]);
   for(const f of [0.125,0.25,0.5,0.75]){const i=Math.round((n-1)*f);for(const j of [-1,0,1])indices.add(i+j);}
   for(const i of indices){
     if(i<0||i>=n)continue;
     const b=feasible[i],delta=actual(pts[to],b)-actual(pts[to],oldTo);
     const target=actual(pts[from],oldFrom)-delta-residual;
     const nearest=decreases.reduce((best,x)=>Math.abs(actual(pts[from],x)-target)<Math.abs(actual(pts[from],best)-target)?x:best,decreases[0]);
     const a=start.slice();a[off+from]=nearest;a[off+to]=b;
     if(legalPowerConstraint(limits[k],a,k))consider(a);
   }
 }
 for(let pass=0;pass<5;pass++){
   const previous=best;
   for(const k of kinds){
     const off=curveOff(k),points=nativeCurveLimits(model,best,k);
     if(!points)continue;
     for(const i of [0,1,2,3,4]){
       // Try standard donor moves as well as paired redistributions;
       // finish the lowest donor before considering the next RPM band.
       for(let iteration=0;iteration<2;iteration++){
         const start=best,cur=start[off+i],lo=points[i].editableMin;
         const targets=new Set([lo]);
         for(const frac of [0.125,0.25,0.5,0.75])targets.add(Math.round(cur+(lo-cur)*frac));
         for(const wanted of targets)if(wanted<cur)consider(standardPoint(model,start,k,i,wanted));
         for(let j=8;j>=Math.max(2,i+1);j--)pairedCandidates(start,k,i,j);
         if(best===start)break;
       }
     }
   }
   if(best===previous)break;
 }
 if(!valid(best))throw Error('Legal preset validation failed; no changes applied.');
 return {setup:best.slice(),before,after:model.enginePeaks(best)};
}
// Prepare all five modes of each selected, eligible car before writing
// anything for that car. The caller commits the result as a single undo step.
// Unavailable/invalid models are reported instead of installing parts or
// leaving a car only partly tuned. A thrown progress callback cancels safely.
export async function batchMaxLegalPower(game,working,selection,onProgress=()=>{}){
 if(!game)throw Error('Load the matching game database.');
 const selected=[...new Set(selection)].filter(i=>Number.isInteger(i)&&i>=0&&i<l.slotCount(working)&&slots.isCarBought(working,i));
 if(!selected.length)throw Error('Select at least one owned car.');
 let next=working.slice(),completed=0;
 const total=selected.length*5,applied=[],skipped=[];
 await onProgress({completed,total,slot:null,mode:null});
 for(const slot of selected){
   let model,reason=null;
   const setups=[];
   try{
     model=modelFor(game,working,slot);
     if(!model)reason='Vehicle not found in the loaded database.';
     else if(!model.ecuTunable||!model.turboTunable)reason='Both ECU and turbo tuning upgrades must be installed.';
   }catch(e){reason=e.message;}
   if(!reason){
     for(let mode=0;mode<5;mode++){
       try{
         const a=getSetup(working,slot,mode),r=maxLegalPowerPreset(model,a);
         if(!protectedUpperBands(r.setup)||!protectedLowBands(r.setup)||!legalPowerCurve(model,r.setup,'ecu')||!legalPowerCurve(model,r.setup,'turbo'))throw Error('Final legal range check failed.');
         setups.push(r.setup);
       }catch(e){reason=d.SETUP_NAMES[mode]+': '+e.message;break;}
       completed++;
       await onProgress({completed,total,slot,mode});
     }
   }
   if(reason){
     skipped.push({slot,reason});
     completed+=5-setups.length;
     await onProgress({completed,total,slot,mode:null});
   }else{
     for(let mode=0;mode<5;mode++)next=setSetup(next,slot,mode,setups[mode]);
     applied.push(slot);
   }
 }
 return {working:next,applied,skipped,profiles:applied.length*5};
}
export function performanceCurve(model,setup){
 const p=model.tuned(setup),f=p.f;
 const idle=f[0x1f0/4],red=f[0x1f8/4];
 if(!Number.isFinite(idle)||!Number.isFinite(red)||idle>=red||red>20000)throw Error('Unsupported engine data');
 const tab=Array.from({length:9},(_,i)=>f[(0x200+i*4)/4]*1000);
 if(tab.some(x=>!Number.isFinite(x)))throw Error('Invalid torque curve');
 return Array.from({length:81},(_,i)=>{const t=i/10,j=Math.min(7,Math.floor(t)),q=t-j,rpm=idle+(red-idle)*i/80,nm=tab[j]+(tab[j+1]-tab[j])*q;return {rpm,hp:nm*rpm*1.0471204e-4*d.KW_TO_HP,tq:nm*d.NM_TO_LBFT}});
}
export function maxParts(data,slot){let result=data.slice();for(const i of parts.TUNING_PERF_INDICES){const item=parts.PERF_PARTS[i];result=perf.setPerfFlag(result,slot,i,true);for(const conflict of item.conflicts)result=perf.setPerfFlag(result,slot,conflict,false);}return result}
export function allUniques(data,slot,on=true){let out=data;for(const p of parts.UNIQUE_PERF_PARTS)out=perf.setUniquePerfFlag(out,slot,p.index,on);return out}
export function tunePreset(setup,preset){if(preset!=='neutral')throw Error('Unknown tuning preset.');const out=setup.slice();out.fill(100,23,41);return out}
