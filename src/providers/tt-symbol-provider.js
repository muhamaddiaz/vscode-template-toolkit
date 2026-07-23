// @ts-check
'use strict';

const vscode = require('vscode');
const { scanSymbols, documentSymbols } = require('../tt-symbols');

/**
 * True if the cursor (given the text before it) is inside a "[% %]" tag and not
 * positioned right after a "." member access.
 *
 * @param {string} before - Document text from the start to the cursor.
 * @returns {boolean}
 */
function inSymbolContext(before) {
    if (before.lastIndexOf('[%') <= before.lastIndexOf('%]')) return false; // not in a tag
    if (/\.\s*[A-Za-z_]*$/.test(before)) return false; // member access -> vmethods handle it
    return true;
}

/**
 * Cache scanSymbols by document version so repeated completion/definition
 * lookups on an unchanged document don't re-parse it.
 * @type {WeakMap<object, { version: number, symbols: import('../tt-symbols').SymbolSet }>}
 */
const cache = new WeakMap();

/**
 * @param {vscode.TextDocument} document
 * @returns {import('../tt-symbols').SymbolSet}
 */
function getSymbols(document) {
    const cached = cache.get(document);
    if (cached && cached.version === document.version) {
        return cached.symbols;
    }
    const symbols = scanSymbols(document.getText());
    cache.set(document, { version: document.version, symbols });
    return symbols;
}

/**
 * Completion for in-file BLOCK / MACRO names and variables.
 */
class TTSymbolCompletionProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.CompletionItem[]}
     */
    provideCompletionItems(document, position) {
        const before = document.getText(
            new vscode.Range(new vscode.Position(0, 0), position)
        );
        if (!inSymbolContext(before)) return [];

        const { blocks, macros, variables } = getSymbols(document);
        const items = [];
        const seen = new Set();

        const add = (name, kind, detail) => {
            if (seen.has(kind + ':' + name)) return;
            seen.add(kind + ':' + name);
            const item = new vscode.CompletionItem(name, kind);
            item.detail = detail;
            items.push(item);
        };

        for (const b of blocks) add(b.name, vscode.CompletionItemKind.Class, 'TT block');
        for (const m of macros) add(m.name, vscode.CompletionItemKind.Function, 'TT macro');
        for (const v of variables) add(v.name, vscode.CompletionItemKind.Variable, 'TT variable');

        return items;
    }
}

/**
 * Go-to-definition for BLOCK / MACRO / variable references within the same file.
 */
class TTDefinitionProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.Location | undefined}
     */
    provideDefinition(document, position) {
        const range = document.getWordRangeAtPosition(position, /[\w./-]+/);
        if (!range) return;

        const word = document.getText(range);
        const { blocks, macros, variables } = getSymbols(document);

        // Try the full token first (block names may contain "/" or "."), then
        // the leading identifier segment (for "foo.bar" -> variable "foo").
        const head = word.split(/[./]/)[0];

        const def =
            blocks.find((b) => b.name === word) ||
            macros.find((m) => m.name === word) ||
            variables.find((v) => v.name === word) ||
            blocks.find((b) => b.name === head) ||
            macros.find((m) => m.name === head) ||
            variables.find((v) => v.name === head);

        if (!def) return;
        return new vscode.Location(document.uri, document.positionAt(def.index));
    }
}

/**
 * Outline / breadcrumbs for BLOCK and MACRO definitions.
 */
class TTDocumentSymbolProvider {
    /**
     * @param {vscode.TextDocument} document
     * @returns {vscode.DocumentSymbol[]}
     */
    provideDocumentSymbols(document) {
        const toSymbol = (node) => {
            const range = new vscode.Range(
                document.positionAt(node.startIndex),
                document.positionAt(node.endIndex)
            );
            const selectionRange = new vscode.Range(
                document.positionAt(node.startIndex),
                document.positionAt(node.headerEnd)
            );
            const kind = node.kind === 'MACRO'
                ? vscode.SymbolKind.Function
                : vscode.SymbolKind.Module;
            const symbol = new vscode.DocumentSymbol(node.name, node.kind, kind, range, selectionRange);
            symbol.children = node.children.map(toSymbol);
            return symbol;
        };

        return documentSymbols(document.getText()).map(toSymbol);
    }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerTTSymbols(context) {
    const selector = [{ language: 'tt' }];
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            selector,
            new TTSymbolCompletionProvider()
        ),
        vscode.languages.registerDefinitionProvider(
            selector,
            new TTDefinitionProvider()
        ),
        vscode.languages.registerDocumentSymbolProvider(
            selector,
            new TTDocumentSymbolProvider()
        )
    );
}

module.exports = {
    inSymbolContext,
    TTSymbolCompletionProvider,
    TTDefinitionProvider,
    TTDocumentSymbolProvider,
    registerTTSymbols,
};
