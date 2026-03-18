// @ts-check
'use strict';

const vscode = require('vscode');

// =============================================================================
// TT Document Symbol Provider
// =============================================================================

/**
 * Provider for document symbols (outline view, breadcrumbs)
 */
class TTDocumentSymbolProvider {
    /**
     * @param {vscode.TextDocument} document
     * @returns {vscode.DocumentSymbol[]}
     */
    provideDocumentSymbols(document) {
        const text = document.getText();
        const symbols = [];
        /**
         * @type {any[]}
         */
        const stack = [];

        // Find all TT tags
        const tagRegex = /\[%[-+~=]?[\s\S]*?[-+~]?%\]/g;
        let match;

        while ((match = tagRegex.exec(text)) !== null) {
            const tagText = match[0];
            const tagStart = match.index;
            const tagEnd = tagStart + tagText.length;

            // Parse the tag content
            const parsed = this.parseTag(tagText);
            if (!parsed) continue;

            const startPos = document.positionAt(tagStart);
            const endPos = document.positionAt(tagEnd);
            const fullRange = new vscode.Range(startPos, endPos);

            // Create symbol for different directive types
            const symbol = this.createSymbol(parsed, tagText, fullRange, startPos, document);
            if (!symbol) continue;

            // Handle nesting
            if (parsed.isBlockStart) {
                if (stack.length > 0) {
                    // Add as child of current parent
                    const parent = stack[stack.length - 1];
                    parent.children.push(symbol);
                } else {
                    // Top-level symbol
                    symbols.push(symbol);
                }

                // Push to stack if it requires END
                if (parsed.requiresEnd) {
                    stack.push(symbol);
                }
            } else if (parsed.isBlockEnd) {
                // Pop from stack and extend parent range
                if (stack.length > 0) {
                    const openSymbol = stack.pop();
                    if (openSymbol) {
                        openSymbol.range = new vscode.Range(openSymbol.range.start, endPos);
                    }
                }
            } else {
                // Regular symbol (SET, etc.) - add to current parent or top level
                if (stack.length > 0) {
                    const parent = stack[stack.length - 1];
                    parent.children.push(symbol);
                } else {
                    symbols.push(symbol);
                }
            }
        }

        return symbols;
    }

    /**
     * Parse a TT tag to extract directive information
     * @param {string} tagText
     * @returns {{directive: string, name: string, isBlockStart: boolean, isBlockEnd: boolean, requiresEnd: boolean, kind: vscode.SymbolKind} | undefined}
     */
    parseTag(tagText) {
        // Extract content between [% and %]
        const contentMatch = tagText.match(/\[%[-+~=]?\s*([\s\S]*?)\s*[-+~]?%\]/);
        if (!contentMatch) return;

        const content = contentMatch[1].trim();
        const words = content.split(/\s+/);
        if (words.length === 0) return;

        const directive = words[0].toUpperCase();
        const rest = words.slice(1).join(' ');

        // Determine symbol type
        switch (directive) {
            case 'BLOCK':
                return {
                    directive,
                    name: words[1] || '(anonymous)',
                    isBlockStart: true,
                    isBlockEnd: false,
                    requiresEnd: true,
                    kind: vscode.SymbolKind.Namespace
                };

            case 'MACRO':
                return {
                    directive,
                    name: words[1] ? words[1].split('(')[0] : '(anonymous)',
                    isBlockStart: true,
                    isBlockEnd: false,
                    requiresEnd: true,
                    kind: vscode.SymbolKind.Function
                };

            case 'IF':
            case 'UNLESS':
            case 'FOREACH':
            case 'FOR':
            case 'WHILE':
            case 'SWITCH':
            case 'TRY':
            case 'WRAPPER':
            case 'FILTER':
                return {
                    directive,
                    name: this.truncateLabel(rest, 30) || directive,
                    isBlockStart: true,
                    isBlockEnd: false,
                    requiresEnd: true,
                    kind: this.getSymbolKind(directive)
                };

            case 'END':
                return {
                    directive,
                    name: 'END',
                    isBlockStart: false,
                    isBlockEnd: true,
                    requiresEnd: false,
                    kind: vscode.SymbolKind.Null
                };

            case 'SET':
                return {
                    directive,
                    name: words[1] ? words[1].split('=')[0].trim() : '(anonymous)',
                    isBlockStart: false,
                    isBlockEnd: false,
                    requiresEnd: false,
                    kind: vscode.SymbolKind.Variable
                };

            case 'DEFAULT':
                return {
                    directive,
                    name: words[1] ? words[1].split('=')[0].trim() : '(anonymous)',
                    isBlockStart: false,
                    isBlockEnd: false,
                    requiresEnd: false,
                    kind: vscode.SymbolKind.Variable
                };

            case 'ELSE':
            case 'ELSIF':
            case 'CASE':
            case 'CATCH':
            case 'FINAL':
                return {
                    directive,
                    name: `${directive} ${this.truncateLabel(rest, 25)}`.trim(),
                    isBlockStart: false,
                    isBlockEnd: false,
                    requiresEnd: false,
                    kind: vscode.SymbolKind.EnumMember
                };

            case 'INCLUDE':
            case 'PROCESS':
                return {
                    directive,
                    name: words[1] ? words[1].replace(/['"]/g, '') : '(inline)',
                    isBlockStart: false,
                    isBlockEnd: false,
                    requiresEnd: false,
                    kind: vscode.SymbolKind.File
                };

            default:
                return undefined;
        }
    }

    /**
     * Create a DocumentSymbol from parsed tag info
     * @param {*} parsed
     * @param {string} tagText
     * @param {vscode.Range} fullRange
     * @param {vscode.Position} startPos
     * @param {vscode.TextDocument} document
     * @returns {vscode.DocumentSymbol}
     */
    createSymbol(parsed, tagText, fullRange, startPos, document) {
        // Get the range of just the name within the tag
        const nameRange = this.getNameRange(tagText, parsed.name, startPos, document);

        const symbol = new vscode.DocumentSymbol(
            parsed.name,
            parsed.directive,
            parsed.kind,
            fullRange,
            nameRange
        );

        symbol.children = [];
        return symbol;
    }

    /**
     * Get the range of the symbol name within the tag
     * @param {string} tagText
     * @param {string} name
     * @param {vscode.Position} tagStart
     * @param {vscode.TextDocument} document
     * @returns {vscode.Range}
     */
    getNameRange(tagText, name, tagStart, document) {
        const nameIndex = tagText.indexOf(name);
        if (nameIndex === -1) {
            // Fallback to tag start
            return new vscode.Range(tagStart, tagStart);
        }

        const nameStart = tagStart.translate(0, nameIndex);
        const nameEnd = nameStart.translate(0, name.length);
        return new vscode.Range(nameStart, nameEnd);
    }

    /**
     * Get symbol kind based on directive
     * @param {string} directive
     * @returns {vscode.SymbolKind}
     */
    getSymbolKind(directive) {
        const kinds = {
            'IF': vscode.SymbolKind.Event,
            'UNLESS': vscode.SymbolKind.Event,
            'FOREACH': vscode.SymbolKind.Array,
            'FOR': vscode.SymbolKind.Array,
            'WHILE': vscode.SymbolKind.Event,
            'SWITCH': vscode.SymbolKind.Enum,
            'TRY': vscode.SymbolKind.Event,
            'WRAPPER': vscode.SymbolKind.Namespace,
            'FILTER': vscode.SymbolKind.Operator
        };
        // @ts-ignore
        return kinds[directive] || vscode.SymbolKind.Namespace;
    }

    /**
     * Truncate a label for display
     * @param {string} label
     * @param {number} maxLen
     * @returns {string}
     */
    truncateLabel(label, maxLen) {
        if (!label) return '';
        const trimmed = label.trim();
        if (trimmed.length <= maxLen) return trimmed;
        return trimmed.substring(0, maxLen) + '...';
    }
}

// =============================================================================
// Exports
// =============================================================================

module.exports = {
    TTDocumentSymbolProvider
};
