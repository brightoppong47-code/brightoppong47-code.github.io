import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const source = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(source);
const output = path.join(root, 'website-dist');
const verification = path.join(root, '.well-known', 'assetlinks.json');
// Refuse to create a release artifact that drops Android app verification.
JSON.parse(await readFile(verification, 'utf8'));
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const filename of ['index.html', 'styles.css', 'api.mjs', 'main.mjs', 'location.mjs', 'portal.mjs', 'config.mjs', '.nojekyll', 'resources']) await cp(path.join(source, filename), path.join(output, filename), { recursive: true });
await cp(path.join(root, '.well-known'), path.join(output, '.well-known'), { recursive: true });
await writeFile(path.join(output, 'robots.txt'), 'User-agent: *\nAllow: /\n');
console.log('Built website-dist with Android verification preserved. Intake remains disabled pending release.');
