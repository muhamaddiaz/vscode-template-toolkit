// @ts-check
'use strict';

const vscode = require('vscode');
const {
    createDocumentFormattingEditProvider,
    createDocumentRangeFormattingEditProvider,
} = require('./formatter');
const { BootstrapCompletionProvider, BootstrapHoverProvider } = require('./providers/bootstrap5-provider');
const { registerCommentToggle } = require('./providers/comment-toggle-provider');
const { registerDiagnostics } = require('./providers/diagnostics-provider');
const { TTDefinitionProvider } = require('./providers/definition-provider');
const { TTHoverProvider } = require('./providers/hover-provider');
const { TTDocumentSymbolProvider } = require('./providers/document-symbol-provider');

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    const selector = [{ language: 'tt' }];

    // Format entire document
    context.subscriptions.push(
        vscode.languages.registerDocumentFormattingEditProvider(
            selector,
            createDocumentFormattingEditProvider()
        )
    );

    // Format selection (expands to full lines for correct indentation)
    context.subscriptions.push(
        vscode.languages.registerDocumentRangeFormattingEditProvider(
            selector,
            createDocumentRangeFormattingEditProvider()
        )
    );

    // Bootstrap IntelliSense - Completion Provider
    const bootstrapCompletionProvider = new BootstrapCompletionProvider();
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            selector,
            bootstrapCompletionProvider,
            '"', "'", ' ', '-'
        )
    );

    // Bootstrap IntelliSense - Hover Provider
    const bootstrapHoverProvider = new BootstrapHoverProvider();
    context.subscriptions.push(
        vscode.languages.registerHoverProvider(selector, bootstrapHoverProvider)
    );

    // Context-aware comment toggle
    registerCommentToggle(context);

    // Diagnostics provider (validation)
    registerDiagnostics(context);

    // Definition provider (go to definition)
    context.subscriptions.push(
        vscode.languages.registerDefinitionProvider(
            selector,
            new TTDefinitionProvider()
        )
    );

    // Hover provider (directive documentation)
    context.subscriptions.push(
        vscode.languages.registerHoverProvider(
            selector,
            new TTHoverProvider()
        )
    );

    // Document symbol provider (outline view)
    context.subscriptions.push(
        vscode.languages.registerDocumentSymbolProvider(
            selector,
            new TTDocumentSymbolProvider()
        )
    );
}

function deactivate() {}

module.exports = { activate, deactivate };