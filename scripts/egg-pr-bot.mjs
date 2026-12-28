// Compliance bot for egg preset pull requests.
//
// Checks changed egg-*.json and README.md files against the pterodactyl-china
// preset standards, applies the auto-fixable ones in place using the existing
// localization/mirror scripts, and reports the remaining issues so a required
// status check can block merging until the contributor fixes them.
//
// Usage:
//   node scripts/egg-pr-bot.mjs --pr-dir .pr --base-dir .base \
//       --files changed.json --catalogs-dir .catalogs --output report.json \
//       --comment-file comment.md
//
// `--files` is a JSON array of paths relative to --pr-dir. Without it, all
// egg-*.json and README.md files under --pr-dir are checked (local mode).
import { readdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ALLOWED_MIRROR_PREFIXES = [
    'registry.cn-shanghai.aliyuncs.com/pterodactyl-china/',
    'registry.cn-shanghai.aliyuncs.com/pterocn-eggs/',
    'ghcr.nju.edu.cn/pterodactyl/',
];
const MIRROR_MARKER = '# --- pterodactyl-china GitHub mirror auto-select ---';
const TECH_TOKENS = new Set([
    'steam', 'steamcmd', 'java', 'javascript', 'node', 'nodejs', 'python', 'php', 'ruby',
    'golang', 'go', 'rust', 'dotnet', 'mono', 'wine', 'debian', 'ubuntu', 'alpine',
    'docker', 'github', 'gitlab', 'pterodactyl', 'wings', 'panel', 'yolk', 'yolks',
    'rcon', 'http', 'https', 'api', 'url', 'uri', 'ip', 'dns', 'tcp', 'udp', 'ssl', 'tls',
    'json', 'yaml', 'html', 'css', 'sql', 'mysql', 'mariadb', 'redis', 'sqlite', 'bash',
    'shell', 'script', 'steamapps', 'appid', 'srcds_appid', 'gslt', 'eula', 'geoip',
    'papermc', 'spigot', 'bukkit', 'forge', 'fabric', 'bungeecord', 'velocity',
    'srcds', 'hlds', 'mcrcon', 'curl', 'wget', 'git', 'tar', 'gzip', 'zip',
    'windows', 'linux', 'macos', 'x64', 'x86', 'arm64', 'utf', 'utf8',
]);

function parseArgs(argv) {
    const args = { toolsDir: ROOT, catalogsDir: resolve(ROOT, '..'), output: '', commentFile: '' };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i];
        const val = argv[i + 1];
        if (key === '--pr-dir') args.prDir = resolve(val);
        else if (key === '--base-dir') args.baseDir = resolve(val);
        else if (key === '--files') args.filesArg = val;
        else if (key === '--tools-dir') args.toolsDir = resolve(val);
        else if (key === '--catalogs-dir') args.catalogsDir = resolve(val);
        else if (key === '--output') args.output = resolve(val);
        else if (key === '--comment-file') args.commentFile = resolve(val);
    }
    if (!args.prDir) throw new Error('缺少 --pr-dir');
    return args;
}

const norm = (p) => String(p || '').split(sep).join('/').replace(/^\.\//, '');

async function walk(dir, matcher) {
    const found = [];
    if (!existsSync(dir)) return found;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) found.push(...await walk(path, matcher));
        else if (matcher(entry.name)) found.push(path);
    }
    return found;
}

async function readChangedFiles(args) {
    if (args.filesArg) {
        if (args.filesArg.endsWith('.json') && existsSync(resolve(args.filesArg))) {
            const parsed = JSON.parse(await readFile(resolve(args.filesArg), 'utf8'));
            return Array.isArray(parsed) ? parsed.map(norm) : [];
        }
        return args.filesArg.split(',').map((s) => norm(s.trim())).filter(Boolean);
    }
    const eggs = await walk(args.prDir, (n) => /^egg-.*\.json$/i.test(n));
    const readmes = await walk(args.prDir, (n) => n.toLowerCase() === 'readme.md');
    return [...eggs, ...readmes].map((f) => norm(relative(args.prDir, f)));
}

const issue = (code, path, field, text, suggestion) => ({ code, path, field, text, suggestion });

const isEggPath = (p) => /(?:^|\/)egg-.*\.json$/i.test(String(p || ''));

function needsZh(text) {
    const s = String(text || '').trim();
    if (!s || /[\u3400-\u9fff]/.test(s) || !/[A-Za-z]{2,}/.test(s)) return false;
    if (/^[A-Z0-9_\-. :/]+$/.test(s)) return false;
    if (/^https?:\/\/\S+$/.test(s)) return false;
    const words = s.match(/[A-Za-z][A-Za-z0-9_.-]*/g) || [];
    const prose = words.filter((w) => /^[a-z]/.test(w) && !TECH_TOKENS.has(w.toLowerCase())
        && !TECH_TOKENS.has(w.replace(/[0-9_.-]+$/g, '').toLowerCase()));
    if (prose.length) return true;
    const unknown = words.filter((w) => !TECH_TOKENS.has(w.toLowerCase()));
    return unknown.length >= 2;
}

const hasChinese = (s) => /[\u3400-\u9fff]/.test(String(s || ''));

function readmeHasChinese(text) {
    return hasChinese(String(text || '').replace(/```[\s\S]*?```/g, '').replace(/~~~[\s\S]*?~~~/g, ''));
}

const isMirrorUrl = (s) => /^(?:ghcr\.io|registry\.cn-shanghai\.aliyuncs\.com|ghcr\.nju\.edu\.cn|https?:\/\/)/i.test(String(s || ''));

function isAllowedImage(image) {
    const s = String(image || '').trim();
    return ALLOWED_MIRROR_PREFIXES.some((prefix) => s.startsWith(prefix));
}

async function checkEgg(prDir, rel, existsInBase, issues) {
    const full = join(prDir, rel);
    let raw;
    try {
        raw = await readFile(full, 'utf8');
    } catch {
        issues.push(issue('egg-naming', rel, '', rel, '预设文件名必须为 egg-*.json，且放在对应游戏/分类目录下。'));
        return;
    }
    let egg;
    try {
        egg = JSON.parse(raw);
    } catch (err) {
        issues.push(issue('json-invalid', rel, '', err.message, `JSON 语法错误：${err.message}。请修复后重新提交（可在面板重新导出预设）。`));
        return;
    }
    if (!egg || typeof egg !== 'object' || Array.isArray(egg)) {
        issues.push(issue('json-invalid', rel, '', '', '预设根节点必须是 JSON 对象。'));
        return;
    }
    const required = [
        ['name', '预设中文名称'],
        ['description', '预设中文描述'],
        ['docker_images', 'Docker 镜像映射（非空对象）'],
        ['startup', '启动命令'],
        ['config', 'config 配置对象'],
        ['scripts', 'scripts 配置对象'],
        ['variables', 'variables 变量数组'],
    ];
    for (const [key, label] of required) {
        const val = egg[key];
        if (val === undefined || val === null || val === '' || (Array.isArray(val) && !val.length)
            || (key === 'docker_images' && (!val || typeof val !== 'object' || !Object.keys(val).length))) {
            issues.push(issue('missing-field', rel, key, '', `缺少必填字段 ${key}（${label}），请按面板导出格式补齐。`));
        }
    }
    if (!Array.isArray(egg.variables)) egg.variables = [];
    const seenVars = new Set();
    for (const [idx, v] of egg.variables.entries()) {
        if (!v || typeof v !== 'object') {
            issues.push(issue('variable-field', rel, `variables[${idx}]`, '', '变量必须是 JSON 对象。'));
            continue;
        }
        for (const key of ['name', 'description', 'env_variable', 'default_value', 'rules']) {
            if (v[key] === undefined || v[key] === null || v[key] === '') {
                issues.push(issue('variable-field', rel, `variables[${idx}].${key}`, '',
                    `变量缺少 ${key} 字段，请按面板导出格式补齐。`));
            }
        }
        const env = String(v.env_variable || '');
        if (!/^[A-Z][A-Z0-9_]*$/.test(env)) {
            issues.push(issue('variable-field', rel, `variables[${idx}].env_variable`, env,
                '环境变量名必须为大写字母、数字与下划线组成（如 MAX_PLAYERS）。'));
        }
        if (seenVars.has(env)) {
            issues.push(issue('duplicate-variable', rel, `variables[${idx}].env_variable`, env,
                `环境变量 ${env} 重复，请删除或重命名重复项。`));
        }
        seenVars.add(env);
        for (const key of ['name', 'description']) {
            if (needsZh(v[key])) {
                issues.push(issue('untranslated', rel, `variables[${idx}].${key}(${env})`, String(v[key]).slice(0, 120),
                    '变量文案需汉化（机器人会尝试自动翻译；若需人工定名请提供准确中文，或加入 zh-variable-overrides.json）。'));
            }
        }
    }

    if (!egg.name_en) {
        if (!hasChinese(egg.name) && /^[A-Za-z0-9]/.test(String(egg.name || '').trim())) {
            issues.push(issue('missing-name-en', rel, 'name_en', egg.name,
                '缺少 name_en（稳定 slug 依据），机器人可从英文 name 自动补齐。'));
        } else {
            issues.push(issue('missing-name-en', rel, 'name_en', egg.name,
                '缺少 name_en（稳定 slug 依据），请补充上游英文原名，避免详情页链接随中文译名变化。'));
        }
    }
    for (const [key, label] of [['name', '预设名称'], ['description', '预设描述']]) {
        if (needsZh(egg[key])) {
            issues.push(issue('untranslated', rel, key, String(egg[key]).slice(0, 120),
                `${label}需汉化（机器人会尝试自动翻译；专有名词建议提供人工译名并加入 zh-names.json / zh-overrides.json）。`));
        }
    }

    if (egg.docker_images && typeof egg.docker_images === 'object') {
        for (const [label, image] of Object.entries(egg.docker_images)) {
            if (isMirrorUrl(label)) {
                issues.push(issue('docker-key', rel, `docker_images["${label}"]`, String(image),
                    'docker_images 的键是展示标签（如「Java 21」或上游原始引用），不能替换为镜像 URL；请改回可读标签。'));
            }
            const img = String(image || '');
            if (/ghcr\.io(\\\/|\/)pterodactyl/i.test(img)) {
                issues.push(issue('mirror-source', rel, `docker_images["${label}"]`, img,
                    '仍需替换为翼龙中国国内镜像；机器人会尝试自动替换，若镜像标签未收录请在 yolks 清单补齐。'));
            } else if (img && !isAllowedImage(img)) {
                issues.push(issue('mirror-source', rel, `docker_images["${label}"]`, img,
                    `使用了未收录的第三方镜像 ${img}；请改用 yolks / pterocn-eggs 官方镜像以保证安全与可用性。`));
            }
        }
    }
    const container = egg.scripts?.installation?.container;
    if (container) {
        if (/ghcr\.io(\\\/|\/)pterodactyl/i.test(container)) {
            issues.push(issue('mirror-source', rel, 'scripts.installation.container', String(container),
                '安装容器需替换为翼龙中国国内镜像；机器人会尝试自动替换。'));
        } else if (!isAllowedImage(container)) {
            issues.push(issue('mirror-source', rel, 'scripts.installation.container', String(container),
                `安装容器 ${container} 不在允许的白名单内，请改用官方 yolk 安装镜像。`));
        }
    }
    const script = egg.scripts?.installation?.script || '';
    if (typeof script === 'string' && script.trim()) {
        if ((script.includes('https://github.com') || script.includes('https://raw.githubusercontent.com'))
            && !script.includes(MIRROR_MARKER)) {
            issues.push(issue('github-mirror-header', rel, 'scripts.installation.script', '',
                '安装脚本包含 GitHub 下载链接，需注入自动镜像源头部（机器人会自动处理）。'));
        }
        if (/(?:^|[\s;&|])rm\s+-rf\s+\/\s*(?:[\s;&|]|$)/.test(script)) {
            issues.push(issue('unsafe-install', rel, 'scripts.installation.script', 'rm -rf /',
                '安装脚本包含删除根目录的高危命令，请移除后重新提交。'));
        }
        const pipeExec = script.match(/https?:\/\/\S+\s*\|\s*(?:sudo\s+)?(?:ba)?sh\b/i);
        if (pipeExec) {
            issues.push(issue('unsafe-install', rel, 'scripts.installation.script', pipeExec[0],
                '安装脚本直接管道执行远程脚本存在安全风险，请改为下载校验后再执行，或改用可信镜像内置依赖。'));
        }
    }
    const startup = String(egg.startup || '');
    if (/\b(?:bash|sh|zsh)\s+(?:\/home\/container\/|\.\/)?[^\s]*\.sh\b/.test(startup)) {
        issues.push(issue('unsafe-startup', rel, 'startup', startup.slice(0, 120),
            '启动命令直接执行用户可编辑的 .sh 脚本，违反官方安全规范；请把启动逻辑内置到 yolk 镜像，或改为直接启动服务进程。'));
    }

    const dir = dirname(rel);
    const siblingReadme = norm(join(dir, 'README.md'));
    const siblingPath = join(prDir, siblingReadme);
    if (!existsInBase && !existsSync(siblingPath)) {
        issues.push(issue('missing-readme', siblingReadme, '', rel,
            '新增预设缺少同目录 README.md；请参照其他预设补写中文说明（简介、端口、备份忽略示例）。'));
    } else if (existsSync(siblingPath)) {
        const text = await readFile(siblingPath, 'utf8');
        if (!readmeHasChinese(text)) {
            issues.push(issue('untranslated-readme', siblingReadme, '', '',
                '同目录 README.md 尚未汉化（机器人会尝试自动汉化；请人工复核译名）。'));
        }
    }
    if (!existsInBase) {
        checkIndex(prDir, rel, egg.name || '', issues);
    }
}

async function checkIndex(prDir, rel, name, issues) {
    const dir = norm(dirname(rel));
    const link = `](./${dir})`;
    const rootReadme = join(prDir, 'README.md');
    if (existsSync(rootReadme)) {
        const text = await readFile(rootReadme, 'utf8');
        if (!text.includes(link)) {
            issues.push(issue('missing-readme-index', 'README.md', '', `#### [${name}](./${dir})`,
                '主 README.md 未按规范收录该预设（机器人会自动按字母顺序补入索引）。'));
        }
    }
    const parent = norm(dirname(dir));
    if (parent && parent !== '.' && !parent.startsWith('..')) {
        const parentReadme = join(prDir, parent, 'README.md');
        if (existsSync(parentReadme)) {
            const text = await readFile(parentReadme, 'utf8');
            if (!text.includes(`](${dir.split('/').pop()})`)) {
                issues.push(issue('missing-readme-index', norm(join(parent, 'README.md')), '',
                    `[${name}](${dir.split('/').pop()})`,
                    '分类目录 README.md 未收录该预设（机器人会自动补入索引）。'));
            }
        }
    }
}

async function collectIssues(prDir, files, baseDir) {
    const issues = [];
    const existsInBase = (rel) => Boolean(baseDir && existsSync(join(baseDir, rel)));
    for (const rel of files) {
        if (isEggPath(rel)) {
            await checkEgg(prDir, rel, existsInBase(rel), issues);
        } else if (rel.toLowerCase() === 'readme.md' && !existsInBase(rel)) {
            const text = await readFile(join(prDir, rel), 'utf8');
            if (!readmeHasChinese(text)) {
                issues.push(issue('untranslated-readme', rel, '', '',
                    'README.md 尚未汉化（机器人会尝试自动汉化；请人工复核译名）。'));
            }
        }
    }
    return issues;
}

async function patchNameEn(prDir, files) {
    const changed = [];
    for (const rel of files) {
        if (!isEggPath(rel)) continue;
        const full = join(prDir, rel);
        const raw = await readFile(full, 'utf8');
        let egg;
        try { egg = JSON.parse(raw); } catch { continue; }
        if (egg.name_en || !egg.name || hasChinese(egg.name)) continue;
        const m = raw.match(/^([ ]*"name": )("(?:[^"\\]|\\.)*")(,?)(\r?)$/m);
        if (!m) continue;
        const indent = m[1].match(/^ */)[0];
        const next = raw.replace(m[0], `${m[0]}${m[4]}${indent}"name_en": ${m[2]}${m[3]}`);
        try {
            JSON.parse(next);
        } catch {
            continue;
        }
        await writeFile(full, next);
        changed.push(rel);
    }
    return changed;
}

function insertRootIndex(text, name, dir) {
    const entry = `#### [${name}](./${dir})`;
    const lines = text.split(/(\r?\n)/);
    const indexes = [];
    for (let i = 0; i < lines.length; i += 2) {
        if (/^#### \[/.test(lines[i])) indexes.push(i);
    }
    if (!indexes.length) return null;
    const normName = (s) => String(s).replace(/^《|》$/g, '').replace(/[^A-Za-z0-9\u3400-\u9fff]+/g, '').toLowerCase();
    const target = normName(name);
    let pos = indexes[indexes.length - 1] + 2;
    for (const i of indexes) {
        const m = lines[i].match(/^#### \[([^\]]+)\]/);
        if (m && target && normName(m[1]).localeCompare(target, 'en') > 0) {
            pos = i;
            break;
        }
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    lines.splice(pos, 0, entry, eol);
    return lines.join('');
}

function insertParentIndex(text, name, childDir) {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const bullet = /^\s*[*+-]\s+\[/.test(text) ? '* ' : '';
    const entry = `${bullet}[${name}](${childDir})`;
    const lines = text.split(eol);
    const lastNonEmpty = lines.reduce((acc, line, i) => (line.trim() ? i : acc), -1);
    if (lastNonEmpty < 0) return `${entry}${eol}`;
    lines.splice(lastNonEmpty + 1, 0, entry);
    return lines.join(eol);
}

async function patchReadmeIndexes(prDir, files, baseDir) {
    const changed = [];
    for (const rel of files) {
        if (!isEggPath(rel)) continue;
        if (baseDir && existsSync(join(baseDir, rel))) continue;
        const dir = norm(dirname(rel));
        let name = dir.split('/').pop();
        try { name = JSON.parse(await readFile(join(prDir, rel), 'utf8')).name || name; } catch { /* reported by collectIssues */ }
        const rootPath = join(prDir, 'README.md');
        if (existsSync(rootPath)) {
            const text = await readFile(rootPath, 'utf8');
            if (!text.includes(`](./${dir})`)) {
                const next = insertRootIndex(text, name, dir);
                if (next && next !== text) {
                    await writeFile(rootPath, next);
                    changed.push('README.md');
                }
            }
        }
        const parent = norm(dirname(dir));
        if (parent && parent !== '.' && !parent.startsWith('..')) {
            const parentPath = join(prDir, parent, 'README.md');
            if (existsSync(parentPath)) {
                const text = await readFile(parentPath, 'utf8');
                const child = dir.split('/').pop();
                if (!text.includes(`](${child})`)) {
                    const next = insertParentIndex(text, name, child);
                    if (next && next !== text) {
                        await writeFile(parentPath, next);
                        changed.push(norm(join(parent, 'README.md')));
                    }
                }
            }
        }
    }
    return [...new Set(changed)];
}

async function runTool(toolsDir, script, env) {
    const full = join(toolsDir, 'scripts', script);
    if (!existsSync(full)) return;
    try {
        await run(process.execPath, [full], {
            cwd: toolsDir,
            env: { ...process.env, ...env },
            timeout: 240000,
        });
    } catch (err) {
        console.warn(`[bot] ${script} 执行失败：${err.stderr || err.message}`);
    }
}

async function snapshot(dir) {
    const map = new Map();
    for (const file of await walk(dir, () => true)) map.set(norm(relative(dir, file)), await readFile(file));
    return map;
}

function renderComment(report) {
    const marker = '<!-- pterodactyl-china egg-pr-bot -->';
    const lines = [
        marker,
        '## 预设规范检查（Pterodactyl-China 自动审核）',
        '',
        report.blocked
            ? '❌ **存在需要作者手动修改的问题，合并检查未通过。** 请按下方建议修改后重新推送。'
            : '✅ **预设符合规范，可以合并。**',
        '',
    ];
    if (report.fixed.length) {
        lines.push(`### 已自动修复（${report.fixed.length} 项）`, '');
        for (const x of report.fixed) {
            lines.push(`- \`${x.code}\` \`${x.path}${x.field ? ' :: ' + x.field : ''}\`：${x.text || '已由机器人处理'}`);
        }
        lines.push('');
    }
    if (report.manual.length) {
        lines.push(`### 需要你手动修改（${report.manual.length} 项）`, '');
        for (const x of report.manual) {
            lines.push(`- **${x.code}** \`${x.path}${x.field ? ' :: ' + x.field : ''}\``);
            if (x.text) lines.push(`  - 当前值：\`${String(x.text).slice(0, 200)}\``);
            lines.push(`  - 建议：${x.suggestion}`);
        }
        lines.push('');
    }
    lines.push('> 规范参考：面板导出格式、中文字段（保留 `name_en`）、国内 Docker 镜像、安装脚本 GitHub 镜像头、同目录与主 README 索引。');
    return lines.join('\n') + '\n';
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const files = [...new Set(await readChangedFiles(args))];
    if (!files.length) {
        const report = { blocked: false, fixed: [], manual: [], changedFiles: [] };
        if (args.output) await writeFile(args.output, JSON.stringify(report, null, 2) + '\n');
        if (args.commentFile) await writeFile(args.commentFile, renderComment(report));
        console.log('[bot] 本次 PR 未涉及预设或 README，跳过检查。');
        return;
    }

    const before = await collectIssues(args.prDir, files, args.baseDir);
    const snapshotBefore = await snapshot(args.prDir);
    const eggFiles = files.filter((f) => isEggPath(f));
    const readmeFiles = files.filter((f) => f.toLowerCase() === 'readme.md');
    const validEggFiles = [];
    for (const f of eggFiles) {
        try {
            const parsed = JSON.parse(await readFile(join(args.prDir, f), 'utf8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) validEggFiles.push(f);
        } catch { /* invalid JSON is already reported for manual fix */ }
    }

    // Auto-fix pass 1: stable English slug before localization.
    await patchNameEn(args.prDir, validEggFiles);
    // Auto-fix pass 2: reuse the repo's existing localization and mirror scripts.
    const eggList = validEggFiles.join('\n');
    if (validEggFiles.length) {
        const env = { EGGS_DIR: args.prDir, EGGS_ROOT: args.catalogsDir, ONLY_FILES: eggList };
        await runTool(args.toolsDir, 'localize-eggs.mjs', env);
        await runTool(args.toolsDir, 'switch-docker-mirrors.mjs', env);
        await runTool(args.toolsDir, 'inject-github-mirror.mjs', env);
    }
    if (readmeFiles.length || validEggFiles.length) {
        const readmeTargets = [...new Set([
            ...readmeFiles,
            ...validEggFiles.map((f) => norm(join(dirname(f), 'README.md'))),
        ])].filter((f) => existsSync(join(args.prDir, f)));
        if (readmeTargets.length) {
            await runTool(args.toolsDir, 'localize-readmes.mjs',
                { EGGS_DIR: args.prDir, EGGS_ROOT: args.catalogsDir, ONLY_FILES: readmeTargets.join('\n') });
        }
    }
    // Auto-fix pass 3: README index entries for new presets.
    const indexEligible = files.filter((f) => validEggFiles.includes(f) || !isEggPath(f));
    await patchReadmeIndexes(args.prDir, indexEligible, args.baseDir);

    const after = await collectIssues(args.prDir, files, args.baseDir);
    const key = (x) => `${x.code}|${x.path}|${x.field}`;
    const afterKeys = new Set(after.map(key));
    const fixed = before.filter((x) => !afterKeys.has(key(x)));
    const manual = after;
    const snapshotAfter = await snapshot(args.prDir);
    const changedFiles = [...snapshotAfter.entries()]
        .filter(([rel, content]) => !snapshotBefore.has(rel) || !snapshotBefore.get(rel).equals(content))
        .map(([rel]) => rel)
        .sort();

    const report = { blocked: manual.length > 0, fixed, manual, changedFiles };
    if (args.output) await writeFile(args.output, JSON.stringify(report, null, 2) + '\n');
    if (args.commentFile) await writeFile(args.commentFile, renderComment(report));
    if (process.env.GITHUB_STEP_SUMMARY) {
        await appendFile(process.env.GITHUB_STEP_SUMMARY, renderComment(report).replace(/^<!--[\s\S]*?-->\n/, ''));
    }
    console.log(`[bot] 自动修复 ${fixed.length} 项，需人工修改 ${manual.length} 项，涉及 ${changedFiles.length} 个文件`);
    for (const x of manual) console.log(`  [${x.code}] ${x.path}${x.field ? ' :: ' + x.field : ''} ${x.text || ''}`);
}

await main();
