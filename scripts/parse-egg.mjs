// Port of the Laravel EggSpecParser: turns a raw Pterodactyl egg JSON into
// the structured specification used by the detail page.
const FEATURE_DESCRIPTIONS = {
    eula: '面板会在服务器启动前显示 EULA 许可协议确认步骤。',
    steam_disk_space: '当 SteamCMD 磁盘空间不足时，面板会提醒用户。',
    java_version: '面板会检查所选 Java 版本是否符合预设要求。',
    pid_limit: '面板会为此服务器应用进程数限制。',
    no_pid_limit: '面板会禁用此服务器的进程数限制。',
    gsl_token: '面板会要求填写游戏服务器登录令牌（GSLT），以便服务器连接 Steam。',
};
const FEATURE_LABELS = {
    eula: 'EULA 许可确认',
    steam_disk_space: 'Steam 磁盘空间检查',
    java_version: 'Java 版本检查',
    pid_limit: '进程数限制',
    no_pid_limit: '无进程数限制',
    gsl_token: '游戏服务器登录令牌',
};
const KNOWN_RUNTIMES = {
    steamcmd: 'SteamCMD', wine: 'Wine', proton: 'Proton', box64: 'Box64',
    node: 'Node.js', nodejs: 'Node.js', dotnet: '.NET', python: 'Python',
    java: 'Java', debian: 'Debian', ubuntu: 'Ubuntu', alpine: 'Alpine',
};

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
/** Terminal console patterns sometimes carry ANSI escape codes; strip them for display. */
const stripAnsi = (v) => str(v)
    .replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const jsonField = (v) => {
    if (Array.isArray(v)) return v;
    if (typeof v !== 'string' || !v.trim()) return {};
    try { const d = JSON.parse(v); return obj(d); } catch { return {}; }
};

function formatRuntimeName(name) {
    const key = name.toLowerCase();
    return KNOWN_RUNTIMES[key] || name.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

const VERSIONED_LABELS = [
    ['java', 'Java'], ['nodejs', 'Node.js'], ['dotnet', '.NET'],
    ['python', 'Python'], ['erlang', 'Erlang'],
];
const VERSIONLESS_LABELS = [
    ['wine', 'Wine'], ['mono', 'Mono'], ['box64', 'Box64'], ['rust', 'Rust'],
    ['debian', 'Debian'], ['ubuntu', 'Ubuntu'], ['alpine', 'Alpine'],
    ['mariadb', 'MariaDB'], ['mongodb', 'MongoDB'], ['postgres', 'PostgreSQL'],
    ['redis', 'Redis'], ['mysql', 'MySQL'],
];
const RANGE_FAMILIES = ['Java', 'Node.js', '.NET', 'Python', 'Erlang'];

/** Match the official library's friendly runtime labels from an image repo:tag. */
function imageLabel(ref) {
    const colon = ref.lastIndexOf(':');
    const path = colon === -1 ? ref : ref.slice(0, colon);
    const tag = (colon === -1 ? '' : ref.slice(colon + 1)).toLowerCase();
    const repo = (path.split('/').pop() || path).toLowerCase();

    if (repo === 'steamcmd') {
        const labels = ['SteamCMD'];
        const os = { debian: 'Debian', ubuntu: 'Ubuntu', proton: 'Proton', dotnet: '.NET', runtime: 'Steam Runtime' }[tag];
        if (os) labels.push(os);
        return labels.join(', ');
    }
    if (repo === 'yolks') {
        for (const [prefix, display] of VERSIONED_LABELS) {
            if (tag !== prefix && !tag.startsWith(`${prefix}_`)) continue;
            const m = tag.match(new RegExp(`^${prefix}_(\\d+(?:\\.\\d+)?)(?:_to_(\\d+(?:\\.\\d+)?))?`));
            return m ? `${display} ${m[2] ? `${m[1]} to ${m[2]}` : m[1]}` : display;
        }
        for (const [prefix, display] of VERSIONLESS_LABELS) {
            if (tag === prefix || tag.startsWith(`${prefix}_`)) return display;
        }
        return 'yolks';
    }
    if (repo === 'games') {
        const clean = tag.replace(/_(bookworm|bullseye|alpine|ubuntu)[\d._-]*$/i, '');
        return `${clean.replace(/_/g, ' ')} image`;
    }
    return repo;
}

/** Official library collapses multiple versions of one runtime into "X min to max". */
function collapseRuntimeRanges(labels) {
    const out = [];
    const seen = new Set();
    for (const label of labels) {
        if (seen.has(label)) continue;
        const m = label.match(/^([A-Za-z.]+) (\d+(?:\.\d+)?)$/);
        if (!m || !RANGE_FAMILIES.includes(m[1])) {
            out.push(label);
            seen.add(label);
            continue;
        }
        const family = m[1];
        const versions = labels
            .map((l) => l.match(new RegExp(`^${family.replace('.', '\\.')} (\\d+(?:\\.\\d+)?)$`)))
            .filter(Boolean)
            .map((v) => v[1])
            .sort((a, b) => Number(a) - Number(b));
        const min = versions[0];
        const max = versions[versions.length - 1];
        const merged = versions.length > 1 && min !== max ? `${family} ${min} to ${max}` : label;
        if (!seen.has(merged)) {
            out.push(merged);
            seen.add(merged);
        }
        for (const v of versions) seen.add(`${family} ${v}`);
    }
    return out;
}

function parseDockerImages(egg) {
    let raw = egg.docker_images ?? egg.images ?? [];
    if (typeof raw === 'string') raw = jsonField(raw);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    return Object.entries(raw).map(([label, image]) => {
        const derived = /^\d+$/.test(label) || label.includes('/') || label.includes(':');
        return { label: derived ? imageLabel(label) : label, image: str(image) };
    });
}

function parsePorts(readme, configFiles, startup) {
    const ports = [];
    let inSection = false;
    for (const rawLine of readme.split(/\r\n|\r|\n/)) {
        const line = rawLine.trim();
        if (/^#{2,3}\s*.*(port|端口)/i.test(line)) { inSection = true; continue; }
        if (inSection && /^#{1,3}\s/.test(line)) inSection = false;
        if (inSection) {
            const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
            if (m) {
                const name = m[1].trim();
                const value = m[2].trim();
                if (!name || /^port/i.test(name) || /^-+$/.test(name) || /^\s*-/.test(name)) continue;
                if (/\d{2,5}/.test(value)) ports.push({ name, ports: value });
            }
        }
    }
    if (!ports.length) {
        for (const cfg of Object.values(configFiles)) {
            const find = obj(cfg?.find);
            for (const [key, value] of Object.entries(find)) {
                if (/port/i.test(key) && /\d{2,5}/.test(str(value))) ports.push({ name: key, ports: str(value) });
            }
        }
    }
    if (!ports.length) {
        const matches = [...startup.matchAll(/(?:-p|port[= ]|PORT[= ])(\d{2,5}(?:\s*[-–]\s*\d{2,5})?)/gi)];
        if (matches.length) ports.push({ name: 'Game', ports: [...new Set(matches.map((m) => m[1]))].join(', ') });
    }
    return ports;
}

function portsSummary(ports) {
    const values = [...new Set(ports.map((p) => p.ports))];
    if (!values.length) return '';
    let summary = values.slice(0, 4).join(', ');
    if (values.length > 4) summary += ` +${values.length - 4}`;
    return summary;
}

// Match the official library's runtime facet: one primary runtime per egg,
// derived from the Docker image repo:tag (not from the install script, which
// would tag almost every game as both SteamCMD and Linux). Works on both the
// upstream ghcr.io references and pterodactyl-china's domestic mirrors.
function imageParts(ref) {
    const m = str(ref).match(/([a-z0-9_.-]+):([a-z0-9_.-]+)$/i);
    return m ? { repo: m[1].toLowerCase(), tag: m[2].toLowerCase() } : null;
}

function deriveRuntimes(dockerImages) {
    for (const image of dockerImages) {
        const p = imageParts(image.image) || imageParts(image.label);
        if (!p) continue;
        const { repo, tag } = p;
        if (repo === 'steamcmd') return ['SteamCMD'];
        if (/^wine_/.test(tag)) return ['Wine'];
        if (tag === 'box64') return ['Box64'];
        if (/^rust_/.test(tag) || (repo === 'games' && tag === 'rust')) return ['Rust'];
        if (/^java_/.test(tag)) return ['Java'];
        if (/^nodejs_/.test(tag)) return ['Node.js'];
        if (/^dotnet_/.test(tag) || /^mono_/.test(tag)) return ['.NET'];
        if (/^python_/.test(tag)) return ['Python'];
        if (/^(mariadb|mongodb|postgres|redis|mysql)_/.test(tag)) return ['Database'];
        if (/^erlang_/.test(tag)) return ['Erlang'];
        if (repo === 'games') return ['Game image'];
        if (/^(debian|ubuntu|alpine)/.test(tag)) return ['Linux'];
    }
    return ['Other'];
}

// Official SteamCMD facet: "login" when the STEAM_USER variable is required,
// "anonymous" for eggs that use SteamCMD/Steam app ids, otherwise no facet.
function deriveSteam(egg, variables, installScript, runtimes) {
    const requiredAccount = arr(egg.variables).some((v) =>
        v && /^STEAM_USER$/i.test(str(v.env_variable)) && /^required\b/i.test(str(v.rules)));
    if (requiredAccount) return 'login';
    const envNames = variables.map((v) => v.env_variable.toUpperCase());
    const text = `${installScript} ${envNames.join(' ')}`;
    if (/steamcmd|steam_user|steam_pass|srcds_appid|steam_appid/i.test(text)) return 'anonymous';
    return runtimes.includes('SteamCMD') ? 'anonymous' : null;
}

export function parseEgg(egg, context = {}) {
    const startup = str(egg.startup);
    const config = obj(egg.config);
    const scripts = obj(egg.scripts);
    const installation = obj(scripts.installation);
    const installScript = str(installation.script);
    const readme = str(context.readme ?? egg.readme ?? '');
    const dockerImages = parseDockerImages(egg);
    const variables = arr(egg.variables).filter((v) => v && typeof v === 'object').map((v) => ({
        name: str(v.name),
        description: str(v.description),
        env_variable: str(v.env_variable),
        default_value: str(v.default_value),
        user_viewable: v.user_viewable !== false,
        user_editable: v.user_editable !== false,
        rules: str(v.rules),
        field_type: str(v.field_type || 'text'),
    }));
    const features = arr(egg.features).filter(Boolean).map((f) => str(f)).map((code) => ({
        code, label: FEATURE_LABELS[code] || code, description: FEATURE_DESCRIPTIONS[code] || '',
    }));
    const configFiles = jsonField(config.files);
    const startupConfig = jsonField(config.startup);
    const ports = parsePorts(readme, configFiles, startup);
    const runtimes = deriveRuntimes(dockerImages);
    const runtimeLabels = collapseRuntimeRanges([...new Set(dockerImages.flatMap((i) => {
        const ref = str(i.image);
        const source = ref.includes('/') || ref.includes(':') ? imageLabel(ref) : str(i.label);
        return source.split(',').map((p) => p.trim()).filter(Boolean);
    }))]).slice(0, 3);

    const name = str(egg.name || context.name || 'Untitled egg');
    const slug = str(context.slug);
    const filename = str(context.filename || `egg-${slug}.json`);
    const steamApp = readme.match(/store\.steampowered\.com\/app\/(\d+)/i)?.[1]
        || variables.find((v) => v.env_variable.toUpperCase() === 'SRCDS_APPID' && /^\d{4,9}$/.test(v.default_value))?.default_value
        || installScript.match(/SRCDS_APPID[^\d]*(\d{4,9})/i)?.[1]
        || null;
    const steam = deriveSteam(egg, variables, installScript, runtimes);

    const spec = {
        slug,
        name,
        description: str(egg.description || context.description || ''),
        author: str(egg.author || ''),
        exported_at: str(egg.exported_at || ''),
        filename,
        source_path: str(context.source_path || ''),
        display_path: str(context.display_path || context.source_path || ''),
        source_url: str(context.source_url || ''),
        download_url: str(context.download_url || ''),
        issue_url: str(context.issue_url || ''),
        docker_images: dockerImages,
        runtime_labels: runtimeLabels.length ? runtimeLabels : runtimes,
        runtimes,
        steam,
        steam_app: steamApp,
        installer_image: str(installation.container || ''),
        install_entrypoint: str(installation.entrypoint || 'bash'),
        install_script: installScript,
        install_script_lines: installScript ? installScript.split('\n').length : 0,
        features,
        startup,
        stop: stripAnsi(config.stop || ''),
        done: stripAnsi(startupConfig.done || ''),
        config_files: configFiles,
        logs: jsonField(config.logs),
        file_denylist: arr(egg.file_denylist),
        variables,
        ports,
        ports_summary: portsSummary(ports),
        readme,
        changes: Array.isArray(context.changes) ? context.changes : [],
        changes_url: str(context.changes_url || ''),
        updated_at: str(context.updated_at || egg.exported_at || ''),
        size: str(context.size || ''),
    };

    spec.search_text = [
        name, spec.source_path, spec.description, filename,
        ...spec.runtime_labels, ...runtimes, spec.ports_summary,
        spec.installer_image, ...dockerImages.map((i) => i.image),
        ...variables.map((v) => v.env_variable), startup,
    ].join(' ').toLowerCase();

    return spec;
}
