// @ts-check
'use strict';

const vscode = require('vscode');
const { getDirectiveDocs } = require('../data/tt-directives');

// =============================================================================
// TT Hover Provider
// =============================================================================

/**
 * Provider for hover information on TT directives
 */
class TTHoverProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.Hover | undefined}
     */
    provideHover(document, position) {
        // Check if we're inside a TT tag
        if (!this.isInsideTTTag(document, position)) {
            return undefined;
        }

        // Get the word at the position
        const wordRange = this.getTTWordRangeAtPosition(document, position);
        if (!wordRange) return;

        const word = document.getText(wordRange);
        const docs = getDirectiveDocs(word);

        if (!docs) return;

        // Build hover content
        const contents = new vscode.MarkdownString();

        // Description
        contents.appendMarkdown(`**${word}**\n\n`);
        contents.appendMarkdown(`${docs.description}\n\n`);

        // Syntax
        if (docs.syntax) {
            contents.appendMarkdown(`**Syntax:**\n`);
            contents.appendCodeblock(docs.syntax, 'tt');
        }

        // Examples
        if (docs.examples && docs.examples.length > 0) {
            contents.appendMarkdown(`**Examples:**\n`);
            for (const example of docs.examples) {
                contents.appendCodeblock(example, 'tt');
            }
        }

        // See also
        if (docs.seeAlso && docs.seeAlso.length > 0) {
            contents.appendMarkdown(`**See also:** ${docs.seeAlso.join(', ')}\n`);
        }

        contents.isTrusted = true;
        return new vscode.Hover(contents, wordRange);
    }

    /**
     * Check if position is inside a TT tag [% ... %]
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {boolean}
     */
    isInsideTTTag(document, position) {
        const text = document.getText();
        const offset = document.offsetAt(position);

        // Find the most recent [% before position
        let lastOpen = -1;
        let lastClose = -1;

        // Simple scan for TT tags
        const tagPattern = /\[%|%/g;
        let match;

        while ((match = tagPattern.exec(text)) !== null) {
            if (match.index >= offset) break;

            if (match[0] === '[%') {
                lastOpen = match.index;
            } else if (match[0] === '%' && text[match.index - 1] === ']') {
                lastClose = match.index;
            }
        }

        // Inside a tag if we have an open and no close after it
        return lastOpen > lastClose;
    }

    /**
     * Get word range for TT identifiers/directives
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.Range | undefined}
     */
    getTTWordRangeAtPosition(document, position) {
        const line = document.lineAt(position.line).text;
        const char = position.character;

        // Find word boundaries
        const wordPattern = /[a-zA-Z_][a-zA-Z0-9_]*/g;
        let match;

        while ((match = wordPattern.exec(line)) !== null) {
            const start = match.index;
            const end = start + match[0].length;

            if (start <= char && char <= end) {
                return new vscode.Range(
                    new vscode.Position(position.line, start),
                    new vscode.Position(position.line, end)
                );
            }
        }

        return undefined;
    }
}

// =============================================================================
// Exports
// =============================================================================

module.exports = {
    TTHoverProvider
};
