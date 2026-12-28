import type { Metadata } from 'next';
import { Search } from 'lucide-react';
import { SiteFooter } from '@/kit/react/SiteFooter';
import { SiteNav } from '@/kit/react/SiteNav';
import { ClientActions } from '@/components/ClientActions';
import { GithubMirrorSelect } from '@/components/GithubMirrorSelect';
import { SearchDialog } from '@/components/SearchDialog';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import metaData from '@/data/meta.json';
import { LOCALE, t } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import type { EggsMeta } from '@/lib/types';
import './global.css';

const GA_MEASUREMENT_ID = 'G-LJ732YJJ0J';

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: t('site_title'),
        template: `%s - ${t('site_title')}`,
    },
    description: t('site_description'),
    icons: {
        icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }],
        shortcut: '/favicon.svg',
    },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <html lang={LOCALE === 'zh' ? 'zh-CN' : 'en'} suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: "(function(){try{var t=localStorage.getItem('theme')||'system';var d=window.matchMedia('(prefers-color-scheme: dark)').matches;var dark=t==='dark'||(t==='system'&&d);var r=document.documentElement;r.classList.toggle('light',!dark);r.classList.toggle('dark',dark);r.style.colorScheme=dark?'dark':'light';}catch(e){}})();" }} />
                <script async src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} />
                <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(GA_MEASUREMENT_ID)});` }} />
            </head>
            <body className="flex min-h-screen flex-col">
                <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-60 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-ui focus:text-black">
                    {t('skip_content')}
                </a>
                <SiteNav current="eggs" search={
                    <>
                        <div className="hidden xl:block">
                            <button type="button" data-search-open
                                className="flex w-full items-center gap-3 rounded-lg border border-hairline-strong bg-surface text-left transition-colors hover:border-fg-ghost hover:bg-surface-raised min-h-10 px-3 lg:w-64">
                                <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate text-fg-faint text-ui font-normal">{t('search_aria')} {t('nav_eggs')}</span>
                                <span className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                                    <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint" data-mod-key>Ctrl</kbd>
                                    <kbd className="rounded-sm border border-hairline-strong px-1.5 font-mono text-mono-xs text-fg-faint">K</kbd>
                                </span>
                            </button>
                        </div>
                        <button type="button" data-search-open aria-label={`${t('search_aria')} ${t('nav_eggs')}`} className="btn btn-ghost w-11 px-0 xl:hidden">
                            <Search className="size-4 shrink-0 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                    </>
                } actions={<><ThemeSwitch /><GithubMirrorSelect /></>}
                  sheetActions={<><ThemeSwitch visibleOnMobile /><GithubMirrorSelect visibleOnMobile /></>} />
                <main id="main" className="w-full flex-1">
                    {children}
                </main>
                <SiteFooter current="eggs" />
                <SearchDialog recent={(metaData as EggsMeta).recent} />
                <ClientActions />
            </body>
        </html>
    );
}
