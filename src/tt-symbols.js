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

const { forEachTag } = require('./tt-block-scan');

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

module.exports = {
    scanSymbols,
};
