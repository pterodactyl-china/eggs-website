// Reads local checkouts of the pterodactyl-china egg repositories and emits the
// static data files consumed by the Next.js export, plus a copy of every raw egg
// JSON under public/eggs/<slug>/ so the Download buttons work on GitHub Pages.
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEgg } from './parse-egg.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BRANCH = 'main';
const DATA_DIR = join(ROOT, 'data');
const PUBLIC_EGGS = join(ROOT, 'public', 'eggs');

// One repository per egg category. Official egg pages use
// /egg/<category>-<name>, e.g. /egg/games-7-days-to-die,
// /egg/applications-aoede and /egg/generic-bun.
const SOURCES = [
    { category: 'games', label: 'Games', repo: 'https://github.com/pterodactyl-china/game-eggs', upstream: 'pterodactyl/game-eggs', dir: 'game-eggs' },
    { category: 'applications', label: 'Applications', repo: 'https://github.com/pterodactyl-china/application-eggs', upstream: 'pterodactyl/application-eggs', dir: 'application-eggs' },
    { category: 'generic', label: 'Languages', repo: 'https://github.com/pterodactyl-china/generic-eggs', upstream: 'pterodactyl/generic-eggs', dir: 'generic-eggs' },
];
const LABELS = Object.fromEntries(SOURCES.map((s) => [s.category, s.label]));
const ZH_LABELS = { games: '游戏', applications: '应用', generic: '语言' };
const EN = process.env.NEXT_PUBLIC_SITE_LOCALE === 'en';
const DISPLAY_LABELS = EN ? LABELS : ZH_LABELS;

const SOURCE_BASE = process.env.EGGS_SOURCE_DIR ? resolve(process.env.EGGS_SOURCE_DIR) : join(ROOT, '.source');

function sourceDir(source) {
    if (source.category === 'games' && process.env.GAME_EGGS_DIR) return resolve(process.env.GAME_EGGS_DIR);
    const candidates = [join(SOURCE_BASE, source.dir), join(ROOT, source.dir), resolve(ROOT, '..', source.dir)];
    return candidates.find(existsSync) || null;
}

function slugify(value) {
    return String(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120) || 'egg';
}

/** Stable 32-bit FNV-1a hash, used when a name/path has no Latin characters. */
function stableHash(text) {
    let h = 0x811c9dc5;
    for (const byte of Buffer.from(String(text), 'utf8')) {
        h ^= byte;
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

/**
 * Always produce an ASCII URL-safe id, even when the preset name, name_en and
 * file/directory names are all Chinese (slugify would otherwise return 'egg').
 */
function asciiId(nameEn, relDir, rel) {
    const direct = slugify(nameEn);
    if (direct && direct !== 'egg') return direct;
    const dirLeaf = relDir.split('/').filter(Boolean).pop() || '';
    const fromDir = slugify(dirLeaf);
    if (fromDir && fromDir !== 'egg') return fromDir;
    const stem = (rel.split('/').pop() || '').replace(/^egg-/i, '').replace(/\.json$/i, '');
    const fromFile = slugify(stem);
    if (fromFile && fromFile !== 'egg') return fromFile;
    return `zh-${stableHash(`${nameEn}|${rel}`)}`;
}

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** All displayed/stored timestamps use China Standard Time (Asia/Shanghai, UTC+8). */
function toShanghaiIso(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value || '');
    return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, '+08:00');
}

async function walk(dir) {
    const found = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) found.push(...await walk(path));
        else if (entry.isFile() && /^egg-.*\.json$/i.test(entry.name)) found.push(path);
    }
    return found;
}

async function findReadme(repoRoot, eggDir) {
    let current = eggDir;
    while (current.startsWith(repoRoot)) {
        try {
            return await readFile(join(current, 'README.md'), 'utf8');
        } catch {
            if (current === repoRoot) break;
            current = dirname(current);
        }
    }
    return '';
}

function git(args, cwd) {
    try {
        return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).trim();
    } catch {
        return '';
    }
}

/**
 * "Changes" lists the recent commits that touched the egg file in our localized
 * fork — upstream commits as well as our own localization, mirror and PR fixes.
 * Each entry links to the repository that actually owns its SHA: commits
 * reachable from the pre-localization boundary exist upstream, while later
 * fork-only commits link to pterodactyl-china/* (an upstream URL would 404).
 */
function makeChangesReader(src, source) {
    const gitRoot = git(['rev-parse', '--show-toplevel'], src) || src;
    const forkRepo = source.repo.replace('https://github.com/', '');
    const upstreamRepo = source.upstream;
    const firstLocalize = git(['log', '--grep=^chore: localize eggs', '--format=%H', '--reverse', '-n', '1'], gitRoot);
    const boundary = firstLocalize ? git(['rev-parse', `${firstLocalize}^`], gitRoot) : '';
    // Every SHA reachable from the pre-localization boundary or a merge's
    // second parent exists upstream (including presets merged later with their
    // own commit history); fork-only commits are all outside those roots.
    const mergeParents = git(['log', '--merges', '--format=%P'], gitRoot)
        .split('\n').filter(Boolean).flatMap((line) => line.trim().split(/\s+/).slice(1));
    const upstreamRoots = [...new Set([boundary, ...mergeParents].filter(Boolean))];
    const upstreamShas = new Set(upstreamRoots.length ? git(['rev-list', ...upstreamRoots], gitRoot).split('\n').filter(Boolean) : []);
    const fmt = '%H%x1f%aI%x1f%an%x1f%s';
    const cache = new Map();
    return (rel) => {
        if (cache.has(rel)) return cache.get(rel);
        // --full-history walks through `-s ours` merges so upstream commits for
        // presets added by the old sync workflow are not dropped by history
        // simplification; --no-merges hides merge commits that never edited rel.
        const entries = git(['log', '--full-history', '--no-merges', '-n', '10', `--format=${fmt}`, '--', rel], gitRoot)
            .split('\n').filter(Boolean).map((line) => {
                const [sha, iso, author, title] = line.split('\x1f');
                const repo = upstreamShas.has(sha) ? upstreamRepo : forkRepo;
                const time = toShanghaiIso(iso);
                return {
                    sha,
                    url: `https://github.com/${repo}/commit/${sha}`,
                    title,
                    time,
                    date: time.slice(0, 10),
                    author,
                    short_sha: sha.slice(0, 7),
                };
            });
        cache.set(rel, entries);
        return entries;
    };
}

await rm(DATA_DIR, { recursive: true, force: true });
await rm(PUBLIC_EGGS, { recursive: true, force: true });
await mkdir(DATA_DIR, { recursive: true });
await mkdir(PUBLIC_EGGS, { recursive: true });

const usedSlugs = new Set();
const specs = [];
const apiEntries = [];
const searchDocs = [];
const untranslated = [];
let skipped = 0;
let found = 0;

for (const source of SOURCES) {
    const src = sourceDir(source);
    if (!src) {
        console.warn(`未找到 ${source.category} 源码目录，跳过：${source.repo}`);
        continue;
    }
    found++;
    const readChanges = makeChangesReader(src, source);
    const files = (await walk(src)).sort((a, b) => a.localeCompare(b));
    if (!files.length) {
        console.warn(`在 ${src} 下没有找到 egg-*.json 文件。`);
        continue;
    }

    for (const file of files) {
        const rel = relative(src, file).split(sep).join('/');
        const eggDir = dirname(file);
        const relDir = relative(src, eggDir).split(sep).join('/');
        let raw;
        try {
            raw = await readFile(file, 'utf8');
            const egg = JSON.parse(raw);
            if (!egg || typeof egg !== 'object' || !egg.name) throw new Error('缺少 name 字段');
            const nameEn = egg.name_en || egg.name;
            const descEn = egg.description;
            // Slugs come from the original English name so they stay stable
            // when the Chinese display name changes; when the name and path are
            // both Chinese, fall back to the directory leaf or a stable hash.
            // Official pages normalise the displayed/download filename to
            // egg-<slugified English name>.json (e.g. egg-alt-v.json even when
            // the repository file is egg-alt--v.json). Both slug and filename
            // are ASCII-only so static routes and download paths never contain
            // raw/encoded Chinese characters.
            const id = asciiId(nameEn, relDir, rel);
            let slug = `${source.category}-${id}`;
            let suffix = 2;
            while (usedSlugs.has(slug)) slug = `${source.category}-${id}-${suffix++}`;
            usedSlugs.add(slug);
            const filename = `egg-${slug.slice(source.category.length + 1)}.json`;

            const readme = await findReadme(src, eggDir);
            const sourceUrl = `${source.repo}/blob/${BRANCH}/${rel.split('/').map(encodeURIComponent).join('/')}`;
            const downloadUrl = `/eggs/${slug}/${filename}`;
            const issueUrl = `${source.repo}/issues/new?title=${encodeURIComponent(`[${egg.name}] `)}&body=${encodeURIComponent(`**Egg:** ${egg.name}\n**File:** ${rel}\n\n`)}`;
            const st = await stat(file);

            // The localized egg JSON carries Chinese in name/description; for
            // the English replica build, swap in the preserved *_en fields.
            const localized = EN
                ? {
                    ...egg,
                    name: nameEn,
                    description: descEn,
                    variables: egg.variables,
                }
                : egg;
            const spec = parseEgg(localized, {
                slug,
                filename,
                source_path: rel,
                display_path: `${source.category}/${relDir}`,
                source_url: sourceUrl,
                download_url: downloadUrl,
                issue_url: issueUrl,
                readme,
                changes: readChanges(rel),
                changes_url: `${source.repo}/commits/${BRANCH}/${rel.split('/').map(encodeURIComponent).join('/')}`,
                updated_at: toShanghaiIso(egg.exported_at || st.mtime.toISOString()),
                size: formatSize(Buffer.byteLength(raw)),
            });

            // The official library's data-* attributes.
            spec.category = source.category;
            spec.steam_filter = spec.steam === 'login' ? 'login' : spec.steam === 'anonymous' ? 'steam' : '';
            spec.data_runtimes = spec.runtimes.join('|');
            spec.data_text = [
                spec.name, nameEn, spec.source_path, spec.description, spec.filename,
                ...spec.runtime_labels, ...spec.runtimes,
                ...spec.docker_images.map((i) => `${i.label} ${i.image}`),
                ...spec.variables.map((v) => `${v.name} ${v.env_variable} ${v.description}`),
                ...spec.ports.map((p) => `${p.name} ${p.ports}`),
                spec.startup, spec.install_script, spec.readme,
            ].join(' ').toLowerCase();
            spec.port = spec.ports[0]?.ports?.trim() || '';
            const portValues = [...new Set(spec.ports.map((p) => p.ports))];
            spec.ports_summary_short = portValues.slice(0, 2).join(', ') + (portValues.length > 2 ? ` +${portValues.length - 2}` : '');

            // Website-side fallback check only: report untranslated strings so
            // they can be fixed in the three preset repos. Never translate here.
            const needsZh = (text) => {
                const s = String(text || '').trim();
                if (!/[A-Za-z]{2,}/.test(s) || /[㐀-鿿]/.test(s)) return false;
                return !/^[A-Z0-9_\-. :/]+$/.test(s);
            };
            if (needsZh(spec.name)) untranslated.push({ repo: source.dir, path: rel, field: 'name', text: spec.name });
            if (needsZh(spec.description)) untranslated.push({ repo: source.dir, path: rel, field: 'description', text: spec.description.slice(0, 120) });
            for (const v of spec.variables) {
                if (needsZh(v.name)) untranslated.push({ repo: source.dir, path: rel, field: `variable.name:${v.env_variable}`, text: v.name });
                if (needsZh(v.description)) untranslated.push({ repo: source.dir, path: rel, field: `variable.description:${v.env_variable}`, text: v.description.slice(0, 120) });
            }

            const outDir = join(PUBLIC_EGGS, slug);
            await mkdir(outDir, { recursive: true });
            await copyFile(file, join(outDir, filename));
            specs.push(spec);

            // Panel built-in catalog API: exact same JSON contract as
            // https://eggs.pterodactyl.io/api/eggs.json, pointing at our
            // localized pterodactyl-china repositories instead.
            const changes = readChanges(rel);
            // Friendly display labels (e.g. "Java 25") -> domestic mirror image,
            // matching the official API's dockerImages shape.
            const dockerImages = Object.fromEntries(spec.docker_images.map((i) => [i.label, i.image]));
            apiEntries.push({
                id: slug,
                name: spec.name,
                description: spec.description,
                category: source.category,
                repo: source.repo,
                filePath: rel,
                downloadUrl: `${source.repo.replace(/^https:\/\/github\.com\//, 'https://raw.githubusercontent.com/')}/main/${rel}`,
                lastUpdated: changes[0]?.time || spec.updated_at,
                hash: createHash('sha256').update(raw).digest('hex'),
                dockerImages,
            });

            // Search index documents shaped like the official /api/search.json
            // docs, using the localized names/descriptions from the egg repos.
            const pageUrl = `/egg/${slug}/`;
            const crumbs = relDir.split('/').filter(Boolean);
            const breadcrumbs = [DISPLAY_LABELS[source.category] || source.label, ...crumbs];
            const addDoc = (doc) => searchDocs.push(doc);
            addDoc({
                id: `${slug}/`,
                type: 'page',
                content: spec.name,
                breadcrumbs,
                tags: [spec.category],
                // Keep the original English name searchable even after the
                // repo's display name is localized (e.g. "Operation Harsh
                // Doorstop" vs "行动：严酷门挡").
                ...(nameEn && nameEn !== spec.name ? { keywords: nameEn } : {}),
                url: pageUrl,
            });
            if (spec.description) addDoc({ id: `${slug}/-desc`, type: 'text', tags: [spec.category], url: pageUrl, content: spec.description });
            spec.ports.forEach((p, i) => addDoc({
                id: `${slug}/-port-${i}`, type: 'heading', tags: [spec.category],
                url: `${pageUrl}#port-${i}`, content: `${p.name} · ${p.ports}`,
            }));
            spec.docker_images.forEach((img, i) => addDoc({
                id: `${slug}/-image-${i}`, type: 'heading', tags: [spec.category],
                url: `${pageUrl}#image-${i}`, content: `${img.label} · ${img.image}`,
            }));
            spec.variables.forEach((v) => addDoc({
                id: `${slug}/-var-${v.env_variable}`, type: 'heading', tags: [spec.category],
                url: `${pageUrl}#var-${v.env_variable}`, content: `${v.name} · ${v.env_variable}`,
            }));
            addDoc({ id: `${slug}/-install`, type: 'heading', tags: [spec.category], url: `${pageUrl}#install`, content: 'Install' });
            if (spec.readme) {
                for (const line of spec.readme.split(/\r?\n/)) {
                    const clean = line.replace(/^#+\s*/, '').replace(/[*_`|]/g, '').trim();
                    if (clean.length >= 12 && clean.length <= 240) {
                        addDoc({ id: `${slug}/-text-${searchDocs.length}`, type: 'text', tags: [spec.category], url: `${pageUrl}#readme`, content: clean });
                    }
                }
            }
        } catch (err) {
            skipped++;
            console.warn(`跳过 ${rel}: ${err.message}`);
        }
    }
}

if (!found) {
    throw new Error(
        '找不到任何 egg 源码目录。请先克隆：\n' +
        SOURCES.map((s) => `  git clone --depth 1 ${s.repo}.git .source/${s.dir}`).join('\n') +
        '\n或设置 EGGS_SOURCE_DIR 指向包含三个仓库的目录。',
    );
}

specs.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

// Full specs for static detail pages; lightweight summaries for the catalog.
const summaries = specs.map((s) => ({
    slug: s.slug,
    name: s.name,
    description: s.description,
    source_path: s.source_path,
    display_path: s.display_path,
    filename: s.filename,
    download_url: s.download_url,
    source_url: s.source_url,
    category: s.category,
    steam: s.steam_filter,
    runtimes: s.runtimes,
    runtime_labels: s.runtime_labels,
    data_runtimes: s.data_runtimes,
    ports_summary: s.ports_summary,
    variables_count: s.variables.length,
    images_count: s.docker_images.length,
    size: s.size,
    updated_at: s.updated_at,
    data_text: s.data_text,
}));

const countBy = (items, prop) => {
    const map = new Map();
    for (const item of items) {
        const values = prop === 'runtimes' ? item.runtimes : [item[prop]].filter(Boolean);
        for (const value of values) map.set(value, (map.get(value) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value, count]) => ({ value, count }));
};

const meta = {
    generated_at: new Date().toISOString(),
    source: SOURCES.map((s) => s.repo).join(', '),
    branch: BRANCH,
    total: specs.length,
    categories: SOURCES.map((s) => ({ value: s.category, label: DISPLAY_LABELS[s.category] || s.label })),
    category_counts: countBy(specs, 'category'),
    runtime_counts: countBy(specs, 'runtimes'),
    untranslated_count: untranslated.length,
    untranslated: untranslated.slice(0, 100),
    recent: [...specs].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6).map((s) => ({
        url: `/egg/${s.slug}/`,
        name: s.name,
        path: `${DISPLAY_LABELS[s.category] || s.category} / ${s.display_path.split('/').slice(1).join('/')}`,
        commit_title: s.changes[0]?.title || '',
        commit_url: s.changes[0]?.url || '',
        date: s.updated_at.slice(0, 10),
        updated_at: s.updated_at,
    })),
};

apiEntries.sort((a, b) => a.id.localeCompare(b.id));

await mkdir(join(ROOT, 'public', 'data'), { recursive: true });
await mkdir(join(ROOT, 'public', 'api'), { recursive: true });
await writeFile(join(DATA_DIR, 'eggs.json'), JSON.stringify(specs));
await writeFile(join(DATA_DIR, 'index.json'), JSON.stringify(summaries));
await writeFile(join(DATA_DIR, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
await writeFile(join(ROOT, 'public', 'data', 'search.json'), JSON.stringify(searchDocs));
await writeFile(join(ROOT, 'public', 'api', 'eggs.json'), JSON.stringify(apiEntries, null, 2) + '\n');

console.log(`同步完成：${specs.length} 个预设，${skipped} 个跳过，${searchDocs.length} 条搜索索引，源目录 ${SOURCE_BASE}`);
console.log('分类统计：' + meta.category_counts.map((c) => `${c.value}=${c.count}`).join('，'));
if (untranslated.length) {
    console.warn(`未汉化检测（仅报告，不翻译）：${untranslated.length} 处`);
    for (const item of untranslated.slice(0, 20)) console.warn(`  ${item.repo}/${item.path} [${item.field}] ${item.text}`);
} else {
    console.log('未汉化检测：0 处');
}
console.log('已写入 data/eggs.json、data/index.json、data/meta.json、public/data/search.json、public/api/eggs.json 与 public/eggs/');
