// @ts-check
'use strict';

const vscode = require('vscode');
const { scanBlockDirectives } = require('../tt-block-scan');

/**
 * Analyze block-directive balance and return diagnostics.
 *
 * @param {vscode.TextDocument} document
 * @returns {vscode.Diagnostic[]}
 */
function computeBlockDiagnostics(document) {
    const diagnostics = [];

    /** @type {{ word: string, index: number, length: number }[]} */
    const stack = [];

    for (const hit of scanBlockDirectives(document.getText())) {
        if (hit.kind === 'open') {
            stack.push(hit);
        } else if (hit.kind === 'close') {
            if (stack.length === 0) {
                diagnostics.push(new vscode.Diagnostic(
                    new vscode.Range(document.positionAt(hit.index), document.positionAt(hit.index + hit.length)),
                    'Unexpected [% END %] without a matching block directive.',
                    vscode.DiagnosticSeverity.Error
                ));
            } else {
                stack.pop();
            }
        }
        // MID directives (ELSE/ELSIF/CASE/...) are ignored for balance.
    }

    for (const open of stack) {
        diagnostics.push(new vscode.Diagnostic(
            new vscode.Range(document.positionAt(open.index), document.positionAt(open.index + open.length)),
            `Unclosed [% ${open.word} %] — missing a matching [% END %].`,
            vscode.DiagnosticSeverity.Error
        ));
    }

    return diagnostics;
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerDiagnostics(context) {
    const collection = vscode.languages.createDiagnosticCollection('tt');
    context.subscriptions.push(collection);

    /** @type {Map<string, NodeJS.Timeout>} */
    const timers = new Map();

    function isEnabled(document) {
        return vscode.workspace
            .getConfiguration('tt', document.uri)
            .get('diagnostics.enabled', true);
    }

    function refresh(document) {
        if (!document || document.languageId !== 'tt') return;
        if (!isEnabled(document)) {
            collection.delete(document.uri);
            return;
        }
        collection.set(document.uri, computeBlockDiagnostics(document));
    }

    function scheduleRefresh(document) {
        if (!document || document.languageId !== 'tt') return;
        const key = document.uri.toString();
        const existing = timers.get(key);
        if (existing) clearTimeout(existing);
        timers.set(key, setTimeout(() => {
            timers.delete(key);
            refresh(document);
        }, 300));
    }

    context.subscriptions.push(
        vscode.workspace.onDidOpenTextDocument(refresh),
        vscode.workspace.onDidChangeTextDocument((e) => scheduleRefresh(e.document)),
        vscode.workspace.onDidCloseTextDocument((doc) => {
            collection.delete(doc.uri);
            const key = doc.uri.toString();
            const t = timers.get(key);
            if (t) { clearTimeout(t); timers.delete(key); }
        }),
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('tt.diagnostics.enabled')) {
                vscode.workspace.textDocuments.forEach(refresh);
            }
        })
    );

    // Lint whatever is already open at activation.
    vscode.workspace.textDocuments.forEach(refresh);
}

module.exports = {
    computeBlockDiagnostics,
    registerDiagnostics,
};
