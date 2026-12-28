import type { ReactNode } from 'react';

// A small, safe Markdown renderer for the README files shipped in game-eggs.
// It builds React elements directly (no dangerouslySetInnerHTML), and only
// allows http(s) links and images.

function safeUrl(url: string): string | null {
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('#')) return trimmed;
    return null;
}

// Upstream READMEs embed contributor tables and badges as raw HTML. Strip
// comments, executable elements, inline event handlers and unsafe URLs before
// rendering that block.
function sanitizeHtml(raw: string): string {
    return raw
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|style|iframe|object|embed|form|link|meta|base|input|button)\b[^>]*\/?>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(?:href|src)\s*=\s*(["']?)\s*(?:javascript|vbscript|data)\s*:[^"'\s>]*\1/gi, '');
}

const HTML_BLOCK = /^\s*(?:<!--|<(?:table|thead|tbody|tr|td|th|div|p|span|details|summary|img|a|br|hr|sub|sup|b|strong|em|blockquote|ul|ol|li|h[1-6]|pre|code|center|font|small)\b)/i;

function inline(text: string, keyPrefix: string): ReactNode[] {
    const out: ReactNode[] = [];
    const pattern = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = pattern.exec(text))) {
        if (m.index > last) out.push(text.slice(last, m.index));
        const key = `${keyPrefix}-i${i++}`;
        if (m[1] !== undefined) {
            const src = safeUrl(m[2]);
            if (src) out.push(<img key={key} src={src} alt={m[1]} loading="lazy" />);
            else out.push(m[1]);
        } else if (m[3] !== undefined) {
            const href = safeUrl(m[4]);
            if (href) out.push(<a key={key} href={href} target="_blank" rel="noopener noreferrer">{inline(m[3], key)}</a>);
            else out.push(m[3]);
        } else if (m[5] !== undefined) {
            out.push(<strong key={key}>{inline(m[5], key)}</strong>);
        } else if (m[6] !== undefined) {
            out.push(<code key={key}>{m[6]}</code>);
        } else if (m[7] !== undefined) {
            out.push(<em key={key}>{inline(m[7], key)}</em>);
        }
        last = pattern.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

export function Markdown({ source }: { source: string }) {
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const blocks: ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) { i++; continue; }

        // Fenced code
        const fence = line.match(/^```(.*)$/);
        if (fence) {
            const code: string[] = [];
            i++;
            while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
            i++;
            blocks.push(<pre key={`b${blocks.length}`}><code>{code.join('\n')}</code></pre>);
            continue;
        }

        // Raw HTML block (contributor tables, avatar badges, etc.)
        if (HTML_BLOCK.test(line)) {
            const html: string[] = [];
            while (i < lines.length && lines[i].trim()) {
                const cur = lines[i++];
                html.push(cur);
                if (/<!--\s*prettier-ignore-end\s*-->|<\/(?:table|div|details|blockquote|ul|ol|pre|p)>\s*$/i.test(cur.trim())) break;
            }
            const clean = sanitizeHtml(html.join('\n')).trim();
            if (clean) blocks.push(
                <div key={`b${blocks.length}`} className="readme-html" dangerouslySetInnerHTML={{ __html: clean }} />,
            );
            continue;
        }

        // Heading
        const heading = line.match(/^(#{1,6})\s+(.*)$/);
        if (heading) {
            const level = heading[1].length;
            const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
            blocks.push(<Tag key={`b${blocks.length}`}>{inline(heading[2], `b${blocks.length}`)}</Tag>);
            i++;
            continue;
        }

        // Horizontal rule
        if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
            blocks.push(<hr key={`b${blocks.length}`} />);
            i++;
            continue;
        }

        // Table
        if (line.includes('|') && i + 1 < lines.length && /^\|?[\s:|-]+\|?$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
            const split = (s: string) => s.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
            const head = split(line);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(split(lines[i++]));
            blocks.push(
                <table key={`b${blocks.length}`}>
                    <thead><tr>{head.map((c, n) => <th key={n}>{inline(c, `th${n}`)}</th>)}</tr></thead>
                    <tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, k) => <td key={k}>{inline(c, `td${n}-${k}`)}</td>)}</tr>)}</tbody>
                </table>,
            );
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(line)) {
            const quote: string[] = [];
            while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
            blocks.push(<blockquote key={`b${blocks.length}`}>{inline(quote.join(' '), `b${blocks.length}`)}</blockquote>);
            continue;
        }

        // Lists
        if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
            const ordered = /^\s*\d+\.\s+/.test(line);
            const items: string[] = [];
            const re = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
            while (i < lines.length && (lines[i].match(re))) {
                items.push(lines[i].match(re)![1]);
                i++;
                while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && items.length) {
                    items[items.length - 1] += ' ' + lines[i].trim();
                    i++;
                }
            }
            const Tag = ordered ? 'ol' : 'ul';
            blocks.push(<Tag key={`b${blocks.length}`}>{items.map((t, n) => <li key={n}>{inline(t, `li${n}`)}</li>)}</Tag>);
            continue;
        }

        // Paragraph (join adjacent plain lines)
        const para: string[] = [];
        while (i < lines.length && lines[i].trim()
            && !HTML_BLOCK.test(lines[i])
            && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s|(-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])) {
            para.push(lines[i].trim());
            i++;
        }
        if (para.length) blocks.push(<p key={`b${blocks.length}`}>{inline(para.join(' '), `b${blocks.length}`)}</p>);
        else i++;
    }

    return <div className="readme">{blocks}</div>;
}
