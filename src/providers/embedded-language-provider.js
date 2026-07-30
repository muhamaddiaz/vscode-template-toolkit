// @ts-check
'use strict';

/**
 * Embedded HTML/CSS/JS IntelliSense for .tt files.
 *
 * A .tt document has language id `tt`, so VS Code's built-in HTML, CSS and JS
 * language services never run on it. This provider forwards completion and
 * hover requests to those services via position-preserving *virtual*
 * documents.
 *
 * The `executeCompletionItemProvider` command only runs the providers of the
 * virtual document's own language, and the HTML provider does not surface the
 * completions of embedded `<style>`/`<script>` regions. So we pick the virtual
 * document's language from the region under the cursor:
 *   - inside `<style>`  -> a `.css` view (only style contents kept)
 *   - inside `<script>` -> a `.js` view  (only script contents kept)
 *   - otherwise         -> a `.html` view (TT tags masked out)
 *
 * Every view keeps the original character offsets (characters are replaced,
 * never removed), so returned completion/hover ranges map straight back onto
 * the .tt document.
 *
 * @module providers/embedded-language-provider
 */

const vscode = require('vscode');
const { forEachTag } = require('../tt-block-scan');

const SCHEME = 'tt-embedded';

/**
 * Blank a range of characters to spaces (keeping newlines) in place.
 * @param {string[]} chars
 * @param {number} start
 * @param {number} end
 */
function blank(chars, start, end) {
    for (let i = start; i < end && i < chars.length; i++) {
        const c = chars[i];
        if (c !== '\n' && c !== '\r') chars[i] = ' ';
    }
}

/**
 * Blank every TT tag in place.
 * @param {string[]} chars
 * @param {string} text
 */
function blankTTTags(chars, text) {
    forEachTag(text, (innerStart, innerEnd) => {
        blank(chars, innerStart - 2, innerEnd + 2);
    });
}

/**
 * Find `<style>`/`<script>` regions and the content offsets between the tags.
 *
 * @param {string} text
 * @returns {{ lang: 'css'|'js', start: number, end: number }[]}
 */
function embeddedRegions(text) {
    const regions = [];
    const open = /<(style|script)\b[^>]*>/gi;
    let m;
    while ((m = open.exec(text)) !== null) {
        const name = m[1].toLowerCase();
        const lang = name === 'style' ? 'css' : 'js';
        const start = m.index + m[0].length;
        const close = new RegExp('</' + name + '\\s*>', 'i');
        const rest = text.slice(start);
        const cm = close.exec(rest);
        const end = cm ? start + cm.index : text.length;
        regions.push({ lang, start, end });
        open.lastIndex = end;
    }
    return regions;
}

/**
 * Which embedded language governs the given offset.
 *
 * @param {string} text
 * @param {number} offset
 * @returns {'html'|'css'|'js'}
 */
function regionKindAt(text, offset) {
    for (const r of embeddedRegions(text)) {
        if (offset >= r.start && offset <= r.end) return r.lang;
    }
    return 'html';
}

/**
 * Build a virtual view of `text` for the given embedded language, preserving
 * offsets. TT tags are always masked.
 *
 * @param {string} text
 * @param {'html'|'css'|'js'} kind
 * @returns {string}
 */
function buildEmbeddedView(text, kind) {
    const chars = text.split('');

    if (kind !== 'html') {
        // Keep only the contents of matching regions; blank everything else.
        const keep = new Array(text.length).fill(false);
        for (const r of embeddedRegions(text)) {
            if (r.lang === kind) {
                for (let i = r.start; i < r.end; i++) keep[i] = true;
            }
        }
        for (let i = 0; i < chars.length; i++) {
            if (!keep[i] && chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
        }
    }

    blankTTTags(chars, text);
    return chars.join('');
}

/**
 * Plain-HTML view (TT tags masked). Kept as a named export for tests.
 * @param {string} text
 * @returns {string}
 */
function maskTTTags(text) {
    return buildEmbeddedView(text, 'html');
}

/**
 * True if the position is inside a `[% %]` tag (where TT providers answer).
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
/** @type {Map<string, string>} id -> virtual content */
const contentById = new Map();
/** @type {Map<string, string>} "originalUri::kind" -> id */
const idByKey = new Map();
let nextId = 1;

const onDidChangeEmitter = new vscode.EventEmitter();

const contentProvider = {
    onDidChange: onDidChangeEmitter.event,
    /** @param {vscode.Uri} uri */
    provideTextDocumentContent(uri) {
        const m = uri.path.match(/^\/(\d+)\.(?:html|css|js)$/);
        if (!m) return '';
        return contentById.get(m[1]) || '';
    },
};

const EXT = { html: 'html', css: 'css', js: 'js' };

/**
 * @param {string} original - original document uri string
 * @param {'html'|'css'|'js'} kind
 * @returns {{ uri: vscode.Uri, id: string }}
 */
function virtualUriFor(original, kind) {
    const key = original + '::' + kind;
    let id = idByKey.get(key);
    if (id === undefined) {
        id = String(nextId++);
        idByKey.set(key, id);
    }
    return { uri: vscode.Uri.parse(`${SCHEME}://embedded/${id}.${EXT[kind]}`), id };
}

/**
 * Update the appropriate virtual document and run a built-in command against it.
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
    if (insideTTTag(document, position)) return undefined;

    const text = document.getText();
    const kind = regionKindAt(text, document.offsetAt(position));
    const { uri, id } = virtualUriFor(document.uri.toString(), kind);

    contentById.set(id, buildEmbeddedView(text, kind));
    onDidChangeEmitter.fire(uri);

    return vscode.commands.executeCommand(command, uri, position, triggerCharacter);
}

/**
 * Forwards completion requests to the embedded language services.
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
 * Forwards hover requests to the embedded language services.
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
            '<', ' ', '"', "'", '=', '/', ':', '-', '.', '@', '!', '(', ',', '$'
        ),
        vscode.languages.registerHoverProvider(selector, new EmbeddedHoverProvider())
    );
}

module.exports = {
    maskTTTags,
    embeddedRegions,
    regionKindAt,
    buildEmbeddedView,
    registerEmbeddedLanguages,
};
