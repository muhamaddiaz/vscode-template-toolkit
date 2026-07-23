// @ts-check
'use strict';

const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

/**
 * Directives whose argument is a template path we can navigate to.
 */
const LINKABLE_DIRECTIVES = 'INCLUDE|PROCESS|WRAPPER|INSERT';

/**
 * Matches "[% INCLUDE path %]" style tags and captures the (optionally quoted)
 * template path. Only the first path in a tag is captured. Case-sensitive: TT
 * directives are uppercase keywords (lowercase `include` is a variable).
 */
const LINK_PATTERN = new RegExp(
    '\\[%[-+~=]?\\s*(?:' + LINKABLE_DIRECTIVES + ')\\s+(["\']?)([^"\'%\\s]+)\\1',
    'g'
);

/**
 * Short-lived cache of filesystem existence checks, so rapid link refreshes
 * (which happen on every edit) don't re-stat the same candidate paths. A brief
 * TTL keeps newly-created templates discoverable without a restart.
 * @type {Map<string, { isFile: boolean, at: number }>}
 */
const statCache = new Map();
const STAT_TTL_MS = 3000;

/**
 * Cached check for whether a path is an existing file.
 * @param {string} candidate
 * @returns {boolean}
 */
function isExistingFile(candidate) {
    const now = Date.now();
    const cached = statCache.get(candidate);
    if (cached && now - cached.at < STAT_TTL_MS) {
        return cached.isFile;
    }
    let isFile = false;
    try {
        isFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile();
    } catch {
        isFile = false;
    }
    statCache.set(candidate, { isFile, at: now });
    return isFile;
}

/**
 * Resolve a template reference to an existing file on disk.
 *
 * Search order: each configured include path (tt.includePaths, resolved against
 * every workspace folder), then the current document's own directory, then the
 * workspace folder root.
 *
 * @param {vscode.TextDocument} document
 * @param {string} templatePath
 * @returns {vscode.Uri | null}
 */
function resolveTemplate(document, templatePath) {
    // Dynamic references (variables) can't be resolved statically.
    if (templatePath.startsWith('$') || templatePath.includes('[%')) {
        return null;
    }

    const roots = [];

    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    const includePaths = /** @type {string[]} */ (
        vscode.workspace.getConfiguration('tt', document.uri).get('includePaths', [])
    );

    if (folder) {
        for (const inc of includePaths) {
            roots.push(path.isAbsolute(inc) ? inc : path.join(folder.uri.fsPath, inc));
        }
    }

    // Current file's directory
    roots.push(path.dirname(document.uri.fsPath));

    // Workspace root as a last resort
    if (folder) {
        roots.push(folder.uri.fsPath);
    }

    for (const root of roots) {
        const candidate = path.resolve(root, templatePath);
        if (isExistingFile(candidate)) {
            return vscode.Uri.file(candidate);
        }
    }

    return null;
}

/**
 * DocumentLinkProvider that turns template references into Ctrl-clickable links.
 */
class TemplateLinkProvider {
    /**
     * @param {vscode.TextDocument} document
     * @returns {vscode.DocumentLink[]}
     */
    provideDocumentLinks(document) {
        const links = [];
        const text = document.getText();

        const regex = new RegExp(LINK_PATTERN.source, 'g');
        let match;
        while ((match = regex.exec(text)) !== null) {
            const quote = match[1] || '';
            const templatePath = match[2];

            const target = resolveTemplate(document, templatePath);
            if (!target) continue;

            // The captured path sits at the end of the match, just before the
            // (optional) closing quote which is not part of match[0] beyond the
            // backreference — compute its start precisely.
            const pathStart = match.index + match[0].length - templatePath.length - quote.length;
            const range = new vscode.Range(
                document.positionAt(pathStart),
                document.positionAt(pathStart + templatePath.length)
            );

            const link = new vscode.DocumentLink(range, target);
            link.tooltip = 'Open ' + templatePath;
            links.push(link);
        }

        return links;
    }
}

/**
 * @param {vscode.ExtensionContext} context
 */
function registerTemplateLinks(context) {
    context.subscriptions.push(
        vscode.languages.registerDocumentLinkProvider(
            [{ language: 'tt' }],
            new TemplateLinkProvider()
        )
    );
}

module.exports = {
    TemplateLinkProvider,
    resolveTemplate,
    registerTemplateLinks,
};
