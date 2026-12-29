import { readFile, mkdir, copyFile, writeFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const client = resolve(process.argv[2] ?? resolve(root, '../client'));
const output = resolve(root, 'public/pania-current');
const godot = process.env.GODOT_BIN ?? 'D:/Software/Godot_v4.7.2-stable_win64.exe/Godot_v4.7.2-stable_win64_console.exe';
await mkdir(output,{recursive:true});
await new Promise((done,fail) => {
 const child=spawn(godot,['--path',resolve(client,'godot-game'),'--rendering-driver','opengl3_angle','--audio-driver','Dummy','--position','-4000,-4000','--script',resolve(root,'scripts/capture-current-pania.gd'),'--',`--output=${output}`],{stdio:'inherit',windowsHide:true});
 child.on('error',fail);child.on('close',code=>code===0?done():fail(new Error(`Godot export failed: ${code}`)));
});
await copyFile(resolve(client,'godot-game/assets/branding/app_icon_android.png'),resolve(output,'brand.png'));
const entries=[];
for(const file of (await readdir(output)).filter(f=>f.endsWith('.png')).sort()) {
 const bytes=await readFile(resolve(output,file));entries.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const sources=[];
for(const source of ['godot-game/data/maps/panialand-02-terrace-town.json','godot-game/data/atlas/terrace-scene.json','godot-game/data/atlas/shop-fronts-02.json','godot-game/scripts/tripo_game_actor.gd','godot-game/scripts/tripo_modular_wardrobe.gd','godot-game/shaders/guild_palette.gdshaderinc','godot-game/shaders/guild_ink.gdshaderinc']) {
 const bytes=await readFile(resolve(client,source));sources.push({source,sha256:createHash('sha256').update(bytes).digest('hex')});
}
const map = JSON.parse(await readFile(resolve(client,'godot-game/data/maps/panialand-02-terrace-town.json'),'utf8'));
const nav = map.ext.free_navigation, blocked = new Set(nav.blocked);
const desired = [[510,500],[660,530],[820,540],[1000,520],[1170,480],[1350,425],[1480,430],[1730,430],[780,1100],[940,1110],[1120,1090],[1300,1100],[1480,1050],[1610,1050],[1930,1130],[2100,1120]];
const slots = desired.map(([x,y]) => {
 let best=null, distance=Infinity;
 for(let row=1;row<nav.size[1]-1;row++) for(let col=1;col<nav.size[0]-1;col++) {
  const index=row*nav.size[0]+col;
  if([-1,0,1].some(dy=>[-1,0,1].some(dx=>blocked.has(index+dy*nav.size[0]+dx)))) continue;
  const px=col*nav.cell_size/2-720, py=row*nav.cell_size/2-900;
  const d=(px-x)**2+(py-y)**2;
  if(d<distance){distance=d;best=[px,py];}
 }
 if(!best) throw new Error('No clear current-map navigation point');
 return best;
});
await writeFile(resolve(output,'manifest.json'),JSON.stringify({owner:'Pania Land / DuckerGame',usage:'Local runtime captures, not covered by MIT code license',renderer:'Godot production map and actors; guild paint, palette and linework',map:'panialand-02-terrace-town',entries,sources,slots},null,2)+'\n');
console.log(`Exported ${entries.length} current-runtime images; source assets unchanged.`);
