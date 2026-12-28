// Localize the three pterodactyl-china egg repositories in place.
//
// For every egg-*.json, replace the English strings in `name`, `description`
// and variables[].name/description with Chinese in place. Chinese/English
// detection is based on the text itself (Chinese characters vs. English prose).
//
// `name_en` records the original English name ONLY when an English preset is
// translated here (so the stable slug survives Chinese renames). Presets that
// are already Chinese when submitted never get a `name_en` added; fields in
// older presets are left untouched. Without `name_en`, stable ASCII slugs are
// derived from the directory/file name (falling back to a stable hash).
//
// Usage:
//   node scripts/localize-eggs.mjs
//   EGGS_ROOT=C:\GitHub\pterodactyl-china node scripts/localize-eggs.mjs
//
// Translations come from hand-checked overrides first, then a local cache
// (.source/translations.json), then the free Edge translate endpoint (with
// MyMemory as fallback). Rerun this script after adding new eggs to translate
// only the newly added text.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EGGS_ROOT = process.env.EGGS_ROOT || resolve(ROOT, '..');
const EGGS_DIR = process.env.EGGS_DIR ? resolve(process.env.EGGS_DIR) : null;
const REPOS = ['game-eggs', 'application-eggs', 'generic-eggs'];
const CACHE_FILE = join(ROOT, '.source', 'translations.json');
const OVERRIDES = JSON.parse(await readFile(join(ROOT, 'scripts', 'zh-overrides.json'), 'utf8'));
const VAR_OVERRIDES = JSON.parse(await readFile(join(ROOT, 'scripts', 'zh-variable-overrides.json'), 'utf8'));
// Hand-checked name overrides for proper nouns that machine translation mangles
// (e.g. "Mordhau" -> "莫德豪葡萄酒"). Any name not listed here is translated
// automatically, so newly added presets are localized without editing a table.
const NAMES = JSON.parse(await readFile(join(ROOT, 'scripts', 'zh-names.json'), 'utf8'));
// Official Simplified Chinese titles fetched from the Steam Store API by
// scripts/fetch-steam-names.mjs; zh-names.json takes precedence for curated
// names, Steam official names come before machine translation.
const STEAM_NAMES = JSON.parse(await readFile(join(ROOT, 'scripts', 'zh-steam-names.json'), 'utf8').catch(() => '{}'));
const EMAIL = process.env.TRANSLATE_EMAIL || 'vlssu@pterodactyl.top';
const EDGE_URL = 'https://edge.microsoft.com/translate/translatetext?from=en&to=zh-Hans';
const EDGE_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0';

let cache = {};
try {
    cache = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
} catch {
    await mkdir(dirname(CACHE_FILE), { recursive: true });
}
Object.assign(cache, VAR_OVERRIDES, OVERRIDES);

function isChinese(text) {
    return /[㐀-鿿]/.test(String(text || ''));
}

function zhFor(text, isVar = false) {
    const key = String(text || '').trim();
    if (!key) return '';
    const lower = key.toLowerCase();
    if (isVar && (VAR_OVERRIDES[key] || VAR_OVERRIDES[lower])) return VAR_OVERRIDES[key] || VAR_OVERRIDES[lower];
    return OVERRIDES[key] || OVERRIDES[lower] || cache[key] || cache[lower] || '';
}

/** Never translate the Steam brand into 蒸汽 (the machine translators often do). */
function normalizeZh(text) {
    return String(text || '')
        .replace(/蒸汽CMD/gi, 'SteamCMD')
        .replace(/蒸汽/g, 'Steam');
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
            return data.map((item) => normalizeZh(String(item?.translations?.[0]?.text || '').trim()));
        } catch (err) {
            if (attempt === 2) console.warn('Edge 翻译失败，尝试 MyMemory：', err.message);
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
    }
    return [];
}

async function myMemory(text) {
    const key = String(text || '').trim();
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(key)}&langpair=en|zh-CN&de=${encodeURIComponent(EMAIL)}`;
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
        const data = await res.json();
        if (data.responseStatus === 200 && data.responseData?.translatedText) {
            return normalizeZh(data.responseData.translatedText
                .replace(/^《(.*)》$/, '$1')
                .replace(/^"(.*)"$/, '$1')
                .trim());
        }
    } catch (err) {
        console.warn('翻译失败：', key.slice(0, 60), err.message);
    }
    return '';
}

async function translateAll(todo) {
    let done = 0;
    for (let i = 0; i < todo.length; i += 25) {
        const batch = todo.slice(i, i + 25);
        const results = await edgeBatch(batch);
        for (let j = 0; j < batch.length; j++) {
            const key = batch[j];
            const edge = results[j];
            const zh = (edge && isChinese(edge) ? edge : '') || (await myMemory(key));
            if (zh && isChinese(zh)) cache[key] = zh;
        }
        done += batch.length;
        if (done % 100 < 25 || done === todo.length) {
            console.log(`已处理 ${done}/${todo.length}`);
            await writeFile(CACHE_FILE, JSON.stringify(cache, null, 1));
        }
    }
    await writeFile(CACHE_FILE, JSON.stringify(cache, null, 1));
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

// Collect unique untranslated strings first so every phrase is translated once.
// New preset names are translated automatically too; zh-names.json is only an
// optional hand-checked override for proper nouns that machine translation may
// mangle, so adding a new egg never requires editing a lookup table.
const uniqueNames = new Set();
const unique = new Set();
const uniqueVars = new Set();
for (const file of files) {
    const egg = JSON.parse(await readFile(file, 'utf8'));
    const nameEn = String(egg.name_en || egg.name || '').trim();
    if (nameEn && !isChinese(nameEn) && !NAMES[nameEn] && !STEAM_NAMES[nameEn] && !zhFor(nameEn)) uniqueNames.add(nameEn);
    const descEn = egg.description_en || egg.description;
    if (descEn && !isChinese(descEn) && !zhFor(descEn)) unique.add(String(descEn).trim());
    for (const v of egg.variables || []) {
        for (const key of ['name', 'description']) {
            const en = v[`${key}_en`] || v[key];
            if (en && !isChinese(en) && !zhFor(en, true)) uniqueVars.add(String(en).trim());
        }
    }
}
const todo = [...new Set([...uniqueNames, ...unique, ...uniqueVars])].filter(Boolean);
console.log(`待翻译 ${todo.length} 条唯一文本（预设名称 ${uniqueNames.size}，预设描述 ${unique.size}，变量 ${uniqueVars.size}）`);
await translateAll(todo);

// Patch only the text lines in the raw file. Re-serializing with JSON.stringify
// would drop the `\/` escapes that the Panel's PHP exporter emits, creating
// huge noisy diffs across every script.
function jsonLiteral(value) {
    return JSON.stringify(value).replace(/\//g, '\\/');
}

function patchField(raw, key, zhValue, keepEn = false) {
    const re = new RegExp(`^([ ]*"${key}": )("(?:[^"\\\\]|\\\\.)*")(,?)(\\r?)$`, 'm');
    const hasEn = new RegExp(`^[ ]*"${key}_en":`, 'm').test(raw);
    return raw.replace(re, (_, prefix, originalLiteral, comma, ending) => {
        const indent = prefix.match(/^ */)[0];
        const eol = ending === '\r' ? '\r\n' : '\n';
        const zhLine = `${prefix}${jsonLiteral(zhValue)}${comma}`;
        if (keepEn) return hasEn ? zhLine : `${zhLine}${eol}${indent}"${key}_en": ${originalLiteral}${comma}`;
        return zhLine;
    });
}

function patchVariables(raw, egg) {
    // Split keeping line endings, so mixed CRLF/LF files never get rewritten
    // just for normalising EOLs. Even indices are lines, odd ones are EOLs.
    const tokens = raw.split(/(\r?\n)/);
    let start = -1;
    for (let i = 0; i < tokens.length; i += 2) {
        if (/^ *"variables": \[/.test(tokens[i])) { start = i; break; }
    }
    if (start < 0) return raw;
    let changed = false;
    const baseIndent = tokens[start].match(/^ */)[0];
    let idx = -1;
    for (let i = start + 2; i < tokens.length; i += 2) {
        const line = tokens[i];
        if (line === `${baseIndent}],` || line === `${baseIndent}]`) break;
        if (/^\s*\{$/.test(line)) {
            idx++;
            continue;
        }
        if (idx < 0 || !egg.variables || idx >= egg.variables.length) continue;
        const m = line.match(/^(\s*)"(name|description)": ("(?:[^"\\]|\\.)*")(,?)$/);
        if (!m) continue;
        const [, indent, key, , comma] = m;
        const enKey = `${key}_en`;
        const v = egg.variables[idx];
        // Never overwrite hand-checked Chinese text already in the preset repo.
        const zh = isChinese(v[key]) ? v[key] : zhFor(v[enKey] || v[key], true);
        if (zh) {
            const nextLine = `${indent}"${key}": ${jsonLiteral(zh)}${comma}`;
            if (nextLine !== line) {
                tokens[i] = nextLine;
                changed = true;
            }
        }
    }
    return changed ? tokens.join('') : raw;
}

let updated = 0;
let missingName = 0;
let missingDesc = 0;
let missingVar = 0;
for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const egg = JSON.parse(raw);
    const nameEn = egg.name_en || egg.name;
    const descEn = egg.description_en || egg.description;
    let next = raw;

    // Curated overrides win; otherwise keep existing Chinese text untouched so
    // a stale translation cache can never regress hand-checked translations.
    const nameZh = NAMES[nameEn] || STEAM_NAMES[nameEn]
        || (isChinese(egg.name) ? egg.name : (zhFor(nameEn) || nameEn));
    if (!isChinese(nameZh)) missingName++;
    if (!isChinese(egg.name) || NAMES[nameEn] || STEAM_NAMES[nameEn]) {
        // Preserve the original English name only for presets that arrived in
        // English; a preset submitted already in Chinese gets no extra field.
        const keepEn = !isChinese(egg.name) && !egg.name_en;
        next = patchField(next, 'name', nameZh, keepEn);
    }

    const descZh = isChinese(egg.description) ? egg.description : (zhFor(descEn) || descEn);
    if (descZh || isChinese(descEn)) {
        if (!isChinese(egg.description)) next = patchField(next, 'description', descZh);
    } else missingDesc++;

    next = patchVariables(next, egg);
    for (const v of egg.variables || []) {
        for (const key of ['name', 'description']) {
            const text = v[`${key}_en`] || v[key];
            if (!isChinese(text) && !zhFor(text, true)) missingVar++;
        }
    }

    if (next !== raw) {
        await writeFile(file, next);
        updated++;
    }
}
console.log(
    `汉化完成：更新 ${updated}/${files.length} 个 egg JSON；未覆盖 name=${missingName} description=${missingDesc} 变量项=${missingVar}`,
);
