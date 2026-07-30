// @ts-check
'use strict';

/**
 * Embedded HTML/CSS/JS IntelliSense for .tt files.
 *
 * A .tt document has language id `tt`, so VS Code's built-in HTML and CSS
 * language services never run on it. This provider forwards completion and
 * hover requests to those services via a position-preserving *virtual*
 * document: the original text with every TT tag (`[% ... %]`) blanked to
 * spaces, exposed under a custom scheme with a `.html` path so VS Code treats
 * it as HTML. Because the HTML language service itself embeds CSS and JS, a
 * single HTML view covers markup, `<style>` and `<script>` regions.
 *
 * Positions are preserved 1:1 (only characters are replaced, never counts), so
 * the returned completion/hover ranges map straight back onto the .tt document.
 *
 * @module providers/embedded-language-provider
 */

const vscode = require('vscode');
const { forEachTag } = require('../tt-block-scan');

const SCHEME = 'tt-embedded';

/**
 * Replace every TT tag with spaces (preserving newlines and length), yielding a
 * plain-HTML view of the document.
 *
 * @param {string} text
 * @returns {string}
 */
function maskTTTags(text) {
    const chars = text.split('');
    forEachTag(text, (innerStart, innerEnd) => {
        for (let i = innerStart - 2; i < innerEnd + 2 && i < chars.length; i++) {
            const c = chars[i];
            if (c !== '\n' && c !== '\r') chars[i] = ' ';
        }
    });
    return chars.join('');
}

/**
 * True if the position is inside a `[% %]` tag (where TT providers, not HTML,
 * should answer).
 *
 * @param {vscode.TextDocument} document
 * @param {vscode.Position} position
 * @returns {boolean}
 */
function insideTTTag(document, position) {
    const before = document.getText(
        new vscode.Range(new vscode.Position(0, 0), position)
    );
    return before.lastIndexOf('[%') > before.lastIndexOf('%]');
}

// --- Virtual document plumbing --------------------------------------------
/** @type {Map<string, string>} original uri string -> masked HTML content */
const contentByOriginal = new Map();
/** @type {Map<string, string>} id -> original uri string */
const originalById = new Map();
/** @type {Map<string, string>} original uri string -> id */
const idByOriginal = new Map();
let nextId = 1;

const onDidChangeEmitter = new vscode.EventEmitter();

const contentProvider = {
    onDidChange: onDidChangeEmitter.event,
    /** @param {vscode.Uri} uri */
    provideTextDocumentContent(uri) {
        const m = uri.path.match(/^\/(\d+)\.html$/);
        if (!m) return '';
        const original = originalById.get(m[1]);
        return (original && contentByOriginal.get(original)) || '';
    },
};

/**
 * @param {string} original - original document uri string
 * @returns {vscode.Uri}
 */
function virtualUriFor(original) {
    let id = idByOriginal.get(original);
    if (id === undefined) {
        id = String(nextId++);
        idByOriginal.set(original, id);
        originalById.set(id, original);
    }
    return vscode.Uri.parse(`${SCHEME}://embedded/${id}.html`);
}

/**
 * Update the virtual document for `document` and run a built-in command against
 * it at `position`.
 *
 * @param {string} command
 * @param {vscode.TextDocument} document
 * @param {vscode.Position} position
 * @param {string} [triggerCharacter]
 * @returns {Thenable<any> | undefined}
 */
function forward(command, document, position, triggerCharacter) {
    const config = vscode.workspace.getConfiguration('tt', document.uri);
    if (!config.get('htmlSupport', true)) return undefined;
    if (insideTTTag(document, position)) return undefined; // TT providers handle this

    const original = document.uri.toString();
    contentByOriginal.set(original, maskTTTags(document.getText()));
    const vUri = virtualUriFor(original);
    onDidChangeEmitter.fire(vUri);

    return vscode.commands.executeCommand(command, vUri, position, triggerCharacter);
}

/**
 * Forwards completion requests to the HTML/CSS/JS language services.
 */
class EmbeddedCompletionProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @param {vscode.CancellationToken} token
     * @param {vscode.CompletionContext} context
     */
    provideCompletionItems(document, position, token, context) {
        return forward(
            'vscode.executeCompletionItemProvider',
            document,
            position,
            context.triggerCharacter
        );
    }
}

/**
 * Forwards hover requests to the HTML/CSS language services.
 */
class EmbeddedHoverProvider {
    /**
     * @param {vscode.TextDocument} document
     * @param {vscode.Position} position
     * @returns {Thenable<vscode.Hover | undefined> | undefined}
     */
    provideHover(document, position) {
        const result = forward('vscode.executeHoverProvider', document, position);
        if (!result) return undefined;
        return Promise.resolve(result).then(
            (hovers) => (Array.isArray(hovers) && hovers.length ? hovers[0] : undefined)
        );
    }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerEmbeddedLanguages(context) {
    const selector = [{ language: 'tt' }];
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider(SCHEME, contentProvider),
        vscode.languages.registerCompletionItemProvider(
            selector,
            new EmbeddedCompletionProvider(),
            '<', ' ', '"', "'", '=', '/', ':', '-', '.', '@', '!'
        ),
        vscode.languages.registerHoverProvider(selector, new EmbeddedHoverProvider())
    );
}

module.exports = {
    maskTTTags,
    registerEmbeddedLanguages,
};
