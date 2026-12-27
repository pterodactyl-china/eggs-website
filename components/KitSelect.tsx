'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Option = string | { value: string; label: string };

/** Styled replacement for native <select> so option lists use the site's dark kit surface. */
export function KitSelect({ id, value, options, onChange, className = '', describedBy }: {
    id: string;
    value: string;
    options: Option[];
    onChange: (value: string) => void;
    className?: string;
    describedBy?: string;
}) {
    const [open, setOpen] = useState(false);
    const items = options.map((o) => typeof o === 'string' ? { value: o, label: o } : o);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (!root.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpen(false);
                root.current?.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    return (
        <div ref={root} className="relative w-full">
            <button
                type="button"
                id={id}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-describedby={describedBy}
                onClick={() => setOpen((v) => !v)}
                className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-sm border border-hairline-strong bg-surface px-2.5 text-left font-mono text-mono-md text-fg-strong outline-none transition-colors hover:border-fg-ghost focus:border-fg-ghost focus:bg-surface-raised ${className}`}
            >
                <span className="min-w-0 truncate">{value}</span>
                <ChevronDown
                    className={`size-4 shrink-0 text-fg-faint transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                />
            </button>

            {open && (
                <div role="listbox" aria-label={id} className="absolute left-0 top-full z-50 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-hairline-strong bg-surface-flat p-1 shadow-2xl">
                    {items.map((item) => {
                        const selected = item.value === value;
                        return (
                            <button
                                key={item.value}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onClick={() => {
                                    onChange(item.value);
                                    setOpen(false);
                                }}
                                className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left font-mono text-mono-sm transition-colors hover:bg-surface hover:text-white ${selected ? 'bg-surface-raised text-white' : 'text-fg-subtle'}`}
                            >
                                <span className="min-w-0 truncate">{item.label}</span>
                                {selected && <Check className="size-3.5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
