'use client';

// A direct port of the official StartupEditor island
// (/_astro/StartupEditor.AXli1RCb.js): live variable substitution, Wings
// example values, validation rules, selects, switches and copy feedback.
import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { KitSelect } from '@/components/KitSelect';
import { LightField } from '@/kit/react/LightField';
import { t } from '@/lib/i18n';
import type { EggVariable } from '@/lib/types';

const TOKEN = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}|\$\{([A-Za-z0-9_]+)\}|\$([A-Z][A-Z0-9_]+)/g;
const WINGS_DEFAULT: Record<string, string> = {
    SERVER_MEMORY: '1024',
    SERVER_IP: '0.0.0.0',
    SERVER_PORT: '25565',
    P_SERVER_UUID: '1a7ce997-259b-452e-8b4e-cecc464142ca',
    P_SERVER_LOCATION: 'local',
    TZ: 'UTC',
};

const getRule = (rules: string[], key: string) => rules.find((r) => r === key || r.startsWith(`${key}:`))?.split(':').slice(1).join(':');
const getIn = (rules: string[]) => {
    const value = getRule(rules, 'in');
    return value ? value.split(',').map((s) => s.trim()) : null;
};

function booleanChoices(rules: string[], value: string): [string, string] | null {
    const list = getIn(rules);
    if (list && list.length === 2) {
        const sorted = [...list].sort();
        if (sorted.join() === '0,1') return ['0', '1'];
        if (sorted.join() === 'false,true') return ['false', 'true'];
    }
    return rules.includes('boolean') && !list ? (/^(true|false)$/i.test(value) ? ['false', 'true'] : ['0', '1']) : null;
}

function validate(value: string, rules: string[]): string | null {
    if (value === '') return rules.includes('required') && !rules.includes('nullable') ? t('a_value_is_required') : null;
    const numeric = rules.some((r) => r === 'numeric' || r === 'integer' || r === 'int');
    if (numeric && !/^-?\d+(\.\d+)?$/.test(value)) return t('use_a_number');
    if ((rules.includes('integer') || rules.includes('int')) && !/^-?\d+$/.test(value)) return t('use_a_whole_number');
    if (rules.includes('boolean') && !/^(true|false|0|1)$/i.test(value)) return t('use_true_false');
    const size = numeric ? Number(value) : value.length;
    const max = getRule(rules, 'max');
    const min = getRule(rules, 'min');
    const between = getRule(rules, 'between');
    if (max !== undefined && size > Number(max)) return numeric ? t('use_or_less', { n: max }) : t('use_chars_or_fewer', { n: max });
    if (min !== undefined && size < Number(min)) return numeric ? t('use_or_more', { n: min }) : t('use_chars_or_more', { n: min });
    if (between) {
        const [a, b] = between.split(',').map(Number);
        if (size < a || size > b) return numeric ? t('use_value_from', { a, b }) : t('use_chars_from', { a, b });
    }
    const digits = getRule(rules, 'digits_between');
    if (digits) {
        const [a, b] = digits.split(',').map(Number);
        if (!/^\d+$/.test(value) || value.length < a || value.length > b) return t('use_digits', { a, b });
    }
    const list = getIn(rules);
    if (list && !list.includes(value)) return t('use_one_of', { list: list.join(', ') });
    if (rules.includes('alpha_dash') && !/^[\w-]+$/.test(value)) return t('use_alpha_dash');
    if (rules.includes('alpha_num') && !/^[a-z0-9]+$/i.test(value)) return t('use_alpha_num');
    if (rules.includes('url')) {
        try { new URL(value); } catch { return t('use_url'); }
    }
    const regex = getRule(rules, 'regex');
    if (regex) {
        const m = regex.match(/^\/(.*)\/([a-z]*)$/s);
        try {
            if (m && !new RegExp(m[1], m[2].replace(/[^gimsuy]/g, '')).test(value)) return t('use_regex', { regex });
        } catch { /* ignore invalid regex from egg data */ }
    }
    return null;
}

const visibility = (v: EggVariable) => v.user_editable ? t('users_can_edit') : v.user_viewable ? t('users_can_see') : t('users_cannot_see');

/** Plain-Chinese explanation of Laravel validation rules shown next to the raw rule string. */
function describeRules(rules: string[]): string {
    const numeric = rules.some((r) => /^(numeric|integer|int)$/i.test(r.trim()));
    const suffix = numeric ? '' : ' 个字符';
    const parts: string[] = [];
    for (const raw of rules) {
        const rule = raw.trim();
        if (!rule) continue;
        const [name, arg = ''] = rule.split(':');
        switch (name.toLowerCase()) {
            case 'required': parts.push('必填'); break;
            case 'nullable': parts.push('可留空'); break;
            case 'present': parts.push('必须存在'); break;
            case 'string': parts.push('文本'); break;
            case 'numeric': parts.push('数字'); break;
            case 'integer':
            case 'int': parts.push('整数'); break;
            case 'boolean': parts.push('布尔值（true / false）'); break;
            case 'max': parts.push(`不超过 ${arg}${suffix}`); break;
            case 'min': parts.push(`不少于 ${arg}${suffix}`); break;
            case 'between': {
                const [a, b] = arg.split(',');
                parts.push(`${a}～${b}${suffix}`);
                break;
            }
            case 'digits_between': {
                const [a, b] = arg.split(',');
                parts.push(`${a}～${b} 位数字`);
                break;
            }
            case 'digits': parts.push(`${arg} 位数字`); break;
            case 'size': parts.push(`${arg}${suffix}`); break;
            case 'in': {
                const list = arg ? arg.split(',') : [];
                const shown = list.length > 4 ? `${list.slice(0, 4).join(' / ')} 等` : list.join(' / ');
                parts.push(`仅限 ${shown}`);
                break;
            }
            case 'not_in': parts.push(`不可为 ${arg}`); break;
            case 'gt': parts.push(`大于 ${arg}`); break;
            case 'alpha_dash': parts.push('仅字母、数字、下划线或短横线'); break;
            case 'alpha_num': parts.push('仅字母或数字'); break;
            case 'url': parts.push('有效网址'); break;
            case 'regex': parts.push('需符合指定格式'); break;
            case 'not_regex': parts.push('不可符合指定格式'); break;
            default: parts.push(name); break;
        }
    }
    return parts.join(' · ');
}

interface Segment { text: string; env?: string; from?: 'egg' | 'wings' }

export function StartupEditor({ startup, variables, port, intro, light }: {
    startup: string;
    variables: EggVariable[];
    port: string;
    intro: React.ReactNode;
    light: React.ReactNode;
}) {
    const [values, setValues] = useState<Record<string, string>>(() =>
        Object.fromEntries(variables.map((v) => [v.env_variable, v.default_value])),
    );
    const [copied, setCopied] = useState(false);
    const envSet = useMemo(() => new Set(variables.map((v) => v.env_variable)), [variables]);

    const segments = useMemo(() => {
        const wings = port ? { ...WINGS_DEFAULT, SERVER_PORT: port } : WINGS_DEFAULT;
        const out: Segment[] = [];
        let cursor = 0;
        for (const m of startup.matchAll(TOKEN)) {
            const env = m[1] ?? m[2] ?? m[3];
            const index = m.index ?? 0;
            if (index > cursor) out.push({ text: startup.slice(cursor, index) });
            if (envSet.has(env)) out.push({ text: values[env] ?? '', env, from: 'egg' });
            else if (env in wings) out.push({ text: wings[env], env, from: 'wings' });
            else out.push({ text: m[0] });
            cursor = index + m[0].length;
        }
        if (cursor < startup.length) out.push({ text: startup.slice(cursor) });
        return out;
    }, [startup, values, envSet, port]);

    const command = segments.map((s) => s.text).join('');
    const hasWings = segments.some((s) => s.from === 'wings');
    const set = (env: string, value: string) => setValues((prev) => ({ ...prev, [env]: value }));
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(command);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
        } catch { /* clipboard unavailable */ }
    };

    const inputClass = 'min-h-10 w-full rounded-sm border bg-surface px-2.5 font-mono text-mono-md text-fg-strong outline-none transition-colors focus:border-fg-ghost focus:bg-surface-raised';

    return (
        <div>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div className="pad-cell">{intro}</div>
                <div className="relative isolate flex items-center border-t border-hairline bg-surface-flat px-gutter py-10 sm:px-gutter-lg lg:border-t-0 lg:border-l lg:py-16">
                    {light}
                    <div className="w-full min-w-0">
                        <div className="figure-card overflow-hidden">
                            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5 sm:px-5">
                                <p className="text-ui text-fg-strong">{t('startup_command')}</p>
                                <button type="button" onClick={copy} className="btn btn-ghost min-h-9 gap-1.5 px-3 text-ui-sm">
                                    {copied
                                        ? <Check className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                                        : <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />}
                                    {copied ? t('copied') : t('copy')}
                                </button>
                            </div>
                            <pre className="overflow-x-auto px-4 py-4 font-mono text-mono-lg leading-relaxed whitespace-pre text-fg-muted sm:px-5" aria-live="polite">
                                <code>
                                    {segments.map((s, i) => {
                                        if (s.from === 'egg') return (
                                            <a key={i} href={`#var-${s.env}`} title={s.env} className="rounded-sm bg-accent-soft px-0.5 text-white no-underline">
                                                {s.text || <span className="text-fg-ghost">{`{{${s.env}}}`}</span>}
                                            </a>
                                        );
                                        if (s.from === 'wings') return (
                                            <span key={i} title={`${s.env}, set by Wings`} className="text-fg-strong underline decoration-fg-dim decoration-dotted underline-offset-4">
                                                {s.text}
                                            </span>
                                        );
                                        return <span key={i}>{s.text}</span>;
                                    })}
                                </code>
                            </pre>
                            {hasWings && (
                                <p className="border-t border-hairline px-4 py-2.5 text-note text-fg-subtle sm:px-5">
                                    <span className="underline decoration-fg-dim decoration-dotted underline-offset-4">{t('dotted_note_start')}</span>{' '}
                                    {t('dotted_note_end')}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {variables.length > 0 && (
                <ul className="divide-y divide-hairline border-t border-hairline">
                    {variables.map((v) => {
                        const rules = v.rules ? v.rules.split('|') : [];
                        const value = values[v.env_variable] ?? '';
                        const error = validate(value, rules);
                        const bool = booleanChoices(rules, v.default_value);
                        const list = bool ? null : getIn(rules);
                        const fieldId = `field-${v.env_variable}`;
                        return (
                            <li key={v.env_variable} id={`var-${v.env_variable}`}
                                className="grid scroll-mt-24 gap-x-8 gap-y-3 px-gutter py-5 target:bg-surface sm:px-gutter-lg md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                                <div className="min-w-0">
                                    <label htmlFor={fieldId} className="font-display text-entry text-white">{v.name}</label>
                                    {v.description && <p className="mt-1 text-note text-fg-subtle">{v.description}</p>}
                                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-mono-sm text-fg-faint">
                                        <span className="text-fg-muted">{v.env_variable}</span>
                                        <span>{visibility(v)}</span>
                                    </p>
                                </div>
                                <div className="min-w-0">
                                    {bool ? (
                                        <button type="button" role="switch" id={fieldId}
                                            aria-checked={value === bool[1]}
                                            onClick={() => set(v.env_variable, value === bool[1] ? bool[0] : bool[1])}
                                            className="flex min-h-10 items-center gap-3 font-mono text-mono-md text-fg-strong">
                                            <span className={`relative h-5 w-9 rounded-full border transition-colors ${value === bool[1] ? 'border-fg-faint bg-fg-faint' : 'border-hairline-strong bg-surface-raised'}`}>
                                                <span className={`absolute top-0.5 size-3.5 rounded-full transition-all ${value === bool[1] ? 'left-4.5 bg-surface-raised-flat' : 'left-0.5 bg-white'}`} />
                                            </span>
                                            {value}
                                        </button>
                                    ) : list ? (
                                        <KitSelect id={fieldId} value={value} describedBy={`${fieldId}-rules`}
                                            options={list.includes(value) ? list : [{ value, label: value || t('empty_option') }, ...list]}
                                            onChange={(next) => set(v.env_variable, next)} />
                                    ) : (
                                        <input id={fieldId} value={value} onChange={(e) => set(v.env_variable, e.target.value)}
                                            spellCheck={false} autoComplete="off"
                                            inputMode={rules.some((r) => r === 'numeric' || r === 'integer') ? 'numeric' : undefined}
                                            aria-invalid={error ? true : undefined}
                                            aria-describedby={`${fieldId}-rules`}
                                            className={`${inputClass} ${error ? 'border-red/60' : 'border-hairline-strong'}`} />
                                    )}
                                    <p id={`${fieldId}-rules`} className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-mono text-mono-sm">
                                        <span className="break-all text-fg-faint">{v.rules}</span>
                                        <span className="ml-auto flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1">
                                            <span className="text-ui-sm text-fg-subtle" style={{ fontFamily: 'var(--font-sans)' }}>{describeRules(rules)}</span>
                                            {error && <span className="text-red">{error}</span>}
                                        </span>
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
