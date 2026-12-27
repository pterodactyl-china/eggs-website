// GitHub download source selection and auto-probing for the static egg site.
// The mirror list mirrors documentation/components/docs/github-download.tsx.
'use client';

export interface GithubMirrorOption {
    id: string;
    label: string;
    /** Mirror base URL, e.g. https://ghfast.top. Empty string means direct GitHub. */
    base: string;
}

export const GITHUB_MIRRORS: GithubMirrorOption[] = [
    { id: 'auto', label: '自动选择', base: '' },
    { id: 'direct', label: 'GitHub 直连', base: '' },
    { id: 'ghfast.top', label: 'ghfast.top', base: 'https://ghfast.top' },
    { id: 'ghproxy.net', label: 'ghproxy.net', base: 'https://ghproxy.net' },
    { id: 'gh-proxy.com', label: 'gh-proxy.com', base: 'https://gh-proxy.com' },
    { id: 'github.chenc.dev', label: 'github.chenc.dev', base: 'https://github.chenc.dev' },
    { id: 'fastgit.cc', label: 'fastgit.cc', base: 'https://fastgit.cc' },
    { id: 'gh.noki.icu', label: 'gh.noki.icu', base: 'https://gh.noki.icu' },
    { id: 'cors.isteed.cc', label: 'cors.isteed.cc', base: 'https://cors.isteed.cc' },
    { id: 'gh-proxy.org', label: 'gh-proxy.org', base: 'https://gh-proxy.org' },
    { id: 'githubproxy.gohj99.site', label: 'githubproxy.gohj99.site', base: 'https://githubproxy.gohj99.site' },
    { id: 'github.xxlab.tech', label: 'github.xxlab.tech', base: 'https://github.xxlab.tech' },
];

const CHOICE_KEY = 'eggs:github-mirror';
const AUTO_KEY = 'eggs:github-mirror-auto';
const CHANGE_EVENT = 'eggs:mirror-change';
const PROBE_URL = 'https://raw.githubusercontent.com/pterodactyl-china/game-eggs/main/README.md';
const AUTO_TTL = 10 * 60 * 1000;
const PROBE_TIMEOUT = 4000;
// Resolved once per page load so multiple components sharing the auto choice
// do not each advance the rotation.
let sessionAutoBase: string | null = null;

export function getMirrorChoice(): string {
    if (typeof window === 'undefined') return 'auto';
    const saved = window.localStorage.getItem(CHOICE_KEY) || 'auto';
    return GITHUB_MIRRORS.some((m) => m.id === saved) ? saved : 'auto';
}

export function setMirrorChoice(id: string): void {
    if (typeof window === 'undefined') return;
    sessionAutoBase = null;
    window.localStorage.setItem(CHOICE_KEY, id);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { id } }));
}

export function subscribeMirrorChange(fn: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(CHANGE_EVENT, fn);
    return () => window.removeEventListener(CHANGE_EVENT, fn);
}

/** Prefix any github.com / raw.githubusercontent.com URL with the chosen mirror. */
export function applyGithubMirror(url: string, base: string): string {
    if (!base) return url;
    if (/^https?:\/\/(github\.com|raw\.githubusercontent\.com)\//.test(url)) {
        return `${base.replace(/\/$/, '')}/${url}`;
    }
    return url;
}

async function probe(base: string, signal: AbortSignal): Promise<boolean> {
    const url = applyGithubMirror(PROBE_URL, base);
    try {
        await fetch(url, { mode: 'no-cors', cache: 'no-store', signal });
        return true;
    } catch {
        return false;
    }
}

/** Race all mirrors and return every reachable base in arrival order. */
async function probeAll(): Promise<string[]> {
    const candidates = GITHUB_MIRRORS.filter((m) => m.base);
    if (!candidates.length) return [];
    const controller = new AbortController();
    return new Promise<string[]>((resolve) => {
        const arrived: string[] = [];
        let settled = false;
        let remaining = candidates.length;
        const finish = () => {
            if (settled) return;
            settled = true;
            controller.abort();
            resolve(arrived);
        };
        for (const m of candidates) {
            void probe(m.base, controller.signal).then((ok) => {
                if (ok) arrived.push(m.base);
                if (--remaining === 0) finish();
            });
        }
        window.setTimeout(finish, PROBE_TIMEOUT);
    });
}

interface AutoCache {
    order: string[];
    index: number;
    at: number;
}

/**
 * Auto mode probes the reachable mirrors once, then rotates to the next
 * reachable one on each page load (so refreshing visibly switches source).
 * When no mirror responds it falls back to direct GitHub.
 */
export async function resolveMirrorBase(): Promise<string> {
    if (typeof window === 'undefined') return '';
    const choice = getMirrorChoice();
    if (choice !== 'auto') {
        return GITHUB_MIRRORS.find((m) => m.id === choice)?.base ?? '';
    }
    if (sessionAutoBase !== null) return sessionAutoBase;

    let cached: AutoCache | null = null;
    try {
        cached = JSON.parse(window.localStorage.getItem(AUTO_KEY) || 'null');
    } catch {
        // ignore invalid cache
    }
    let base = '';
    if (cached && Array.isArray(cached.order) && cached.order.length
        && typeof cached.index === 'number' && typeof cached.at === 'number'
        && Date.now() - cached.at < AUTO_TTL) {
        const nextIndex = (cached.index + 1) % cached.order.length;
        base = cached.order[nextIndex];
        try {
            window.localStorage.setItem(AUTO_KEY, JSON.stringify({ ...cached, index: nextIndex }));
        } catch {
            // ignore storage errors
        }
    } else {
        const order = await probeAll();
        base = order[0] || '';
        try {
            window.localStorage.setItem(AUTO_KEY, JSON.stringify({ order, index: 0, at: Date.now() }));
        } catch {
            // ignore storage errors
        }
    }
    sessionAutoBase = base;
    return base;
}
