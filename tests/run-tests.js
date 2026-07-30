'use strict';

/**
 * Standalone test runner for the Template Toolkit extension.
 *
 * The extension modules `require('vscode')`, which is only available inside the
 * VS Code extension host. This runner stubs the small slice of the vscode API
 * the pure logic depends on, so the formatter and language-feature providers
 * can be exercised under plain Node (`npm test`).
 */

const Module = require('module');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ---------------------------------------------------------------------------
// Minimal vscode stub
// ---------------------------------------------------------------------------
class Position { constructor(line, character) { this.line = line; this.character = character; } }
class Range { constructor(start, end) { this.start = start; this.end = end; } }
class Selection extends Range {}
class FoldingRange { constructor(start, end, kind) { this.start = start; this.end = end; this.kind = kind; } }
class Diagnostic { constructor(range, message, severity) { this.range = range; this.message = message; this.severity = severity; } }
class DocumentLink { constructor(range, target) { this.range = range; this.target = target; } }
class EventEmitter { constructor() { this.event = () => ({ dispose() {} }); } fire() {} dispose() {} }
class TextEdit { constructor(range, newText) { this.range = range; this.newText = newText; } static replace(range, newText) { return new TextEdit(range, newText); } }

const vscodeStub = {
    Position, Range, Selection, FoldingRange, Diagnostic, DocumentLink, EventEmitter, TextEdit,
    FoldingRangeKind: { Region: 'region' },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Uri: { file: (p) => ({ fsPath: p, toString: () => 'file://' + p }) },
    workspace: {
        getConfiguration: () => ({
            get: (key, def) => (key === 'tabSize' ? 2 : key === 'insertSpaces' ? true : def),
        }),
        getWorkspaceFolder: () => null,
    },
};

const origLoad = Module._load;
Module._load = function (request) {
    if (request === 'vscode') return vscodeStub;
    return origLoad.apply(this, arguments);
};

// ---------------------------------------------------------------------------
// Modules under test
// ---------------------------------------------------------------------------
const SRC = path.join(__dirname, '..', 'src');
const { formatText, createDocumentRangeFormattingEditProvider } = require(path.join(SRC, 'formatter.js'));
const { analyzeCompletion } = require(path.join(SRC, 'providers', 'block-editing.js'));
const { computeBlockDiagnostics } = require(path.join(SRC, 'providers', 'diagnostics-provider.js'));
const { TTFoldingProvider } = require(path.join(SRC, 'providers', 'folding-provider.js'));
const { resolveTemplate } = require(path.join(SRC, 'providers', 'template-link-provider.js'));
const { scanBlockDirectives } = require(path.join(SRC, 'tt-block-scan.js'));
const { completionContext } = require(path.join(SRC, 'providers', 'tt-language-provider.js'));
const { scanSymbols, documentSymbols } = require(path.join(SRC, 'tt-symbols.js'));
const { inSymbolContext } = require(path.join(SRC, 'providers', 'tt-symbol-provider.js'));
const { scanHtmlTags, htmlFoldPairs } = require(path.join(SRC, 'html-scan.js'));
const { autoCloseTag } = require(path.join(SRC, 'providers', 'html-tag-editing.js'));
const { maskTTTags, regionKindAt, buildEmbeddedView } = require(path.join(SRC, 'providers', 'embedded-language-provider.js'));

// ---------------------------------------------------------------------------
// Tiny assertion harness
// ---------------------------------------------------------------------------
let pass = 0;
let fail = 0;
function eq(label, got, want) {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (ok) {
        pass++;
        console.log('  ok   ' + label);
    } else {
        fail++;
        console.log('  FAIL ' + label);
        console.log('       got : ' + JSON.stringify(got));
        console.log('       want: ' + JSON.stringify(want));
    }
}

/** Build a fake TextDocument from a string. */
function makeDoc(text, uriPath) {
    const lines = text.split('\n');
    return {
        uri: { fsPath: uriPath || 'mem.tt', toString: () => 'file://' + (uriPath || 'mem.tt') },
        getText: () => text,
        get lineCount() { return lines.length; },
        lineAt: (i) => ({ text: lines[i] }),
        positionAt: (offset) => {
            let o = 0;
            for (let i = 0; i < lines.length; i++) {
                const len = lines[i].length + 1;
                if (offset < o + len) return new Position(i, offset - o);
                o += len;
            }
            return new Position(Math.max(0, lines.length - 1), 0);
        },
    };
}

const norm = (s) => s.replace(/\r\n/g, '\n').replace(/\n+$/, '\n');

// ---------------------------------------------------------------------------
// Suites
// ---------------------------------------------------------------------------
console.log('formatter (golden fixture)');
{
    const input = fs.readFileSync(path.join(__dirname, 'test.tt'), 'utf8');
    const expected = fs.readFileSync(path.join(__dirname, 'test-expected.tt'), 'utf8');
    eq('format(test.tt) === test-expected.tt', norm(formatText(input, { uri: {} })), norm(expected));
    eq('idempotent: format(test-expected.tt) === itself',
        norm(formatText(expected, { uri: {} })), norm(expected));

    // A multi-line "[% ... %]" tag must not gain a tab on every save.
    const multiline = [
        '<td>[% FILTER foo({',
        "            'a' => 'b',",
        '            });',
        '        %]',
        '[% x %][% END %]</td>',
    ].join('\n');
    const once = formatText(multiline, { uri: {} });
    const twice = formatText(once, { uri: {} });
    eq('multi-line TT tag: formatting is idempotent', norm(once), norm(twice));
    eq('multi-line TT tag: interior lines preserved verbatim',
        once.includes("            'a' => 'b',"), true);

    // Multi-attribute tags wrap (default force-expand-multiline); inline TT in
    // an attribute value stays intact on one line.
    const anchor = '<a href="[% IF x %]a[% ELSE %]b[% END %]" class="c" target="_blank">t</a>';
    const wrapped = formatText(anchor, { uri: {} });
    eq('multi-attr tag wraps to multiple lines', wrapped.split('\n').length > 1, true);
    eq('inline IF/ELSE/END preserved intact in attribute',
        wrapped.includes('href="[% IF x %]a[% ELSE %]b[% END %]"'), true);
    eq('wrapping is idempotent', norm(formatText(wrapped, { uri: {} })), norm(wrapped));

    // A ternary split across lines *inside* an attribute value must not gain a
    // tab on every save (directives inside the value are not block structure).
    const attrTernary = [
        '<a href="[% IF x %]',
        '        [% a %]',
        '    [% ELSE %]',
        '        [% b %]',
        '    [% END %]" class="c">t</a>',
    ].join('\n');
    const t1 = formatText(attrTernary, { uri: {} });
    const t2 = formatText(t1, { uri: {} });
    eq('multi-line attribute-value ternary: idempotent', norm(t1), norm(t2));
    eq('attribute-value interior lines preserved', t1.includes('        [% a %]'), true);
}

console.log('range formatting / format-on-paste (no extra trailing newline)');
{
    // Simulate what VS Code does on paste: format-on-paste invokes
    // provideDocumentRangeFormattingEdits over the pasted range. The expanded
    // range never includes a trailing newline (it stops at the end of the
    // last line's text), so the edit must not introduce one either.
    const text = '<div>\n  <span>hi</span>\n</div>\n';
    const lines = text.replace(/\n$/, '').split('\n');
    const doc = {
        uri: { fsPath: 'mem.tt' },
        getText: (range) => {
            if (!range) return text;
            const slice = lines.slice(range.start.line, range.end.line + 1);
            return slice.join('\n');
        },
        lineAt: (i) => ({ text: lines[i] }),
    };
    const provider = createDocumentRangeFormattingEditProvider();
    const range = new Range(new Position(1, 2), new Position(1, 2)); // cursor on the pasted line
    const edits = provider.provideDocumentRangeFormattingEdits(doc, range);
    eq('range format produces exactly one edit', edits.length, 1);
    eq('range-formatted text has no trailing newline', /\n$/.test(edits[0].newText), false);
}

console.log('block-editing (analyzeCompletion)');
{
    eq('pad empty tag', analyzeCompletion('[%]', 2, '%'), { action: 'pad' });
    eq('auto-END on "%" for IF', analyzeCompletion('[% IF x %]', 9, '%'), { action: 'end', tagEnd: 10 });
    const t = '[% FOREACH i %]';
    eq('auto-END on "]" for FOREACH', analyzeCompletion(t, t.length, ']'), { action: 'end', tagEnd: t.length });
    eq('no END for non-block SET', analyzeCompletion('[% SET x %]', 10, '%'), { action: 'none' });
    eq('no duplicate END when one follows', analyzeCompletion('[% IF x %][% END %]', 9, '%'), { action: 'none' });
    eq('lowercase "if" variable => no END', analyzeCompletion('[% if x %]', 9, '%'), { action: 'none' });
}

console.log('diagnostics (computeBlockDiagnostics)');
{
    eq('unclosed IF => 1 error', computeBlockDiagnostics(makeDoc('[% IF a %]\n hi')).length, 1);
    eq('stray END => 1 error', computeBlockDiagnostics(makeDoc('hi[% END %]')).length, 1);
    eq('balanced IF/ELSE/END => 0', computeBlockDiagnostics(makeDoc('[% IF a %]x[% ELSE %]y[% END %]')).length, 0);
    eq('END inside a string => 0', computeBlockDiagnostics(makeDoc("[% SET x = 'END' %]\n[% IF a %][% END %]")).length, 0);
    eq('comment tag ignored => 0', computeBlockDiagnostics(makeDoc('[%# IF this were real END %]')).length, 0);
    eq('lowercase "for" variable => 0', computeBlockDiagnostics(makeDoc('[% for %]')).length, 0);
    eq('CamelCase ENDpoint => 0', computeBlockDiagnostics(makeDoc('[% ENDpoint %]')).length, 0);
    eq('inline FOREACH;...;END balanced => 0', computeBlockDiagnostics(makeDoc('[% FOREACH x IN list; y; END %]')).length, 0);
}

console.log('folding (TTFoldingProvider)');
{
    const fp = new TTFoldingProvider();
    const r = (t) => fp.provideFoldingRanges(makeDoc(t)).map((x) => [x.start, x.end]).sort();
    eq('FOREACH..END', r('[% FOREACH i %]\n b\n[% END %]\nc'), [[0, 2]]);
    eq('one-line block => no fold', r('[% IF x %]hi[% END %]\nn'), []);
    eq('nested', r('[% IF a %]\n [% FOREACH i %]\n  x\n [% END %]\n[% END %]'), [[0, 4], [1, 3]]);
    eq('chained END][IF paired', r('[% IF a %]\nx\n[% END %][% FOREACH i %]\ny\n[% END %]'), [[0, 2], [2, 4]]);
}

console.log('scanner (scanBlockDirectives)');
{
    eq('orders close before open', scanBlockDirectives('[% END %][% IF %]').map((h) => h.kind), ['close', 'open']);
}

console.log('TT IntelliSense (completionContext)');
{
    eq('directive at tag start', completionContext('[% IF'), 'directive');
    eq('directive after ";"', completionContext('[% SET x = 1; FOR'), 'directive');
    eq('vmethod after "value."', completionContext('[% foo.'), 'vmethod');
    eq('vmethod after "value.par"', completionContext('[% items.si'), 'vmethod');
    eq('vmethod after ")" access', completionContext('[% foo(1).'), 'vmethod');
    eq('mid-expression => null', completionContext('[% x = 1 + '), null);
    eq('outside a tag => null', completionContext('<div>foo'), null);
    eq('after tag close => null', completionContext('[% x %] '), null);
}

console.log('symbols (scanSymbols)');
{
    const src = "[% BLOCK header %]hi[% END %]\n[% MACRO greet(n) BLOCK %][% n %][% END %]\n[% SET title = 'x' %]\n[% FOREACH item IN list %][% item %][% END %]\n[% count = 0 %]";
    const s = scanSymbols(src);
    eq('finds BLOCK name', s.blocks.map((b) => b.name), ['header']);
    eq('finds MACRO name', s.macros.map((m) => m.name), ['greet']);
    eq('finds variables (SET/=/FOREACH)', s.variables.map((v) => v.name).sort(), ['count', 'item', 'title']);
    // BLOCK index points at the name
    eq('BLOCK index anchors on name', src.slice(s.blocks[0].index, s.blocks[0].index + 6), 'header');
    // string content and comments are ignored
    eq('ignores defs in strings', scanSymbols("[% x = 'BLOCK nope' %]").blocks.length, 0);
    eq('ignores comment defs', scanSymbols('[%# BLOCK nope %]').blocks.length, 0);
    // "==" is not an assignment
    eq('== is not an assignment', scanSymbols('[% IF a == b %]').variables.length, 0);
}

console.log('outline (documentSymbols)');
{
    const src = '[% BLOCK header %]\n [% MACRO greet(n) BLOCK %][% n %][% END %]\n[% END %]\n[% BLOCK footer %][% END %]';
    const tree = documentSymbols(src);
    const shape = tree.map((n) => ({ kind: n.kind, name: n.name, kids: n.children.map((c) => c.name) }));
    eq('top-level BLOCKs with nested MACRO', shape, [
        { kind: 'BLOCK', name: 'header', kids: ['greet'] },
        { kind: 'BLOCK', name: 'footer', kids: [] },
    ]);
    // range spans opener..END
    const header = tree[0];
    eq('BLOCK range ends after its END', src.slice(header.endIndex - 9, header.endIndex), '[% END %]');
    eq('selection range covers the name', src.slice(header.startIndex, header.headerEnd).includes('header'), true);
    eq('no symbols for plain IF/FOREACH', documentSymbols('[% IF a %]x[% END %]').length, 0);
}

console.log('symbol context (inSymbolContext)');
{
    eq('inside tag => true', inSymbolContext('[% hea'), true);
    eq('after "." => false', inSymbolContext('[% foo.'), false);
    eq('outside tag => false', inSymbolContext('<div>'), false);
}

console.log('HTML tags (scanHtmlTags / htmlFoldPairs)');
{
    eq('open/close pairs',
        scanHtmlTags('<div><span></span></div>').map((h) => h.kind + ':' + h.tag),
        ['open:div', 'open:span', 'close:span', 'close:div']);
    eq('void element has no open tag', scanHtmlTags('<br><img src="x">').length, 0);
    eq('self-closing has no open tag', scanHtmlTags('<img src="x" />').length, 0);
    eq('">" inside TT tag ignored', scanHtmlTags('[% IF a > b %]<div>').map((h) => h.tag), ['div']);
    eq('">" inside attribute string ignored', scanHtmlTags('<a title="x > y">').map((h) => h.kind), ['open']);
    eq('comment ignored', scanHtmlTags('<!-- <div> --><p>').map((h) => h.tag), ['p']);
    // fold pairs
    const pairs = htmlFoldPairs('<div>\n <span>\n  x\n </span>\n</div>');
    eq('fold pairs count', pairs.length, 2);
}

console.log('HTML auto-close (autoCloseTag)');
{
    // text already includes the typed ">"
    const t1 = '<div>';
    eq('auto-close div', autoCloseTag(t1, t1.length), { tag: 'div' });
    const t2 = '<img>';
    eq('no close for void img', autoCloseTag(t2, t2.length), null);
    const t3 = '<br/>';
    eq('no close for self-closing', autoCloseTag(t3, t3.length), null);
    const t4 = '</div>';
    eq('no close for closing tag', autoCloseTag(t4, t4.length), null);
    const t5 = '[% IF a > b %]';
    eq('no close inside TT tag', autoCloseTag(t5, t5.indexOf('>') + 1), null);
    const t6 = '<div></div>';
    eq('no duplicate when close follows', autoCloseTag(t6, '<div>'.length), null);
    const t7 = '<my-component>';
    eq('custom element closes', autoCloseTag(t7, t7.length), { tag: 'my-component' });
}

console.log('embedded HTML view (maskTTTags)');
{
    eq('masks TT inside attribute, preserves length',
        maskTTTags('<div class="[% cls %]">'),
        '<div class="         ">');
    eq('same length as input', maskTTTags('[% x %]<p>').length, '[% x %]<p>'.length);
    {
        const src = '[% IF a\n b %]\n<div>';
        const masked = maskTTTags(src);
        eq('multiline: length preserved', masked.length, src.length);
        eq('multiline: newline positions preserved',
            [...masked].map((c, i) => (c === '\n' ? i : -1)).filter((i) => i >= 0),
            [...src].map((c, i) => (c === '\n' ? i : -1)).filter((i) => i >= 0));
        eq('multiline: no TT delimiters remain', /\[%|%\]/.test(masked), false);
        eq('multiline: HTML preserved', masked.endsWith('<div>'), true);
    }
    eq('leaves plain HTML untouched', maskTTTags('<div><span></span></div>'), '<div><span></span></div>');
}

console.log('embedded region detection (regionKindAt / buildEmbeddedView)');
{
    const doc = '<style>\n.a { color: red; }\n</style>\n<div>x</div>\n<script>\nvar y = 1;\n</script>';
    const cssOffset = doc.indexOf('color');
    const htmlOffset = doc.indexOf('<div>') + 1;
    const jsOffset = doc.indexOf('var y');
    eq('inside <style> => css', regionKindAt(doc, cssOffset), 'css');
    eq('in markup => html', regionKindAt(doc, htmlOffset), 'html');
    eq('inside <script> => js', regionKindAt(doc, jsOffset), 'js');

    const cssView = buildEmbeddedView(doc, 'css');
    eq('css view keeps CSS content', cssView.includes('.a { color: red; }'), true);
    eq('css view blanks the <div> markup', cssView.includes('<div>'), false);
    eq('css view preserves length', cssView.length, doc.length);

    const htmlView = buildEmbeddedView(doc, 'html');
    eq('html view keeps the <div>', htmlView.includes('<div>x</div>'), true);

    // TT tags masked even inside a style block
    const ttInCss = '<style>.a { width: [% w %]px; }</style>';
    eq('css view masks TT inside style', /\[%|%\]/.test(buildEmbeddedView(ttInCss, 'css')), false);
}

console.log('template links (resolveTemplate)');
{
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ttlink-'));
    fs.writeFileSync(path.join(tmp, 'header.tt'), 'x');
    const doc = { uri: { fsPath: path.join(tmp, 'page.tt') } };
    eq('resolves sibling template', !!resolveTemplate(doc, 'header.tt'), true);
    eq('unresolved returns null', resolveTemplate(doc, 'nope.tt'), null);
    eq('dynamic ($var) returns null', resolveTemplate(doc, '$var'), null);
    fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
