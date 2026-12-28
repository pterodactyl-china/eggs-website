// Replace official ghcr.io/pterodactyl/* image references in the three egg
// repositories with pterodactyl-china's domestic mirrors, using the exact tag
// catalogs published in pterodactyl-china/yolks and vlssu/pterodactyl-yolks.
//
// Only raw text tokens are replaced, so PHP `\/` escapes and diff noise are
// preserved. Re-running is idempotent.
//
// Usage:
//   node scripts/switch-docker-mirrors.mjs
//   EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/switch-docker-mirrors.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EGGS_ROOT = process.env.EGGS_ROOT || resolve(ROOT, '..');
const EGGS_DIR = process.env.EGGS_DIR ? resolve(process.env.EGGS_DIR) : null;
const REPOS = ['game-eggs', 'application-eggs', 'generic-eggs'];
const ALIYUN = 'registry.cn-shanghai.aliyuncs.com';
const PRIMARY = `${ALIYUN}/pterodactyl-china`;
const FULL = `${ALIYUN}/pterocn-eggs`;
const NJU = 'ghcr.nju.edu.cn/pterodactyl';
const CATALOGS = [
    { namespace: PRIMARY, readme: join(EGGS_ROOT, 'yolks', 'README.md') },
    { namespace: FULL, readme: join(EGGS_ROOT, 'ptero-yolks', 'README.md') },
];

const catalog = new Map();
for (const { namespace, readme } of CATALOGS) {
    if (!existsSync(readme)) continue;
    const text = await readFile(readme, 'utf8');
    for (const match of text.matchAll(new RegExp(`${namespace.replaceAll('.', '\\.')}/([a-z0-9_.-]+):([a-z0-9_.-]+)`, 'g'))) {
        const key = `${match[1]}:${match[2]}`;
        if (!catalog.has(key)) catalog.set(key, `${namespace}/${match[1]}:${match[2]}`);
    }
}

const ALIASES = {
    'installers:debian_bookworm': 'installers:debian',
    'games:source_bookworm': 'games:source',
    'apps:uptimekuma': 'yolks:apps_uptimekuma',
    'yolks:alpine_tini': 'yolks:alpine',
    'yolks:nodejs_12_debian': 'yolks:nodejs_12',
    'yolks:nodejs_14_debian': 'yolks:nodejs_14',
    'yolks:nodejs_16_debian': 'yolks:nodejs_16',
    'yolks:nodejs_17_debian': 'yolks:nodejs_17',
    'yolks:nodejs_18_debian': 'yolks:nodejs_18',
    'yolks:nodejs_19_debian': 'yolks:nodejs_19',
    'yolks:nodejs_20_debian': 'yolks:nodejs_20',
    'yolks:python_3.7_debian': 'yolks:python_3.7',
    'yolks:python_3.8_debian': 'yolks:python_3.8',
    'yolks:python_3.9_debian': 'yolks:python_3.9',
    'yolks:python_3.10_debian': 'yolks:python_3.10',
    'yolks:python_3.11_debian': 'yolks:python_3.11',
};

function mirrorFor(repo, tag) {
    const key = `${repo}:${tag}`;
    const alias = ALIASES[key] || key;
    return catalog.get(alias) || `${NJU}/${repo}:${tag}`;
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
if (!catalog.size) throw new Error('未找到 yolks / ptero-yolks 的镜像清单。');

let updated = 0;
let replaced = 0;
const used = new Map();
const IMAGE_REF = /ghcr\.io(\\\/|\/)pterodactyl(\\\/|\/)([a-z0-9_.-]+):([a-z0-9_.-]+)/g;
const replaceRefs = (text) => text.replace(IMAGE_REF, (match, s1, s2, repo, tag) => {
    const mirror = mirrorFor(repo, tag);
    used.set(mirror, (used.get(mirror) || 0) + 1);
    replaced++;
    return mirror.replaceAll('/', s1);
});

for (const file of files) {
    const raw = await readFile(file, 'utf8');
    // Preserve `docker_images` keys: they are display labels (e.g. "Java 25")
    // or original upstream image refs, while only the values are mirror URLs.
    const tokens = raw.split(/(\r?\n)/);
    let inImages = false;
    for (let i = 0; i < tokens.length; i += 2) {
        const line = tokens[i];
        if (/^ *"docker_images": *\{/.test(line)) {
            inImages = true;
            continue;
        }
        if (inImages) {
            if (/^ *\},?/.test(line)) {
                inImages = false;
                continue;
            }
            const entry = line.match(/^(\s*"(?:[^"\\]|\\.)*": )(.*)$/);
            if (entry) tokens[i] = entry[1] + replaceRefs(entry[2]);
            continue;
        }
        tokens[i] = replaceRefs(line);
    }
    const next = tokens.join('');
    if (next !== raw) {
        await writeFile(file, next);
        updated++;
    }
}
console.log(`镜像替换完成：更新 ${updated}/${files.length} 个 egg JSON，替换 ${replaced} 处引用`);
console.log(`目标镜像 ${used.size} 个；主命名空间 ${[...used.keys()].filter((k) => k.startsWith(PRIMARY)).length}，全标签命名空间 ${[...used.keys()].filter((k) => k.startsWith(FULL)).length}，南大兜底 ${[...used.keys()].filter((k) => k.startsWith(NJU)).length}`);
