// @ts-check
'use strict';

const vscode = require('vscode');

// =============================================================================
// TT Definition Provider
// =============================================================================

/**
 * Provider for go-to-definition functionality
 */
class TTDefinitionProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {vscode.Location | vscode.Location[] | undefined}
     */
    provideDefinition(document, position) {
        const wordRange = document.getWordRangeAtPosition(position, /[a-zA-Z_][a-zA-Z0-9_]*/);
        if (!wordRange) return;

        const word = document.getText(wordRange);
        const text = document.getText();

        // Try to find definition in order of priority
        const locations = [];

        // 1. Check for SET variable definition
        const setLocation = this.findSetDefinition(text, word, document);
        if (setLocation) locations.push(setLocation);

        // 2. Check for MACRO definition
        const macroLocation = this.findMacroDefinition(text, word, document);
        if (macroLocation) locations.push(macroLocation);

        // 3. Check for BLOCK definition
        const blockLocation = this.findBlockDefinition(text, word, document);
        if (blockLocation) locations.push(blockLocation);

        // 4. Check for INCLUDE/PROCESS file reference (if word looks like a filename)
        const fileLocation = this.findFileDefinition(word, document);
        if (fileLocation) locations.push(fileLocation);

        return locations.length > 0 ? locations : undefined;
    }

    /**
     * Find SET variable definition
     * @param {string} text
     * @param {string} word
     * @param {vscode.TextDocument} document
     * @returns {vscode.Location | undefined}
     */
    findSetDefinition(text, word, document) {
        // Match [% SET word = ... %] or [% word = ... %]
        const patterns = [
            new RegExp(`\\[%[-+~=]?\\s*SET\\s+${this.escapeRegex(word)}\\s*=`, 'i'),
            new RegExp(`\\[%[-+~=]?\\s*${this.escapeRegex(word)}\\s*=`, 'i')
        ];

        for (const pattern of patterns) {
            const match = pattern.exec(text);
            if (match) {
                const pos = document.positionAt(match.index);
                // Find the word position within the match
                const wordMatch = match[0].match(new RegExp(`\\b${this.escapeRegex(word)}\\b`, 'i'));
                if (wordMatch && wordMatch.index !== undefined) {
                    const wordStart = document.positionAt(match.index + wordMatch.index);
                    const wordEnd = document.positionAt(match.index + wordMatch.index + word.length);
                    return new vscode.Location(document.uri, new vscode.Range(wordStart, wordEnd));
                }
                return new vscode.Location(document.uri, pos);
            }
        }
        return undefined;
    }

    /**
     * Find MACRO definition
     * @param {string} text
     * @param {string} word
     * @param {vscode.TextDocument} document
     * @returns {vscode.Location | undefined}
     */
    findMacroDefinition(text, word, document) {
        const pattern = new RegExp(`\\[%[-+~=]?\\s*MACRO\\s+${this.escapeRegex(word)}\\s*\\(`, 'i');
        const match = pattern.exec(text);

        if (match) {
            const wordMatch = match[0].match(new RegExp(`\\b${this.escapeRegex(word)}\\b`, 'i'));
            if (wordMatch && wordMatch.index !== undefined) {
                const wordStart = document.positionAt(match.index + wordMatch.index);
                const wordEnd = document.positionAt(match.index + wordMatch.index + word.length);
                return new vscode.Location(document.uri, new vscode.Range(wordStart, wordEnd));
            }
        }
        return undefined;
    }

    /**
     * Find BLOCK definition
     * @param {string} text
     * @param {string} word
     * @param {vscode.TextDocument} document
     * @returns {vscode.Location | undefined}
     */
    findBlockDefinition(text, word, document) {
        const pattern = new RegExp(`\\[%[-+~=]?\\s*BLOCK\\s+${this.escapeRegex(word)}\\s*[-+~]?%\]`, 'i');
        const match = pattern.exec(text);

        if (match) {
            const wordMatch = match[0].match(new RegExp(`\\b${this.escapeRegex(word)}\\b`, 'i'));
            if (wordMatch && wordMatch.index !== undefined) {
                const wordStart = document.positionAt(match.index + wordMatch.index);
                const wordEnd = document.positionAt(match.index + wordMatch.index + word.length);
                return new vscode.Location(document.uri, new vscode.Range(wordStart, wordEnd));
            }
        }
        return undefined;
    }

    /**
     * Find file definition for INCLUDE/PROCESS
     * @param {string} word
     * @param {vscode.TextDocument} document
     * @returns {vscode.Location | undefined}
     */
    findFileDefinition(word, document) {
        // If word looks like a filename (contains .tt or is a path)
        if (!word.includes('.') && !word.includes('/')) return undefined;

        // Look for the file in the workspace
        const currentDir = document.uri.with({ path: document.uri.path.replace(/\/[^/]*$/, '') });
        const possiblePaths = [
            `${word}`,
            `${word}.tt`,
            `${word}.tt3`,
            `${word}.html.tt`
        ];

        for (const relativePath of possiblePaths) {
            const fileUri = currentDir.with({ path: `${currentDir.path}/${relativePath}` });
            try {
                // Check if file exists using stat (synchronous check not available, skip for now)
                // Return the first potential match
                return new vscode.Location(fileUri, new vscode.Position(0, 0));
            } catch {
                // File doesn't exist, continue
            }
        }
        return undefined;
    }

    /**
     * Escape special regex characters
     * @param {string} str
     * @returns {string}
     */
    escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
}

// =============================================================================
// Exports
// =============================================================================

module.exports = {
    TTDefinitionProvider
};
