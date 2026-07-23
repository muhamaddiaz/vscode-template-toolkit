// @ts-check
'use strict';

/**
 * Shared, order-preserving scanner for Template Toolkit block directives.
 *
 * Walks the document tag-by-tag and, within each tag, statement-by-statement
 * (splitting on top-level ';'), yielding block directives in source order.
 * It is string-aware (quoted content is skipped) and comment-aware ("[%# ... %]"
 * tags are ignored), and it is case-sensitive: TT directives are uppercase
 * keywords, so lowercase look-alikes (variables named `if`, `end`, ...) are not
 * treated as directives.
 *
 * Used by both the diagnostics and folding providers so directive
 * classification lives in exactly one place.
 *
 * @module tt-block-scan
 */

const {
    BLOCK_OPEN_DIRECTIVES,
    BLOCK_MID_DIRECTIVES,
    BLOCK_CLOSE_DIRECTIVES,
} = require('./formatter');

/**
 * @typedef {Object} DirectiveHit
 * @property {'open'|'mid'|'close'} kind
 * @property {string} word - Uppercase directive keyword.
 * @property {number} index - Absolute offset of the keyword.
 * @property {number} length - Length of the keyword.
 */

const CHOMP = new Set(['-', '+', '~', '=']);

/**
 * Classify a single statement's leading keyword and, if it's a block
 * directive, append it to `out`.
 *
 * @param {string} text
 * @param {number} start - Statement start offset (inclusive).
 * @param {number} end - Statement end offset (exclusive).
 * @param {DirectiveHit[]} out
 */
function classifyStatement(text, start, end, out) {
    let i = start;
    // Skip an optional chomp modifier (only meaningful on the first statement).
    if (i < end && CHOMP.has(text[i])) i++;
    // Skip leading whitespace.
    while (i < end && /\s/.test(text[i])) i++;

    // Read an uppercase keyword.
    let j = i;
    while (j < end && text[j] >= 'A' && text[j] <= 'Z') j++;
    if (j === i) return; // no keyword

    // Must be a whole word: the next char cannot continue an identifier.
    const next = text[j];
    if (next !== undefined && /[A-Za-z0-9_]/.test(next)) return;

    const word = text.slice(i, j);
    let kind = null;
    if (BLOCK_OPEN_DIRECTIVES.has(word)) kind = 'open';
    else if (BLOCK_CLOSE_DIRECTIVES.has(word)) kind = 'close';
    else if (BLOCK_MID_DIRECTIVES.has(word)) kind = 'mid';
    if (!kind) return;

    out.push({ kind, word, index: i, length: j - i });
}

/**
 * Split a tag's inner content into top-level statements (on ';', ignoring
 * quoted strings) and classify each one's leading keyword.
 *
 * @param {string} text
 * @param {number} start - Inner content start (offset just after "[%").
 * @param {number} end - Inner content end (offset of "%]").
 * @param {DirectiveHit[]} out
 */
function scanTagStatements(text, start, end, out) {
    let stmtStart = start;
    let inString = null; // the active quote char, or null

    for (let p = start; p < end; p++) {
        const c = text[p];
        if (inString) {
            if (c === '\\') { p++; continue; }
            if (c === inString) inString = null;
            continue;
        }
        if (c === '"' || c === "'") { inString = c; continue; }
        if (c === ';') {
            classifyStatement(text, stmtStart, p, out);
            stmtStart = p + 1;
        }
    }
    classifyStatement(text, stmtStart, end, out);
}

/**
 * Walk every TT tag in the text, invoking `callback` with the offsets of each
 * tag's inner content and whether it is a comment tag. String-aware: quoted
 * content (including an embedded "%]") does not end the tag.
 *
 * @param {string} text
 * @param {(innerStart: number, innerEnd: number, isComment: boolean) => void} callback
 */
function forEachTag(text, callback) {
    const n = text.length;
    let i = 0;

    while (i < n) {
        if (text[i] === '[' && text[i + 1] === '%') {
            // Detect a comment tag: optional chomp + whitespace, then '#'.
            let k = i + 2;
            if (k < n && CHOMP.has(text[k])) k++;
            while (k < n && /\s/.test(text[k])) k++;
            const isComment = text[k] === '#';

            // Find the closing "%]", skipping quoted strings.
            let end = -1;
            let inString = null;
            for (let p = i + 2; p < n; p++) {
                const c = text[p];
                if (inString) {
                    if (c === '\\') { p++; continue; }
                    if (c === inString) inString = null;
                    continue;
                }
                if (c === '"' || c === "'") { inString = c; continue; }
                if (c === '%' && text[p + 1] === ']') { end = p + 2; break; }
            }
            if (end === -1) break; // unterminated tag

            callback(i + 2, end - 2, isComment);
            i = end;
            continue;
        }
        i++;
    }
}

/**
 * Scan the full text for block directives in source order.
 *
 * @param {string} text
 * @returns {DirectiveHit[]}
 */
function scanBlockDirectives(text) {
    /** @type {DirectiveHit[]} */
    const out = [];
    forEachTag(text, (innerStart, innerEnd, isComment) => {
        if (!isComment) {
            scanTagStatements(text, innerStart, innerEnd, out);
        }
    });
    return out;
}

module.exports = {
    forEachTag,
    scanBlockDirectives,
};
