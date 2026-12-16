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
