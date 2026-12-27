'use client';

import { useEffect } from 'react';
import { applyGithubMirror, resolveMirrorBase, subscribeMirrorChange, GITHUB_MIRRORS } from '@/lib/github-mirror';
import { t } from '@/lib/i18n';
import { siteHref } from '@/lib/site';

// The official client helpers (client.DEtV07X9.js) plus the shared keyboard,
// copy, download, GitHub mirror and hash behaviours from the egg library's scripts.
export function ClientActions() {
    useEffect(() => {
        const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
        document.querySelectorAll('[data-mod-key]').forEach((el) => {
            el.textContent = mac ? '⌘' : 'Ctrl';
        });

        const toast = (message: string) => {
            const host = document.getElementById('eggs-toast');
            if (!host) return;
            host.querySelectorAll('.toast').forEach((node) => {
                if (node.textContent === message) node.remove();
            });
            const el = document.createElement('div');
            el.className = 'toast';
            el.textContent = message;
            host.appendChild(el);
            window.setTimeout(() => el.remove(), 3000);
        };

        const download = async (url: string, filename: string, githubRaw?: string) => {
            const base = await resolveMirrorBase();
            if (githubRaw) {
                try {
                    const mirrored = applyGithubMirror(githubRaw, base);
                    const res = await fetch(mirrored, { cache: 'no-store' });
                    if (!res.ok) throw new Error(String(res.status));
                    const text = await res.text();
                    if (!text.trim().startsWith('{')) throw new Error('not egg json');
                    const blob = new Blob([text], { type: 'application/json' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = filename;
                    a.click();
                    URL.revokeObjectURL(a.href);
                    toast(`${t('download_started')} · ${filename}`);
                    return;
                } catch {
                    // fall through to the local static copy
                }
            }
            try {
                const res = await fetch(url);
                if (!res.ok) throw new Error(String(res.status));
                const blob = await res.blob();
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = filename;
                a.click();
                URL.revokeObjectURL(a.href);
                toast(`${t('download_started')} · ${filename}`);
            } catch {
                window.open(url, '_blank', 'noopener');
            }
        };

        const copy = async (button: HTMLElement, text: string) => {
            const label = button.querySelector<HTMLElement>('[data-copy-label]') ?? button;
            const idle = label.dataset.idle ?? label.textContent ?? '';
            label.dataset.idle = idle;
            try {
                await navigator.clipboard.writeText(text);
                label.textContent = t('copied');
                const idleIcon = button.querySelector<HTMLElement>('[data-copy-icon="idle"]');
                const doneIcon = button.querySelector<HTMLElement>('[data-copy-icon="done"]');
                if (idleIcon && doneIcon) {
                    idleIcon.style.display = 'none';
                    doneIcon.style.display = '';
                    window.setTimeout(() => {
                        idleIcon.style.display = '';
                        doneIcon.style.display = 'none';
                    }, 1600);
                }
                toast(t('copied'));
            } catch {
                label.textContent = t('copy_failed');
            }
            window.setTimeout(() => { label.textContent = idle; }, 1600);
        };

        const copyInstallScript = async (button: HTMLElement) => {
            const rawSource = document.getElementById('install-script-source')?.textContent ?? '';
            let source = '';
            try { source = JSON.parse(rawSource) || ''; } catch { source = rawSource; }
            // Keep the GitHub download links inside the install script on the
            // same download source the reader chose in the top bar (including auto).
            const base = await resolveMirrorBase();
            let text = source;
            if (source.includes('GITHUB_MIRROR')) {
                const nl = source.includes('\r\n') ? '\r\n' : '\n';
                const lines = source.split(nl);
                const exportLine = `export GITHUB_MIRROR="${base}"`;
                const existing = lines.findIndex((line) => /^export GITHUB_MIRROR=/.test(line));
                if (existing >= 0) {
                    lines[existing] = exportLine;
                    text = lines.join(nl);
                } else if (lines[0]?.startsWith('#!')) {
                    text = [lines[0], exportLine, ...lines.slice(1)].join(nl);
                } else {
                    text = [exportLine, ...lines].join(nl);
                }
            }
            await copy(button, text);
        };

        const openSearch = () => {
            window.__eggsSearch = true;
            window.dispatchEvent(new CustomEvent('eggs:search'));
        };

        const refreshMirrorStatus = () => {
            void resolveMirrorBase().then((base) => {
                const label = GITHUB_MIRRORS.find((m) => m.base === base && m.id !== 'auto')?.label || 'GitHub 直连';
                document.querySelectorAll<HTMLElement>('[data-mirror-active]').forEach((el) => {
                    el.textContent = label;
                });
            });
        };

        const onClick = async (e: MouseEvent) => {
            const target = e.target;
            if (!(target instanceof Element)) return;
            const searchTrigger = target.closest('[data-search-open]');
            if (searchTrigger) { e.preventDefault(); openSearch(); return; }
            const dl = target.closest<HTMLElement>('[data-download]');
            if (dl) {
                e.preventDefault();
                const url = dl.dataset.download ?? '';
                await download(url.startsWith('/') ? siteHref(url) : url, dl.dataset.filename ?? 'egg.json', dl.dataset.githubRaw);
                return;
            }
            const cpRaw = target.closest<HTMLElement>('[data-copy-raw]');
            if (cpRaw) {
                e.preventDefault();
                const base = await resolveMirrorBase();
                const raw = cpRaw.dataset.copyRaw ?? '';
                await copy(cpRaw, applyGithubMirror(raw, base));
                return;
            }
            const cp = target.closest<HTMLElement>('[data-copy]');
            if (cp) {
                e.preventDefault();
                await copy(cp, cp.dataset.copy ?? '');
                return;
            }
            const cpInstall = target.closest<HTMLElement>('[data-copy-install]');
            if (cpInstall) {
                e.preventDefault();
                await copyInstallScript(cpInstall);
                return;
            }
        };

        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
            if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                openSearch();
            } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                openSearch();
            }
        };

        const onHash = () => {
            if (location.hash === '#install-script') {
                document.querySelector<HTMLDetailsElement>('#install-script details')?.setAttribute('open', '');
            }
        };

        document.addEventListener('click', onClick);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('hashchange', onHash);
        const unsubscribe = subscribeMirrorChange(refreshMirrorStatus);
        refreshMirrorStatus();
        onHash();

        return () => {
            document.removeEventListener('click', onClick);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('hashchange', onHash);
            unsubscribe();
        };
    }, []);

    return <div id="eggs-toast" aria-live="polite" />;
}
