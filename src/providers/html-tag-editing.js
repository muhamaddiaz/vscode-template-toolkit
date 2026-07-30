// @ts-check
'use strict';

const vscode = require('vscode');
const { openTagEndingAt } = require('../html-scan');

/**
 * Decide whether typing `>` at `caret` completes an HTML open tag that should
 * receive an auto-inserted closing tag, and return the tag name if so.
 *
 * Pure (no vscode APIs) so it can be unit-tested.
 *
 * @param {string} text - Document text AFTER the `>` was typed.
 * @param {number} caret - Offset just after the typed `>`.
 * @returns {{ tag: string } | null}
 */
function autoCloseTag(text, caret) {
    const info = openTagEndingAt(text, caret - 1);
    if (!info) return null;

    // Don't duplicate an existing matching close tag immediately after.
    const rest = text.slice(caret);
    const closeRe = new RegExp('^\\s*</' + info.tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    if (closeRe.test(rest)) return null;

    return info;
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerHtmlTagEditing(context) {
    let applying = false;

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((event) => {
            if (applying) return;

            const editor = vscode.window.activeTextEditor;
            if (!editor || editor.document !== event.document) return;
            if (event.document.languageId !== 'tt') return;
            if (event.contentChanges.length !== 1) return;

            const change = event.contentChanges[0];
            if (change.rangeLength !== 0 || change.text !== '>') return;

            const config = vscode.workspace.getConfiguration('tt', event.document.uri);
            if (!config.get('autoCloseHtmlTag', true)) return;

            const text = event.document.getText();
            const caret = event.document.offsetAt(change.range.start) + 1;

            const result = autoCloseTag(text, caret);
            if (!result) return;

            applying = true;
            const insertPos = event.document.positionAt(caret);
            editor.edit((builder) => {
                builder.insert(insertPos, '</' + result.tag + '>');
            }, { undoStopBefore: false, undoStopAfter: false }).then((ok) => {
                if (ok) {
                    // Keep the caret between the open and close tags.
                    const p = event.document.positionAt(caret);
                    editor.selection = new vscode.Selection(p, p);
                }
                applying = false;
            }, () => { applying = false; });
        })
    );
}

module.exports = {
    autoCloseTag,
    registerHtmlTagEditing,
};
