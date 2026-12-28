// Translate the English README.md files in the pterodactyl-china egg
// repositories into Chinese, in place, without breaking Markdown.
//
// Fenced code blocks, inline code, URLs and HTML tags are protected before
// translation; Markdown list/heading/quote prefixes are kept outside the text
// sent to the translator. Already translated (Chinese) lines are skipped, so
// rerunning only handles English lines (including mixed Chinese/English files).
//
// Usage:
//   node scripts/localize-readmes.mjs [--dry-run]
//   EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/localize-readmes.mjs
//   EGGS_DIR=C:\GitHub\pterodactyl-china\game-eggs node scripts/localize-readmes.mjs
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EGGS_ROOT = process.env.EGGS_ROOT || resolve(ROOT, '..');
const EGGS_DIR = process.env.EGGS_DIR ? resolve(process.env.EGGS_DIR) : null;
const REPOS = ['game-eggs', 'application-eggs', 'generic-eggs'];
const CACHE_FILE = join(ROOT, 'scripts', 'readme-translations.json');
const DRY = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');
const EDGE_URL = 'https://edge.microsoft.com/translate/translatetext?from=en&to=zh-Hans';
const EDGE_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0';

let cache = {};
try {
    cache = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
} catch {
    await mkdir(dirname(CACHE_FILE), { recursive: true });
}

const hasChinese = (s) => /[\u3400-\u9fff]/.test(String(s || ''));
const hasLatinWords = (s) => /[A-Za-z]{2,}/.test(String(s || ''));

async function walk(dir) {
    const found = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) found.push(...await walk(path));
        else if (entry.name.toLowerCase() === 'readme.md') found.push(path);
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
if (!files.length) throw new Error(`在 ${EGGS_DIR || EGGS_ROOT} 下未找到 README.md。`);

const FENCE = /^\s*(```|~~~)/;
const PREFIX = /^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s*)*)/;
const MD_LINK = /!?\[[^\]\n]*\]\([^)\s]*(?:\s+"[^"\n]*")?\)/g;
const PROTECTED = /(`[^`\n]*`)|(https?:\/\/[^\s)>\]"']+)|(<[^>\n]+>)/g;

// Technical names and product terms must never be machine-translated into
// everyday words (Java -> 爪哇语, Python -> 蟒蛇, egg -> 蛋, ...).
const KEEP_TERMS = [
    'node applications', 'node application',
    'Pterodactyl', 'GitHub', 'GitLab', 'Git', 'Node.js', 'Node.JS', 'Node JS', 'nodejs',
    'Nodemon', 'JavaScript', 'Javascript', 'TypeScript', 'Java', 'Kotlin', 'Python',
    'Rust', 'Cargo', 'Dart', 'Deno', 'Elixir', 'Golang', 'Lua', 'Luvit', 'Bun',
    'C#', 'dotnet', '.NET', 'Docker', 'SteamCMD', 'Steam', 'EULA', 'GSLT',
    'API', 'JSON', 'YAML', 'HTML', 'CSS', 'URL', 'PID', 'Wings',
    'MySQL', 'MariaDB', 'Redis', 'SQLite', 'PostgreSQL', 'Maven', 'Gradle',
    'npm', 'pnpm', 'yarn', 'pip', 'curl', 'wget', 'Linux', 'Windows', 'macOS',
    'Discord', 'Steam', 'egg', 'eggs', 'Paper', 'Port', 'ports',
];
const TERM_VALUE = new Map([
    ['egg', '预设'],
    ['eggs', '预设'],
    ['paper', '纸'],
    ['port', '端口'],
    ['ports', '端口'],
    ['node application', 'Node 应用程序'],
    ['node applications', 'Node 应用程序'],
    ['github', 'GitHub'],
    ['javascript', 'JavaScript'],
    ['node.js', 'Node.js'],
    ['elixir', 'Elixir'],
    ['dart', 'Dart'],
    ['python', 'Python'],
    ['docker', 'Docker'],
    ['steam', 'Steam'],
    ['discord', 'Discord'],
]);
const TERM_RE = new RegExp(
    `\\b(${KEEP_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
    'gi',
);

/** Replace whole Markdown links/images with inert tokens so syntax and labels stay intact. */
function protectLinks(body) {
    const tokens = [];
    const masked = body.replace(MD_LINK, (match) => {
        const id = `lnk${tokens.length}q`;
        tokens.push(match);
        return id;
    });
    return { masked, tokens };
}

/** Replace protected spans with inert tokens so the translator leaves them alone. */
function protect(body) {
    const tokens = [];
    const masked = body.replace(PROTECTED, (match) => {
        const id = `pctok${tokens.length}q`;
        tokens.push(match);
        return id;
    });
    return { masked, tokens };
}

/** Shield technical terms; 'egg'/'eggs' are normalised to '预设'. */
function protectTerms(masked) {
    const tokens = [];
    const out = masked.replace(TERM_RE, (match) => {
        const id = `trm${tokens.length}q`;
        tokens.push(TERM_VALUE.get(match.toLowerCase()) || match);
        return id;
    });
    return { masked: out, tokens };
}

function restore(text, prefix, tokens) {
    return tokens.reduce(
        (out, token, i) => out.replace(new RegExp(`${prefix}${i}q`, 'gi'), token),
        text,
    );
}

/** Undo full-width parentheses the translator sometimes adds around inert tokens. */
function fixTokenParens(text) {
    return text.replace(/（((?:pctok|lnk|trm)\d+q)）/g, '($1)');
}

/** Collect the inert tokens required by a masked source line, as a multiset. */
function tokenSignature(text) {
    return (text.match(/(?:pctok|lnk|trm)\d+q/gi) || []).map((t) => t.toLowerCase()).sort().join(',');
}

/** Remove English spacing around the Chinese term 预设. */
function tidy(text) {
    return text
        .replace(/蒸汽CMD/gi, 'SteamCMD')
        .replace(/蒸汽/g, 'Steam')
        .replace(/\s+预设/g, '预设')
        .replace(/预设\s+/g, '预设')
        .replace(/([A-Za-z0-9)#])预设/g, '$1 预设');
}

async function edgeBatch(texts) {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const res = await fetch(EDGE_URL, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'User-Agent': EDGE_UA,
                    accept: '*/*',
                    'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
                },
                body: JSON.stringify(texts),
                signal: AbortSignal.timeout(25000),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (!Array.isArray(data) || data.length !== texts.length) throw new Error('response length mismatch');
            return data.map((item, idx) => {
                const zh = String(item?.translations?.[0]?.text || '').trim();
                return hasChinese(zh) || !hasLatinWords(texts[idx]) ? zh : '';
            });
        } catch (err) {
            if (attempt === 2) console.warn('Edge 翻译失败，尝试 MyMemory：', err.message);
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
    }
    return texts.map(() => '');
}

async function myMemory(text) {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=en|zh-CN`;
            const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
            const data = await res.json();
            const zh = String(data?.responseData?.translatedText || '')
                .replace(/^《(.*)》$/, '$1').replace(/^"(.*)"$/, '$1').trim();
            if (data.responseStatus === 200 && hasChinese(zh)) return tidy(zh);
        } catch (err) {
            if (attempt === 1) console.warn('MyMemory 翻译失败：', err.message);
        }
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
    return '';
}

// Pass 1: collect translatable lines and their protected-token context.
const prepared = [];
const unique = new Map();
let skipped = 0;
for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const nl = raw.includes('\r\n') ? '\r\n' : '\n';
    const lines = raw.split(/\r?\n/);
    const jobs = new Array(lines.length).fill(null);
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (FENCE.test(line)) { inFence = !inFence; continue; }
        if (inFence) continue;
        const prefix = line.match(PREFIX)[1];
        const body = line.slice(prefix.length);
        if (!hasLatinWords(body)) continue;
        // Already-Chinese lines stay byte-for-byte identical, so partially
        // localised READMEs still get their remaining English lines translated.
        if (!FORCE && hasChinese(body)) continue;
        const links = protectLinks(body);
        const spans = protect(links.masked);
        const terms = protectTerms(spans.masked);
        if (!hasLatinWords(terms.masked)) continue;
        if (!unique.has(terms.masked)) unique.set(terms.masked, null);
        jobs[i] = {
            prefix,
            key: terms.masked,
            linkTokens: links.tokens,
            spanTokens: spans.tokens,
            termTokens: terms.tokens,
        };
    }
    if (jobs.some(Boolean)) prepared.push({ file, nl, lines, jobs });
    else skipped++;
}

const todo = [...unique.keys()].filter((key) => !cache[key]);
console.log(`README 总数 ${files.length}，已汉化跳过 ${skipped}，待处理文件 ${prepared.length}，待翻译唯一文本 ${todo.length}`);

for (let i = 0; i < todo.length; i += 25) {
    const batch = todo.slice(i, i + 25);
    const results = await edgeBatch(batch);
    for (let j = 0; j < batch.length; j++) {
        const key = batch[j];
        const zh = results[j] || (hasLatinWords(key) ? await myMemory(key) : '');
        if (zh && hasChinese(zh) && !/^(?:pctok|lnk|trm)\d+q$/.test(zh)) cache[key] = zh;
    }
    if ((i + 25) % 100 < 25 || i + 25 >= todo.length) {
        console.log(`已处理 ${Math.min(i + 25, todo.length)}/${todo.length}`);
        await writeFile(CACHE_FILE, JSON.stringify(cache, null, 1));
    }
}
await writeFile(CACHE_FILE, JSON.stringify(cache, null, 1));

// Pass 2: reassemble files, leaving untouched lines byte-for-byte identical.
let updated = 0;
for (const { file, nl, lines, jobs } of prepared) {
    const out = lines.map((line, i) => {
        const job = jobs[i];
        if (!job) return line;
        const zh = cache[job.key];
        // Edge occasionally drops an inert token (and therefore a link or code
        // span). Keep the original line rather than silently losing content.
        if (!zh || tokenSignature(zh) !== tokenSignature(job.key)) return line;
        let text = fixTokenParens(zh);
        text = restore(text, 'trm', job.termTokens);
        text = restore(text, 'pctok', job.spanTokens);
        text = restore(text, 'lnk', job.linkTokens);
        return job.prefix + tidy(text);
    });
    const next = out.join(nl);
    if (next === lines.join(nl)) continue;
    updated++;
    if (!DRY) await writeFile(file, next);
}
console.log(`${DRY ? '试运行：将更新' : 'README 汉化完成：更新'} ${updated}/${files.length} 个文件`);
