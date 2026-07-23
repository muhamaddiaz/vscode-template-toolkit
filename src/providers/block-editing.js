// @ts-check
'use strict';

const vscode = require('vscode');
const { BLOCK_OPEN_DIRECTIVES } = require('../formatter');

/**
 * Decide what (if anything) to do after a single character was typed to
 * complete a TT tag.
 *
 * Two behaviors:
 *  - "pad": the user just formed an empty "[%]" (the "]" coming from the
 *    bracket auto-close pair) → expand to "[%  %]" with the caret centered.
 *  - "end": the user just completed "[% <BLOCK_OPEN> ... %]" → offer to insert
 *    a matching "[% END %]".
 *
 * This is a pure function (no vscode APIs) so it can be unit-tested.
 *
 * @param {string} text - Full document text AFTER the keystroke.
 * @param {number} caret - Offset of the caret (immediately after typed char).
 * @param {string} typed - The single character that was typed.
 * @returns {{ action: 'pad' } | { action: 'end', tagEnd: number } | { action: 'none' }}
 */
function analyzeCompletion(text, caret, typed) {
    let tagEnd; // offset just after the closing "%]"
    let contentEnd; // offset just after the last content char, before "%]"

    if (typed === '%' && text[caret] === ']') {
        // Caret sits between the just-typed "%" and an existing "]".
        tagEnd = caret + 1;
        contentEnd = caret - 1;
    } else if (typed === ']' && text[caret - 2] === '%') {
        // Caret sits just after a manually-typed "%]".
        tagEnd = caret;
        contentEnd = caret - 2;
    } else {
        return { action: 'none' };
    }

    const openIdx = text.lastIndexOf('[%', contentEnd);
    if (openIdx === -1) return { action: 'none' };

    const between = text.slice(openIdx + 2, contentEnd);
    // Guard against nested/garbled tags between the opener and this closer.
    if (between.includes('[%') || between.includes('%]')) {
        return { action: 'none' };
    }

    // Empty tag → padding candidate (only when the closer was auto-inserted).
    if (/^\s*$/.test(between)) {
        return typed === '%' ? { action: 'pad' } : { action: 'none' };
    }

    // TT directives are case-sensitive uppercase keywords; only treat a whole
    // uppercase word as a directive (so a lowercase variable like `[% if x %]`
    // does not trigger an auto-END).
    const directiveMatch = between.match(/^[-+~=]?\s*([A-Z]+)(?![A-Za-z0-9_])/);
    if (!directiveMatch) return { action: 'none' };
    if (!BLOCK_OPEN_DIRECTIVES.has(directiveMatch[1])) {
        return { action: 'none' };
    }

    // Don't double-insert if an END already follows immediately.
    const rest = text.slice(tagEnd);
    if (/^\s*\[%[-+~=]?\s*END\b/i.test(rest)) {
        return { action: 'none' };
    }

    return { action: 'end', tagEnd };
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerBlockEditing(context) {
    let applying = false;

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((event) => {
            if (applying) return;

            const editor = vscode.window.activeTextEditor;
            if (!editor || editor.document !== event.document) return;
            if (event.document.languageId !== 'tt') return;
            if (event.contentChanges.length !== 1) return;

            const change = event.contentChanges[0];
            // Only react to a single typed character (not paste/delete/replace).
            if (change.rangeLength !== 0 || change.text.length !== 1) return;

            const config = vscode.workspace.getConfiguration('tt', event.document.uri);
            const text = event.document.getText();
            const caret = event.document.offsetAt(change.range.start) + 1;

            const result = analyzeCompletion(text, caret, change.text);

            if (result.action === 'pad') {
                if (!config.get('autoCloseTag', true)) return;
                applying = true;
                const caretPos = event.document.positionAt(caret);
                const bracketPos = event.document.positionAt(caret + 1); // the "]"
                editor.edit((builder) => {
                    // "[%]" -> "[%  %]" via a single replace of the "]" (no
                    // overlapping edits); caret is recentered afterwards.
                    builder.replace(new vscode.Range(caretPos, bracketPos), '  %]');
                }, { undoStopBefore: false, undoStopAfter: false }).then((ok) => {
                    if (ok) {
                        const p = event.document.positionAt(caret + 1);
                        editor.selection = new vscode.Selection(p, p);
                    }
                    applying = false;
                }, () => { applying = false; });
            } else if (result.action === 'end') {
                if (!config.get('autoInsertEndTag', true)) return;
                applying = true;
                const insertPos = event.document.positionAt(result.tagEnd);
                editor.edit((builder) => {
                    builder.insert(insertPos, '[% END %]');
                }, { undoStopBefore: false, undoStopAfter: false }).then((ok) => {
                    if (ok) {
                        // Keep the caret right after the opener, before the END.
                        const p = event.document.positionAt(result.tagEnd);
                        editor.selection = new vscode.Selection(p, p);
                    }
                    applying = false;
                }, () => { applying = false; });
            }
        })
    );
}

module.exports = {
    analyzeCompletion,
    registerBlockEditing,
};
