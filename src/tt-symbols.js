// @ts-check
'use strict';

/**
 * Extracts the symbols a Template Toolkit document defines: BLOCK and MACRO
 * definitions, and variables introduced by assignments or FOREACH loops.
 *
 * Reuses the string-aware tag walker so definitions inside strings/comments are
 * not picked up. Directives are matched case-sensitively (uppercase), matching
 * TT semantics.
 *
 * @module tt-symbols
 */

const { forEachTag, scanBlockDirectives } = require('./tt-block-scan');

/**
 * @typedef {Object} SymbolHit
 * @property {string} name
 * @property {number} index - Absolute offset of the name.
 */

/**
 * @typedef {Object} SymbolSet
 * @property {SymbolHit[]} blocks
 * @property {SymbolHit[]} macros
 * @property {SymbolHit[]} variables
 */

const BLOCK_RE = /(?:^|;)\s*[-+~=]?\s*BLOCK\s+(['"]?)([\w./-]+)\1/g;
const MACRO_RE = /(?:^|;)\s*[-+~=]?\s*MACRO\s+([A-Za-z_]\w*)/g;
const FOREACH_RE = /(?:^|;)\s*[-+~=]?\s*(?:FOREACH|FOR)\s+([A-Za-z_]\w*)\s*(?:=|IN\b)/g;
const ASSIGN_RE = /(?:^|;)\s*[-+~=]?\s*(?:SET\s+)?([A-Za-z_]\w*)\s*=(?!=)/g;

/**
 * Scan a document's text for the symbols it defines.
 *
 * @param {string} text
 * @returns {SymbolSet}
 */
function scanSymbols(text) {
    /** @type {SymbolHit[]} */ const blocks = [];
    /** @type {SymbolHit[]} */ const macros = [];
    /** @type {SymbolHit[]} */ const rawVars = [];

    forEachTag(text, (start, end, isComment) => {
        if (isComment) return;
        const inner = text.slice(start, end);

        collect(BLOCK_RE, inner, start, 2, blocks);
        collect(MACRO_RE, inner, start, 1, macros);
        collect(FOREACH_RE, inner, start, 1, rawVars);
        collect(ASSIGN_RE, inner, start, 1, rawVars);
    });

    // De-duplicate variables by name, keeping the first occurrence.
    const seen = new Set();
    const variables = [];
    for (const v of rawVars) {
        if (!seen.has(v.name)) {
            seen.add(v.name);
            variables.push(v);
        }
    }

    return { blocks, macros, variables };
}

/**
 * Run a global regex over a tag's inner text and record the captured name at
 * its absolute offset.
 *
 * @param {RegExp} re - Global regex; the name is the given capture group.
 * @param {string} inner
 * @param {number} base - Absolute offset of `inner` in the document.
 * @param {number} group - 1-based capture group index holding the name.
 * @param {SymbolHit[]} out
 */
function collect(re, inner, base, group, out) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(inner)) !== null) {
        const name = m[group];
        // The name is the last captured token in the match, so its offset in
        // the match is a reliable anchor.
        const index = base + m.index + m[0].lastIndexOf(name);
        out.push({ name, index });
    }
}

/**
 * @typedef {Object} SymbolNode
 * @property {'BLOCK'|'MACRO'} kind
 * @property {string} name
 * @property {number} startIndex - Offset of the opening directive keyword.
 * @property {number} headerEnd - Offset just after the name (selection range end).
 * @property {number} endIndex - Offset just after the closing END.
 * @property {SymbolNode[]} children
 */

/**
 * Parse the name that follows a BLOCK/MACRO keyword.
 *
 * @param {string} text
 * @param {{ word: string, index: number, length: number }} hit
 * @returns {{ name: string, end: number }}
 */
function parseDefinitionName(text, hit) {
    const afterKeyword = hit.index + hit.length;
    const after = text.slice(afterKeyword, afterKeyword + 200);
    if (hit.word === 'BLOCK') {
        const m = after.match(/^\s+(['"]?)([\w./-]+)\1/);
        if (m) return { name: m[2], end: afterKeyword + m[0].length };
        return { name: '(anonymous block)', end: afterKeyword };
    }
    const m = after.match(/^\s+([A-Za-z_]\w*)/);
    if (m) return { name: m[1], end: afterKeyword + m[0].length };
    return { name: '(macro)', end: afterKeyword };
}

/**
 * Build a nested tree of BLOCK / MACRO definitions with full ranges, for the
 * document outline. Non-named block directives (IF/FOREACH/...) still balance
 * the stack so nesting is correct, but only BLOCK/MACRO become nodes.
 *
 * @param {string} text
 * @returns {SymbolNode[]}
 */
function documentSymbols(text) {
    /** @type {SymbolNode[]} */
    const roots = [];
    /** @type {{ node: SymbolNode | null }[]} */
    const frames = [];

    const parentChildren = () => {
        for (let i = frames.length - 1; i >= 0; i--) {
            if (frames[i].node) return frames[i].node.children;
        }
        return roots;
    };

    for (const hit of scanBlockDirectives(text)) {
        if (hit.kind === 'open') {
            let node = null;
            if (hit.word === 'BLOCK' || hit.word === 'MACRO') {
                const { name, end } = parseDefinitionName(text, hit);
                node = {
                    kind: hit.word,
                    name,
                    startIndex: hit.index,
                    headerEnd: end,
                    endIndex: end,
                    children: [],
                };
            }
            frames.push({ node });
        } else if (hit.kind === 'close') {
            const frame = frames.pop();
            if (frame && frame.node) {
                // Extend the range to cover the whole closing "... %]" tag.
                const close = text.indexOf('%]', hit.index + hit.length);
                frame.node.endIndex = close === -1 ? hit.index + hit.length : close + 2;
                parentChildren().push(frame.node);
            }
        }
        // MID directives don't affect the definition stack.
    }

    // Attach any nodes left open (unbalanced document) at their current depth.
    while (frames.length) {
        const frame = frames.pop();
        if (frame && frame.node) parentChildren().push(frame.node);
    }

    return roots;
}

module.exports = {
    scanSymbols,
    documentSymbols,
};
