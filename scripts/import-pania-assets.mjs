// npm run assets:import [-- <path to the Pania Land client>]
// Exports the current Pania Land people from the sibling client into public/pania-people (private, git-ignored).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAST } from '../src/cast.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const client = resolve(process.argv[2] ?? resolve(root, '../client'));
const output = resolve(root, 'public/pania-people');
const godot = process.env.GODOT_BIN ?? 'D:/Software/Godot_v4.7.2-stable_win64.exe/Godot_v4.7.2-stable_win64_console.exe';

await mkdir(output, { recursive: true });
await new Promise((done, fail) => {
  const args = ['--path', resolve(client, 'godot-game'), '--rendering-driver', 'opengl3_angle', '--audio-driver', 'Dummy', '--position', '-4000,-4000'];
  const child = spawn(godot, [...args, '--script', resolve(root, 'scripts/export-pania-people.gd'), '--', `--output=${output}`, `--looks=${CAST.join(',')}`], { stdio: 'inherit', windowsHide: true });
  child.on('error', fail);
  child.on('close', (code) => (code === 0 ? done() : fail(new Error(`Godot export failed: ${code}`))));
});

const sha256 = async (file) => createHash('sha256').update(await readFile(file)).digest('hex');
const files = {};
for (const file of (await readdir(output)).filter((f) => /\.(bin|webp)$/.test(f)).sort()) files[file] = await sha256(resolve(output, file));
const sources = {};
for (const source of ['scripts/tripo_game_actor.gd', 'scripts/tripo_modular_wardrobe.gd', 'scripts/npc_body_shape.gd', 'shaders/soft_anime.gdshader', 'shaders/guild_palette.gdshaderinc', 'shaders/guild_ink.gdshaderinc'])
  sources[source] = await sha256(resolve(client, 'godot-game', source));
await writeFile(resolve(output, 'manifest.json'), JSON.stringify({ owner: 'Pania Land / DuckerGame', usage: 'Private game art for local use; not covered by the MIT license of this repository', files, sources }, null, 2) + '\n');
console.log(`Exported ${CAST.length} people; the client was only read.`);
