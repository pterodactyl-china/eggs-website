'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Container, CornerDownLeft, Egg, EthernetPort, LoaderCircle, Package, Search, TextSearch, Variable, X,
} from 'lucide-react';
import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';
import type { EggsMeta } from '@/lib/types';

interface SearchDoc {
    id: string;
    type: 'page' | 'heading' | 'text';
    content: string;
    breadcrumbs?: string[];
    tags?: string[];
    keywords?: string;
    url: string;
}

// Fold punctuation/underscores/hyphens to spaces so an English query like
// "Operation: Harsh Doorstop" still matches `Operation Harsh Doorstop` and the
// slug `games-operation-harsh-doorstop`.
function normalize(text: string): string {
    return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function haystackOf(doc: SearchDoc): string {
    return normalize([doc.content, ...(doc.breadcrumbs ?? []), ...(doc.tags ?? []), doc.keywords ?? '', doc.url].join(' '));
}

function matchesTerm(haystack: string, term: string): boolean {
    if (haystack.includes(term)) return true;
    // Chinese has no spaces: fall back to 2-character n-grams so a phrase like
    // "我的世界服务器" still matches a document containing "我的世界".
    if (!/[\u4e00-\u9fff]/.test(term)) return false;
    const chars = [...term].filter((c) => /[\u4e00-\u9fff]/.test(c));
    if (chars.length < 2) return false;
    const bigrams: string[] = [];
    for (let i = 0; i < chars.length - 1; i++) bigrams.push(chars[i] + chars[i + 1]);
    const hits = bigrams.filter((b) => haystack.includes(b)).length;
    return hits >= Math.ceil(bigrams.length * 0.6);
}

declare global {
    interface Window {
        __eggsSearch?: boolean;
    }
}

const SHELF = [
    { value: undefined, label: t('shelf_all') },
    { value: 'games', label: t('category_games') },
    { value: 'applications', label: t('category_applications') },
    { value: 'generic', label: t('category_generic') },
] as const;

function kindOf(doc: SearchDoc) {
    const hash = doc.url.split('#')[1] ?? '';
    if (doc.type === 'page') return { icon: Egg, label: t('label_egg') };
    if (hash.startsWith('var-')) return { icon: Variable, label: t('label_variable') };
    if (hash.startsWith('port-')) return { icon: EthernetPort, label: t('label_port') };
    if (hash.startsWith('image-')) return { icon: Container, label: t('label_image') };
    if (hash === 'install') return { icon: Package, label: t('label_install') };
    return { icon: TextSearch, label: t('label_text') };
}

function highlight(text: string, terms: string[]) {
    if (!terms.length) return text;
    const escaped = terms.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'gi'));
    return parts.map((part, i) => terms.some((x) => part.toLowerCase() === x.toLowerCase())
        ? <mark key={i}>{part}</mark> : part);
}

export function SearchDialog({ recent }: { recent: EggsMeta['recent'] }) {
    const [open, setOpen] = useState(false);
    const [shelf, setShelf] = useState<string | undefined>(undefined);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const [docs, setDocs] = useState<SearchDoc[] | null>(null);
    const [error, setError] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const previousFocus = useRef<Element | null>(null);
    const listId = 'eggs-search-list';

    const load = useCallback(() => {
        if (docs) return;
        fetch(siteHref('/data/search.json'))
            .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
            .then((d: SearchDoc[]) => setDocs(d))
            .catch(() => setError(true));
    }, [docs]);

    const openDialog = useCallback(() => {
        previousFocus.current = document.activeElement;
        window.__eggsSearch = false;
        setOpen(true);
        load();
    }, [load]);

    const close = useCallback(() => {
        setOpen(false);
        (previousFocus.current as HTMLElement | null)?.focus?.();
    }, []);

    useEffect(() => {
        if (window.__eggsSearch) openDialog();
        window.addEventListener('eggs:search', openDialog);
        return () => window.removeEventListener('eggs:search', openDialog);
    }, [openDialog]);

    useEffect(() => {
        if (!open) return;
        const overflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        inputRef.current?.focus();
        inputRef.current?.select();
        return () => { document.documentElement.style.overflow = overflow; };
    }, [open]);

    const terms = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);

    const results = useMemo(() => {
        if (!terms.length) {
            return recent.map((r) => ({
                id: r.url, url: r.url, type: 'page' as const, content: r.name, breadcrumbs: [r.path],
            }));
        }
        const source = docs ?? [];
        const scored = source
            .filter((d) => !shelf || d.tags?.includes(shelf))
            .map((doc) => ({ doc, haystack: haystackOf(doc) }))
            .filter(({ haystack }) => terms.every((term) => matchesTerm(haystack, term)))
            .map(({ doc, haystack }) => {
                const lower = normalize(doc.content);
                const score = (doc.type === 'page' ? 100 : 0)
                    + (lower === normalize(query) ? 50 : 0)
                    + (lower.startsWith(terms[0]) ? 20 : 0)
                    + (haystack.includes(terms[0]) && !lower.includes(terms[0]) ? 10 : 0)
                    - Math.min(lower.length, 200) / 20;
                return { doc, score };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, 40)
            .map((x) => x.doc);
        return scored;
    }, [terms, docs, shelf, recent, query]);

    useEffect(() => setActive(0), [results]);
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const go = (url?: string) => {
        if (!url) return;
        setOpen(false);
        window.location.href = siteHref(url);
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((v) => results.length ? (v + 1) % results.length : 0); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((v) => results.length ? (v - 1 + results.length) % results.length : 0); }
        else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); go(results[active]?.url); }
    };

    if (!open) return null;
    const q = query.trim();
    const noMatch = Boolean(q) && docs !== null && !error && results.length === 0;

    return (
        <div className="fixed inset-0 z-60" onKeyDown={onKeyDown}>
            <div className="absolute inset-0 bg-black/75" onClick={close} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-label={t('search_aria')}
                className="figure-card absolute inset-x-3 top-3 mx-auto flex max-h-[min(40rem,calc(100dvh-1.5rem))] max-w-2xl flex-col overflow-hidden bg-surface-flat! backdrop-blur-none! sm:top-[12vh] sm:max-h-[min(40rem,76vh)]">
                <div className="flex shrink-0 items-center gap-3 border-b border-hairline px-4">
                    {docs === null && !error
                        ? <LoaderCircle className="size-4 shrink-0 animate-spin text-fg-faint motion-reduce:animate-none" strokeWidth={1.75} aria-hidden="true" />
                        : <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />}
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
                        aria-label={t('search_aria')}
                        placeholder={t('search_placeholder')}
                        autoComplete="off"
                        spellCheck={false}
                        className="min-h-14 w-full min-w-0 bg-transparent text-lead text-white outline-none placeholder:text-fg-faint"
                    />
                    <button type="button" onClick={close} aria-label={t('close_search')}
                        className="btn btn-ghost min-h-8 shrink-0 px-2 font-mono text-mono-xs text-fg-faint">
                        <span className="hidden sm:inline">Esc</span>
                        <X className="size-4 sm:hidden" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                </div>

                <div role="group" aria-label={t('search_shelf')} className="flex shrink-0 gap-1 overflow-x-auto border-b border-hairline px-2 [scrollbar-width:none]">
                    {SHELF.map((item) => (
                        <button key={item.label} type="button" aria-pressed={shelf === item.value}
                            onClick={() => { setShelf(item.value); inputRef.current?.focus(); }}
                            className={`relative min-h-10 shrink-0 px-3 text-ui-sm transition-colors ${shelf === item.value ? 'text-white' : 'text-fg-faint hover:text-fg-strong'}`}>
                            {item.label}
                            {shelf === item.value && <span className="absolute inset-x-3 bottom-0 h-px bg-accent" aria-hidden="true" />}
                        </button>
                    ))}
                </div>

                <ul ref={listRef} id={listId} role="listbox" aria-label={q ? t('search_results') : t('recently_updated')}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
                    {!q && results.length > 0 && (
                        <li className="px-4 pt-1 pb-2 text-ui-sm text-fg-faint" role="presentation">{t('recently_updated')}</li>
                    )}
                    {results.map((doc, i) => {
                        const { icon: Icon, label } = kindOf(doc);
                        const isPage = doc.type === 'page';
                        return (
                            <li key={`${doc.id}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active} data-index={i}>
                                <a
                                    href={siteHref(doc.url)}
                                    onMouseMove={() => setActive(i)}
                                    onClick={(e) => {
                                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                                        e.preventDefault();
                                        go(doc.url);
                                    }}
                                    className={['mx-2 flex items-center gap-3 rounded-lg px-3 transition-colors',
                                        isPage ? 'min-h-12 py-2' : 'min-h-10 py-1.5 pl-9',
                                        i === active ? 'bg-surface-raised' : ''].join(' ')}
                                >
                                    <Icon className={`size-4 shrink-0 ${isPage ? 'text-fg-subtle' : 'text-fg-ghost'}`} strokeWidth={1.75} aria-label={label} />
                                    <span className="min-w-0 flex-1">
                                        <span className={`block truncate ${isPage ? 'text-ui text-white' : 'font-mono text-mono-md text-fg-muted'}`}>
                                            {highlight(doc.content, terms)}
                                        </span>
                                        {isPage && doc.breadcrumbs?.length
                                            ? <span className="mt-0.5 block truncate font-mono text-mono-sm text-fg-faint">{doc.breadcrumbs.join(' / ').toLowerCase()}</span>
                                            : null}
                                    </span>
                                    {i === active && <CornerDownLeft className="size-3.5 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />}
                                </a>
                            </li>
                        );
                    })}
                </ul>

                {noMatch && (
                    <p className="border-t border-hairline px-4 py-4 text-note text-fg-subtle">
                        {t('no_eggs_match')} <span className="font-mono text-fg-strong">{q}</span>.{' '}
                        <a href={siteHref('/request/')} className="text-white underline decoration-fg-dim underline-offset-4 hover:decoration-accent">
                            {t('request_an_egg')}
                        </a>
                    </p>
                )}
                {error && <p className="border-t border-hairline px-4 py-4 text-note text-red">{t('search_failed')}</p>}
            </div>
        </div>
    );
}
