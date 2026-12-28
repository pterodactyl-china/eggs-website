import { Search } from 'lucide-react';
import { LightField } from '@/kit/react/LightField';
import { ImportGuide } from '@/components/ImportGuide';
import { Library } from '@/components/Library';
import indexData from '@/data/index.json';
import metaData from '@/data/meta.json';
import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';
import type { EggSummary, EggsMeta } from '@/lib/types';

const items = indexData as EggSummary[];
const meta = metaData as EggsMeta;

const countOf = (category: string) => meta.category_counts.find((c) => c.value === category)?.count ?? 0;
const LAMP = { games: '#34d399', applications: '#a78bfa', generic: '#f5a524' } as const;

export default function HomePage() {
    return (
        <>
            <section className="wrapper isolate overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                    <div className="px-gutter pt-10 pb-10 sm:px-gutter-lg sm:pt-14 lg:pb-14">
                        <h1 className="font-display text-headline">{t('hero_title')}</h1>
                        <p className="mt-4 max-w-measure-sm text-lead text-fg-muted">{t('hero_lead')}</p>

                        <div className="mt-7 max-w-xl">
                            <button type="button" data-search-open
                                className="flex w-full items-center gap-3 rounded-lg border border-hairline-strong bg-surface text-left transition-colors hover:border-fg-ghost hover:bg-surface-raised min-h-14 px-4">
                                <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate text-fg-faint text-lead">{t('hero_search')}</span>
                                <span className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                                    <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint" data-mod-key>Ctrl</kbd>
                                    <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint">K</kbd>
                                </span>
                            </button>
                        </div>

                        <ul className="mt-4 grid grid-cols-3 gap-px border border-hairline bg-hairline sm:max-w-xl">
                            {(['games', 'applications', 'generic'] as const).map((cat) => (
                                <li key={cat} className="bg-black">
                                    <a href={siteHref(`/eggs/${cat}/`)}
                                        className="group flex min-h-14 flex-col justify-center gap-0.5 px-2.5 transition-colors hover:bg-surface-raised-flat sm:px-4">
                                        <span className="flex items-center gap-2 text-ui-sm text-fg-strong group-hover:text-white sm:text-ui">
                                            <span className="status-dot is-lit" style={{ '--lamp': LAMP[cat] } as React.CSSProperties} aria-hidden="true" />
                                            {t(`category_${cat}`)}
                                        </span>
                                        <span className="font-mono text-mono-sm text-fg-faint">{countOf(cat)}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative isolate flex flex-col justify-center gap-3 px-gutter pb-10 sm:px-gutter-lg lg:py-14 lg:pl-0">
                        <div className="pointer-events-none absolute -z-10 -inset-x-16 -inset-y-10" aria-hidden="true">
                            <LightField
                                mode="glow" color="#3d7bfd" focus={[0.62, 0.42]} radius={0.75}
                                intensity={0.66} angle={-0.55} wash={0.14} seed="eggs" twinkle={0.25}
                                className="fade-y block size-full"
                            />
                        </div>
                        <ImportGuide />
                    </div>
                </div>
            </section>

            <Library items={items} meta={meta} limit={40} />

            <section className="wrapper rail-ticks border-t">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    <div className="pad-cell">
                        <h2 className="font-display text-title">{t('recent_changes')}</h2>
                        <p className="mt-3 max-w-measure-sm text-body text-fg-muted">{t('recent_changes_lead')}</p>
                    </div>
                    <ol className="border-t border-hairline lg:border-t-0 lg:border-l">
                        {meta.recent.map((r) => (
                            <li key={r.url} className="grid gap-x-6 gap-y-1 border-b border-hairline px-gutter py-3.5 last:border-b-0 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:px-gutter-lg">
                                <time dateTime={r.updated_at} className="font-mono text-mono-sm text-fg-faint">{r.date}</time>
                                <div className="min-w-0">
                                    <p className="text-note text-fg-subtle">
                                        <a href={siteHref(r.url)} className="text-ui text-fg-strong hover:text-white">{r.name}</a>
                                    </p>
                                    <a href={r.commit_url || siteHref(r.url)} target={r.commit_url ? '_blank' : undefined} rel={r.commit_url ? 'noopener' : undefined}
                                        className="mt-0.5 block truncate font-mono text-mono-sm text-fg-faint transition-colors hover:text-fg-strong">
                                        {r.commit_title || r.path}
                                    </a>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>
        </>
    );
}
