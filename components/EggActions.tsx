'use client';

import { Copy, Download } from 'lucide-react';
import { GitHubMark } from '@/kit/react/Marks';
import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';

function copy(text: string, message: string) {
    navigator.clipboard?.writeText(text).then(() => window.showEggsToast?.(message));
}

export function CopyButton({ value, label = t('copy_url'), children }: {
    value: string;
    label?: string;
    children?: React.ReactNode;
}) {
    return (
        <button type="button" onClick={() => copy(value, t('copied'))} className="btn btn-ghost min-h-9 gap-1.5 px-3 text-ui-sm" title={label}>
            <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            {children ?? label}
        </button>
    );
}

export function DownloadButton({ url, filename, label = t('download_egg') }: {
    url: string;
    filename: string;
    label?: string;
}) {
    return (
        <a
            href={siteHref(url)}
            download={filename}
            onClick={() => window.showEggsToast?.(`${t('download_started')} · ${filename}`)}
            className="btn btn-primary max-sm:flex-1"
        >
            <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
            {label}
        </a>
    );
}

export function SourceLink({ url, label = t('source') }: { url: string; label?: string }) {
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost max-sm:w-11 max-sm:px-0">
            <GitHubMark className="size-4" />
            <span className="hidden sm:inline">{label}</span>
        </a>
    );
}
