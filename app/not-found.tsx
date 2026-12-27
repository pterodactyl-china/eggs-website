import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';

export default function NotFound() {
    return (
        <section className="wrapper pad-section flex min-h-[60vh] flex-col items-center justify-center text-center">
            <p className="font-mono text-mono-md text-fg-faint">404</p>
            <h1 className="mt-3 font-display text-statement text-white">{t('not_found_title')}</h1>
            <p className="mt-2 max-w-measure-sm text-body text-fg-subtle">{t('not_found_desc')}</p>
            <a href={siteHref('/')} className="btn btn-primary mt-6">{t('back_to_library')}</a>
        </section>
    );
}
