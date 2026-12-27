'use client';

import { Fragment, useRef, useState } from 'react';
import { t } from '@/lib/i18n';

function Crumb({ parts }: { parts: string[] }) {
    return (
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-mono-md text-white">
            {parts.map((part, i) => (
                <Fragment key={`${part}-${i}`}>
                    <span className="rounded-sm bg-surface-raised px-1.5 py-0.5">{part}</span>
                    {i < parts.length - 1 && <span className="text-fg-ghost" aria-hidden="true">›</span>}
                </Fragment>
            ))}
        </span>
    );
}

function Step({ n, children, note }: { n: number; children: React.ReactNode; note?: string }) {
    return (
        <li className="flex gap-4 px-5 py-4">
            <span className="w-4 shrink-0 font-mono text-mono-md text-fg-faint">{n}</span>
            <span className="min-w-0">
                {children}
                {note && <span className="mt-1.5 block text-note text-fg-subtle">{note}</span>}
            </span>
        </li>
    );
}

export function ImportGuide() {
    const [tab, setTab] = useState<'v2' | 'v1'>('v2');
    const tabs = useRef<Record<'v2' | 'v1', HTMLButtonElement | null>>({ v2: null, v1: null });

    const select = (next: 'v2' | 'v1', focus = false) => {
        setTab(next);
        if (focus) tabs.current[next]?.focus();
    };

    const onKey = (e: React.KeyboardEvent, current: 'v2' | 'v1') => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        select(current === 'v2' ? 'v1' : 'v2', true);
    };

    return (
        <>
            <h2 className="text-ui text-fg-strong">{t('import_title')}</h2>
            <div className="figure-card w-full overflow-hidden" data-import-guide>
                <div role="tablist" aria-label={t('panel_version')} className="flex gap-1 border-b border-hairline px-2">
                    <button ref={(el) => { tabs.current.v2 = el; }} type="button" role="tab" id="import-tab-v2"
                        aria-controls="import-panel-v2" aria-selected={tab === 'v2'} tabIndex={tab === 'v2' ? 0 : -1}
                        onClick={() => select('v2')} onKeyDown={(e) => onKey(e, 'v2')}
                        className="relative flex min-h-12 items-center gap-2 px-3 text-ui text-fg-faint transition-colors hover:text-fg-strong aria-selected:text-white"
                        data-tab="v2">
                        {t('panel_2')} <span className="font-mono text-mono-xs text-yellow">{t('open_beta')}</span>
                        <span className={`absolute inset-x-3 -bottom-px h-px bg-accent ${tab === 'v2' ? '' : 'hidden'}`} data-underline aria-hidden="true" />
                    </button>
                    <button ref={(el) => { tabs.current.v1 = el; }} type="button" role="tab" id="import-tab-v1"
                        aria-controls="import-panel-v1" aria-selected={tab === 'v1'} tabIndex={tab === 'v1' ? 0 : -1}
                        onClick={() => select('v1')} onKeyDown={(e) => onKey(e, 'v1')}
                        className="relative flex min-h-12 items-center gap-2 px-3 text-ui text-fg-faint transition-colors hover:text-fg-strong aria-selected:text-white"
                        data-tab="v1">
                        {t('panel_1')}
                        <span className={`absolute inset-x-3 -bottom-px h-px bg-accent ${tab === 'v1' ? '' : 'hidden'}`} data-underline aria-hidden="true" />
                    </button>
                </div>

                <ol id="import-panel-v2" role="tabpanel" aria-labelledby="import-tab-v2" hidden={tab !== 'v2'}
                    className="divide-y divide-hairline" data-panel="v2">
                    <Step n={1} note={t('v2_step_1_desc')}>
                        <Crumb parts={t('v2_step_1_crumb').split('›').map((s) => s.trim())} />
                    </Step>
                    <Step n={2}>
                        <Crumb parts={t('v2_step_2_crumb').split('›').map((s) => s.trim())} />
                    </Step>
                </ol>

                <ol id="import-panel-v1" role="tabpanel" aria-labelledby="import-tab-v1" hidden={tab !== 'v1'}
                    className="divide-y divide-hairline" data-panel="v1">
                    <Step n={1} note={t('v1_step_1_desc')}>
                        <Crumb parts={[t('v1_step_1_title')]} />
                    </Step>
                    <Step n={2} note={t('v1_step_2_desc')}>
                        <Crumb parts={t('v1_step_2_crumb').split('›').map((s) => s.trim())} />
                    </Step>
                    <Step n={3} note={t('v1_step_3_desc')}>
                        <Crumb parts={t('v1_step_3_crumb').split('›').map((s) => s.trim())} />
                    </Step>
                </ol>
            </div>
        </>
    );
}
