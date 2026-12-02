import './config.mjs';
import { writeFileSync,renameSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './config.mjs';

// Geographic datasets are downloaded locally, not redistributed with personal activity exports.
const sources=[
  ['geo-china.json','https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json'],
  ['geo-world.json','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson'],
];
for(const [file,url] of sources){
  const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw new Error(`Geography download failed (${response.status})`);
  const json=await response.json();if(!Array.isArray(json.features))throw new Error('Invalid boundary file');
  writeFileSync(join(dataDir,file+'.tmp'),JSON.stringify(json));renameSync(join(dataDir,file+'.tmp'),join(dataDir,file));
  console.log(`${file}: ${json.features.length} regions`);
}
