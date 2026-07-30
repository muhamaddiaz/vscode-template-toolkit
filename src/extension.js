// @ts-check
'use strict';

const vscode = require('vscode');
const {
    createDocumentFormattingEditProvider,
    createDocumentRangeFormattingEditProvider,
} = require('./formatter');
const { BootstrapCompletionProvider, BootstrapHoverProvider } = require('./providers/bootstrap5-provider');
const { registerCommentToggle } = require('./providers/comment-toggle-provider');
const { registerTemplateLinks } = require('./providers/template-link-provider');
const { registerFolding } = require('./providers/folding-provider');
const { registerDiagnostics } = require('./providers/diagnostics-provider');
const { registerBlockEditing } = require('./providers/block-editing');
const { registerTTLanguage } = require('./providers/tt-language-provider');
const { registerTTSymbols } = require('./providers/tt-symbol-provider');
const { registerHtmlTagEditing } = require('./providers/html-tag-editing');
const { registerEmbeddedLanguages } = require('./providers/embedded-language-provider');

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

    // Go-to-definition for INCLUDE/PROCESS/WRAPPER/INSERT template references
    registerTemplateLinks(context);

    // Folding for TT block directives (IF/FOREACH/BLOCK/...)
    registerFolding(context);

    // Diagnostics for unbalanced block directives
    registerDiagnostics(context);

    // Block-aware editing: pad [% %] and auto-insert [% END %]
    registerBlockEditing(context);

    // TT directive + virtual-method IntelliSense (completion + hover)
    registerTTLanguage(context);

    // In-file BLOCK/MACRO/variable completion + go-to-definition
    registerTTSymbols(context);

    // HTML tag auto-close (e.g. typing "<div>" inserts "</div>")
    registerHtmlTagEditing(context);

    // Embedded HTML/CSS/JS IntelliSense (delegated to built-in language services)
    registerEmbeddedLanguages(context);
}

function deactivate() {}

module.exports = { activate, deactivate };