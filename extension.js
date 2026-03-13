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

// ── Handle Comment Toggling ────────────────────────────────────────────────────

const TT_TAG_OPEN  = '[%';
const TT_TAG_CLOSE = '%]';
const HTML_COMMENT_OPEN  = '<!--';
const HTML_COMMENT_CLOSE = '-->';

/**
 * @param {vscode.TextDocument} document
 * @param {number} offset
 * @returns {'tt' | 'css' | 'js' | 'html'}
 */
function getContext(document, offset) {
    const text = document.getText();
    let ttDepth = 0;
    let inStyle = false;
    let inScript = false;
    let pos = 0;

    while (pos < offset) {
        if (text.slice(pos, pos + 2) === TT_TAG_OPEN) {
            ttDepth++;
            pos += 2;
            continue;
        }
        if (text.slice(pos, pos + 2) === TT_TAG_CLOSE && ttDepth > 0) {
            ttDepth--;
            pos += 2;
            continue;
        }

        if (text.slice(pos, pos + 6).toLowerCase() === '<style') {
            const closeIdx = text.indexOf('>', pos);
            if (closeIdx !== -1 && closeIdx >= pos) {
                if (closeIdx < offset) {
                    inStyle = true;
                    pos = closeIdx + 1;
                    continue;
                }
            }
        }

        if (text.slice(pos, pos + 8).toLowerCase() === '</style>') {
            inStyle = false;
            pos += 8;
            continue;
        }

        if (text.slice(pos, pos + 7).toLowerCase() === '<script') {
            const closeIdx = text.indexOf('>', pos);
            if (closeIdx !== -1 && closeIdx >= pos) {
                if (closeIdx < offset) {
                    inScript = true;
                    pos = closeIdx + 1;
                    continue;
                }
            }
        }

        if (text.slice(pos, pos + 9).toLowerCase() === '</script>') {
            inScript = false;
            pos += 9;
            continue;
        }

        pos++;
    }

    if (ttDepth > 0) return 'tt';
    if (inStyle) return 'css';
    if (inScript) return 'js';
    return 'html';
}

/**
 * @param {string} lineText
 */
function toggleTTLineComment(lineText) {
    const trimmed = lineText.trim();
    const leadingWs = lineText.match(/^(\s*)/)?.[1] ?? '';
    const trailingWs = lineText.match(/(\s*)$/)?.[1] ?? '';

    const ttBlockMatch = trimmed.match(/^\[%\s*(.*?)\s*%\]$/);
    if (ttBlockMatch) {
        const content = ttBlockMatch[1];
        if (content.startsWith('#')) {
            const uncommented = content.substring(1).trim();
            return leadingWs + '[% ' + uncommented + ' %]' + trailingWs;
        } else {
            return leadingWs + '[% # ' + content + ' %]' + trailingWs;
        }
    }

    if (trimmed.startsWith('[% #') && trimmed.endsWith('%]')) {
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

    if (trimmed.startsWith(HTML_COMMENT_OPEN) && trimmed.endsWith(HTML_COMMENT_CLOSE)) {
        const inner = trimmed.slice(4, -3).trim();
        return leadingWs + inner + trailingWs;
    } else {
        // Add comment
        return leadingWs + HTML_COMMENT_OPEN + ' ' + trimmed + ' ' + HTML_COMMENT_CLOSE + trailingWs;
    }
}

/**
 * Toggle comment for a single line in CSS context
 * @param {string} lineText
 */
function toggleCSSLineComment(lineText) {
    const trimmed = lineText.trim();
    const leadingWs = lineText.match(/^(\s*)/)?.[1] ?? '';
    const trailingWs = lineText.match(/(\s*)$/)?.[1] ?? '';

    if (trimmed.startsWith('/*') && trimmed.endsWith('*/')) {
        const inner = trimmed.slice(2, -2).trim();
        return leadingWs + inner + trailingWs;
    } else {
        return leadingWs + '/* ' + trimmed + ' */' + trailingWs;
    }
}

/**
 * Toggle comment for a single line in JS context
 * @param {string} lineText
 */
function toggleJSLineComment(lineText) {
    const trimmed = lineText.trim();
    const leadingWs = lineText.match(/^(\s*)/)?.[1] ?? '';
    const trailingWs = lineText.match(/(\s*)$/)?.[1] ?? '';

    if (trimmed.startsWith('//')) {
        const inner = trimmed.slice(2).trim();
        return leadingWs + inner + trailingWs;
    } else if (trimmed.startsWith('/*') && trimmed.endsWith('*/')) {
        // Remove block comment
        const inner = trimmed.slice(2, -2).trim();
        return leadingWs + inner + trailingWs;
    } else {
        // Add line comment
        return leadingWs + '// ' + trimmed + trailingWs;
    }
}

/**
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
 * @param {string} text
 */
function toggleTTBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        return toggleTTLineComment(text);
    }

    const minIndent = getMinIndent(text);

    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();

    if (firstTrimmed.startsWith('[% #') && lastTrimmed.endsWith('%]')) {
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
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

    const result = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        if (i === 0) {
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
 * @param {string} text
 */
function toggleHTMLBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        const trimmed = text.trim();
        const leadingWs = text.match(/^(\s*)/)?.[1] ?? '';
        const trailingWs = text.match(/(\s*)$/)?.[1] ?? '';

        if (trimmed.startsWith(HTML_COMMENT_OPEN) && trimmed.endsWith(HTML_COMMENT_CLOSE)) {
            const inner = trimmed.slice(4, -3).trim();
            return leadingWs + inner + trailingWs;
        }
        return leadingWs + HTML_COMMENT_OPEN + ' ' + trimmed + ' ' + HTML_COMMENT_CLOSE + trailingWs;
    }

    const minIndent = getMinIndent(text);

    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();

    if (firstTrimmed.startsWith(HTML_COMMENT_OPEN) && lastTrimmed.endsWith(HTML_COMMENT_CLOSE)) {
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
                const removed = lines[i].replace(HTML_COMMENT_OPEN, '').trimStart();
                result.push(minIndent + removed);
            } else if (i === lines.length - 1) {
                const removed = lines[i].replace(HTML_COMMENT_CLOSE, '').trimEnd();
                result.push(minIndent + removed);
            } else {
                result.push(lines[i]);
            }
        }
        return result.join('\n');
    }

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
 * @param {string} text
 */
function toggleCSSBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        const trimmed = text.trim();
        const leadingWs = text.match(/^(\s*)/)?.[1] ?? '';
        const trailingWs = text.match(/(\s*)$/)?.[1] ?? '';

        if (trimmed.startsWith('/*') && trimmed.endsWith('*/')) {
            const inner = trimmed.slice(2, -2).trim();
            return leadingWs + inner + trailingWs;
        }
        return leadingWs + '/* ' + trimmed + ' */' + trailingWs;
    }

    const minIndent = getMinIndent(text);
    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();

    if (firstTrimmed.startsWith('/*') && lastTrimmed.endsWith('*/')) {
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
                const removed = lines[i].replace('/*', '').trimStart();
                result.push(minIndent + removed);
            } else if (i === lines.length - 1) {
                const removed = lines[i].replace('*/', '').trimEnd();
                result.push(minIndent + removed);
            } else {
                result.push(lines[i]);
            }
        }
        return result.join('\n');
    }

    const result = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const relativeIndent = line.substring(minIndent.length);

        if (i === 0) {
            result.push(minIndent + '/* ' + relativeIndent);
        } else if (i === lines.length - 1) {
            result.push(minIndent + relativeIndent + ' */');
        } else {
            result.push(line);
        }
    }
    return result.join('\n');
}

/**
 * @param {string} text
 */
function toggleJSBlockComment(text) {
    const lines = text.split('\n');

    if (lines.length === 1) {
        const trimmed = text.trim();
        const leadingWs = text.match(/^(\s*)/)?.[1] ?? '';
        const trailingWs = text.match(/(\s*)$/)?.[1] ?? '';

        if (trimmed.startsWith('//')) {
            const inner = trimmed.slice(2).trim();
            return leadingWs + inner + trailingWs;
        }
        if (trimmed.startsWith('/*') && trimmed.endsWith('*/')) {
            const inner = trimmed.slice(2, -2).trim();
            return leadingWs + inner + trailingWs;
        }
        return leadingWs + '// ' + trimmed + trailingWs;
    }

    const minIndent = getMinIndent(text);
    const firstTrimmed = lines[0].trim();
    const lastTrimmed = lines[lines.length - 1].trim();
    const allLineComments = lines.every(line => line.trim().startsWith('//'));
    if (allLineComments) {
        return lines.map(line => {
            const trimmed = line.trim();
            const leadingWs = line.match(/^(\s*)/)?.[1] ?? '';
            return leadingWs + trimmed.replace(/^\/\/\s?/, '');
        }).join('\n');
    }

    if (firstTrimmed.startsWith('/*') && lastTrimmed.endsWith('*/')) {
        const result = [];
        for (let i = 0; i < lines.length; i++) {
            if (i === 0) {
                const removed = lines[i].replace('/*', '').trimStart();
                result.push(minIndent + removed);
            } else if (i === lines.length - 1) {
                const removed = lines[i].replace('*/', '').trimEnd();
                result.push(minIndent + removed);
            } else {
                result.push(lines[i]);
            }
        }
        return result.join('\n');
    }

    const result = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const relativeIndent = line.substring(minIndent.length);

        if (i === 0) {
            result.push(minIndent + '/* ' + relativeIndent);
        } else if (i === lines.length - 1) {
            result.push(minIndent + relativeIndent + ' */');
        } else {
            result.push(line);
        }
    }
    return result.join('\n');
}

/**
 * @param {string} context
 */
function getLineCommentFn(context) {
    switch (context) {
        case 'tt': return toggleTTLineComment;
        case 'css': return toggleCSSLineComment;
        case 'js': return toggleJSLineComment;
        default: return toggleHTMLLineComment;
    }
}

/**
 * Get the appropriate block comment function for context
 * @param {string} context
 */
function getBlockCommentFn(context) {
    switch (context) {
        case 'tt': return toggleTTBlockComment;
        case 'css': return toggleCSSBlockComment;
        case 'js': return toggleJSBlockComment;
        default: return toggleHTMLBlockComment;
    }
}

/**
 * @param {vscode.TextEditor} editor
 */
function toggleComment(editor) {
    const document = editor.document;
    const selection = editor.selection;

    if (selection.isEmpty) {
        const line = selection.start.line;
        const lineText = document.lineAt(line).text;
        const offset = document.offsetAt(new vscode.Position(line, 0));
        const context = getContext(document, offset);

        const commentFn = getLineCommentFn(context);
        const newText = commentFn(lineText);

        editor.edit(editBuilder => {
            const fullLineRange = document.lineAt(line).range;
            editBuilder.replace(fullLineRange, newText);
        });
    } else {
        const selectedText = document.getText(selection);
        const midOffset = document.offsetAt(selection.start) + Math.floor(selectedText.length / 2);
        const context = getContext(document, midOffset);

        const commentFn = getBlockCommentFn(context);
        const newText = commentFn(selectedText);

        editor.edit(editBuilder => {
            editBuilder.replace(selection, newText);
        });
    }
}

// ── Extension entry points ───────────────────────────────────────────────────

/** @param {vscode.ExtensionContext} context */
function activate(context) {
    const selector = [{ language: 'tt' }];

    const toggleCommentCommand = vscode.commands.registerCommand('tt.toggleComment', () => {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.languageId === 'tt') {
            toggleComment(editor);
        }
    });
    context.subscriptions.push(toggleCommentCommand);

    vscode.commands.executeCommand('setContext', 'tt.languageActive', true);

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

    const bootstrapCompletionProvider = new BootstrapCompletionProvider();
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider(
            selector,
            bootstrapCompletionProvider,
            '"', "'", ' ', '-'
        )
    );

    const bootstrapHoverProvider = new BootstrapHoverProvider();
    context.subscriptions.push(
        vscode.languages.registerHoverProvider(selector, bootstrapHoverProvider)
    );
}

function deactivate() {}
module.exports = { activate, deactivate };
