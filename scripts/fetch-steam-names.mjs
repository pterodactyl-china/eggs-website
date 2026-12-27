// Fetch official Simplified Chinese game names from the Steam Store API and
// store them as `name_en -> official Chinese name` in scripts/zh-steam-names.json.
//
// localize-eggs.mjs reads this file after the hand-checked zh-names.json, so
// newly added Steam games receive their official Chinese title automatically
// instead of a machine translation. CI uses the committed JSON; no network
// calls are made during deployment.
//
// Usage:
//   node scripts/fetch-steam-names.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EGGS_ROOT = process.env.EGGS_ROOT || resolve(ROOT, '..');
const OUT = join(ROOT, 'scripts', 'zh-steam-names.json');
const REPOS = ['game-eggs', 'application-eggs', 'generic-eggs'];
const DELAY = Number(process.env.STEAM_DELAY || 350);

function walk(dir) {
    return readdir(dir, { withFileTypes: true }).then((entries) =>
        Promise.all(entries.map((entry) => {
            if (entry.name.startsWith('.')) return [];
            const path = join(dir, entry.name);
            return entry.isDirectory() ? walk(path) : /^egg-.*\.json$/i.test(entry.name) ? [path] : [];
        })).then((lists) => lists.flat()));
}

function extractChineseName(name) {
    const parts = String(name || '').split(/\s*[/|]\s*/);
    const zh = parts.find((p) => /[\u4e00-\u9fff]/.test(p)) || '';
    return zh
        .replace(/\s*\([A-Za-z0-9:.\s_-]+\)\s*$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchApp(appId) {
    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=schinese&cc=cn`, {
                signal: AbortSignal.timeout(15000),
            });
            if (res.status === 429) {
                const wait = [3000, 8000, 20000, 45000][attempt];
                console.warn(`Steam API 限流（429），等待 ${wait / 1000}s 后重试 AppID ${appId}…`);
                await sleep(wait);
                continue;
            }
            if (!res.ok) return null;
            return await res.json();
        } catch {
            if (attempt === 3) return null;
            await sleep(1000);
        }
    }
    return null;
}

const byApp = new Map();
for (const repo of REPOS) {
    const dir = join(EGGS_ROOT, repo);
    for (const file of await walk(dir)) {
        const egg = JSON.parse(await readFile(file, 'utf8'));
        const nameEn = String(egg.name_en || egg.name || '').trim();
        if (!nameEn || /[\u4e00-\u9fff]/.test(nameEn)) continue;
        const readmePath = join(dirname(file), 'README.md');
        let readme = '';
        try { readme = await readFile(readmePath, 'utf8'); } catch {}
        const appId = readme.match(/store\.steampowered\.com\/app\/(\d+)/i)?.[1]
            || (egg.variables || []).find((v) => /^(SRCDS_APPID|STEAMCMD_APPID)$/i.test(v.env_variable || '')
                && /^\d{4,9}$/.test(String(v.default_value || '').trim()))?.default_value;
        if (!appId) continue;
        if (!byApp.has(appId)) byApp.set(appId, new Set());
        byApp.get(appId).add(nameEn);
    }
}

const existing = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const save = async () => {
    const sorted = Object.fromEntries(Object.entries(existing).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(OUT, JSON.stringify(sorted, null, 2) + '\n');
    return Object.keys(sorted).length;
};

let checked = 0, found = 0, skipped = 0, rateLimited = 0;
let total = Object.keys(existing).length;
for (const [appId, names] of byApp) {
    if ([...names].every((name) => existing[name])) {
        skipped++;
        continue;
    }
    const data = await fetchApp(appId);
    if (!data) {
        rateLimited++;
        continue;
    }
    checked++;
    const zh = extractChineseName(data?.[appId]?.data?.name);
    if (zh) {
        for (const nameEn of names) {
            if (!existing[nameEn]) {
                existing[nameEn] = zh;
                found++;
            }
        }
        if (found) total = await save();
    }
    await sleep(DELAY);
}

console.log(`Steam 中文名：查询 ${checked}/${byApp.size} 个 AppID（跳过已有 ${skipped}，失败 ${rateLimited}），本次新增 ${found} 条，累计 ${total} 条`);
