// GitHub Pages serves files only: drop the React Server Component payloads
// that client-side navigation would prefetch (and 404 on a static host), and
// write a small 404 page plus .nojekyll.
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = 'out';

async function weight(dir = OUT) {
    let bytes = 0;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        bytes += entry.isDirectory() ? await weight(path) : (await stat(path)).size;
    }
    return bytes;
}

const before = await weight();
let dropped = 0;
let saved = 0;

async function prune(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const names = new Set(entries.map((e) => e.name));

    for (const entry of entries) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name.startsWith('__next.')) {
                saved += await weight(path);
                await rm(path, { recursive: true });
                dropped++;
                continue;
            }
            await prune(path);
        } else if (entry.name.startsWith('__next.') || (entry.name.endsWith('.txt') && names.has(`${entry.name.slice(0, -'.txt'.length)}.html`))) {
            saved += (await stat(path)).size;
            await rm(path);
            dropped++;
        }
    }
}

await prune(OUT);

// The official stylesheet references its fonts at /_astro/...; prefix them
// with the Pages base path so the same source works in dev and on Pages.
const BASE = process.env.PAGES_BASE_PATH ?? '';
async function rewriteFonts(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) await rewriteFonts(path);
        else if (entry.name.endsWith('.css')) {
            const css = await readFile(path, 'utf8');
            if (css.includes('url(/_astro/')) {
                await writeFile(path, css.replaceAll('url(/_astro/', `url(${BASE}/_astro/`));
            }
        }
    }
}
await rewriteFonts(OUT);

await writeFile(
    join(OUT, '404.html'),
    `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>页面不存在 - Pterodactyl-China 预设</title>
<meta name="robots" content="noindex">
<style>
body{font:15px/1.6 system-ui,sans-serif;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#0b0c0e;color:#e6e7e9}
main{text-align:center;padding:24px}
h1{font-size:44px;margin:0 0 8px;font-weight:600}
a{color:#7aa2f7;text-decoration:none}
</style>
</head>
<body>
<main><h1>404</h1><p>这个预设不存在。</p><p><a href="${BASE}/">返回预设库</a></p></main>
</body>
</html>
`,
);
await writeFile(join(OUT, '.nojekyll'), '');

const mb = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;
console.log(`RSC payloads dropped: ${dropped} (${mb(saved)}), export size: ${mb(before)} -> ${mb(await weight())}`);
