// Dependency-free integration smoke test of the *actual generated HTML script*.
// This deliberately implements only the DOM operations used by Dyno Lab's
// import, chooser, action, and export handlers. It is not a browser renderer.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import * as c from './core.js';

const [backupPath,globalPath,nativePath]=process.argv.slice(2);
if(!backupPath||!globalPath||!nativePath)throw Error('Usage: node src/test-embedded-ui.mjs backup-with-open-slots.zip GLOBALB.LZC five-slot-profile');
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const match=html.match(/<script>([\s\S]*?)<\/script>/);
assert(match,'Generated page has an embedded script');
const compiled=new vm.Script(match[1],{filename:'index.html (embedded JS)'});
const tags=html=>[...html.matchAll(/<([a-z][\w-]*)\b([^>]*?)>/gi)].map(([,tag,raw])=>{
 const attributes={};for(const m of raw.matchAll(/([\w:-]+)(?:="([^"]*)")?/g))attributes[m[1]]=m[2]??'';
 return new Element(tag,attributes);
});
class Element{
 constructor(tag,attrs={}){
  this.tag=tag;this.attrs=attrs;this.dataset={};this.style={};this.classList={add(){},remove(){}};
  for(const k of Object.keys(attrs))if(k.startsWith('data-'))this.dataset[k.slice(5)]=attrs[k];
  this.value=attrs.value??'';this.disabled='disabled'in attrs;this.checked='checked'in attrs;
  this.files=[];this.textContent='';this.className=attrs.class??'';this.children=[];this.markup='';
 }
 set innerHTML(v){this.markup=v;this.children=tags(v);this.options=this.children.filter(e=>e.tag==='option');if(this.tag==='select')this.value=this.options[0]?.value??'';}
 get innerHTML(){return this.markup;}
 querySelectorAll(selector){
  const keys=[...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
  return this.children.filter(e=>keys.every(([,k,v])=>k in e.attrs&&(v===undefined||e.attrs[k]===v)));
 }
 replaceChildren(){this.children=[];this.markup='';}
 append(...els){this.children.push(...els);}
}
function boot(){
 const roots=new Map(tags(html.slice(0,match.index)).filter(x=>x.attrs.id).map(x=>[x.attrs.id,x]));
 const find=id=>roots.get(id)??[...roots.values()].flatMap(e=>e.children).find(x=>x.attrs.id===id)??null;
 let downloaded=null;
 const context=vm.createContext({document:{
   getElementById:find,createElement:tag=>Object.assign(new Element(tag),{click(){}})
  },window:{addEventListener(){}},location:{protocol:'file:'},
  confirm:()=>true,console,Blob,Response,DecompressionStream,TextEncoder,TextDecoder,
  Uint8Array,Uint16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,DataView,
  URL:{createObjectURL(blob){downloaded=blob;return 'blob:smoke-test'},revokeObjectURL(){}},
  setTimeout:()=>0,clearTimeout:()=>{}});
 compiled.runInContext(context);
 for(const [id,name] of [['backup','onchange'],['global','onchange'],['loadPair','onclick'],['undo','onclick'],['export','onclick']])assert.equal(typeof find(id)[name],'function','handler '+id+' registered');
 const action=(value)=>{const e=find('main').querySelectorAll('[data-act="'+value+'"]')[0];assert(e,'action '+value+' exists');assert(!e.disabled,'action '+value+' enabled');return e.onclick()};
 const slot=n=>{const e=find('slotlist').querySelectorAll('[data-slot="'+n+'"]')[0];assert(e,'slot '+n+' exists');return e.onclick()};
 const count=(owned,n)=>assert.equal(find('slotCount').textContent,owned+' / '+n+' owned');
 const file=p=>({name:path.basename(p),arrayBuffer:async()=>{const b=fs.readFileSync(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}});
 return {find,action,slot,count,file,getExport:()=>downloaded};
}
const raw=await c.zip.readZip(new Uint8Array(fs.readFileSync(backupPath)));
const profile=c.g.findBackupProfiles(raw.entries)[0];
const input=c.verifyPair(raw.entries[profile.careerEntry].data,raw.entries[profile.garageEntry].data);
const used=Array.from({length:c.l.slotCount(input)},(_,i)=>i).filter(i=>c.slots.isCarBought(input,i));
const open=Array.from({length:c.l.slotCount(input)},(_,i)=>i).filter(i=>!c.slots.isCarBought(input,i)&&!c.slots.isSlotLocked(input,i));
assert(open.length>=2&&used.length>0);
const game=c.d.parseGameData(new Uint8Array(fs.readFileSync(globalPath)));
const roster=c.replacements.catalogCars(game);
const vitz=roster.find(x=>x.internal==='VITZ'),falcon=roster.find(x=>x.internal==='FALCONXR8');
assert(vitz&&falcon,'Matching newest modded database required');

// Simulate the page's actual file picker handlers, first without database.
const ui=boot();ui.find('backup').files=[ui.file(backupPath)];await ui.find('backup').onchange();
assert.match(ui.find('backupStatus').textContent,/verified/);
ui.count(used.length,25);assert.match(ui.find('main').innerHTML,/Engine dyno/);
assert.equal(ui.find('export').disabled,false);
ui.find('global').files=[ui.file(globalPath)];await ui.find('global').onchange();
assert.match(ui.find('dbStatus').textContent,new RegExp(roster.length+' cars available'));
ui.slot(open[0]);assert.match(ui.find('main').innerHTML,/Add a car to this slot/);
ui.action('lock');assert(ui.find('main').querySelectorAll('[data-act="replacecar"]')[0].disabled);ui.action('lock');
function choose(name,car){
 const search=ui.find('vehicleSearch');search.value=name;search.oninput();
 const select=ui.find('replacementChoice');
 assert(select.options.some(o=>o.value==='catalog:'+car.hash),'search exposes '+name);
 select.value='catalog:'+car.hash;ui.action('replacecar');
}
choose('VITZ',vitz);ui.count(used.length+1,25);assert.match(ui.find('slotlist').innerHTML,/VITZ/);
ui.find('undo').onclick();ui.count(used.length,25);
choose('VITZ',vitz);ui.count(used.length+1,25);
ui.slot(used[0]);ui.action('tab:replace');choose('FALCONXR8',falcon);ui.count(used.length+1,25);
ui.slot(open[1]);ui.find('replacementChoice').value='local:'+open[0];ui.action('replacecar');ui.count(used.length+2,25);
ui.find('export').onclick();const out=ui.getExport();assert(out,'export handler creates ZIP');
const exp=await c.zip.readZip(new Uint8Array(await out.arrayBuffer())),p=c.g.findBackupProfiles(exp.entries)[0];
const final=c.verifyPair(exp.entries[p.careerEntry].data,exp.entries[p.garageEntry].data);
assert.equal(c.slots.getCarTypeHash(final,open[0]),vitz.hash);
assert.equal(c.slots.getCarTypeHash(final,open[1]),vitz.hash);
assert.equal(c.slots.getCarTypeHash(final,used[0]),falcon.hash);
assert.equal(c.s.getMoney(final),c.s.getMoney(input));
for(let i=0;i<25;i++)if(![open[0],open[1],used[0]].includes(i)){
 const b=c.l.slotBase(i);assert.deepEqual(final.slice(b,b+c.l.SLOT_RECORD_END_REL),input.slice(b,b+c.l.SLOT_RECORD_END_REL));
}

// Reverse loading order; native raw profile import via its actual button.
const nativeUI=boot();
nativeUI.find('global').files=[nativeUI.file(globalPath)];await nativeUI.find('global').onchange();
nativeUI.find('career').files=[nativeUI.file(nativePath)];await nativeUI.find('loadPair').onclick();
assert.match(nativeUI.find('backupStatus').textContent,/5 slots · verified/);
const native=c.verifyPair(new Uint8Array(fs.readFileSync(nativePath)),null);
nativeUI.count(Array.from({length:5},(_,i)=>i).filter(i=>c.slots.isCarBought(native,i)).length,5);
assert.match(nativeUI.find('main').innerHTML,/Engine dyno/);
console.log('PASS: embedded JavaScript parses and initializes; 25-slot ZIP import before database, native file import after database, fully wired car search/add/replace/undo/clone, export verified.');
