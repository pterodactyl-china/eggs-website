import type { Metadata } from 'next';
import { ArrowRight, Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { SITE_URL, siteHref } from '@/lib/site';

export const metadata: Metadata = {
    title: t('request_title'),
    description: t('request_lead'),
    alternates: { canonical: `${SITE_URL}/request/` },
};

const REPOS = [
    {
        label: 'category_games',
        desc: 'request_games_desc',
        lamp: '#34d399',
        href: 'https://github.com/pterodactyl-china/game-eggs/issues',
        display: 'pterodactyl-china/game-eggs/issues',
    },
    {
        label: 'category_applications',
        desc: 'request_apps_desc',
        lamp: '#a78bfa',
        href: 'https://github.com/pterodactyl-china/application-eggs/issues',
        display: 'pterodactyl-china/application-eggs/issues',
    },
    {
        label: 'category_languages',
        desc: 'request_generic_desc',
        lamp: '#f5a524',
        href: 'https://github.com/pterodactyl-china/generic-eggs/issues',
        display: 'pterodactyl-china/generic-eggs/issues',
    },
] as const;

const INCLUDE = [
    { title: 'req_title', desc: 'req_title_desc', code: '[Egg Request]: Name' },
    { title: 'req_what', desc: 'req_what_desc' },
    { title: 'req_website', desc: 'req_website_desc' },
    { title: 'req_install', desc: 'req_install_desc' },
    { title: 'req_use', desc: 'req_use_desc' },
] as const;

const NEXT = ['next_1', 'next_2', 'next_3', 'next_4'] as const;

export default function RequestPage() {
    return (
        <>
            <section className="wrapper">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                    <div className="px-gutter pt-10 pb-10 sm:px-gutter-lg sm:pt-12">
                        <nav aria-label="Breadcrumb" className="font-mono text-mono-md text-fg-dim">
                            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <li className="flex items-center gap-2">
                                    <a href={siteHref('/')} className="text-fg-subtle transition-colors hover:text-white">{t('crumb_eggs')}</a>
                                </li>
                                <li className="flex items-center gap-2">
                                    <span aria-hidden="true">/</span>
                                    <span className="text-fg-strong" aria-current="page">{t('crumb_request')}</span>
                                </li>
                            </ol>
                        </nav>
                        <h1 className="mt-6 font-display text-headline">{t('request_title')}</h1>
                        <p className="mt-4 max-w-measure text-lead text-fg-muted">{t('request_lead')}</p>
                    </div>
                    <div className="flex flex-col justify-center border-t border-hairline px-gutter py-8 sm:px-gutter-lg lg:border-t-0 lg:border-l">
                        <button type="button" data-search-open className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-hairline-strong bg-surface px-4 text-left transition-colors hover:border-fg-ghost hover:bg-surface-raised">
                            <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate text-fg-faint text-lead">{t('search_the_library')}</span>
                            <span className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                                <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint" data-mod-key>Ctrl</kbd>
                                <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint">K</kbd>
                            </span>
                        </button>
                    </div>
                </div>
            </section>

            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 gap-px bg-hairline lg:grid-cols-3">
                    {REPOS.map((repo) => (
                        <a key={repo.label} href={repo.href} target="_blank" rel="noopener"
                            className="group flex flex-col bg-black pad-cell transition-colors hover:bg-surface-raised-flat">
                            <h2 className="flex items-center gap-3 font-display text-title">
                                <span className="status-dot is-lit" style={{ '--lamp': repo.lamp } as React.CSSProperties} aria-hidden="true" />
                                {t(repo.label)}
                            </h2>
                            <p className="mt-3 max-w-measure-sm text-body text-fg-subtle">{t(repo.desc)}</p>
                            <span className="mt-8 flex items-center justify-between gap-4 border-t border-hairline pt-4 font-mono text-mono-md text-fg-subtle group-hover:text-fg-strong">
                                <span className="truncate">{repo.display}</span>
                                <ArrowRight className="size-3.5 shrink-0 text-fg-ghost transition-all group-hover:translate-x-0.5 group-hover:text-accent"
                                    strokeWidth={1.75} aria-hidden="true" />
                            </span>
                        </a>
                    ))}
                </div>
            </section>

            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 lg:grid-cols-2">
                    <div className="pad-cell">
                        <h2 className="font-display text-title">{t('include_info')}</h2>
                        <ol className="mt-6 divide-y divide-hairline border-y border-hairline">
                            {INCLUDE.map((item, i) => (
                                <li key={item.title} className="flex gap-5 py-4">
                                    <span className="w-4 shrink-0 font-mono text-mono-md text-fg-faint">{i + 1}</span>
                                    <div className="min-w-0">
                                        <h3 className="text-ui text-white">{t(item.title)}</h3>
                                        <p className="mt-1 text-note text-fg-subtle">
                                            {t(item.desc)}
                                            {'code' in item && (
                                                <code className="ml-1 rounded-sm bg-surface-raised px-1.5 py-0.5 font-mono text-mono-md break-all text-fg-strong">{item.code}</code>
                                            )}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>
                    <div className="border-t border-hairline pad-cell lg:border-t-0 lg:border-l">
                        <h2 className="font-display text-title">{t('what_next')}</h2>
                        <ol className="mt-6 divide-y divide-hairline border-y border-hairline">
                            {NEXT.map((key, i) => (
                                <li key={key} className="flex gap-5 py-4">
                                    <span className="w-4 shrink-0 font-mono text-mono-md text-fg-faint">{i + 1}</span>
                                    <p className="text-body text-fg-muted">{t(key)}</p>
                                </li>
                            ))}
                        </ol>
                        <h3 className="mt-10 font-display text-entry text-white">{t('make_yourself')}</h3>
                        <p className="mt-2 max-w-measure-sm text-body text-fg-subtle">{t('make_yourself_desc')}</p>
                        <div className="mt-5 flex flex-wrap gap-3">
                            <a href="https://docs.pterodactyl.top/v2/guides/egg-creation/creating-custom-egg" className="btn btn-primary">
                                {t('read_egg_guide')}
                            </a>
                            <a href="https://github.com/pterodactyl-china/game-eggs" target="_blank" rel="noopener" className="btn btn-ghost">
                                {t('open_game_eggs')}
                            </a>
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}
