// @ts-check
'use strict';

const vscode = require('vscode');
const { scanBlockDirectives } = require('../tt-block-scan');
const { htmlFoldPairs } = require('../html-scan');

/**
 * Folding provider for Template Toolkit block directives and HTML elements.
 *
 * TT directives are matched in source order via the shared scanner, so a
 * self-contained one-line block ("[% IF x %]...[% END %]") produces no fold and
 * chained same-line blocks ("[% END %][% IF %]") are paired correctly. HTML
 * elements are paired by a TT-aware tag scanner.
 */
class TTFoldingProvider {
    /**
     * @param {vscode.TextDocument} document
     * @returns {vscode.FoldingRange[]}
     */
    provideFoldingRanges(document) {
        const text = document.getText();
        const ranges = [];

        // TT block directives.
        /** @type {number[]} */
        const stack = [];
        for (const hit of scanBlockDirectives(text)) {
            const line = document.positionAt(hit.index).line;
            if (hit.kind === 'open') {
                stack.push(line);
            } else if (hit.kind === 'close') {
                const openLine = stack.pop();
                if (openLine !== undefined && line > openLine) {
                    ranges.push(new vscode.FoldingRange(openLine, line, vscode.FoldingRangeKind.Region));
                }
            }
        }

        // HTML elements.
        for (const [openIndex, closeIndex] of htmlFoldPairs(text)) {
            const openLine = document.positionAt(openIndex).line;
            const closeLine = document.positionAt(closeIndex).line;
            if (closeLine > openLine) {
                ranges.push(new vscode.FoldingRange(openLine, closeLine, vscode.FoldingRangeKind.Region));
            }
        }

        return ranges;
    }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerFolding(context) {
    context.subscriptions.push(
        vscode.languages.registerFoldingRangeProvider(
            [{ language: 'tt' }],
            new TTFoldingProvider()
        )
    );
}

module.exports = {
    TTFoldingProvider,
    registerFolding,
};
