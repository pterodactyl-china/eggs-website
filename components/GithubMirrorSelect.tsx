'use client';

import { Check, ChevronDown, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GITHUB_MIRRORS, getMirrorChoice, resolveMirrorBase, setMirrorChoice, subscribeMirrorChange } from '@/lib/github-mirror';

/** Download source used for egg downloads and GitHub links inside install scripts. */
export function GithubMirrorSelect({ visibleOnMobile = false }: { visibleOnMobile?: boolean }) {
    const [choice, setChoice] = useState('auto');
    const [active, setActive] = useState('');
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const refresh = () => {
            setChoice(getMirrorChoice());
            void resolveMirrorBase().then((base) => {
                setActive(GITHUB_MIRRORS.find((m) => m.base === base && m.id !== 'auto')?.label || 'GitHub 直连');
            });
        };
        refresh();
        return subscribeMirrorChange(refresh);
    }, []);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (!root.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const selected = GITHUB_MIRRORS.find((m) => m.id === choice) ?? GITHUB_MIRRORS[0];
    const shown = choice === 'auto' ? active || '自动选择' : selected.label;

    return (
        <div ref={root} className={visibleOnMobile ? 'relative shrink-0' : 'relative shrink-0 max-sm:hidden'} title={choice === 'auto' ? `下载源 · 自动选择：${active || '检测中…'}` : `下载源 · ${selected.label}`}>
            <button
                type="button"
                aria-label="下载源"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="btn btn-ghost min-h-10 gap-1.5 px-3"
            >
                <Download className="size-3.5 text-fg-faint" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-fg-faint">下载源</span>
                <span className="font-mono text-mono-sm text-white">{shown}</span>
                <ChevronDown
                    className={`size-3.5 text-fg-faint transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                />
            </button>

            {open && (
                <div role="listbox" aria-label="下载源" style={{ right: 0 }} className="absolute top-full z-50 mt-2 max-h-72 w-64 overflow-y-auto rounded-xl border border-hairline-strong bg-surface-flat p-1 shadow-2xl">
                    <p className="px-2.5 py-2 font-mono text-mono-xs text-fg-faint">下载预设 · 安装脚本</p>
                    {GITHUB_MIRRORS.map((m) => {
                        const isSelected = m.id === choice;
                        const label = m.id === 'auto' && choice === 'auto' && active ? `${m.label}（${active}）` : m.label;
                        return (
                            <button
                                key={m.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                    setMirrorChoice(m.id);
                                    setOpen(false);
                                }}
                                className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left font-mono text-mono-sm transition-colors hover:bg-surface hover:text-white ${isSelected ? 'text-white' : 'text-fg-subtle'}`}
                            >
                                <span className="min-w-0 flex-1 truncate">{label}</span>
                                {isSelected && <Check className="size-3.5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
