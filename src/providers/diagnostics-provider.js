// @ts-check
'use strict';

const vscode = require('vscode');

// =============================================================================
// Constants - TT Directive Categories (reused from formatter.js)
// =============================================================================

/**
 * Directives that open a block (require matching END)
 */
const BLOCK_OPEN_DIRECTIVES = new Set([
    'IF', 'UNLESS', 'FOREACH', 'FOR', 'WHILE', 'SWITCH', 'TRY',
    'BLOCK', 'WRAPPER', 'FILTER', 'MACRO'
]);

/**
 * Directives in the middle of a block (ELSE, ELSIF, etc.)
 */
const BLOCK_MID_DIRECTIVES = new Set([
    'ELSE', 'ELSIF', 'CASE', 'CATCH', 'FINAL'
]);

/**
 * Directives that close a block
 */
const BLOCK_CLOSE_DIRECTIVES = new Set(['END']);

/**
 * TT tag pattern for matching
 */
const TT_TAG_PATTERN = /\[%[-+~=]?\s*([A-Z]+)/gi;

// =============================================================================
// Diagnostics Provider
// =============================================================================

/**
 * Validate a TT document and return diagnostics
 * @param {vscode.TextDocument} document
 * @returns {vscode.Diagnostic[]}
 */
function validateDocument(document) {
    const text = document.getText();
    const diagnostics = [];
    const stack = [];

    // Find all TT tags
    const tagRegex = /\[%[-+~=]?[\s\S]*?[-+~]?%\]/g;
    let match;

    while ((match = tagRegex.exec(text)) !== null) {
        const tagText = match[0];
        const tagStart = match.index;
        const tagEnd = tagStart + tagText.length;

        // Extract the first directive keyword from the tag
        const directiveMatch = tagText.match(/\[%[-+~=]?\s*(\w+)/);
        if (!directiveMatch) continue;

        const keyword = directiveMatch[1].toUpperCase();
        const startPos = document.positionAt(tagStart);
        const endPos = document.positionAt(tagEnd);
        const range = new vscode.Range(startPos, endPos);

        // Check if this is a block-opening directive
        if (BLOCK_OPEN_DIRECTIVES.has(keyword)) {
            stack.push({ keyword, range, startPos });
        }
        // Check if this is a mid-block directive
        else if (BLOCK_MID_DIRECTIVES.has(keyword)) {
            // Mid directives need a preceding open block
            if (stack.length === 0) {
                diagnostics.push(
                    new vscode.Diagnostic(
                        range,
                        `[${keyword}] without matching opening directive`,
                        vscode.DiagnosticSeverity.Error
                    )
                );
            } else {
                // Validate that mid directive matches the block type
                const openBlock = stack[stack.length - 1];
                const validMid = isValidMidDirective(keyword, openBlock.keyword);
                if (!validMid) {
                    diagnostics.push(
                        new vscode.Diagnostic(
                            range,
                            `[${keyword}] not valid in [${openBlock.keyword}] block`,
                            vscode.DiagnosticSeverity.Error
                        )
                    );
                }
            }
        }
        // Check if this is END
        else if (keyword === 'END') {
            if (stack.length === 0) {
                diagnostics.push(
                    new vscode.Diagnostic(
                        range,
                        'Unmatched [% END %]',
                        vscode.DiagnosticSeverity.Error
                    )
                );
            } else {
                stack.pop();
            }
        }
    }

    // Any remaining items in stack are unclosed blocks
    for (const open of stack) {
        diagnostics.push(
            new vscode.Diagnostic(
                open.range,
                `Unclosed [${open.keyword}] block - missing [% END %]`,
                vscode.DiagnosticSeverity.Error
            )
        );
    }

    return diagnostics;
}

/**
 * Check if a mid-block directive is valid for the given open block type
 * @param {string} midDirective - The mid directive (ELSE, ELSIF, etc.)
 * @param {string} openDirective - The opening directive (IF, FOREACH, etc.)
 * @returns {boolean}
 */
function isValidMidDirective(midDirective, openDirective) {
    const validMids = {
        'IF': ['ELSE', 'ELSIF'],
        'UNLESS': ['ELSE', 'ELSIF'],
        'FOREACH': ['ELSE'],
        'FOR': ['ELSE'],
        'WHILE': ['ELSE'],
        'SWITCH': ['CASE'],
        'TRY': ['CATCH', 'FINAL']
    };

    const valid = validMids[openDirective];
    if (!valid) return false;
    return valid.includes(midDirective);
}

// =============================================================================
// Registration
// =============================================================================

/**
 * Register diagnostics provider
 * @param {vscode.ExtensionContext} context
 */
function registerDiagnostics(context) {
    const collection = vscode.languages.createDiagnosticCollection('tt');

    /**
     * Validate and update diagnostics for a document
     * @param {vscode.TextDocument} document
     */
    function updateDiagnostics(document) {
        if (document.languageId !== 'tt') return;

        const diagnostics = validateDocument(document);
        collection.set(document.uri, diagnostics);
    }

    // Validate on open
    if (vscode.window.activeTextEditor) {
        updateDiagnostics(vscode.window.activeTextEditor.document);
    }

    // Event subscriptions
    context.subscriptions.push(
        collection,

        // Validate when document is opened
        vscode.workspace.onDidOpenTextDocument(updateDiagnostics),

        // Validate when document is saved
        vscode.workspace.onDidSaveTextDocument(updateDiagnostics),

        // Clear when document is closed
        vscode.workspace.onDidCloseTextDocument(doc => {
            collection.delete(doc.uri);
        }),

        // Validate when switching to a TT file
        vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor) {
                updateDiagnostics(editor.document);
            }
        })
    );
}

// =============================================================================
// Exports
// =============================================================================

module.exports = {
    registerDiagnostics,
    validateDocument,
    BLOCK_OPEN_DIRECTIVES,
    BLOCK_MID_DIRECTIVES,
    BLOCK_CLOSE_DIRECTIVES
};
