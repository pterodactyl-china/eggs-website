import type { Metadata } from 'next';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { codeToHtml } from 'shiki';
import { edgeLight, lightVariant } from '@/kit/core/seed';
import { LightField } from '@/kit/react/LightField';
import { GitHubMark } from '@/kit/react/Marks';
import { StartupEditor } from '@/components/StartupEditor';
import allEggs from '@/data/eggs.json';
import { categoryLabel, t } from '@/lib/i18n';
import { Markdown } from '@/lib/markdown';
import { SITE_URL, siteHref } from '@/lib/site';
import type { EggSpec } from '@/lib/types';

const eggs = allEggs as EggSpec[];
const bySlug = new Map(eggs.map((egg) => [egg.slug, egg]));
const LAMP = '#34d399';

export function generateStaticParams() {
    return eggs.map((egg) => ({ slug: egg.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const egg = bySlug.get(slug);
    if (!egg) return { title: t('not_found_title') };
    return {
        title: egg.name,
        description: egg.description || `${egg.name} — Pterodactyl egg`,
        alternates: { canonical: `${SITE_URL}/egg/${egg.slug}/` },
    };
}

function formatDate(value: string): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime())
        ? value.slice(0, 10)
        : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export default async function EggDetailPage({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const egg = bySlug.get(slug);
    if (!egg) {
        return (
            <section className="wrapper pad-section flex min-h-[60vh] flex-col items-center justify-center text-center">
                <p className="font-mono text-mono-md text-fg-faint">404</p>
                <h1 className="mt-3 font-display text-statement text-white">{t('not_found_title')}</h1>
                <p className="mt-2 max-w-measure-sm text-body text-fg-subtle">{t('not_found_desc')}</p>
                <a href={siteHref('/')} className="btn btn-primary mt-6">{t('back_to_library')}</a>
            </section>
        );
    }

    // Official "Copy URL" copies the raw GitHub egg URL (used for panel import),
    // pointing at our localized fork rather than upstream pterodactyl/*.
    const rawEggUrl = egg.source_url
        .replace(/^https:\/\/github\.com\//, 'https://raw.githubusercontent.com/')
        .replace('/blob/', '/');
    const parts = egg.source_path.split('/');
    const leaf = parts.length > 1 ? parts[parts.length - 2] : parts[0];
    const seed = `${egg.category}-${egg.slug}`;
    const { focus, radius } = edgeLight(seed);
    const variant = lightVariant(seed);
    const portsSummary = egg.ports_summary_short || egg.ports_summary || '—';
    const runtimeSummary = egg.runtime_labels.slice(0, 2).join(', ') || '—';
    const installHtml = await codeToHtml(egg.install_script || '', {
        lang: 'bash',
        themes: { light: 'min-light', dark: 'min-dark' },
    });
    const scriptLang = (egg.install_entrypoint.split('/').pop() || 'bash').split(/\s+/)[0] || 'bash';

    return (
        <article id={egg.slug} data-egg-page data-egg-id={egg.slug} data-egg-name={egg.name} data-egg-category={egg.category}>
            {/* ---- Hero: official 6:5 split ------------------------------- */}
            <section className="wrapper isolate overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
                    <div className="min-w-0 px-gutter pt-10 pb-10 sm:px-gutter-lg sm:pt-12 lg:pb-14">
                        <nav aria-label="Breadcrumb" className="font-mono text-mono-md text-fg-dim">
                            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <li className="flex items-center gap-2">
                                    <a href={siteHref('/')} className="text-fg-subtle transition-colors hover:text-white">{t('crumb_eggs')}</a>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span aria-hidden="true">/</span>
                                    <a href={siteHref(`/eggs/${egg.category}/`)} className="text-fg-subtle transition-colors hover:text-white">{categoryLabel(egg.category)}</a>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span aria-hidden="true">/</span>
                                    <span className="text-fg-strong" aria-current="page">{leaf}</span>
                                </li>
                            </ol>
                        </nav>
                        <h1 className="mt-6 font-display text-headline">{egg.name}</h1>
                        <p className="mt-4 max-w-measure text-lead text-fg-muted">{egg.description}</p>
                    </div>

                    <div className="relative isolate flex items-center justify-center px-gutter pt-4 pb-12 sm:px-gutter-lg lg:py-16">
                        <div className="pointer-events-none absolute -z-10 -inset-x-16 inset-y-0" aria-hidden="true">
                            <LightField mode="glow" color={LAMP} focus={focus} radius={radius} intensity={0.8}
                                angle={-0.55} wash={0.16} {...variant}
                                className="fade-y block size-full" />
                        </div>
                        <div className="figure-card w-full max-w-[30rem] overflow-hidden">
                            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-5">
                                <p className="flex min-w-0 items-center gap-2 font-mono text-mono-md text-fg-strong">
                                    <FileCode2 className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                                    <span className="truncate">{egg.filename}</span>
                                </p>
                                <p className="shrink-0 font-mono text-mono-sm text-fg-faint">
                                    {t('updated')} <time dateTime={egg.updated_at}>{formatDate(egg.updated_at)}</time>
                                </p>
                            </div>
                            <div className="overflow-hidden border-b border-hairline">
                                <dl className="-mt-px -ml-px flex flex-wrap">
                                    <a href="#ports" className="group block min-w-0 flex-1 basis-28 border-t border-l border-hairline px-4 py-3 transition-colors hover:bg-surface-raised sm:px-5">
                                        <dt className="text-ui-sm text-fg-faint group-hover:text-fg-subtle">{t('ports')}</dt>
                                        <dd className="mt-1 truncate font-mono text-mono-md text-white">{portsSummary}</dd>
                                    </a>
                                    <a href="#images" className="group block min-w-0 flex-1 basis-28 border-t border-l border-hairline px-4 py-3 transition-colors hover:bg-surface-raised sm:px-5">
                                        <dt className="text-ui-sm text-fg-faint group-hover:text-fg-subtle">{t('runtime')}</dt>
                                        <dd className="mt-1 truncate font-mono text-mono-md text-white">{runtimeSummary}</dd>
                                    </a>
                                    <a href="#startup" className="group block min-w-0 flex-1 basis-28 border-t border-l border-hairline px-4 py-3 transition-colors hover:bg-surface-raised sm:px-5">
                                        <dt className="text-ui-sm text-fg-faint group-hover:text-fg-subtle">{t('variables')}</dt>
                                        <dd className="mt-1 truncate font-mono text-mono-md text-white">{egg.variables.length}</dd>
                                    </a>
                                </dl>
                            </div>
                            <div className="flex flex-wrap gap-3 px-4 py-4 sm:px-5">
                                <button type="button" data-download={egg.download_url} data-filename={egg.filename}
                                    data-github-raw={egg.source_url.replace('/blob/', '/raw/')}
                                    className="btn btn-primary max-sm:flex-1">
                                    <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                    {t('download_egg')}
                                </button>
                                <button type="button" data-copy-raw={rawEggUrl} className="btn btn-ghost">
                                    <span data-copy-label>{t('copy_url')}</span>
                                </button>
                                <a href={egg.source_url} target="_blank" rel="noopener" aria-label={t('aria_view_source')}
                                    className="btn btn-ghost max-sm:w-11 max-sm:px-0">
                                    <GitHubMark className="size-4" />
                                    <span className="hidden sm:inline">{t('source')}</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ---- Ports / Install / Image / Panel features --------------- */}
            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 gap-px bg-hairline md:grid-cols-2">
                    <div className="flex flex-col gap-px">
                        <div id="ports" className="flex min-w-0 flex-col bg-black pad-cell">
                            <h2 className="font-display text-title">{t('ports')}</h2>
                            <p className="mt-2 text-note text-fg-subtle">{t('ports_intro')}</p>
                            {egg.ports.length ? (
                                <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
                                    {egg.ports.map((p, i) => (
                                        <li key={`${p.name}-${i}`} id={`port-${i}`} className="flex items-center justify-between gap-4 py-2.5 target:bg-surface">
                                            <span className="text-ui text-fg-strong">{p.name}</span>
                                            <span className="font-mono text-mono-md text-white">{p.ports}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="mt-5 text-note text-fg-faint">{t('no_ports')}</p>}
                        </div>

                        <div id="install" className="flex min-w-0 flex-col bg-black pad-cell">
                            <h2 className="font-display text-title">{t('install')}</h2>
                            <dl className="mt-5 divide-y divide-hairline border-y border-hairline">
                                <div className="flex items-center justify-between gap-4 py-2.5">
                                    <dt className="text-ui text-fg-subtle">{t('installer_image')}</dt>
                                    <dd className="min-w-0 truncate font-mono text-mono-sm text-fg-strong" title={egg.installer_image}>{egg.installer_image || '—'}</dd>
                                </div>
                                {egg.steam_app && (
                                    <div className="flex items-center justify-between gap-4 py-2.5">
                                        <dt className="text-ui text-fg-subtle">{t('steam_app')}</dt>
                                        <dd className="font-mono text-mono-sm">
                                            <a href={`https://store.steampowered.com/app/${egg.steam_app}`} target="_blank" rel="noopener"
                                                className="text-fg-strong underline decoration-fg-dim underline-offset-4 hover:text-white hover:decoration-accent">
                                                {egg.steam_app}
                                            </a>
                                        </dd>
                                    </div>
                                )}
                                {egg.steam && (
                                    <div className="flex items-center justify-between gap-4 py-2.5">
                                        <dt className="text-ui text-fg-subtle">{t('steam_login_label')}</dt>
                                        <dd className="font-mono text-mono-sm text-fg-strong">{egg.steam === 'login' ? t('required') : t('not_required')}</dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-4 py-2.5">
                                    <dt className="text-ui text-fg-subtle">{t('install_script')}</dt>
                                    <dd className="font-mono text-mono-sm">
                                        <a href="#install-script" className="text-fg-strong underline decoration-fg-dim underline-offset-4 hover:text-white hover:decoration-accent">
                                            {egg.install_script_lines} {t('lines')}
                                        </a>
                                    </dd>
                                </div>
                            </dl>
                        </div>
                        <div className="flex-1 bg-black" />
                    </div>

                    <div className="flex flex-col gap-px">
                        <div id="images" className="flex min-w-0 flex-col bg-black pad-cell">
                            <h2 className="font-display text-title">{t('image')}</h2>
                            {egg.docker_images.length ? (
                                <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
                                    {egg.docker_images.map((img, i) => (
                                        <li key={`${img.image}-${i}`} id={`image-${i}`} className="flex items-center justify-between gap-4 py-2.5 target:bg-surface">
                                            <span className="min-w-0">
                                                <span className="flex items-center gap-2 text-ui text-fg-strong">{img.label}</span>
                                                <span className="block truncate font-mono text-mono-sm text-fg-subtle" title={img.image}>{img.image}</span>
                                            </span>
                                            <button type="button" data-copy={img.image}
                                                className="shrink-0 rounded-md px-2 py-1.5 font-mono text-mono-sm text-fg-faint transition-colors hover:bg-surface-raised hover:text-white">
                                                <span data-copy-label>{t('copy')}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="mt-5 text-note text-fg-faint">{t('no_images')}</p>}
                        </div>

                        <div id="features" className="flex min-w-0 flex-col bg-black pad-cell">
                            <h2 className="font-display text-title">{t('panel_features')}</h2>
                            {egg.features.length ? (
                                <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
                                    {egg.features.map((f) => (
                                        <li key={f.code} className="py-2.5">
                                            <span className="font-mono text-mono-md text-fg-strong">{f.code}</span>
                                            {f.description && <p className="mt-1 text-note text-fg-subtle">{f.description}</p>}
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="mt-5 text-note text-fg-faint">{t('no_features')}</p>}
                        </div>
                        <div className="flex-1 bg-black" />
                    </div>
                </div>
            </section>

            {/* ---- Startup / variables ----------------------------------- */}
            <section id="startup" className="wrapper rail-ticks overflow-hidden border-t">
                <StartupEditor
                    startup={egg.startup}
                    variables={egg.variables}
                    port={egg.port}
                    intro={
                        <>
                            <h2 className="font-display text-title">{t('startup')}</h2>
                            <p className="mt-3 max-w-measure-sm text-body text-fg-muted">{t('startup_intro')}</p>
                            <p className="mt-3 font-mono text-mono-sm text-fg-faint">{egg.variables.length} {t('variables').toLowerCase()}</p>
                        </>
                    }
                    light={
                        <div className="pointer-events-none absolute -z-10 inset-0" aria-hidden="true">
                            <LightField mode="stream" color={LAMP} focus={[0.62, 0.45]} radius={0.95}
                                intensity={0.6} angle={-0.55} wash={0.07} seed={seed}
                                className="fade-y block size-full" />
                        </div>
                    }
                />
            </section>

            {/* ---- Wings ------------------------------------------------- */}
            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 gap-px bg-hairline lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    <div className="flex min-w-0 flex-col bg-black pad-cell">
                        <h2 className="font-display text-title">{t('wings')}</h2>
                        <dl className="mt-5 divide-y divide-hairline border-y border-hairline">
                            <div className="py-2.5">
                                <dt className="text-ui text-fg-subtle">{t('stop_command')}</dt>
                                <dd className="mt-1 font-mono text-mono-md text-fg-strong">{egg.stop || '—'}</dd>
                            </div>
                            <div className="py-2.5">
                                <dt className="text-ui text-fg-subtle">{t('console_ready')}</dt>
                                <dd className="mt-1 font-mono text-mono-md break-all text-fg-strong">{egg.done || '—'}</dd>
                            </div>
                        </dl>
                    </div>
                    <div className="flex min-w-0 flex-col bg-black pad-cell">
                        <h2 className="font-display text-title">{t('files_wings_edits')}</h2>
                        <p className="mt-2 text-note text-fg-subtle">{t('wings_edits_intro')}</p>
                        <div className="mt-5 space-y-5">
                            {Object.entries(egg.config_files).map(([file, cfg]) => {
                                const c = (cfg && typeof cfg === 'object' ? cfg : {}) as {
                                    parser?: string;
                                    find?: Record<string, unknown>;
                                };
                                const find = c.find && typeof c.find === 'object' ? c.find : {};
                                return (
                                    <div key={file}>
                                        <p className="flex items-baseline justify-between gap-4 font-mono text-mono-md">
                                            <span className="break-all text-white">{file}</span>
                                            <span className="shrink-0 text-fg-faint">{c.parser || 'file'}</span>
                                        </p>
                                        <dl className="mt-2 divide-y divide-hairline border-y border-hairline font-mono text-mono-sm">
                                            {Object.entries(find).map(([key, value]) => (
                                                <div key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 py-2">
                                                    <dt className="break-all text-fg-subtle">{key}</dt>
                                                    <dd className="break-all text-fg-strong">{String(value ?? '')}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>

            {/* ---- Readme / Changes / Problem ---------------------------- */}
            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                    <div className="min-w-0 pad-cell">
                        <h2 className="font-display text-title">{t('readme')}</h2>
                        {egg.readme
                            ? <div className="readme mt-6 max-w-measure"><Markdown source={egg.readme} /></div>
                            : <p className="mt-6 text-note text-fg-faint">{t('no_readme')}</p>}
                    </div>
                    <div className="min-w-0 border-t border-hairline lg:border-t-0 lg:border-l">
                        <div className="pad-cell">
                            <h2 className="font-display text-title">{t('changes')}</h2>
                            <ol className="mt-5 divide-y divide-hairline border-y border-hairline">
                                {egg.changes.length ? egg.changes.map((change) => (
                                    <li key={change.sha} className="py-3">
                                        <a href={change.url} target="_blank" rel="noopener"
                                            className="text-ui text-fg-strong transition-colors hover:text-white">{change.title}</a>
                                        <p className="mt-1 font-mono text-mono-sm text-fg-faint">
                                            <time dateTime={change.time}>{change.date}</time> · {change.author} · {change.short_sha}
                                        </p>
                                    </li>
                                )) : (
                                    <li className="py-3">
                                        <a href={egg.source_url} target="_blank" rel="noopener"
                                            className="text-ui text-fg-strong transition-colors hover:text-white">{egg.filename}</a>
                                        <p className="mt-1 font-mono text-mono-sm text-fg-faint">
                                            <time dateTime={egg.updated_at}>{formatDate(egg.updated_at)}</time> · {egg.source_path}
                                        </p>
                                    </li>
                                )}
                            </ol>
                            <a href={egg.changes_url || egg.source_url.replace('/blob/', '/commits/')} target="_blank" rel="noopener"
                                className="mt-4 inline-flex min-h-9 items-center text-ui-sm text-fg-subtle underline decoration-fg-dim underline-offset-4 hover:text-white hover:decoration-accent">
                                {t('all_changes_github')}
                            </a>
                        </div>
                        <div className="pad-cell border-t border-hairline">
                            <h2 className="font-display text-title">{t('problem_with_egg')}</h2>
                            <p className="mt-2 text-note text-fg-subtle">{t('problem_desc')}</p>
                            <div className="mt-5">
                                <a href={egg.issue_url} target="_blank" rel="noopener" className="btn btn-ghost">
                                    {t('report_an_issue')}
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ---- Install script --------------------------------------- */}
            <section id="install-script" className="wrapper rail-ticks border-t">
                <details className="group">
                    <summary className="flex min-h-16 list-none flex-wrap items-center justify-between gap-x-8 gap-y-2 px-gutter py-5 transition-colors hover:bg-surface sm:px-gutter-lg [&::-webkit-details-marker]:hidden">
                        <span className="flex items-baseline gap-4">
                            <span className="font-display text-title">{t('install_script')}</span>
                            <span className="font-mono text-mono-sm text-fg-faint">{egg.install_script_lines} {t('lines')}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-mono-sm text-fg-faint">
                            <span> {scriptLang} {t('install_script_in')} <span className="text-fg-strong">{egg.installer_image || '—'}</span> </span>
                            <span>下载源：<span data-mirror-active className="text-fg-subtle">自动选择</span></span>
                            <span className="text-fg-subtle group-open:hidden">{t('show')}</span>
                            <span className="hidden text-fg-subtle group-open:inline">{t('hide')}</span>
                        </span>
                    </summary>
                    <div className="border-t border-hairline px-gutter py-6 sm:px-gutter-lg">
                        <script type="application/json" id="install-script-source"
                            dangerouslySetInnerHTML={{ __html: JSON.stringify(egg.install_script).replace(/</g, '\\u003c') }} />
                        <div className="relative">
                            <button type="button" data-copy-install aria-label={t('copy')}
                                style={{ position: 'absolute', right: 8, top: 12, zIndex: 10 }}
                                className="rounded-lg p-1.5 text-fg-subtle transition-colors hover:text-white">
                                <Copy className="size-4" data-copy-icon="idle" />
                                <Check className="size-4" data-copy-icon="done" style={{ display: 'none' }} />
                                <span data-copy-label style={{ display: 'none' }}>{t('copy')}</span>
                            </button>
                            <div className="well" dangerouslySetInnerHTML={{ __html: installHtml }} />
                        </div>
                    </div>
                </details>
            </section>
        </article>
    );
}
