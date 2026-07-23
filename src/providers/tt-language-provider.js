// @ts-check
'use strict';

const vscode = require('vscode');
const { TT_DIRECTIVES, TT_VMETHODS } = require('../data/tt-language');

/**
 * Decide what kind of completion to offer given the text before the cursor.
 *
 * Pure (no vscode APIs) so it can be unit-tested.
 *
 *  - 'vmethod'   — cursor is right after a `value.` access inside a tag.
 *  - 'directive' — cursor is at the start of a statement inside a tag.
 *  - null        — not inside a `[% %]` tag, or mid-expression.
 *
 * @param {string} before - Document text from the start to the cursor.
 * @returns {'vmethod' | 'directive' | null}
 */
function completionContext(before) {
    const lastOpen = before.lastIndexOf('[%');
    const lastClose = before.lastIndexOf('%]');
    if (lastOpen <= lastClose) return null; // not inside a tag

    // Virtual method: `<word|)|]> . <partial>` immediately before the cursor.
    if (/[\w)\]]\s*\.\s*[A-Za-z_]*$/.test(before)) {
        return 'vmethod';
    }

    // Directive: the current statement (since the last '[%' or ';') is just a
    // leading word being typed.
    const inner = before.slice(lastOpen + 2);
    const lastStatement = inner.split(';').pop() || '';
    if (/^[-+~=]?\s*[A-Za-z_]*$/.test(lastStatement)) {
        return 'directive';
    }

    return null;
}

/**
 * Completion provider for TT directives and virtual methods.
 */
class TTCompletionProvider {
    constructor() {
        this.directiveItems = Object.entries(TT_DIRECTIVES).map(([name, doc]) => {
            const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Keyword);
            item.detail = 'TT directive';
            item.documentation = new vscode.MarkdownString(doc);
            return item;
        });

        this.vmethodItems = Object.entries(TT_VMETHODS).map(([name, info]) => {
            const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Method);
            item.detail = `TT ${info.cat} virtual method`;
            item.documentation = new vscode.MarkdownString(info.doc);
            return item;
        });
    }

    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.CompletionItem[]}
     */
    provideCompletionItems(document, position) {
        const before = document.getText(
            new vscode.Range(new vscode.Position(0, 0), position)
        );
        const kind = completionContext(before);
        if (kind === 'vmethod') return this.vmethodItems;
        if (kind === 'directive') return this.directiveItems;
        return [];
    }
}

/**
 * Hover provider for TT directives and virtual methods.
 */
class TTHoverProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.Hover | undefined}
     */
    provideHover(document, position) {
        const range = document.getWordRangeAtPosition(position, /[A-Za-z_][A-Za-z0-9_]*/);
        if (!range) return;

        const word = document.getText(range);
        const before = document.getText(
            new vscode.Range(new vscode.Position(0, 0), range.start)
        );

        // Must be inside a [% %] tag.
        if (before.lastIndexOf('[%') <= before.lastIndexOf('%]')) return;

        const afterDot = /\.\s*$/.test(before);

        if (afterDot && TT_VMETHODS[word]) {
            const info = TT_VMETHODS[word];
            const md = new vscode.MarkdownString();
            md.appendCodeblock('.' + word, 'tt');
            md.appendMarkdown(`**TT ${info.cat} virtual method**\n\n${info.doc}`);
            return new vscode.Hover(md, range);
        }

        // Directives are case-sensitive uppercase keywords.
        if (!afterDot && Object.prototype.hasOwnProperty.call(TT_DIRECTIVES, word)) {
            const md = new vscode.MarkdownString();
            md.appendCodeblock(`[% ${word} %]`, 'tt');
            md.appendMarkdown(`**TT directive**\n\n${TT_DIRECTIVES[word]}`);
            return new vscode.Hover(md, range);
        }

        return undefined;
    }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerTTLanguage(context) {
    const selector = [{ language: 'tt' }];
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            selector,
            new TTCompletionProvider(),
            '.'
        ),
        vscode.languages.registerHoverProvider(selector, new TTHoverProvider())
    );
}

module.exports = {
    completionContext,
    TTCompletionProvider,
    TTHoverProvider,
    registerTTLanguage,
};
