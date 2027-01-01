import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

async function files(dir) {
  const all = [];
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== 'source') all.push(...await files(path));
    } else if (entry.name !== 'sw.js') all.push(path);
  }
  return all.sort();
}

const legacy = new Set(['dist/assets/cars.png','dist/assets/cars.json','dist/assets/night-drive.wav']);
const sha = data => createHash('sha256').update(data).digest('hex');
const worker = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');
const assets = {};
for (const path of await files('dist')) {
  if (legacy.has(path)) continue;
  const content = await readFile(path);
  assets[path.slice(5)] = {sha256:sha(content), bytes:content.length};
}
const manifest = JSON.stringify(assets);
const version = sha(worker + manifest).slice(0,16);
await writeFile('dist/sw.js', `const VERSION="${version}", ASSETS=${manifest};\n${worker}`);
console.log('Offline build', version, Object.keys(assets).length, 'hashed assets including optional music');
