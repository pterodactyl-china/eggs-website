export const BASE_PATH = process.env.PAGES_BASE_PATH ?? '';
export const SITE_ORIGIN = 'https://eggs.pterodactyl.top';
export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}`;
export const REPO_URL = 'https://github.com/pterodactyl-china/game-eggs';
export const REPO_BRANCH = 'main';

/** Prefix a root-relative static path (e.g. /eggs/.../egg.json) with the Pages base path. */
export function siteHref(path: string): string {
    if (/^(https?:)?\/\//.test(path) || path.startsWith('#')) return path;
    return `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`;
}
