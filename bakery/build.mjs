// Builds dist/: same site, but each page's JS is bundled into one classic <script>,
// so it also works when index.html is opened straight from disk (file:// blocks ES modules).
// Run: node bakery/build.mjs   (needs network once for npx esbuild)
import { readFileSync, writeFileSync, rmSync, mkdirSync, cpSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = dirname(fileURLToPath(import.meta.url));
const out = join(src, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js'), { recursive: true });

for (const page of ['index', 'menu', 'order']) {
  let html = readFileSync(join(src, `${page}.html`), 'utf8');
  let entry = '';
  html = html.replace(/<script type="module"(?: src="([^"]+)")?>([\s\S]*?)<\/script>\n?/g, (_, file, code) => {
    entry += file ? `import './${file}';\n` : `${code}\n`;
    return '';
  });
  if (!entry) throw new Error(`${page}.html: no module scripts found`);
  const tmp = join(src, `.entry-${page}.js`);
  writeFileSync(tmp, entry);
  try {
    const args = [tmp, '--bundle', '--format=iife', '--minify', `--outfile=${join(out, 'js', page + '.js')}`];
    const bin = process.env.ESBUILD_BIN; // optional path to an installed esbuild
    execFileSync(bin || 'npx', bin ? args : ['-y', 'esbuild@0.24.0', ...args], { stdio: 'inherit' });
  } finally { unlinkSync(tmp); }
  html = html.replace('</body>', `<script src="js/${page}.js" defer></script>\n</body>`);
  writeFileSync(join(out, `${page}.html`), html);
}
for (const f of ['style.css', 'img', 'README.md', '.nojekyll']) cpSync(join(src, f), join(out, f), { recursive: true });
console.log('built', out);
