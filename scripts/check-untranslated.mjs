// Report-only fallback check for untranslated preset text.
// Never translates or modifies any repository file; it only reports findings
// to the Actions log and job summary so they can be fixed in the preset repos.
//
// Website build:  node scripts/check-untranslated.mjs --meta data/meta.json
// Preset repos:   EGGS_DIR=. ONLY_FILES=$added_paths node .../check-untranslated.mjs
import { appendFile, readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const needsZh = (text) => {
    const s = String(text || '').trim();
    if (!/[A-Za-z]{2,}/.test(s) || /[㐀-鿿]/.test(s)) return false;
    return !/^[A-Z0-9_\-. :/]+$/.test(s);
};

let findings = [];
const metaFlag = process.argv.indexOf('--meta');
if (metaFlag !== -1 && process.argv[metaFlag + 1]) {
    const meta = JSON.parse(await readFile(resolve(process.argv[metaFlag + 1]), 'utf8'));
    findings = meta.untranslated || [];
} else {
    const root = resolve(process.env.EGGS_DIR || process.cwd());
    const only = (process.env.ONLY_FILES || '').split('\n').map((s) => s.trim().replace(/\\/g, '/')).filter(Boolean);
    const files = [];
    async function walk(dir) {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            const path = join(dir, entry.name);
            if (entry.isDirectory()) await walk(path);
            else if (/^egg-.*\.json$/i.test(entry.name)) files.push(path);
        }
    }
    await walk(root);
    for (const file of files) {
        const rel = relative(root, file).split(sep).join('/');
        if (only.length && !only.some((p) => rel === p || rel.endsWith('/' + p))) continue;
        const egg = JSON.parse(await readFile(file, 'utf8'));
        const add = (field, text) => {
            if (needsZh(text)) findings.push({ repo: '', path: rel, field, text: String(text).slice(0, 120) });
        };
        add('name', egg.name);
        add('description', egg.description);
        for (const v of egg.variables || []) {
            add(`variable.name:${v.env_variable}`, v.name);
            add(`variable.description:${v.env_variable}`, v.description);
        }
    }
}

const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
console.log(`未汉化兜底检查：${findings.length} 处（仅报告，不翻译）`);
for (const x of findings) console.log(`  ${[x.repo, x.path].filter(Boolean).join('/')} [${x.field}] ${x.text}`);

if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
        '## 未汉化兜底检查（仅报告，不翻译）',
        '',
        `总计：${findings.length} 处`,
        '',
        '| 预设仓 / 路径 | 字段 | 文本 |',
        '| --- | --- | --- |',
        ...findings.map((x) => `| ${esc([x.repo, x.path].filter(Boolean).join('/'))} | ${esc(x.field)} | ${esc(x.text)} |`),
    ];
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
