// Add a GitHub mirror auto-select header to install scripts that reference
// github.com or raw.githubusercontent.com, so Panel installs work in China.
//
// The header honours GITHUB_MIRROR (set to a mirror base such as
// https://ghproxy.net, or "" for direct), otherwise probes the candidate
// mirrors once and wraps curl/wget/git to rewrite GitHub URLs on the fly.
//
// Only the `"script": "..."` JSON string literal is patched in the raw file,
// preserving PHP `\/` escapes and keeping diffs minimal. Re-running is safe.
//
// Usage:
//   node scripts/inject-github-mirror.mjs
//   EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/inject-github-mirror.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EGGS_ROOT = process.env.EGGS_ROOT || resolve(ROOT, '..');
const EGGS_DIR = process.env.EGGS_DIR ? resolve(process.env.EGGS_DIR) : null;
const REPOS = ['game-eggs', 'application-eggs', 'generic-eggs'];
const MARKER = '# --- pterodactyl-china GitHub mirror auto-select ---';
const END_MARKER = '# --- end GitHub mirror auto-select ---';
// Keep in sync with documentation/components/docs/github-download.tsx.
const MIRRORS = [
    'https://ghfast.top',
    'https://ghproxy.net',
    'https://gh-proxy.com',
    'https://github.chenc.dev',
    'https://fastgit.cc',
    'https://gh.noki.icu',
    'https://cors.isteed.cc',
    'https://gh-proxy.org',
    'https://githubproxy.gohj99.site',
    'https://github.xxlab.tech',
];

const HEADER = [
    MARKER,
    '# Set GITHUB_MIRROR to a mirror base (e.g. https://ghfast.top) or "" for direct.',
    'if [ -z "${GITHUB_MIRROR+x}" ]; then',
    '  GITHUB_MIRROR=""',
    `  for _gm in ${MIRRORS.join(' ')} ""; do`,
    '    if [ -z "$_gm" ] || curl -fsSL --max-time 3 -o /dev/null "${_gm}/https://raw.githubusercontent.com/pterodactyl-china/game-eggs/main/README.md" 2>/dev/null; then',
    '      GITHUB_MIRROR="$_gm"; break',
    '    fi',
    '  done',
    'fi',
    'if [ -n "$GITHUB_MIRROR" ]; then',
    '  _pc_curl="$(command -v curl)"',
    '  _pc_wget="$(command -v wget)"',
    '  _pc_git="$(command -v git)"',
    '  curl() { local _a=(); for _u in "$@"; do case "$_u" in https://github.com/*|https://raw.githubusercontent.com/*) _a+=("${GITHUB_MIRROR%/}/$_u");; *) _a+=("$_u");; esac; done; "$_pc_curl" "${_a[@]}"; }',
    '  wget() { local _a=(); for _u in "$@"; do case "$_u" in https://github.com/*|https://raw.githubusercontent.com/*) _a+=("${GITHUB_MIRROR%/}/$_u");; *) _a+=("$_u");; esac; done; "$_pc_wget" "${_a[@]}"; }',
    '  git() { local _a=(); for _u in "$@"; do case "$_u" in https://github.com/*) _a+=("${GITHUB_MIRROR%/}/$_u");; *) _a+=("$_u");; esac; done; "$_pc_git" "${_a[@]}"; }',
    'fi',
    '# --- end GitHub mirror auto-select ---',
].join('\n');

function jsonLiteral(value) {
    return JSON.stringify(value).replace(/\//g, '\\/');
}

async function walk(dir) {
    const found = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) found.push(...await walk(path));
        else if (/^egg-.*\.json$/i.test(entry.name)) found.push(path);
    }
    return found;
}

const files = [];
const dirs = EGGS_DIR ? [EGGS_DIR] : REPOS.map((repo) => join(EGGS_ROOT, repo));
for (const dir of dirs) {
    if (existsSync(dir)) files.push(...await walk(dir));
}
const onlyFiles = (process.env.ONLY_FILES || '').split('\n').map((s) => s.trim().replace(/\\/g, '/')).filter(Boolean);
if (onlyFiles.length) {
    const selected = files.filter((f) => {
        const abs = f.split(sep).join('/');
        return onlyFiles.some((rel) => abs === rel || abs.endsWith('/' + rel));
    });
    files.length = 0;
    files.push(...selected);
}
if (!files.length) throw new Error(`在 ${EGGS_DIR || EGGS_ROOT} 下未找到 egg 仓库。`);

let updated = 0;
for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const egg = JSON.parse(raw);
    const script = egg.scripts?.installation?.script;
    if (!script) continue;
    const hasHeader = script.includes(MARKER) && script.includes(END_MARKER);
    if (!hasHeader && !script.includes('https://github.com') && !script.includes('https://raw.githubusercontent.com')) continue;

    const nl = script.includes('\r\n') ? '\r\n' : '\n';
    const header = HEADER.replaceAll('\n', nl);
    let nextScript;
    if (hasHeader) {
        const headerRe = /# --- pterodactyl-china GitHub mirror auto-select ---[\s\S]*?# --- end GitHub mirror auto-select ---/;
        nextScript = script.replace(headerRe, header);
    } else {
        const lines = script.split(nl);
        nextScript = lines[0]?.startsWith('#!') ? [lines[0], header, ...lines.slice(1)].join(nl) : [header, ...lines].join(nl);
    }
    if (nextScript === script) continue;

    const re = /^([ ]*"script": )("(?:[^"\\]|\\.)*")(,?)\r?$/m;
    const next = raw.replace(re, (_, prefix, _literal, comma) => `${prefix}${jsonLiteral(nextScript)}${comma}`);
    if (next !== raw) {
        JSON.parse(next);
        await writeFile(file, next);
        updated++;
    }
}
console.log(`安装脚本镜像适配完成：更新 ${updated}/${files.length} 个 egg JSON`);
