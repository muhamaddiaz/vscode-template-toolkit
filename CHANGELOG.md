# Change Log
All notable changes to the "tt3" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## 0.5.2
- Fixed **Format Selection** / **format-on-paste** inserting an extra blank line on every use. js-beautify always appends a trailing newline (`end_with_newline: true`), but the formatted range never included one in the original document, so the edit grew the file by one line each time.

## 0.5.1
- Fixed the formatter adding a tab on every save when a TT block (e.g. an `[% IF %]...[% ELSE %]...[% END %]` ternary) is split across several lines *inside an HTML attribute value*. Directives inside attribute values are no longer treated as block structure, and multi-line attribute values are left as-is.

## 0.5.0
- **Attribute wrapping** — the formatter now lays out HTML tag attributes with the new `tt.wrapAttributes` setting (default `force-expand-multiline`): tags with more than one attribute get one attribute per line. Inline TT tags (e.g. `[% IF %]...[% END %]` in an `href`) are kept intact inside the attribute value. Set `tt.wrapAttributes` to `preserve` or `auto` to keep the old single-line behavior.

## 0.4.1
- Fixed the formatter adding a tab on every save to the interior lines of a multi-line `[% ... %]` tag (e.g. a multi-line `FILTER`). Such interior lines are template code, not HTML, and are now preserved as-is so formatting is stable.

## 0.4.0
- **Embedded HTML / CSS / JS IntelliSense** — completion and hover from VS Code's built-in HTML and CSS language services now work inside `.tt` files (tag/attribute completion, CSS properties and color pickers, `<script>` JS). TT tags are masked out so template code is not treated as HTML. Toggle with `tt.htmlSupport`.

## 0.3.1
- **Collapsible HTML** — HTML elements now fold (in addition to TT block directives)
- **HTML tag auto-close** — finishing an HTML open tag (e.g. `<div>`) inserts a matching `</div>`, skipping void and self-closing tags and ignoring `>` inside TT tags or attribute strings (toggle with `tt.autoCloseHtmlTag`)

## 0.3.0
- **IntelliSense** — completion and hover for TT directives (`IF`, `FOREACH`, `WRAPPER`, `MACRO`, `TRY`, …) and virtual methods (`.keys`, `.size`, `.sort`, `.join`, `.first`, `.match`, `.upper`, …)
- **In-file symbols** — completion and go-to-definition (F12 / Ctrl-click) for the `BLOCK` and `MACRO` names and variables defined in the current file
- **Outline** — `BLOCK` and `MACRO` definitions appear in the Outline view, breadcrumbs, and `Ctrl+Shift+O`

## 0.2.0
- **Go-to-definition** — `INCLUDE` / `PROCESS` / `WRAPPER` / `INSERT` template paths are now Ctrl-clickable links. Resolved against `tt.includePaths`, the current file's directory, then the workspace root
- **Block-aware editing** — typing `[%` expands to `[% %]`, and completing a block opener such as `[% IF %]` or `[% FOREACH %]` auto-inserts a matching `[% END %]` (toggle with `tt.autoCloseTag` / `tt.autoInsertEndTag`)
- **Folding** — collapse `IF` / `FOREACH` / `BLOCK` / `WRAPPER` / … blocks
- **Diagnostics** — unclosed `[% IF %]` and stray `[% END %]` are flagged as errors (toggle with `tt.diagnostics.enabled`)
- Fixed formatter over-indenting lines after a single-line block such as `[% IF x %]...[% END %]`

## 0.1.4
- Add GitHub Actions workflow to publish the extension to Open VSX

## 0.1.3
- Enhance Template Toolkit snippet descriptions

## 0.1.2
- **Context-aware comment toggle** (`Cmd+/` / `Ctrl+/`) — automatically uses the correct comment style html, tt, js & css 

## 0.1.1
- **Bootstrap 5 IntelliSense** — class name completions and hover documentation inside `class="..."` attributes
- **TT data structure formatter** — formats Perl-style hashes and arrays (`{ key => value }`, `[ 'item' ]`)

## 0.1.0
- **Auto-format** on save and on paste for `.tt` files
- **Format Document** (`Shift+Alt+F`) powered by js-beautify HTML formatter with TT-aware block indentation
- **Format Selection** (`Ctrl+K Ctrl+F`) — format any selected range
- Emmet HTML expansion enabled by default in `.tt` files (`div>p` etc.)
- TT block directives (`IF`, `FOREACH`, `BLOCK`, `WRAPPER`, `ELSE`, `END`, …) now correctly indent their contents
- Added `embeddedLanguages` declaration for HTML+TT grammars (enables CSS/JS language services inside `<style>`/`<script>` blocks)
- Fixed tab-stop skip bug in `if` snippet

## 0.0.5
- Exclude extensions `.html` and` .css`

## 0.0.4
- README fix

## 0.0.2
- repo link

## 0.0.1
- Initial release
