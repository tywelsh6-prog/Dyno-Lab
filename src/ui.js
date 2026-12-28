const LICENSE_TEXT = "MIT License\n\nCopyright (c) 2025 Christopher Hack\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n";
import * as c from './core.js';
import {parseVisualData} from './model/visual.js';
const {l,s,d,g,slots,parts,perf,unlocks,zip,career,replacements}=c;
const $=x=>document.getElementById(x), escape=x=>String(x).replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
let game=null, visualDB=null, visualError='', carCatalog=[], careerDB=null, careerError='', externalDonors=[], donorSource='', working=null, original=null, garageBytes=null, archive=null, profiles=[], curProfile=null, profileName='Profile', slot=0, mode=1, kind='ecu', tab='dyno', glitch=false, history=[], batch=new Set(), archiveName='NFSU2', toastTimer;
let statsTimer, lastLegalBatch=null, legalBatchRunning=false;
function toast(msg,err=false){$('toast').textContent=msg;$('toast').style.borderColor=err?'#ff8796':'#56733c';$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4100)}
function status(id,txt,cls=''){$(id).textContent=txt;$(id).className='status '+cls}
function fileBytes(f){if(!f)throw Error('Choose the required file.');return f.arrayBuffer().then(x=>new Uint8Array(x))}
function nameFor(i){if(!filled(i))return 'Empty';const hash=slots.getCarTypeHash(working,i), car=game&&d.findCar(game,hash);return car?car.name:replacements.stockDonors.find(x=>x.hash===hash)?.name??(hash?'0x'+hash.toString(16).toUpperCase():'Empty')}
function filled(i){return slots.isCarBought(working,i)}
function setWorking(next,message){if(next.length!==working.length)throw Error('Unexpected save size');if(next.every((v,i)=>working[i]===v)){if(message)toast('No change needed');render();return;}history.push(working);if(history.length>50)history.shift();working=next;batch=new Set([...batch].filter(filled));if(!filled(slot)&&!['batch','career'].includes(tab))tab='replace';render();if(message)toast(message)}
function setup(){return c.getSetup(working,slot,mode)}
function saveSetup(next,message){setWorking(c.setSetup(working,slot,mode,next),message)}
function barHeight(value,lo,hi){return hi===lo?100:Math.max(0,Math.min(100,100*(value-lo)/(hi-lo)));}
function model(){return c.modelFor(game,working,slot)}
function openProfile(career,garage,name){const data=c.verifyPair(career,garage);working=data;original=data.slice();garageBytes=garage;profileName=name;history=[];lastLegalBatch=null;externalDonors=[];donorSource='';slot=Array.from({length:l.slotCount(data)},(_,i)=>i).find(i=>filled(i))??0;batch=new Set();tab=filled(slot)?'dyno':'replace';mode=1;kind='ecu';glitch=false;status('backupStatus',name+' · '+l.slotCount(data)+' slots · verified','success');render();}
function loadSelected(p){if(working&&history.length&&!confirm('Discard unsaved changes and load another profile?'))return;let career=archive.entries[p.career].data,garage=p.garage>=0?archive.entries[p.garage].data:null;openProfile(career,garage,p.name);curProfile=p}
$('backup').onchange=async()=>{try{const f=$('backup').files[0];if(!f)return;if(working&&history.length&&!confirm('Discard unsaved changes and load another backup?'))return;status('backupStatus','Reading ZIP…');let a=await zip.readZip(await fileBytes(f));let found=[];a.entries.forEach((entry,index)=>{let np=entry.name.split('/'),n=np.at(-1),dir=np.at(-2);if(n===dir&&entry.data.length===l.PROFILE_SIZE&&s.checkSave(entry.data).ok){let folder=np.slice(0,-1).join('/');found.push({name:n,career:index,garage:a.entries.findIndex(e=>e.name.toLowerCase()===(folder+'/GARAGE.DAT').toLowerCase())})}});if(!found.length)throw Error('No recognized career profile found in ZIP.');const p=found[0];openProfile(a.entries[p.career].data,p.garage>=0?a.entries[p.garage].data:null,p.name);archive=a;archiveName=f.name.replace(/\.zip$/i,'');profiles=found;curProfile=p;const pick=$('profilePick');pick.replaceChildren();if(found.length>1){const label=document.createElement('label');label.textContent='Profile';const select=document.createElement('select');select.style.width='100%';found.forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=p.name;select.append(o)});select.onchange=()=>{try{loadSelected(found[+select.value])}catch(e){toast(e.message,true)}};pick.append(label,select)}}catch(e){status('backupStatus',e.message,'error');toast(e.message,true)}};
$('loadPair').onclick=async()=>{try{if(working&&history.length&&!confirm('Discard unsaved changes?'))return;const cf=$('career').files[0],gf=$('garage').files[0];openProfile(await fileBytes(cf),gf?await fileBytes(gf):null,cf.name);archive=null;curProfile=null;$('profilePick').replaceChildren();archiveName=cf.name;}catch(e){toast(e.message,true)}};
// Both local and hosted DBs follow the same parser. Loading a DB never sends
// the career, garage or donor backup to the hosting server.
let databaseRequest=0;
async function loadDatabase(source, label, initialMessage){
 const request=++databaseRequest;
 status('dbStatus',initialMessage);
 try{
   const bytes=await source();
   if(request!==databaseRequest)return;
   const next=d.parseGameData(bytes);
   let nextCareer=null, nextError='', nextVisual=null, nextVisualError='';
   try{nextCareer=career.parseCareerDatabase(bytes,next.cars)}catch(e){nextError=e.message}
   try{nextVisual=parseVisualData(bytes,next.cars)}catch(e){nextVisualError=e.message}
   if(request!==databaseRequest)return;
   game=next;visualDB=nextVisual;visualError=nextVisualError;carCatalog=replacements.catalogCars(next);careerDB=nextCareer;careerError=nextError;
   status('dbStatus',label+' · '+game.cars.length+' vehicle records · '+(visualDB?carCatalog.length+' cars available to add/replace':'visual catalog unavailable')+' · '+(careerDB?careerDB.events.size+' career events':'career data unavailable'),'success');
   render();
 }catch(e){if(request===databaseRequest){status('dbStatus',e.message,'error');toast(e.message,true)}}
}
$('global').onchange=()=>{const f=$('global').files[0];if(f)return loadDatabase(()=>fileBytes(f),f.name,'Parsing game data…')};
function hostedDatabase(name,label){
 return loadDatabase(async()=>{
   if(location.protocol==='file:')throw Error('Hosted database buttons need HTTP(S). Open the GitHub Pages site or choose a local database file.');
   const response=await fetch('databases/'+name);
   if(!response.ok)throw Error('Hosted database unavailable ('+response.status+'). Select a local GLOBALB file instead.');
   return new Uint8Array(await response.arrayBuffer());
 },label,'Downloading '+label+'…');
}
$('hostedLzc').onclick=()=>hostedDatabase('GLOBALB.LZC','Modded GLOBALB.LZC');
$('hostedBun').onclick=()=>hostedDatabase('GLOBALB.BUN','Original-format GLOBALB.BUN');
$('undo').onclick=()=>{if(history.length){working=history.pop();batch=new Set([...batch].filter(filled));if(!filled(slot)&&!['batch','career'].includes(tab))tab='replace';lastLegalBatch=null;render();toast('Last edit undone')}}
$('export').onclick=()=>{try{const result=c.exportPair(working,garageBytes);let a;if(archive&&curProfile){a={entries:archive.entries.map((e,i)=>({...e,data:i===curProfile.career?result.career:i===curProfile.garage?result.garage:e.data})),comment:archive.comment}}else{const prefix='NFS Underground 2/'+profileName+'/';const entry=(name,data)=>({name:prefix+name,data,...zip.dosDateTime(),utf8:true,versionMadeBy:20,internalAttributes:0,externalAttributes:0});a={entries:[entry(profileName,result.career),...(result.garage?[entry('GARAGE.DAT',result.garage)]:[])],comment:new Uint8Array()}}const blob=new Blob([zip.writeZip(a)],{type:'application/zip'});const url=URL.createObjectURL(blob);const el=document.createElement('a');el.href=url;el.download=archiveName+'_DynoLab_edited.zip';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Export generated; career CRC + garage fingerprint verified.')}catch(e){toast(e.message,true)}}
window.addEventListener('beforeunload',e=>{if(history.length){e.preventDefault();e.returnValue=''}})
const button=(text,action,active=false,disabled=false)=>'<button '+(active?'class="active" ':'')+(disabled?'disabled ':'')+'data-act="'+action+'">'+text+'</button>';
function render(){if(!working)return;const count=l.slotCount(working);$('slotCount').textContent=Array.from({length:count},(_,i)=>i).filter(filled).length+' / '+count+' owned';$('slotlist').innerHTML=Array.from({length:count},(_,i)=>'<button class="slot '+(slot===i?'sel ':'')+(!filled(i)?'empty':'')+'" data-slot="'+i+'"><small>SLOT '+String(i+1).padStart(2,'0')+' · '+(slots.isSlotLocked(working,i)?'Locked':filled(i)?'Owned':'Open')+'</small><b>'+escape(nameFor(i))+'</b></button>').join('');$('slotlist').querySelectorAll('[data-slot]').forEach(x=>x.onclick=()=>{slot=+x.dataset.slot;if(!filled(slot)&&!['batch','career'].includes(tab))tab='replace';render()});$('dirty').textContent=history.length?history.length+' edit'+(history.length===1?'':'s')+' since import':'Profile loaded';$('undo').disabled=!history.length;$('export').disabled=false;
 const name=escape(nameFor(slot));let body='<div class="panel top"><div><div class="subtle">'+escape(profileName)+' / CAREER SLOT '+String(slot+1).padStart(2,'0')+'</div><h1>'+name+'</h1><div class="inline"><span class="tag">'+(filled(slot)?'Owned car':'Empty slot')+'</span><span class="tag">'+(slots.isSlotLocked(working,slot)?'Locked':'Unlocked')+'</span></div></div><div class="inline">'+button(slots.isSlotLocked(working,slot)?'Unlock slot':'Lock slot','lock')+button('Revert this slot','revert',false,!filled(slot))+'</div></div>';
 body+='<div class="tabs">'+[['dyno','Dyno tuning'],['parts','Performance & uniques'],['chassis','Chassis & gearing'],['batch','Batch edit'],['career','Career & money'],['replace',filled(slot)?'Replace car':'Add car']].map(([a,b])=>button(b,'tab:'+a,tab===a)).join('')+'</div>';
 if(tab==='batch')body+=batchPanel();else if(tab==='career')body+=careerPanel();else if(tab==='replace')body+=replacePanel();else if(!filled(slot))body+='<div class="panel emptyview"><div><h2>Empty garage slot</h2><p>Add a car to begin tuning and upgrading this slot.</p>'+button('Add car','tab:replace')+'</div></div>';else if(tab==='dyno')body+=dynoPanel();else if(tab==='parts')body+=partsPanel();else body+=chassisPanel();
 body+='<div class="footer">Physics model adapted from Christopher Hack’s MIT-licensed NFSU2 Savegame Editor. Estimates are not live game telemetry. <details><summary>License and limitations</summary><pre style="white-space:pre-wrap">'+escape(LICENSE_TEXT)+'</pre><p>Version 2 garage only; five-slot profiles also accepted. Ranked profiles are not supported. Stock additions/replacements use retail templates or the loaded game’s visual catalog; donor copies preserve actual car configurations. Database-generated modded stock cars are reconstructed, not confirmed in-game. Career completion is derived from the loaded database. Mod-specific runtime behavior is not independently verified.</p></details></div>';
 $('main').innerHTML=body;bind(); }
function safeModel(){try{return model()}catch(e){return null}}
function modes(){return '<div class="tabs">'+d.SETUP_NAMES.map((v,i)=>button(v,'mode:'+i,mode===i)).join('')+'</div>'}
function metric(name,value,suffix,detail,color){return '<div class="metric"><label>'+name+'</label><strong style="color:'+color+'">'+value+' <span style="font-size:13px;letter-spacing:0">'+suffix+'</span></strong><small>'+detail+'</small></div>'}
function graph(m,a,baseline){try{const curr=c.performanceCurve(m,a),old=baseline?c.performanceCurve(baseline.model,baseline.setup):curr;let max=Math.ceil(Math.max(...curr.flatMap(p=>[p.hp,p.tq]),...old.flatMap(p=>[p.hp,p.tq]))/100)*100||100;const w=920,h=270,left=56,right=20,top=20,bottom=35;let lowRPM=Math.min(curr[0].rpm,old[0].rpm),highRPM=Math.max(curr.at(-1).rpm,old.at(-1).rpm);let x=r=>left+(r-lowRPM)/(highRPM-lowRPM)*(w-left-right),y=v=>h-bottom-v/max*(h-top-bottom),line=(pts,k)=>pts.map((p,i)=>(i?'L':'M')+x(p.rpm).toFixed(2)+' '+y(p[k]).toFixed(2)).join(' ');let grid='';for(let i=0;i<=5;i++){let v=max*i/5;grid+='<line x1="'+left+'" x2="'+(w-right)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#2a3946"/><text x="'+(left-8)+'" y="'+(y(v)+4)+'" fill="#8ea1b4" text-anchor="end" font-size="11">'+Math.round(v)+'</text>'}for(let i=0;i<=8;i++){let rpm=lowRPM+(highRPM-lowRPM)*i/8;grid+='<line x1="'+x(rpm)+'" x2="'+x(rpm)+'" y1="'+top+'" y2="'+(h-bottom)+'" stroke="#263441"/><text x="'+x(rpm)+'" y="'+(h-bottom+19)+'" fill="#8ea1b4" text-anchor="middle" font-size="11">'+Math.round(rpm)+'</text>'}let paths= [['hp','#b8f85b'],['tq','#5fd8f6']].map(([k,color])=>(baseline?'<path d="'+line(old,k)+'" stroke="'+color+'" stroke-width="1.6" stroke-dasharray="5 5" opacity=".4" fill="none"/>':'')+'<path d="'+line(curr,k)+'" stroke="'+color+'" stroke-width="3" fill="none" stroke-linejoin="round"/>').join('');return '<div class="graph"><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Estimated horsepower and torque by RPM">'+grid+paths+'<text x="'+(w/2)+'" y="'+(h-4)+'" fill="#8ea1b4" text-anchor="middle" font-size="11">ENGINE SPEED (RPM)</text></svg></div>'}catch(e){return '<div class="callout">'+escape(e.message)+'</div>'}}
function modeControls(){return '<label class="check"><input id="glitch" type="checkbox" '+(glitch?'checked':'')+'> Native-range glitch mode</label>'}
function curveAccepted(m,a,k){return !!m&&(glitch?c.nativeRangeCurve(m,a,k):c.legalCurve(m,a,k))}
function dynoPanel(){let a=setup(),m=safeModel();let content='<div class="panel"><div class="section-title"><h2>Engine dyno</h2>'+modes()+'</div>';
 if(m){try{let r=m.evaluate(a),base=c.modelFor(game,original,slot),old=c.getSetup(original,slot,mode);const f=(x,n=0)=>Number.isFinite(x)?x.toFixed(n):'—';content+='<div class="metricgrid">'+metric('Peak power',f(r.peakPower*d.KW_TO_HP),'hp','@ '+f(r.peakPowerRpm)+' RPM','var(--green)')+metric('Peak torque',f(r.peakTorque*d.NM_TO_LBFT),'lb-ft','@ '+f(r.peakTorqueRpm)+' RPM','var(--cyan)')+metric('Quarter mile',f(r.quarterMile,2),'s',f(r.trapSpeed,1)+' mph trap','var(--text)')+metric('Top speed',f(r.topSpeed,1),'mph','Estimated · '+f(r.t60,2)+' s 0–60','var(--text)')+'</div><div class="legend" style="margin-top:13px"><span><span class="dot" style="background:var(--green)"></span>Horsepower &nbsp; <span class="dot" style="background:var(--cyan)"></span>Torque</span><span>'+(base?'Dashed = imported car/setup':'New car · no imported baseline')+'</span></div>'+graph(m,a,base?{model:base,setup:old}:null);}catch(e){content+='<div class="callout">Unable to estimate this engine: '+escape(e.message)+'</div>'}}else content+='<div class="notice">Load the matching GLOBALB.LZC to display estimates and game-derived tuning limits. Tuning is locked until game-derived ranges are available.</div>';
 content+='</div><div class="panel controlpanel"><div class="curve-head"><div class="tabs">'+button('ECU','kind:ecu',kind==='ecu')+button('Turbo','kind:turbo',kind==='turbo')+'</div>'+modeControls()+'</div>';
 let points=null;try{points=m?c.nativeCurveLimits(m,a,kind):null}catch(e){}let legal=points&&curveAccepted(m,a,kind),editable=glitch?!!points:legal;const vals=Array.from(a.slice(c.curveOff(kind),c.curveOff(kind)+9));
 if(!glitch&&!legal)content+='<div class="callout">'+(points?'The imported curve is outside the model’s native range or shared torque budget. Reset this curve to stock to start standard tuning. No imported bytes have been changed.':'Standard tuning needs a matching car database and installed tuning parts.')+'</div>';
 if(glitch)content+='<div class="notice glitch-notice"><strong>Native-range glitch mode:</strong> Each bar stays within its individual game-derived limits, but changing it no longer redistributes other saved bars. This recreates the bounded final curve of repeated dyno / turbo-stage glitches; actual stage transitions are not simulated.'+(!points?' Load the game database and install the corresponding tuning parts.':!legal?' Some imported bytes are outside the native limits. Apply a native preset to normalize this curve, or edit those points individually.':'')+'</div>';
 content+='<div class="bargrid">'+vals.map((v,i)=>{
  const p=points?.[i],lo=p?(glitch?p.nativeMin:p.editableMin):100,hi=p?(glitch?p.nativeMax:p.editableMax):100;
  const clamped=Math.max(lo,Math.min(hi,v)),atStockCap=p&&p.nativeMax<=100&&Math.abs(p.max-p.stock)<Math.max(1,Math.abs(p.max-p.min)/100);
  const info=p?'Available byte range: '+lo+'–'+hi+'; modeled stock '+p.stock.toFixed(1)+' N·m; modeled cap '+p.max.toFixed(1)+' N·m':'Native model unavailable';
  return '<div class="barcol" title="'+escape(info)+'"><span class="rpm">'+(p?Math.round(p.rpm)+' rpm':'Band '+(i+1))+'</span><div class="bartrack"><div class="barfill" style="height:'+barHeight(v,lo,hi)+'%"></div><input aria-label="'+kind+' band '+(i+1)+'" data-curve="'+i+'" type="range" min="'+lo+'" max="'+hi+'" value="'+clamped+'" '+(!editable||lo===hi?'disabled':'')+'></div><input aria-label="'+kind+' byte '+(i+1)+'" data-curve="'+i+'" type="number" min="'+lo+'" max="'+hi+'" value="'+v+'" '+(!editable?'disabled':'')+'><small>'+ (p?lo+'–'+hi:'Locked')+'</small>'+(p?'<small class="torqueval">'+p.value.toFixed(0)+' N·m</small>'+(glitch?'<small class="subtle">Effective '+p.effective.toFixed(0)+'</small>':''):'')+(atStockCap?'<small class="cap-label">Stock at cap*</small>':'')+'</div>'
 }).join('')+'</div><p class="mutedline">'+(glitch?'Individual native limits only. Effective torque includes the model’s dyno-load redistribution and installed unique upgrades. *Stock at cap = no headroom above the stock byte.':'Each bar is scaled to its estimated native range. 100 = stock byte. Other bands adjust to maintain the shared torque budget. *Stock at cap indicates that the upstream model already places that RPM band at its estimated maximum; this is not yet verified against the modded game.')+'</p><div class="inline">'+button('Max Legal Power','preset:legalpower',false,glitch||!m||!m.ecuTunable||!m.turboTunable)+' '+button('Reset this curve','resetcurve')+button('Reset both','preset:neutral')+button('Copy ECU + turbo to all 5 modes','copyModes',false,(!curveAccepted(m,a,'ecu')||!curveAccepted(m,a,'turbo')))+'</div><p class="mutedline">'+(glitch?'Turn off glitch mode to use Max Legal Power.':'Max Legal Power prioritizes lowering the lowest-RPM bands first, balances estimated peak horsepower and torque, and keeps bands 6–9 at or above stock. Bands 1–2 are never boosted; both native torque budgets are preserved.')+'</p>'+(glitch?'<div class="glitch-presets"><h3>Native glitch presets</h3><div class="inline">'+button('Low 5 / high 4 · current curve','glitch:5',false,!points)+button('Low 6 / high 3 · current curve','glitch:6',false,!points)+button('ECU low 5 + turbo low 6','glitch:both',false,!m||!m.curve(a,'ecu')||!m.curve(a,'turbo'))+'</div><div class="mutedline">Custom split: '+[1,2,3,4,5,6,7,8].map(n=>button(String(n)+' low / '+(9-n)+' high','glitch:'+n,false,!points)).join(' ')+'</div></div>':'')+'</div>';
 return content;}
function partsPanel(){return '<div class="panel"><div class="section-title"><h2>Installed performance</h2><div class="inline">'+button('Max compatible parts','maxparts')+button('Unlock all parts','unlockparts')+'</div></div><div class="mutedline">'+unlocks.countUnlocked(working,slot)+' / '+unlocks.UNLOCK_COUNT+' mapped unlock bytes set. Ordering and conflicts follow the upstream part table.</div><div class="partsgrid" style="margin-top:12px">'+parts.TUNING_PERF_CATEGORIES.map(cat=>'<div class="partgroup"><h3>'+escape(cat.label)+'</h3>'+cat.indices.filter(i=>parts.PERF_PARTS[i].active).map(i=>'<label><input type="checkbox" data-part="'+i+'" '+(perf.getPerfFlag(working,slot,i)?'checked':'')+'>'+escape(parts.PERF_PARTS[i].label)+'</label>').join('')+'</div>').join('')+'</div></div><div class="panel"><div class="section-title"><h2>Unique performance</h2><div class="inline">'+button('All uniques','uniqueall')+button('Clear uniques','uniqueclear')+'</div></div><div class="partsgrid">'+parts.UNIQUE_PERF_PARTS.map(p=>'<div class="partgroup"><label><input type="checkbox" data-unique="'+p.index+'" '+(perf.getUniquePerfValue(working,slot,p.index)?'checked':'')+'>'+escape(p.label)+(p.category==='SU'?' (stock: no known effect)':'')+'</label></div>').join('')+'</div></div>'}
function chassisPanel(){let m=safeModel(),a=setup();let out='<div class="panel"><div class="section-title"><h2>Chassis & gearing</h2>'+modes()+'</div>';if(!m)return out+'<div class="notice">Load the game database to access game-derived gear and chassis ranges.</div></div>';try{let gears=m.gearing(a)?.rows||[],scalars=m.scalarTuning(a);const fmt=v=>Number.isFinite(v)?v.toFixed(2):'—';out+='<h3>Drivetrain</h3><table class="table"><thead><tr><th>Gear</th><th>Ratio</th><th>Range</th><th>Speed</th></tr></thead><tbody>'+gears.map(r=>'<tr><td>'+escape(r.label)+'</td><td><input type="number" data-gear="'+r.param+'" min="'+r.min+'" max="'+r.max+'" step="0.005" value="'+r.ratio.toFixed(3)+'"></td><td>'+fmt(r.min)+' – '+fmt(r.max)+'</td><td>'+(r.speed==null?'—':fmt(r.speed/d.MPH_TO_KMH)+' mph')+'</td></tr>').join('')+'</tbody></table>';if(!gears.length)out+='<div class="mutedline">Install transmission upgrades to unlock gearing.</div>';for(const [category,label] of [['suspension','Suspension'],['aerodynamics','Aerodynamics'],['tires-brakes','Tires & brakes'],['nitrous','Nitrous']]){const rows=scalars.filter(r=>r.category===category);if(!rows.length)continue;out+='<h3 style="margin-top:19px">'+label+'</h3><table class="table"><thead><tr><th>Parameter</th><th>Game range</th><th>Display value</th><th>Byte</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+escape(r.label)+'</td><td>'+fmt(r.displayMin)+' – '+fmt(r.displayMax)+' '+escape(r.unit)+'</td><td><input style="width:100px" type="number" data-scalar="'+r.param+'" min="'+Math.min(r.displayMin,r.displayMax)+'" max="'+Math.max(r.displayMin,r.displayMax)+'" step="any" value="'+fmt(r.displayValue)+'" '+(!r.editable?'disabled':'')+'></td><td>'+r.byte+'</td></tr>').join('')+'</tbody></table>'}return out+'</div>'}catch(e){return out+'<div class="callout">'+escape(e.message)+'</div></div>'}}
function careerPanel(){
 const cash=s.getMoney(working), stage=l.dataView(working).getUint32(l.CURRENT_STAGE_OFF,true);
 let content='<div class="panel"><div class="section-title"><h2>Career wallet</h2><span class="tag">Profile-wide</span></div><div class="metric" style="margin-bottom:13px"><label>Current cash</label><strong style="color:var(--green)">$'+cash.toLocaleString('en-US')+'</strong></div><div class="inline"><label for="cashInput">New balance $</label><input id="cashInput" type="number" min="0" max="'+l.MAX_MONEY+'" step="1" value="'+cash+'" style="width:180px">'+button('Apply balance','money')+button('Maximum','moneymax')+'</div><p class="mutedline">Whole dollars only · 0 to '+l.MAX_MONEY.toLocaleString('en-US')+'. Your money is independent of career completion.</p></div>';
 content+='<div class="panel"><div class="section-title"><h2>Career completion</h2><span class="tag">'+(stage===6?'Post-career':'Stage '+stage)+'</span></div>';
 if(!careerDB)return content+'<div class="notice">Load the matching GLOBALB.LZC to calculate career completion and mark actual events complete.'+(careerError?' '+escape(careerError):'')+'</div>'+button('Complete career to 100%','complete',false,true)+'</div>';
 try{const r=career.careerReport(working,careerDB),p=r.completion;content+='<div class="metricgrid career-metrics">'+metric('Completion',p.percent.toFixed(2),'%','BUN-defined events','var(--green)')+metric('Races / events',p.events+'/'+p.totalEvents,'','Completed','var(--text)')+metric('Career stages',p.stages+'/6','','Completed','var(--text)')+metric('Photo goals',p.photos+'/'+p.totalPhotos,'','Completed','var(--text)')+'</div><div class="progress-track"><div style="width:'+Math.max(0,Math.min(100,p.percent))+'%"></div></div><div class="inline">'+button('Complete career to 100%','complete',false,p.complete&&r.shops.every(x=>x.discovered))+ '<span class="subtle">'+(p.complete?'Career is already complete.':'Mark all defined events, photos and stages complete.')+'</span></div><p class="mutedline">Completes career events and photo goals, advances to post-career (Stage 6), and discovers eligible shops. Does not award unique parts, cars, cash collectibles or money.</p>';}
 catch(e){content+='<div class="callout">'+escape(e.message)+'</div>'}return content+'</div>';
}
function donorName(hash){return carCatalog.find(x=>x.hash===hash)?.name||game&&d.findCar(game,hash)?.name||replacements.stockDonors.find(x=>x.hash===hash)?.name||'0x'+hash.toString(16).toUpperCase()}
function carOption(value,label){return '<option value="'+escape(value)+'">'+escape(label)+'</option>'}
function pickerGroups(){
 const compatible=x=>!game||!!d.findCar(game,x.hash);
 const owned=replacements.garageDonors(working).filter(x=>x.slot!==slot&&compatible(x));
 const other=externalDonors.filter(compatible);
 const catalogLabel=x=>x.name===x.internal?x.name:x.name+' · '+x.internal;
 const groups=visualDB?[
   {label:'Original roster · stock',items:carCatalog.filter(x=>x.retail).map(x=>['catalog:'+x.hash,catalogLabel(x)])},
   {label:'Modded roster · stock',items:carCatalog.filter(x=>!x.retail&&!x.experimental).map(x=>['catalog:'+x.hash,catalogLabel(x)])},
   {label:'Internal record · experimental',items:carCatalog.filter(x=>x.experimental).map(x=>['catalog:'+x.hash,catalogLabel(x)])}
 ]:[{label:'Retail stock templates',items:replacements.stockDonors.filter(compatible).map(x=>['stock:'+x.hash,x.name])}];
 groups.push({label:'Copy an owned car from this garage',items:owned.map(x=>['local:'+x.slot,donorName(x.hash)+' · slot '+(x.slot+1)])});
 groups.push({label:'Copy from donor backup',items:other.map(x=>['donor:'+x.id,donorName(x.hash)+' · '+x.profile+' slot '+(x.slot+1)])});
 return groups;
}
function pickerOptions(query=''){
 const q=query.trim().toLowerCase(), groups=pickerGroups();
 let count=0;
 const html=groups.map(group=>{
   const items=group.items.filter(([,label])=>!q||label.toLowerCase().includes(q));count+=items.length;
   return items.length?'<optgroup label="'+escape(group.label)+'">'+items.map(([value,label])=>carOption(value,label)).join('')+'</optgroup>':'';
 }).join('');
 return {html:'<option value="">'+(count?'Select a vehicle…':'No matching vehicles')+'</option>'+html,count};
}
function replacePanel(){
 const adding=!filled(slot), locked=adding&&slots.isSlotLocked(working,slot), verb=adding?'Add car':'Replace car';
 const options=pickerOptions(), count=visualDB?carCatalog.length:replacements.stockDonors.filter(x=>!game||!!d.findCar(game,x.hash)).length;
 const catalogMsg=visualDB?'<div class="status success">'+count+' vehicles from the loaded database · no custom-car donor required for stock builds.</div>':'<div class="notice">Load the matching modded GLOBALB.LZC to add or replace cars from the full modded roster. '+(visualError?'Visual catalog unavailable: '+escape(visualError)+' · ':'')+'Retail templates and compatible owned donors are currently available.</div>';
 return '<div class="panel"><div class="section-title"><h2>'+ (adding?'Add a car to this slot':'Replace selected car')+'</h2><span class="tag">Slot '+(slot+1)+'</span></div><p>'+(adding?'Populate this empty slot with a stock vehicle or a copy of an existing build. No other garage slot will be overwritten.':'Replace <strong>'+escape(nameFor(slot))+'</strong> with a stock vehicle or a copy of an existing build.')+' Your cash balance remains unchanged.</p>'+catalogMsg+(locked?'<div class="callout">This slot is locked. Use Unlock slot above before adding a car.</div>':'')+'<label for="vehicleSearch" class="subtle">Find a vehicle by name or internal ID</label><input id="vehicleSearch" type="search" placeholder="e.g. Vitz, NSX, SOLST" style="width:100%;margin:6px 0 10px" '+(locked?'disabled':'')+'><label for="replacementChoice" class="subtle">Vehicle <span id="vehicleCount">('+options.count+' choices)</span></label><div class="inline" style="margin:6px 0 13px"><select id="replacementChoice" style="flex:1;min-width:230px;max-width:100%" '+(locked?'disabled':'')+'>'+options.html+'</select>'+button(verb,'replacecar',true,locked)+'</div><div class="notice">Stock builds reset installed performance, uniques and all five race-mode tunes. Visual parts are selected from the matching database when loaded. Donor builds instead copy the complete appearance, parts and tuning. The destination slot handle and other slots remain unchanged. Reconstructed stock cars require an in-game check; keep your original backup.</div></div><div class="panel"><h2>Optional donor backup</h2><p>For an exact copy of a configured car, select an owned car or import another intact backup ZIP containing it.</p><label for="donorZip">Donor backup ZIP</label><input id="donorZip" type="file" accept=".zip"><div class="status '+(externalDonors.length?'success':'')+'">'+(externalDonors.length?escape(donorSource)+' · '+externalDonors.length+' owned templates':'No donor backup loaded')+'</div><p class="mutedline">No changes are written to the donor file.</p></div>';
}
function batchPanel(){return '<div class="panel"><div class="section-title"><h2>Batch operations</h2><div class="inline">'+button('Select owned','batchall')+button('Clear selection','batchnone')+'</div></div><div class="mutedline">Select occupied slots. Changes apply in one undoable operation.</div><div class="batchgrid">'+Array.from({length:l.slotCount(working)},(_,i)=>'<label><input type="checkbox" data-batch="'+i+'" '+(batch.has(i)?'checked':'')+' '+(!filled(i)?'disabled':'')+'><span>'+String(i+1).padStart(2,'0')+' '+escape(nameFor(i))+'</span></label>').join('')+'</div>'+modeControls()+'<div class="inline" style="margin-top:12px">'+button('Max compatible parts','batch:parts',false,!batch.size)+button('All uniques','batch:uniques',false,!batch.size)+button('Unlock all parts','batch:unlock',false,!batch.size)+button('Reset ECU/turbo · all modes','batch:neutral',false,!batch.size)+button('Native drag glitch · all modes','batch:nativeglitch',false,!batch.size||!glitch||!game)+button('Max Legal Power · all modes','batch:legalpower',false,!batch.size||glitch||!game||legalBatchRunning)+'</div><p class="mutedline">'+(glitch?'Turn off glitch mode to use Max Legal Power.':!game?'Load the matching game database to use Max Legal Power.':'Max Legal Power prioritizes low-RPM torque donors and balances peak horsepower and torque while protecting bands 6–9, for every selected car and all five modes. Cars without both tuning upgrades or usable native ranges are skipped.')+'</p>'+legalBatchReport()+'</div>'}
function legalBatchReport(){
 if(!lastLegalBatch)return '';
 const {applied,profiles,skipped}=lastLegalBatch;
 return '<div class="notice" role="status"><strong>Last Max Legal Power batch:</strong> '+applied.length+' car'+(applied.length===1?'':'s')+', '+profiles+' race mode'+(profiles===1?'':'s')+' tuned. '+skipped.length+' car'+(skipped.length===1?'':'s')+' skipped.'+(skipped.length?'<ul>'+skipped.map(x=>'<li>Slot '+(x.slot+1)+' · '+escape(nameFor(x.slot))+': '+escape(x.reason)+'</li>').join('')+'</ul>':'')+'</div>';
}
async function runLegalBatch(){
 if(legalBatchRunning)return;
 if(glitch||!game)throw Error('Turn off glitch mode and load the matching game database.');
 if(!batch.size)return;
 const selected=[...batch].filter(filled);
 if(!selected.length)throw Error('Select at least one owned car.');
 if(!confirm('Apply Max Legal Power to '+selected.length+' selected cars across all five race modes? Existing ECU and turbo curves will be replaced only when both curves can be tuned legally. Ineligible cars will be skipped.'))return;
 const source=working,db=game,dialog=$('legalBatchDialog'),progress=$('legalBatchProgress'),label=$('legalBatchLabel'),cancel=$('legalBatchCancel');
 let cancelled=false;
 const stop=()=>{cancelled=true;cancel.disabled=true;cancel.textContent='Cancelling…';};
 legalBatchRunning=true;
 cancel.disabled=false;cancel.textContent='Cancel';cancel.onclick=stop;
 dialog.oncancel=e=>{e.preventDefault();stop();};
 progress.max=selected.length*5;progress.value=0;
 label.textContent='Preparing '+selected.length+' cars…';
 try{
   dialog.showModal();
   const result=await c.batchMaxLegalPower(db,source,selected,async x=>{
     progress.value=x.completed;progress.max=x.total;
     label.textContent=x.completed+' / '+x.total+' race modes processed'+(x.slot===null?'':' · Slot '+(x.slot+1)+(x.mode===null?'':' · '+d.SETUP_NAMES[x.mode]));
     // Allow the next frame and cancellation before starting another search.
     await new Promise(resolve=>setTimeout(resolve,0));
     if(cancelled)throw Error('Batch cancelled; no changes applied.');
     if(source!==working||db!==game)throw Error('Profile or database changed; no batch changes applied.');
   });
   if(cancelled||source!==working||db!==game)throw Error('Batch cancelled or profile/database changed; no changes applied.');
   lastLegalBatch=result;
   setWorking(result.working);
   toast('Max Legal Power: '+result.applied.length+' cars, '+result.profiles+' modes · '+result.skipped.length+' skipped.');
 }catch(e){toast(e.message,true);}
 finally{legalBatchRunning=false;if(dialog.open)dialog.close();render();}
}
function action(act){const [op,arg]=act.split(':');if(op==='tab'){tab=arg;render();return}if(op==='mode'){mode=+arg;render();return}if(op==='kind'){kind=arg;render();return}
 if(op==='money'||op==='moneymax'){const input=$('cashInput');if(op==='money'&&(!input||input.value===''))throw Error('Enter a whole dollar balance.');const amount=op==='moneymax'?l.MAX_MONEY:Number(input.value);setWorking(s.setMoney(working,amount),'Career balance updated');return}
 if(op==='complete'){if(!careerDB)throw Error('Load the matching game database.');if(!confirm('Complete all career events, photos and stages? This advances to Stage 6 and leaves cash and garage untouched.'))return;const next=career.completeCareer(working,careerDB),report=career.careerReport(next,careerDB);if(!report.completion.complete)throw Error('Career completion verification failed. No changes applied.');setWorking(next,'Career completed: 100%');return}
 if(op==='replacecar'){
  const adding=!filled(slot),value=$('replacementChoice')?.value;
  if(!value)throw Error('Choose a vehicle.');
  const [source,key]=value.split(':'),id=Number(key);let next,desc;
  if(source==='catalog'||source==='stock'){
   const t=source==='catalog'?carCatalog.find(x=>x.hash===id):replacements.stockDonors.find(x=>x.hash===id);
   if(!t)throw Error('Vehicle not found.');
   desc=t.name;
   const warning=t.experimental?' This is an internal record, not a confirmed playable car.':'';
   if(!confirm((adding?'Add a stock '+desc+' to empty slot '+(slot+1)+'?':'Replace '+nameFor(slot)+' with a stock '+desc+'? Current installed parts, uniques, visuals and tuning will be reset.')+' Cash and other slots remain unchanged.'+warning))return;
   next=source==='catalog'
     ?(adding?replacements.addFromCatalog:replacements.replaceFromCatalog)(working,slot,id,game,visualDB,externalDonors)
     :(adding?replacements.addWithStock:replacements.replaceWithStock)(working,slot,id);
  }else{
   const donor=source==='local'?replacements.garageDonors(working).find(x=>x.slot===id):source==='donor'?externalDonors.find(x=>x.id===id):null;
   if(!donor)throw Error('Donor car is missing.');
   if(game&&!d.findCar(game,donor.hash))throw Error('Donor model does not exist in the loaded game database.');
   desc=donorName(donor.hash);
   if(!confirm((adding?'Add a copy of '+desc+' to empty slot '+(slot+1):'Replace '+nameFor(slot)+' with a copy of '+desc)+' including its visual parts, upgrades and tuning? The source car stays unchanged.'))return;
   next=(adding?replacements.addWithDonor:replacements.replaceWithDonor)(working,slot,donor);
  }
  tab='dyno';setWorking(next,(adding?'Added '+desc+' to slot ':'Replaced slot ')+(slot+1)+(adding?'':' with '+desc));return;
 }
 if(op==='lock'){setWorking(slots.setSlotLocked(working,slot,!slots.isSlotLocked(working,slot)),'Changed slot lock');return}
 if(op==='revert'){if(confirm('Restore this entire slot from the imported backup?')){const next=working.slice(),off=l.slotBase(slot)+l.SLOT_RECORD_REL;next.set(original.slice(off,off+l.SLOT_STRIDE),off);setWorking(next,'Slot restored')}return}
 if(op==='resetcurve'){saveSetup(c.resetCurve(setup(),kind),'Reset '+kind.toUpperCase());return}
 if(op==='glitch'){if(!glitch)throw Error('Enable native-range glitch mode first.');const m=model(),a=setup();if(!m)throw Error('Game database required.');saveSetup(arg==='both'?c.nativeGlitchBoth(m,a):c.nativeGlitchPreset(m,a,kind,Number(arg)),'Native glitch preset applied');return}
 if(op==='preset'&&arg==='legalpower'){
   if(glitch)throw Error('Turn off native-range glitch mode to apply the legal preset.');
   const result=c.maxLegalPowerPreset(model(),setup());
   const hp=result.after.peakPower*d.KW_TO_HP;
   const gain=(result.after.peakPower-result.before.peakPower)*d.KW_TO_HP;
   const tq=result.after.peakTorque*d.NM_TO_LBFT;
   const tqGain=(result.after.peakTorque-result.before.peakTorque)*d.NM_TO_LBFT;
   saveSetup(result.setup,'Max Legal Power: '+hp.toFixed(1)+' hp (+'+gain.toFixed(1)+') · '+tq.toFixed(1)+' lb-ft (+'+tqGain.toFixed(1)+') vs neutral, estimated');return
 }
 if(op==='preset'){saveSetup(c.tunePreset(setup(),arg),'Preset applied');return}
 if(op==='copyModes'){const a=setup(),m=safeModel();if(!curveAccepted(m,a,'ecu')||!curveAccepted(m,a,'turbo'))throw Error('Tune is outside the selected native limits.');let next=working;for(let j=0;j<5;j++){const t=c.getSetup(next,slot,j);t.set(a.slice(23),23);next=c.setSetup(next,slot,j,t)}setWorking(next,'Copied ECU and turbo to all race modes');return}
 if(op==='maxparts'){setWorking(c.maxParts(working,slot),'Compatible performance flags installed');return}
 if(op==='unlockparts'){setWorking(unlocks.setUnlocks(working,slot,true),'Mapped parts unlocked');return}
 if(op==='uniqueall'||op==='uniqueclear'){setWorking(c.allUniques(working,slot,op==='uniqueall'),'Unique flags updated');return}
 if(op==='batchall'){batch=new Set(Array.from({length:l.slotCount(working)},(_,i)=>i).filter(filled));render();return}
 if(op==='batchnone'){batch.clear();render();return}
 if(op==='batch'&&arg==='legalpower')return runLegalBatch();
 if(op==='batch'){if(!batch.size)return;if(arg==='nativeglitch'&&(!glitch||!game))throw Error('Enable native glitch mode and load the game database.');if(!confirm('Apply this operation to '+batch.size+' selected slots?'))return;let next=working;for(const i of batch){if(!filled(i))continue;if(arg==='parts')next=c.maxParts(next,i);else if(arg==='uniques')next=c.allUniques(next,i);else if(arg==='unlock')next=unlocks.setUnlocks(next,i,true);else for(let j=0;j<5;j++){const a=c.getSetup(next,i,j);if(arg==='nativeglitch'){const m=c.modelFor(game,next,i);if(!m)throw Error('Missing native bounds for slot '+(i+1));next=c.setSetup(next,i,j,c.nativeGlitchBoth(m,a));}else next=c.setSetup(next,i,j,c.tunePreset(a,arg));}}setWorking(next,'Batch operation applied');return}
}
function guarded(fn){return e=>{try{const result=fn(e);if(result&&typeof result.catch==='function')return result.catch(err=>{toast(err.message,true);render()});return result}catch(err){toast(err.message,true);render()}}}
function bind(){
 if($('vehicleSearch'))$('vehicleSearch').oninput=()=>{
   const sel=$('replacementChoice'),previous=sel.value,result=pickerOptions($('vehicleSearch').value);
   sel.innerHTML=result.html;
   if([...sel.options].some(o=>o.value===previous))sel.value=previous;
   $('vehicleCount').textContent='('+result.count+' choices)';
 };
 $('main').querySelectorAll('[data-act]').forEach(el=>el.onclick=guarded(()=>action(el.dataset.act)));
 if($('main').querySelectorAll('[id="donorZip"]').length){$('donorZip').onchange=async()=>{try{const f=$('donorZip').files[0];if(!f)return;const a=await zip.readZip(await fileBytes(f)),found=g.findBackupProfiles(a.entries),all=[];for(const profile of found){const garage=profile.garageEntry<0?null:a.entries[profile.garageEntry].data;let data;try{data=c.verifyPair(a.entries[profile.careerEntry].data,garage)}catch(e){continue}for(const donor of replacements.garageDonors(data))all.push({...donor,id:all.length,profile:profile.name})}if(!all.length)throw Error('No verified owned donor cars found in this ZIP.');externalDonors=all;donorSource=f.name;render();toast(all.length+' donor templates loaded');}catch(e){toast(e.message,true)}}}

 if($('glitch'))$('glitch').onchange=guarded(e=>{glitch=e.target.checked;if(glitch){toast('Native-range glitch mode enabled; other bars stay fixed.')}else toast('Standard mode enabled. Glitched curves are preserved until reset.');render()});
 $('main').querySelectorAll('[data-curve][type=range]').forEach(el=>el.oninput=()=>{el.previousElementSibling.style.height=barHeight(Number(el.value),Number(el.min),Number(el.max))+'%';el.closest('.barcol').querySelector('input[type=number]').value=el.value});
 $('main').querySelectorAll('[data-curve]').forEach(el=>el.onchange=guarded(e=>{const x=+e.target.value;if(!Number.isFinite(x)||e.target.value==='')throw Error('Enter a numeric tuning byte.');const i=+el.dataset.curve,a=setup(),next=glitch?c.nativeGlitchPoint(model(),a,kind,i,x):c.standardPoint(model(),a,kind,i,x);const off=c.curveOff(kind),actual=next[off+i],adjusted=Array.from(next.slice(off,off+9)).filter((v,j)=>j!==i&&v!==a[off+j]).length;saveSetup(next);if(actual!==Math.round(x))toast('Band '+(i+1)+' limited to '+actual+(glitch?' by the native band limits.':' by native bounds / shared torque budget.'));else if(adjusted)toast('Band '+(i+1)+' set to '+actual+'; '+adjusted+' other band'+(adjusted===1?'':'s')+' rebalanced.');}));
 $('main').querySelectorAll('[data-part]').forEach(el=>el.onchange=guarded(()=>{const i=+el.dataset.part;let next=perf.setPerfFlag(working,slot,i,el.checked);if(el.checked)for(const conflict of parts.PERF_PARTS[i].conflicts)next=perf.setPerfFlag(next,slot,conflict,false);setWorking(next)}));
 $('main').querySelectorAll('[data-unique]').forEach(el=>el.onchange=guarded(()=>setWorking(perf.setUniquePerfFlag(working,slot,+el.dataset.unique,el.checked))));
 $('main').querySelectorAll('[data-gear]').forEach(el=>el.onchange=guarded(()=>{let value=+el.value;if(!el.value||!Number.isFinite(value))throw Error('Enter a finite ratio.');saveSetup(model().withGearRatio(setup(),+el.dataset.gear,value))}));
 $('main').querySelectorAll('[data-scalar]').forEach(el=>el.onchange=guarded(()=>{const m=model(),a=setup(),p=+el.dataset.scalar,r=m.scalarTuning(a).find(x=>x.param===p);const val=+el.value;if(!el.value||!Number.isFinite(val))throw Error('Enter a finite value.');const fraction=Math.max(0,Math.min(1,(val-r.displayMin)/(r.displayMax-r.displayMin)));saveSetup(m.withScalarValue(a,p,r.min+fraction*(r.max-r.min)))}));
 $('main').querySelectorAll('[data-batch]').forEach(el=>el.onchange=()=>{if(el.checked)batch.add(+el.dataset.batch);else batch.delete(+el.dataset.batch);render()});
}
