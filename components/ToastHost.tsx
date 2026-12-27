'use client';

import { useEffect } from 'react';

declare global {
    interface Window {
        showEggsToast?: (message: string) => void;
    }
}

export function ToastHost() {
    useEffect(() => {
        const host = document.getElementById('eggs-toast');
        if (!host) return;
        window.showEggsToast = (message: string) => {
            host.querySelectorAll('.toast').forEach((node) => {
                if (node.textContent === message) node.remove();
            });
            const el = document.createElement('div');
            el.className = 'toast';
            el.textContent = message;
            host.appendChild(el);
            window.setTimeout(() => el.remove(), 3000);
        };
        return () => {
            delete window.showEggsToast;
        };
    }, []);

    return <div id="eggs-toast" aria-live="polite" />;
}
