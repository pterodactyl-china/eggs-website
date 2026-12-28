'use client';

// Light/dark switch matching the documentation site's ThemeSwitch: follows the
// reader's system preference until they pick one, then persists the choice in
// localStorage ('theme', the same key as next-themes) and applies the kit's
// `.light` / `.dark` classes on <html>.
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { t } from '@/lib/i18n';

type Choice = 'light' | 'dark' | 'system';
const THEME_KEY = 'theme';
const CHANGE_EVENT = 'eggs:theme-change';

function readChoice(): Choice {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
}

function applyChoice(choice: Choice): 'light' | 'dark' {
    const dark = choice === 'dark'
        || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const root = document.documentElement;
    root.classList.toggle('light', !dark);
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    return dark ? 'dark' : 'light';
}

export function ThemeSwitch({ visibleOnMobile = false }: { visibleOnMobile?: boolean }) {
    const [resolved, setResolved] = useState<'light' | 'dark'>('dark');
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const refresh = () => setResolved(applyChoice(readChoice()));
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        refresh();
        setMounted(true);
        window.addEventListener(CHANGE_EVENT, refresh);
        window.addEventListener('storage', refresh);
        mq.addEventListener('change', refresh);
        return () => {
            window.removeEventListener(CHANGE_EVENT, refresh);
            window.removeEventListener('storage', refresh);
            mq.removeEventListener('change', refresh);
        };
    }, []);

    const toggle = () => {
        const next: Choice = resolved === 'light' ? 'dark' : 'light';
        const commit = () => {
            localStorage.setItem(THEME_KEY, next);
            window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
        };
        if (document.startViewTransition) {
            document.startViewTransition(() => flushSync(commit));
        } else {
            commit();
        }
    };

    const active = mounted ? resolved : 'dark';
    return (
        <button
            type="button"
            data-theme-toggle
            aria-label={t('theme_toggle')}
            title={t('theme_toggle')}
            onClick={toggle}
            className={visibleOnMobile ? 'inline-flex' : 'inline-flex max-sm:hidden'}
            style={{
                alignItems: 'center',
                gap: 2,
                padding: 2,
                borderRadius: 9999,
                border: '1px solid var(--color-hairline-strong)',
            }}
        >
            {(['light', 'dark'] as const).map((mode) => {
                const Icon = mode === 'light' ? Sun : Moon;
                const on = active === mode;
                return (
                    <span
                        key={mode}
                        style={{
                            display: 'inline-flex',
                            width: 26,
                            height: 26,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 9999,
                            background: on ? 'var(--color-surface-raised)' : 'transparent',
                            color: on ? 'var(--color-white)' : 'var(--color-fg-faint)',
                        }}
                    >
                        <Icon className="size-4" fill="currentColor" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                );
            })}
        </button>
    );
}
