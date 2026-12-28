import { Script } from 'node:vm';
import fs from 'node:fs';import path from 'node:path';import { fileURLToPath } from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const compiled={},order=[];
function compile(name){if(compiled[name])return;const resolve=p=>path.posix.normalize(path.posix.join(path.posix.dirname(name),p));let code=fs.readFileSync(path.join(root,name),'utf8'),exports=[];
code=code.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"];\s*$/gm,(_,id,p)=>{const dep=resolve(p);compile(dep);return 'const '+id+'=__modules['+JSON.stringify(dep)+'];'});
code=code.replace(/^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];\s*$/gm,(_,ids,p)=>{const dep=resolve(p);compile(dep);return 'const {'+ids.replace(/\bas\b/g,':')+'}=__modules['+JSON.stringify(dep)+'];'});
code=code.replace(/^export\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];\s*$/gm,(_,ids,p)=>{const dep=resolve(p);compile(dep);const names=ids.split(',').map(x=>x.trim());exports.push(...names);return 'const {'+ids+'}=__modules['+JSON.stringify(dep)+'];'});
code=code.replace(/^export\s+\{([^}]+)\};\s*$/gm,(_,ids)=>{exports.push(...ids.split(',').map(x=>x.trim()));return ''});
code=code.replace(/^export\s+(async\s+function|function|class|const|let|var)\s+(\w+)/gm,(_,type,id)=>{exports.push(id);return type+' '+id});
if(/^import\s|^export\s/m.test(code))throw Error('Unsupported module syntax: '+name);
compiled[name]='__modules['+JSON.stringify(name)+']=(()=>{\n'+code+'\nreturn {'+exports.join(',')+'};\n})();';order.push(name)}
compile('ui.js');const script='(()=>{\n"use strict";\nconst __modules={};\n'+order.map(name=>compiled[name]).join('\n')+'\n})();';const output=fs.readFileSync(path.join(root,'index.template.html'),'utf8').replace('/*MODULES*/',()=>script.replaceAll('</script','<\\/script'));
// Validate the exact embedded script, not only the individual ESM source files.
new Script(script.replaceAll('</script','<\\/script'), {filename:'index.html (embedded JavaScript)'});
const target=path.join(root,'../index.html');
if(process.argv.includes('--check')){if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==output)throw Error('index.html is out of date. Run node src/build.mjs.');console.log('index.html is up to date.');}else{fs.writeFileSync(target,output);console.log('Built index.html');}
