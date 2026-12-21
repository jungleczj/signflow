import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Package only this disposable demo's own modules. No package installation,
// production imports, dynamic evaluation, network access or application build.
const root = fileURLToPath(new URL('.', import.meta.url));
const names = ['data.js', 'map.js', 'mailbox.js', 'email.js', 'media.js', 'recipients.js', 'handoff.js', 'conversations.js', 'autopilot.js', 'exports.js', 'social.js', 'assistant.js', 'schedule.js', 'app.js'];
const chunks = ["'use strict';\n(()=>{\nconst demoModules = Object.create(null);"];
for (const name of names) {
  let source = await readFile(path.join(root, name), 'utf8');
  const exports = [...source.matchAll(/^export\s+(?:function|const|let|class)\s+(\w+)/gm)].map(match => match[1]);
  source = source.replace(/^import\s+\{([^}]+)\}\s+from\s+'\.\/([^']+)';\s*$/gm, (_, imports, dependency) => {
    if (!names.includes(dependency)) throw new Error(`Unexpected demo dependency: ${dependency}`);
    return `const {${imports}} = demoModules[${JSON.stringify(dependency)}];`;
  }).replace(/^export\s+/gm, '');
  if (/^import\s/m.test(source)) throw new Error(`Unpackaged import in ${name}`);
  chunks.push(`demoModules[${JSON.stringify(name)}] = (()=>{\n${source}\nreturn {${exports.join(',')}};\n})();`);
}
chunks.push('})();\n');
const bundle = chunks.join('\n');
await writeFile(path.join(root, 'demo.bundle.js'), bundle);
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const css = await readFile(path.join(root, 'demo.css'), 'utf8');
const logo = await readFile(path.join(root, 'assets/signflow-mark.svg'));
const logoUrl = `data:image/svg+xml;base64,${logo.toString('base64')}`;
const mediaImage=await readFile(path.join(root,'assets/email-storefront.svg'));
const mediaImageUrl=`data:image/svg+xml;base64,${mediaImage.toString('base64')}`;
const standalone = html
  .replace('<link rel="stylesheet" href="./demo.css">', `<style>${css}</style>`)
  .replaceAll('./assets/signflow-mark.svg', logoUrl)
  .replace('<script src="./demo.bundle.js" defer></script>', `<script>${bundle.replaceAll('</script', '<\\/script')}</script>`)
  .replaceAll('./assets/email-storefront.svg',mediaImageUrl);
if (standalone.includes('src="./demo.bundle.js"') || standalone.includes('type="module"')) throw new Error('Standalone preview still requires a module loader');
await writeFile(path.join(root, 'preview.html'), standalone);
console.log(`Built interactive demo: classic bundle ${Buffer.byteLength(bundle)} bytes; standalone preview ${Buffer.byteLength(standalone)} bytes.`);
