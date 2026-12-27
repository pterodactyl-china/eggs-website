const pages = process.env.PAGES_BUILD === '1';
// Served at the root of eggs.pterodactyl.top; PAGES_BASE_PATH is only for
// local sub-path previews.
const basePath = process.env.PAGES_BASE_PATH ?? '';

const config = {
    reactStrictMode: true,
    output: pages ? 'export' : 'standalone',
    trailingSlash: pages,
    basePath,
    images: { unoptimized: true },
};

export default config;
