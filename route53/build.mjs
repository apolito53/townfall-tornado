// Tiny offline packer. No network, runtime imports, or global tools required.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
const root=fileURLToPath(new URL('.',import.meta.url));
const source = file=>readFileSync(resolve(root,file),'utf8');
const modules=['wind','chaff','world','sim','audio','sky','storm','radiance','surface','lighting','lens','optics','prairie','renderer','game'];
const js=modules.map(file=>source('src/'+file+'.js')).join('\n');
new Script("'use strict';\n"+js);
if (/<\/script/i.test(js)) throw Error('Unexpected script tag');
const html=source('game.html').replace('/*STYLE*/',()=>source('src/style.css')).replace('/*SCRIPTS*/',()=>js);
mkdirSync(resolve(root,'dist'),{recursive:true});
writeFileSync(resolve(root,'dist/index.html'),html);
console.log('Packed '+Buffer.byteLength(html)+' bytes.');

