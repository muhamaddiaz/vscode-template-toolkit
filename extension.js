// @ts-check
'use strict';

const vscode = require('vscode');
const beautify = require('js-beautify');
const { BootstrapCompletionProvider, BootstrapHoverProvider } = require('./bootstrap');

const TT_OPEN_KW  = new Set(['IF','UNLESS','FOREACH','FOR','WHILE','SWITCH','TRY','BLOCK','WRAPPER','FILTER','MACRO']);
const TT_MID_KW   = new Set(['ELSE','ELSIF','CASE','CATCH','FINAL']);
const TT_CLOSE_KW = new Set(['END']);

/** @param {vscode.TextDocument} doc */
function getIndentString(doc) {
    const cfg = vscode.workspace.getConfiguration('editor', doc.uri);
    const size  = /** @type {number}  */ (cfg.get('tabSize', 2));
    const spaces = /** @type {boolean} */ (cfg.get('insertSpaces', true));
    return spaces ? ' '.repeat(size) : '\t';
}

/**
 * @param {string} text
 * @returns {{ substituted: string, stored: string[] }}
 */
function protectTT(text) {
    /**
     * @type {string[]}
     */
    const stored = [];
    const substituted = text.replace(/\[%[-+~=]?[\s\S]*?[-+~]?%\]/g, match => {
        const id = stored.length;
        stored.push(match);
        return `[__TT${id}__]`;
    });
    return { substituted, stored };
}

/**
 * @param {string} text
 * @param {string[]} stored
 */
function restoreTT(text, stored) {
    return text.replace(/\[__TT(\d+)__\]/g, (_, id) => stored[+id]);
}

/**
 * @param {string} text
 * @param {string} indentStr
 */
function applyTTIndentation(text, indentStr) {
    const lines  = text.split('\n');
    const result = [];
    let ttLevel  = 0;

    for (const line of lines) {
        const trimmed = line.trim();

        if (!trimmed) {
            result.push('');
            continue;
        }

        // Leading whitespace from js-beautify (HTML structural indent)
        const baseIndent = /** @type {string} */ (line.match(/^(\s*)/)?.[1] ?? '');

        let outputDeindent = 0;
        let netChange = 0;

        const tagRe = /\[%[-+~=]?\s*([A-Z]+)/gi;
        let m;
        while ((m = tagRe.exec(trimmed)) !== null) {
            const kw = m[1].toUpperCase();
            if (TT_CLOSE_KW.has(kw) || TT_MID_KW.has(kw)) outputDeindent++;
            if (TT_OPEN_KW.has(kw)) netChange++;
            if (TT_CLOSE_KW.has(kw)) netChange--;
        }
        const outputLevel = Math.max(0, ttLevel - outputDeindent);
        result.push(baseIndent + indentStr.repeat(outputLevel) + trimmed);

        ttLevel = Math.max(0, ttLevel + netChange);
    }

    return result.join('\n');
}

/**
 * @param {string} text
 * @param {vscode.TextDocument} doc
 */
function formatText(text, doc) {
    const indentStr  = getIndentString(doc);
    const cfg        = vscode.workspace.getConfiguration('editor', doc.uri);
    const tabSize    = /** @type {number}  */ (cfg.get('tabSize', 2));
    const useSpaces  = /** @type {boolean} */ (cfg.get('insertSpaces', true));

    // Stage 1 — protect TT tags from beautify
    const { substituted, stored } = protectTT(text);

    // Stage 2 — HTML formatting (TT placeholders are treated as inert text)
    const htmlFormatted = beautify.html(substituted, {
        indent_size:            tabSize,
        indent_char:            useSpaces ? ' ' : '\t',
        max_preserve_newlines:  1,
        preserve_newlines:      true,
        wrap_line_length:       0,
        end_with_newline:       true,
        extra_liners:           [],
        wrap_attributes:        'auto',
        unformatted:            [],
    });

    // Stage 3 — restore TT tags
    const restored = restoreTT(htmlFormatted, stored);

    // Stage 4 — add TT block indentation on top of HTML indentation
    return applyTTIndentation(restored, indentStr);
}

// ── Smart Comment Toggling ────────────────────────────────────────────────────

const TT_TAG_OPEN  = '[%';
const TT_TAG_CLOSE = '%]';
const HTML_COMMENT_OPEN  = '<!--';
const HTML_COMMENT_CLOSE = '-->';

/**
 * Check if a position is inside a TT tag block [% ... %]
 * @param {vscode.TextDocument} document
 * @param {number} offset
 */
function isInTTContext(document, offset) {
    const text = document.getText();
    let depth = 0;
    let pos = 0;

    while (pos < offset) {
        // Check for TT tag open
        if (text.slice(pos, pos + 2) === TT_TAG_OPEN) {
            depth++;
            pos += 2;
            continue;
        }
        // Check for TT tag close
        if (text.slice(pos, pos + 2) === TT_TAG_CLOSE && depth > 0) {
            depth--;
            pos += 2;
            continue;
        }
        pos++;
    }

    return depth > 0;
}

/**
 * Toggle comment for a single line in TT context
 * @param {string} lineText
 */
function toggleTTLineComment(lineText) {
    const trimmed = lineText.trim();
    const leadingWs = lineText.match(/^(\s*)/)?.[1] ?? '';
    const trailingWs = lineText.match(/(\s*)$/)?.[1] ?? '';

    // Check if line is a TT block: [% ... %]
    const ttBlockMatch = trimmed.match(/^\[%\s*(.*?)\s*%\]$/);
    if (ttBlockMatch) {
        const content = ttBlockMatch[1];
        // Check if it's already a comment: [% # ... %]
        if (content.startsWith('#')) {
            // Remove comment - remove the # and any following space
            const uncommented = content.substring(1).trim();
            return leadingWs + '[% ' + uncommented + ' %]' + trailingWs;
        } else {
            // Add comment - insert # after [%
            return leadingWs + '[% # ' + content + ' %]' + trailingWs;
        }
    }

    // Not a TT block, wrap it as a comment
    if (trimmed.startsWith('[% #') && trimmed.endsWith('%]')) {
        // Already commented, uncomment it
        const inner = trimmed.slice(4, -2).trim();
        return leadingWs + '[% ' + inner + ' %]' + trailingWs;
    }
    return leadingWs + '[% # ' + trimmed + ' %]' + trailingWs;
}

/**
 * Toggle comment for a single line in HTML context
 * @param {string} lineText
 */
function toggleHTMLLineComment(lineText) {
    const trimmed = lineText.trim();
    const leadingWs = lineText.match(/^(\s*)/)?.[1] ?? '';
    const trailingWs = lineText.match(/(\s*)$/)?.[1] ?? '';

    // Check if line has HTML comment markers
    if (trimmed.startsWith(HTML_COMMENT_OPEN) && trimmed.endsWith(HTML_COMMENT_CLOSE)) {
        // Remove comment
        const inner = trimmed.slice(4, -3).trim();
        return leadingWs + inner + trailingWs;
    } else {
        // Add comment
        return leadingWs + HTML_COMMENT_OPEN + ' ' + trimmed + ' ' + HTML_COMMENT_CLOSE + trailingWs;
    }
}

/**
 * Get minimum indentation from multi-line text
 * @param {string} text
 */
function getMinIndent(text) {
    const lines = text.split('\n').filter(line => line.trim().length > 0);
    if (lines.length === 0) return '';

    let minIndent = Infinity;
    for (const line of lines) {
        const indent = line.match(/^(\s*)/)?.[1]?.length ?? 0;
        minIndent = Math.min(minIndent, indent);
    }
    return lines[0].substring(0, minIndent);
}

/**
 * Toggle block comment in TT context (preserves indentation)
 * @param {string} text
 */
function toggleTTBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        // Single line - use same logic as line comment
        return toggleTTLineComment(text);
    }

    // Multi-line - preserve indentation
    const minIndent = getMinIndent(text);

    // Check if already commented - first line has [% # and last line ends with %]
    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();

    // Check if first line starts with [% #
    if (firstTrimmed.startsWith('[% #') && lastTrimmed.endsWith('%]')) {
        // Uncomment - remove # from first line's opening [% #
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
                // Remove # from [% # to make it [%
                const removed = lines[i].replace('[% #', '[%').trimStart();
                result.push(minIndent + removed);
            } else if (i === lines.length - 1) {
                result.push(lines[i]);
            } else {
                result.push(lines[i]);
            }
        }
        return result.join('\n');
    }

    // Add comment - add # after [% on first line
    const result = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (i === 0) {
            // Check if line starts with [% and add # after it
            if (trimmed.startsWith('[%')) {
                const afterOpen = line.indexOf('[%') + 2;
                const before = line.substring(0, afterOpen);
                const after = line.substring(afterOpen);
                result.push(before + ' #' + after);
            } else {
                result.push(minIndent + '[% # ' + trimmed);
            }
        } else if (i === lines.length - 1) {
            result.push(line);
        } else {
            result.push(line);
        }
    }
    return result.join('\n');
}

/**
 * Toggle block comment in HTML context (preserves indentation)
 * @param {string} text
 */
function toggleHTMLBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        // Single line - simple toggle
        const trimmed = text.trim();
        const leadingWs = text.match(/^(\s*)/)?.[1] ?? '';
        const trailingWs = text.match(/(\s*)$/)?.[1] ?? '';

        if (trimmed.startsWith(HTML_COMMENT_OPEN) && trimmed.endsWith(HTML_COMMENT_CLOSE)) {
            const inner = trimmed.slice(4, -3).trim();
            return leadingWs + inner + trailingWs;
        }
        return leadingWs + HTML_COMMENT_OPEN + ' ' + trimmed + ' ' + HTML_COMMENT_CLOSE + trailingWs;
    }

    // Multi-line - preserve indentation
    const minIndent = getMinIndent(text);

    // Check if already commented
    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();

    if (firstTrimmed.startsWith(HTML_COMMENT_OPEN) && lastTrimmed.endsWith(HTML_COMMENT_CLOSE)) {
        // Uncomment - remove <!-- and --> from first and last lines
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
                // Remove opening comment marker
                const removed = lines[i].replace(HTML_COMMENT_OPEN, '').trimStart();
                result.push(minIndent + removed);
            } else if (i === lines.length - 1) {
                // Remove closing comment marker
                const removed = lines[i].replace(HTML_COMMENT_CLOSE, '').trimEnd();
                result.push(minIndent + removed);
            } else {
                result.push(lines[i]);
            }
        }
        return result.join('\n');
    }

    // Add comment
    const result = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const relativeIndent = line.substring(minIndent.length);

        if (i === 0) {
            result.push(minIndent + HTML_COMMENT_OPEN + ' ' + relativeIndent);
        } else if (i === lines.length - 1) {
            result.push(minIndent + relativeIndent + ' ' + HTML_COMMENT_CLOSE);
        } else {
            result.push(line);
        }
    }
    return result.join('\n');
}

/**
 * Smart toggle comment command handler
 * @param {vscode.TextEditor} editor
 */
function toggleComment(editor) {
    const document = editor.document;
    const selection = editor.selection;

    if (selection.isEmpty) {
        // No selection - toggle line comment
        const line = selection.start.line;
        const lineText = document.lineAt(line).text;
        const offset = document.offsetAt(new vscode.Position(line, 0));
        const inTT = isInTTContext(document, offset);

        const newText = inTT ? toggleTTLineComment(lineText) : toggleHTMLLineComment(lineText);

        editor.edit(editBuilder => {
            const fullLineRange = document.lineAt(line).range;
            editBuilder.replace(fullLineRange, newText);
        });
    } else {
        // Selection exists - toggle block comment
        const selectedText = document.getText(selection);
        const midOffset = document.offsetAt(selection.start) + Math.floor(selectedText.length / 2);
        const inTT = isInTTContext(document, midOffset);

        const newText = inTT ? toggleTTBlockComment(selectedText) : toggleHTMLBlockComment(selectedText);

        editor.edit(editBuilder => {
            editBuilder.replace(selection, newText);
        });
    }
}

// ── Extension entry points ───────────────────────────────────────────────────

/** @param {vscode.ExtensionContext} context */
function activate(context) {
    const selector = [{ language: 'tt' }];

    // Register smart comment toggle command
    const toggleCommentCommand = vscode.commands.registerCommand('tt.toggleComment', () => {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.languageId === 'tt') {
            toggleComment(editor);
        }
    });
    context.subscriptions.push(toggleCommentCommand);

    // Set keybinding context for when clause
    vscode.commands.executeCommand('setContext', 'tt.languageActive', true);

    // Format entire document
    context.subscriptions.push(
        vscode.languages.registerDocumentFormattingEditProvider(selector, {
            provideDocumentFormattingEdits(document) {
                const fullRange = new vscode.Range(
                    document.positionAt(0),
                    document.positionAt(document.getText().length)
                );
                return [vscode.TextEdit.replace(fullRange, formatText(document.getText(), document))];
            },
        })
    );

    // Format selection (expands to full lines for correct indentation)
    context.subscriptions.push(
        vscode.languages.registerDocumentRangeFormattingEditProvider(selector, {
            provideDocumentRangeFormattingEdits(document, range) {
                const expanded = new vscode.Range(
                    new vscode.Position(range.start.line, 0),
                    new vscode.Position(range.end.line, document.lineAt(range.end.line).text.length)
                );
                const selected = document.getText(expanded);
                return [vscode.TextEdit.replace(expanded, formatText(selected, document))];
            },
        })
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
}

function deactivate() {}
module.exports = { activate, deactivate };
