// Keep the JS and the Forge render processes separate on memory-limited hosts.
// The NTFS-compressed QA parent is supplied by the preflighted QA runner.
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {faces,cornerArt,medallion,cloth} from './masters.mjs';

const [mode,batch]=process.argv.slice(2);
if (!process.env.MAHJONG_QA_DIR || process.platform!=='win32' ||
    !/^v[0-9]{2}$/.test(batch) || !['prepare','review'].includes(mode)) throw Error('Run from the project QA entry.');
const dir=resolve(process.env.MAHJONG_QA_DIR,'parlor-'+batch);
if (!/^C:\\/i.test(dir))throw Error('Project storage required.');
const assets={};
if(mode==='prepare')await mkdir(dir);
for(const [id,make] of Object.entries({tiles:faces,bamboo:cornerArt,crest:medallion,velvet:cloth})){
  const svg=join(dir,id+'.svg');
  if(mode==='prepare'){
    await writeFile(svg,make(),{flag:'wx'});
    continue;
  }
  const root=join(dir,id);
  const meta=JSON.parse(await readFile(join(root,'codeart-meta.json'),'utf8'));
  if(meta.qa.status!=='pass' || meta.svg.images.length!==1 || meta.svg.zoom!==(id==='bamboo'?2:1))throw Error('Unexpected render results');
  const image=meta.svg.images[0];
  const path=join(root,'base',id+'.png');
  if (image.file!=='base/'+id+'.png'||await readFile(svg,'utf8')!==make())throw Error('Review source and paths');
  const bytes=await readFile(path);
  if(!image.visible || bytes.length>600000)throw Error('Unexpected image');
  assets[id]={path,sha256:createHash('sha256').update(bytes).digest('hex'),size:bytes.length};
}
if(mode==='review')await writeFile(join(dir,'manifest.json'),JSON.stringify(assets,null,2),{flag:'wx'});
