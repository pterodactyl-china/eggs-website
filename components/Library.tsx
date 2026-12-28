'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';
import type { EggSummary, EggsMeta } from '@/lib/types';

const FACET_BTN = 'inline-flex min-h-9 items-center gap-2 rounded-md border px-2.5 text-ui-sm transition-colors aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-white border-hairline text-fg-muted hover:border-hairline-strong hover:text-white lg:justify-between';
const LAMP = { games: '#34d399', applications: '#a78bfa', generic: '#f5a524' } as const;

function formatDate(value: string): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime())
        ? value.slice(0, 10)
        : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

type State = { q: string; category: Set<string>; runtime: Set<string>; steam: Set<string>; sort: 'name' | 'updated' };

export function Library({ items, meta, category, limit = 0 }: {
    items: EggSummary[];
    meta: EggsMeta;
    category?: string;
    limit?: number;
}) {
    const [state, setState] = useState<State>({
        q: '', category: new Set(category ? [category] : []), runtime: new Set(), steam: new Set(), sort: 'name',
    });
    const [showAll, setShowAll] = useState(false);
    const [facetsOpen, setFacetsOpen] = useState(false);

    // Restore the exact official URL query state after hydration.
    useEffect(() => {
        const g = new URLSearchParams(location.search);
        setState((prev) => ({
            q: g.get('q') ?? '',
            category: category ? new Set([category]) : new Set(g.getAll('category')),
            runtime: new Set(g.getAll('runtime')),
            steam: new Set(g.getAll('steam')),
            sort: g.get('sort') === 'updated' ? 'updated' : 'name',
        }));
    }, [category]);

    const only = useMemo(() => {
        const key = (value: string) => value;
        return {
            category: meta.category_counts.filter((c) => !category || c.value === category).map((c) => ({ ...c, label: t(`category_${c.value}` as 'category_games') })),
            runtime: meta.runtime_counts.filter((c) => items.some((i) => i.runtimes.includes(c.value))).map((c) => ({ ...c, label: key(c.value) })),
        };
    }, [meta, category, items]);

    const steamCounts = useMemo(() => ({
        login: items.filter((i) => i.steam === 'login').length,
        steam: items.filter((i) => i.steam === 'steam').length,
    }), [items]);

    // Fold punctuation to spaces so "Operation: Harsh Doorstop" matches the
    // localized name, its English name_en and the ASCII slug alike.
    const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const dataText = useMemo(() => {
        const map = new Map<string, string>();
        for (const item of items) map.set(item.slug, normalize(item.data_text));
        return map;
    }, [items]);

    const matches = (item: EggSummary): boolean => {
        const terms = normalize(state.q).split(/\s+/).filter(Boolean);
        const haystack = dataText.get(item.slug) ?? '';
        const runtimes = item.data_runtimes.split('|');
        const steamOk = !state.steam.size
            || (state.steam.has('login') && item.steam === 'login')
            || (state.steam.has('anonymous') && item.steam === 'steam');
        return (!state.category.size || state.category.has(item.category))
            && (!state.runtime.size || runtimes.some((r) => state.runtime.has(r)))
            && steamOk
            && terms.every((term) => haystack.includes(term));
    };

    const sorted = useMemo(() => {
        const base = state.sort === 'updated'
            ? [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
            : items;
        return base;
    }, [items, state.sort]);

    const filtered = useMemo(() => sorted.filter(matches), [sorted, state]);
    const visible = showAll || !limit ? filtered : filtered.slice(0, limit);

    // Sync filter state to the URL just like the official Library script.
    useEffect(() => {
        const u = new URLSearchParams();
        if (state.q) u.set('q', state.q);
        for (const key of ['category', 'runtime', 'steam'] as const) {
            for (const value of state[key]) {
                if (key === 'category' && value === category) continue;
                u.append(key, value);
            }
        }
        if (state.sort !== 'name') u.set('sort', state.sort);
        const qs = u.toString();
        history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
    }, [state, category]);

    const toggle = (facet: 'category' | 'runtime' | 'steam', value: string) => {
        setState((prev) => {
            const next = new Set(prev[facet]);
            if (next.has(value)) next.delete(value); else next.add(value);
            return { ...prev, [facet]: next };
        });
    };

    const clear = () => {
        setState((prev) => ({
            q: '', category: category ? new Set([category]) : new Set(), runtime: new Set(), steam: new Set(), sort: prev.sort,
        }));
    };

    const activeCount = (category ? 0 : state.category.size) + state.runtime.size + state.steam.size;
    const clearVisible = activeCount + (state.q ? 1 : 0) > 0;

    return (
        <section id={category ? undefined : 'library'} className="wrapper rail-ticks border-t" data-library data-limit={limit}>
            {!category && <h2 className="sr-only">{t('library_title')}</h2>}
            <div>
                <div className="flex flex-wrap items-center gap-3 border-b border-hairline px-gutter py-4 sm:px-gutter-lg">
                    <label className="flex min-h-11 min-w-0 flex-1 basis-64 items-center gap-3 rounded-lg border border-hairline-strong bg-surface px-3 transition-colors focus-within:border-fg-ghost focus-within:bg-surface-raised lg:max-w-md">
                        <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                        <span className="sr-only">{t('filter_eggs')}</span>
                        <input
                            type="search"
                            autoComplete="off"
                            spellCheck={false}
                            value={state.q}
                            onChange={(e) => setState((prev) => ({ ...prev, q: e.target.value.trim() }))}
                            placeholder={t('filter_eggs_count', { n: items.length })}
                            data-filter-input
                            className="w-full min-w-0 bg-transparent text-ui font-normal text-white outline-none placeholder:text-fg-faint [&::-webkit-search-cancel-button]:hidden"
                        />
                    </label>

                    <button type="button" aria-expanded={facetsOpen}
                        onClick={() => setFacetsOpen((v) => !v)}
                        className="inline-flex min-h-9 items-center gap-2 rounded-md border border-hairline px-2.5 text-ui-sm text-fg-muted transition-colors aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-white hover:border-hairline-strong hover:text-white lg:hidden"
                        data-facets-toggle>
                        {t('filters')} <span className="font-mono text-mono-sm text-fg-faint" data-facets-active>{activeCount || ''}</span>
                    </button>

                    <p className="font-mono text-mono-sm text-fg-faint lg:ml-auto" aria-live="polite">
                        <span className="text-fg-strong" data-count>{filtered.length}</span> {t('of')} {items.length}
                    </p>

                    <div className="flex rounded-lg border border-hairline-strong p-0.5" role="group" aria-label={t('label_order')}>
                        <button type="button"
                            aria-pressed={state.sort === 'name'} data-sort="name"
                            onClick={() => setState((prev) => ({ ...prev, sort: 'name' }))}
                            className="min-h-9 rounded-md px-3 text-ui-sm text-fg-subtle transition-colors aria-pressed:bg-surface-raised aria-pressed:text-white">
                            {t('sort_name')}
                        </button>
                        <button type="button"
                            aria-pressed={state.sort === 'updated'} data-sort="updated"
                            onClick={() => setState((prev) => ({ ...prev, sort: 'updated' }))}
                            className="min-h-9 rounded-md px-3 text-ui-sm text-fg-subtle transition-colors aria-pressed:bg-surface-raised aria-pressed:text-white">
                            {t('sort_updated')}
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[15rem_minmax(0,1fr)]">
                    <aside className={`${facetsOpen ? '' : 'hidden'} border-b border-hairline px-gutter py-5 sm:px-gutter-lg lg:block lg:border-r lg:border-b-0 lg:px-6 lg:py-6`} data-facets>
                        {!category && (
                            <fieldset className="mb-7">
                                <legend className="mb-3 text-ui-sm text-fg-faint">{t('facet_type')}</legend>
                                <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
                                    {only.category.map((c) => (
                                        <button key={c.value} type="button" data-facet="category" data-value={c.value}
                                            aria-pressed={state.category.has(c.value)}
                                            onClick={() => toggle('category', c.value)} className={FACET_BTN}>
                                            <span className="flex items-center gap-2">
                                                <span className="status-dot is-lit" style={{ '--lamp': LAMP[c.value as keyof typeof LAMP] } as React.CSSProperties} aria-hidden="true" />
                                                {c.label}
                                            </span>
                                            <span className="font-mono text-mono-sm text-fg-faint">{c.count}</span>
                                        </button>
                                    ))}
                                </div>
                            </fieldset>
                        )}

                        <fieldset className="mb-7">
                            <legend className="mb-3 text-ui-sm text-fg-faint">{t('facet_runtime')}</legend>
                            <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
                                {only.runtime.map((c) => (
                                    <button key={c.value} type="button" data-facet="runtime" data-value={c.value}
                                        aria-pressed={state.runtime.has(c.value)}
                                        onClick={() => toggle('runtime', c.value)} className={FACET_BTN}>
                                        {c.label}
                                        <span className="font-mono text-mono-sm text-fg-faint">{c.count}</span>
                                    </button>
                                ))}
                            </div>
                        </fieldset>

                        <fieldset>
                            <legend className="mb-3 text-ui-sm text-fg-faint">{t('facet_steam')}</legend>
                            <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
                                <button type="button" data-facet="steam" data-value="login"
                                    aria-pressed={state.steam.has('login')}
                                    onClick={() => toggle('steam', 'login')} className={FACET_BTN}>
                                    {t('steam_login')}
                                    <span className="font-mono text-mono-sm text-fg-faint">{steamCounts.login}</span>
                                </button>
                                <button type="button" data-facet="steam" data-value="anonymous"
                                    aria-pressed={state.steam.has('anonymous')}
                                    onClick={() => toggle('steam', 'anonymous')} className={FACET_BTN}>
                                    {t('steam_anonymous')}
                                    <span className="font-mono text-mono-sm text-fg-faint">{steamCounts.steam}</span>
                                </button>
                            </div>
                        </fieldset>

                        <button type="button" data-clear onClick={clear}
                            className={`${clearVisible ? '' : 'hidden'} mt-7 min-h-9 text-ui-sm text-fg-subtle underline decoration-fg-dim underline-offset-4 hover:text-white hover:decoration-accent`}>
                            {t('clear_filters')}
                        </button>
                    </aside>

                    <div className="min-w-0">
                        <div className="hidden grid-cols-[minmax(0,1fr)_13rem_9rem_6rem] gap-x-8 border-b border-hairline px-gutter-lg py-2.5 pr-20 font-mono text-mono-xs text-fg-faint lg:grid">
                            <span>{t('col_egg')}</span>
                            <span>{t('col_runtime')}</span>
                            <span>{t('col_ports')}</span>
                            <span>{t('col_updated')}</span>
                        </div>

                        <ul data-egg-list>
                            {visible.map((item) => (
                                <li key={item.slug} className="group/row relative border-b border-hairline last:border-b-0"
                                    data-egg-row
                                    data-category={item.category}
                                    data-runtimes={item.data_runtimes}
                                    data-steam={item.steam || undefined}
                                    data-name={item.name.toLowerCase()}
                                    data-updated={item.updated_at}
                                    data-text={item.data_text}>
                                    <a href={siteHref(`/egg/${item.slug}/`)}
                                        className="grid gap-x-8 gap-y-1.5 px-gutter py-3.5 pr-16 transition-colors hover:bg-surface sm:px-gutter-lg sm:pr-20 lg:grid-cols-[minmax(0,1fr)_13rem_9rem_6rem] lg:items-center">
                                        <span className="min-w-0">
                                            <span className="flex min-w-0 items-baseline gap-3">
                                                <span className="min-w-0 flex-1 truncate font-display text-entry text-white">{item.name}</span>
                                                <span className="hidden min-w-0 flex-1 truncate font-mono text-mono-sm text-fg-faint sm:inline">{item.display_path || item.source_path}</span>
                                            </span>
                                            <span className="mt-1 line-clamp-1 truncate text-note text-fg-subtle">{item.description}</span>
                                        </span>
                                        <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 font-mono text-mono-sm lg:contents">
                                            <span className="text-fg-muted lg:truncate">
                                                {item.runtime_labels.slice(0, 2).join(', ')}
                                                {item.steam === 'login' && <span className="ml-2 text-yellow">{t('steam_login_label')}</span>}
                                            </span>
                                            <span className="text-fg-subtle lg:truncate">{item.ports_summary}</span>
                                        </span>
                                        <time dateTime={item.updated_at} className="hidden font-mono text-mono-sm text-fg-faint lg:block">
                                            {formatDate(item.updated_at)}
                                        </time>
                                    </a>
                                    <button type="button"
                                        className="absolute top-1/2 right-3 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-fg-ghost transition-colors hover:bg-surface-raised hover:text-white sm:right-5"
                                        data-download={item.download_url}
                                        data-filename={item.filename}
                                        data-github-raw={item.source_url.replace('/blob/', '/raw/')}
                                        aria-label={t('aria_download', { name: item.name })}
                                        title={t('aria_download_file', { filename: item.filename })}>
                                        <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>

                        {filtered.length > 0 && visible.length < filtered.length && (
                            <div className="border-t border-hairline px-gutter py-6 sm:px-gutter-lg" data-more>
                                <button type="button" data-show-all
                                    onClick={() => setShowAll(true)}
                                    className="btn btn-ghost">
                                    {t('show_all_count', { n: filtered.length })}
                                </button>
                            </div>
                        )}

                        <div className={`${filtered.length ? 'hidden' : ''} px-gutter py-10 sm:px-gutter-lg`} data-empty>
                            <p className="text-body text-fg-subtle">{t('empty_filters')}</p>
                            <div className="mt-4 flex flex-wrap gap-3">
                                <button type="button" data-clear onClick={clear} className="btn btn-ghost">
                                    {t('clear_filters')}
                                </button>
                                <a href={siteHref('/request/')} className="btn btn-ghost">
                                    {t('request_an_egg')}
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
