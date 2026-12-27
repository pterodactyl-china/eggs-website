import type { Metadata } from 'next';
import { Library } from '@/components/Library';
import indexData from '@/data/index.json';
import metaData from '@/data/meta.json';
import { t } from '@/lib/i18n';
import { SITE_URL, siteHref } from '@/lib/site';
import type { EggSummary, EggsMeta } from '@/lib/types';

const allItems = indexData as EggSummary[];
const meta = metaData as EggsMeta;

const CATEGORIES = {
    games: { title: 'cat_games_title', lead: 'cat_games_lead', lamp: '#34d399' },
    applications: { title: 'cat_apps_title', lead: 'cat_apps_lead', lamp: '#a78bfa' },
    generic: { title: 'cat_generic_title', lead: 'cat_generic_lead', lamp: '#f5a524' },
} as const;

type Category = keyof typeof CATEGORIES;

export function generateStaticParams() {
    return Object.keys(CATEGORIES).map((category) => ({ category }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
    const { category } = await params;
    const conf = CATEGORIES[category as Category];
    if (!conf) return { title: t('not_found_title') };
    return {
        title: t(conf.title),
        description: t(conf.lead),
        alternates: { canonical: `${SITE_URL}/eggs/${category}/` },
    };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
    const { category } = await params;
    const conf = CATEGORIES[category as Category];
    if (!conf) {
        return (
            <section className="wrapper pad-section flex min-h-[60vh] flex-col items-center justify-center text-center">
                <p className="font-mono text-mono-md text-fg-faint">404</p>
                <h1 className="mt-3 font-display text-statement text-white">{t('not_found_title')}</h1>
                <p className="mt-2 max-w-measure-sm text-body text-fg-subtle">{t('not_found_desc')}</p>
                <a href={siteHref('/')} className="btn btn-primary mt-6">{t('back_to_library')}</a>
            </section>
        );
    }

    const items = allItems.filter((egg) => egg.category === category);

    return (
        <>
            <section className="wrapper">
                <div className="px-gutter pt-10 pb-8 sm:px-gutter-lg sm:pt-12">
                    <nav aria-label="Breadcrumb" className="font-mono text-mono-md text-fg-dim">
                        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <li className="flex items-center gap-2">
                                <a href={siteHref('/')} className="text-fg-subtle transition-colors hover:text-white">{t('crumb_eggs')}</a>
                            </li>
                            <li className="flex items-center gap-2">
                                <span aria-hidden="true">/</span>
                                <span className="text-fg-strong" aria-current="page">{t(conf.title)}</span>
                            </li>
                        </ol>
                    </nav>
                    <h1 className="mt-6 flex items-center gap-3 font-display text-headline">
                        <span className="size-3 shrink-0 rounded-[3px]" style={{ background: conf.lamp }} aria-hidden="true" />
                        {t(conf.title)}
                    </h1>
                    <p className="mt-4 max-w-measure text-lead text-fg-muted">{t(conf.lead)}</p>
                </div>
            </section>

            <Library items={items} meta={meta} category={category} limit={0} />
        </>
    );
}
