// @ts-check
'use strict';

/**
 * TT-aware HTML tag scanning for folding and tag auto-close.
 *
 * The tag walker skips over Template Toolkit tags (so `[% IF a > b %]` is not
 * mistaken for HTML), HTML comments, quoted attribute values, void elements
 * (`<br>`, `<img>`, …), and self-closing tags (`<x/>`).
 *
 * @module html-scan
 */

/**
 * HTML void elements — they never have a closing tag.
 * @type {Set<string>}
 */
const VOID_ELEMENTS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/**
 * @typedef {Object} HtmlTagHit
 * @property {'open'|'close'} kind
 * @property {string} tag - Lower-cased tag name.
 * @property {number} index - Offset of the opening `<`.
 */

/**
 * Find the offset of the `%]` that closes a TT tag starting at `open` (which
 * points at `[`), skipping quoted strings. Returns the offset just after `%]`,
 * or the text length if unterminated.
 *
 * @param {string} text
 * @param {number} open
 * @returns {number}
 */
function skipTTTag(text, open) {
    const n = text.length;
    let inString = null;
    for (let p = open + 2; p < n; p++) {
        const c = text[p];
        if (inString) {
            if (c === '\\') { p++; continue; }
            if (c === inString) inString = null;
            continue;
        }
        if (c === '"' || c === "'") { inString = c; continue; }
        if (c === '%' && text[p + 1] === ']') return p + 2;
    }
    return n;
}

/**
 * Find the offset of the `>` that ends an HTML tag starting at `lt` (which
 * points at `<`), skipping quoted attribute values. Returns the offset of the
 * `>`, or -1 if unterminated.
 *
 * @param {string} text
 * @param {number} lt
 * @returns {number}
 */
function findTagEnd(text, lt) {
    const n = text.length;
    let inString = null;
    for (let p = lt + 1; p < n; p++) {
        const c = text[p];
        if (inString) {
            if (c === inString) inString = null;
            continue;
        }
        if (c === '"' || c === "'") { inString = c; continue; }
        if (c === '>') return p;
    }
    return -1;
}

/**
 * Scan text for HTML open/close tags in source order, skipping TT tags,
 * comments, void elements and self-closing tags.
 *
 * @param {string} text
 * @returns {HtmlTagHit[]}
 */
function scanHtmlTags(text) {
    /** @type {HtmlTagHit[]} */
    const out = [];
    const n = text.length;
    let i = 0;

    while (i < n) {
        // Skip TT tags entirely.
        if (text[i] === '[' && text[i + 1] === '%') {
            i = skipTTTag(text, i);
            continue;
        }
        if (text[i] === '<') {
            // HTML comment.
            if (text.startsWith('<!--', i)) {
                const end = text.indexOf('-->', i + 4);
                i = end === -1 ? n : end + 3;
                continue;
            }
            const gt = findTagEnd(text, i);
            if (gt === -1) break;

            const inner = text.slice(i + 1, gt);
            if (inner[0] === '/') {
                const m = inner.match(/^\/\s*([a-zA-Z][\w:-]*)/);
                if (m) out.push({ kind: 'close', tag: m[1].toLowerCase(), index: i });
            } else if (!inner.trimEnd().endsWith('/')) {
                const m = inner.match(/^\s*([a-zA-Z][\w:-]*)/);
                if (m) {
                    const tag = m[1].toLowerCase();
                    if (!VOID_ELEMENTS.has(tag)) {
                        out.push({ kind: 'open', tag, index: i });
                    }
                }
            }
            i = gt + 1;
            continue;
        }
        i++;
    }

    return out;
}

/**
 * Pair HTML tags into fold ranges (open index → close index). Tolerant of
 * mismatched/unclosed tags.
 *
 * @param {string} text
 * @returns {[number, number][]} - Pairs of [openIndex, closeIndex].
 */
function htmlFoldPairs(text) {
    const hits = scanHtmlTags(text);
    /** @type {[number, number][]} */
    const pairs = [];
    /** @type {HtmlTagHit[]} */
    const stack = [];

    for (const hit of hits) {
        if (hit.kind === 'open') {
            stack.push(hit);
        } else {
            for (let k = stack.length - 1; k >= 0; k--) {
                if (stack[k].tag === hit.tag) {
                    pairs.push([stack[k].index, hit.index]);
                    stack.length = k; // discard this open and any unclosed ones above it
                    break;
                }
            }
        }
    }

    return pairs;
}

/**
 * Inspect the HTML tag that ends at the just-typed `>` (at `gtOffset`),
 * returning info needed for auto-close. Returns null when the `>` does not
 * close an open tag that should receive a closing tag.
 *
 * @param {string} text - Document text (already including the typed `>`).
 * @param {number} gtOffset - Offset of the `>`.
 * @returns {{ tag: string } | null}
 */
function openTagEndingAt(text, gtOffset) {
    // Find the nearest '<' before the '>'.
    const lt = text.lastIndexOf('<', gtOffset);
    if (lt === -1) return null;

    // The '<' must not be inside a TT tag.
    const before = text.slice(0, lt);
    if (before.lastIndexOf('[%') > before.lastIndexOf('%]')) return null;

    // Ensure the typed '>' is the real tag end (quote-aware, no earlier '>').
    let inString = null;
    for (let p = lt + 1; p < gtOffset; p++) {
        const c = text[p];
        if (inString) {
            if (c === inString) inString = null;
            continue;
        }
        if (c === '"' || c === "'") { inString = c; continue; }
        if (c === '>') return null; // an earlier '>' already ended the tag
    }
    if (inString) return null; // '>' is inside an attribute value

    const inner = text.slice(lt + 1, gtOffset);
    if (inner[0] === '/') return null;               // closing tag
    if (inner.trimEnd().endsWith('/')) return null;  // self-closing
    const m = inner.match(/^\s*([a-zA-Z][\w:-]*)/);
    if (!m) return null;

    const tag = m[1].toLowerCase();
    if (VOID_ELEMENTS.has(tag)) return null;

    return { tag: m[1] };
}

module.exports = {
    VOID_ELEMENTS,
    scanHtmlTags,
    htmlFoldPairs,
    openTagEndingAt,
};
