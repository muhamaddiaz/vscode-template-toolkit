# Template Toolkit for VS Code

Support for [Perl Template Toolkit](http://www.template-toolkit.org/index.html) syntax and snippets in Visual Studio Code.

Converted from [TextMate Template Toolkit Bundle](https://github.com/textmate/perl-template-toolkit.tmbundle)

## Features

### Syntaxes:
- HTML+TT3
- HTML+TT2
- TT3
- TT2

### Language features:
- **HTML / CSS / JS IntelliSense** — VS Code's built-in HTML and CSS completion, hover, and color pickers work inside `.tt` files (TT tags are masked out)
- **IntelliSense** — completion + hover for TT directives and virtual methods (`.keys`, `.size`, `.sort`, `.join`, …)
- **In-file symbols** — completion and go-to-definition for `BLOCK` / `MACRO` names and variables defined in the file
- **Outline** — `BLOCK` / `MACRO` definitions in the Outline view, breadcrumbs, and `Ctrl+Shift+O`
- **Go-to-definition** — Ctrl-click a template path in `[% INCLUDE %]`, `[% PROCESS %]`, `[% WRAPPER %]`, or `[% INSERT %]` to open it
- **Block-aware editing** — `[%` expands to `[% %]`, and block openers (`[% IF %]`, `[% FOREACH %]`, …) auto-insert a matching `[% END %]`
- **Folding** — collapse `IF` / `FOREACH` / `BLOCK` / `WRAPPER` / … blocks **and HTML elements**
- **HTML tag auto-close** — finishing an open tag (`<div>`) inserts a matching `</div>`
- **Diagnostics** — unclosed `[% IF %]` and stray `[% END %]` are highlighted as errors
- **Formatting** — Format Document / Selection with TT-aware block indentation, plus format-on-save and format-on-paste
- **Bootstrap 5 IntelliSense** — class completions and hover docs inside `class="..."`
- **Context-aware comment toggle** (`Ctrl+/` / `Cmd+/`)

### Settings:
| Setting | Default | Description |
| --- | --- | --- |
| `tt.includePaths` | `[]` | Directories searched when resolving template references for go-to-definition |
| `tt.autoCloseTag` | `true` | Expand `[%` into `[% %]` with the cursor centered |
| `tt.autoInsertEndTag` | `true` | Auto-insert `[% END %]` after a block directive |
| `tt.autoCloseHtmlTag` | `true` | Auto-insert a closing HTML tag (e.g. `</div>`) |
| `tt.htmlSupport` | `true` | HTML/CSS/JS IntelliSense inside `.tt` (delegated to built-in services) |
| `tt.wrapAttributes` | `force-expand-multiline` | How the formatter wraps HTML tag attributes (`preserve`/`auto`/`force`/…) |
| `tt.diagnostics.enabled` | `true` | Report unbalanced block directives as errors |

### Snippets:
- BLOCK
- CALL
- DEFAULT
- END
- FOREACH
- GET
- IF ELSE
- IF ELSIF ELSE
- IF ELSIF
- IF
- INCLUDE
- INSERT
- MACRO
- PROCESS
- SET
- SWITCH
- USE
- WRAPPER

## Release Notes

### 0.5.2
- Fixed **Format Selection** / **format-on-paste** inserting an extra blank line on every use

### 0.5.1
- Fixed the formatter adding a tab on every save when a TT block is split across lines inside an HTML attribute value

### 0.5.0
- **Attribute wrapping** in the formatter via `tt.wrapAttributes` (default `force-expand-multiline`); inline TT in attribute values is preserved

### 0.4.1
- Fixed the formatter adding a tab on every save to the interior of a multi-line `[% ... %]` tag

### 0.4.0
- **Embedded HTML / CSS / JS IntelliSense** inside `.tt` files, delegated to VS Code's built-in language services (`tt.htmlSupport`)

### 0.3.1
- **Collapsible HTML** — HTML elements now fold, not just TT blocks
- **HTML tag auto-close** — finishing `<div>` inserts `</div>` (TT- and void-aware)

### 0.3.0
- **IntelliSense** — completion + hover for TT directives and virtual methods
- **In-file symbols** — completion and go-to-definition for `BLOCK` / `MACRO` names and variables
- **Outline** — `BLOCK` / `MACRO` definitions in the Outline view and breadcrumbs

### 0.2.0
- **Go-to-definition** for `INCLUDE` / `PROCESS` / `WRAPPER` / `INSERT` template paths (Ctrl-click), resolved via `tt.includePaths` + the current file's directory
- **Block-aware editing** — `[%` → `[% %]` and auto-inserted `[% END %]` after block openers (`tt.autoCloseTag` / `tt.autoInsertEndTag`)
- **Folding** for `IF` / `FOREACH` / `BLOCK` / `WRAPPER` / … blocks
- **Diagnostics** for unclosed `[% IF %]` and stray `[% END %]` (`tt.diagnostics.enabled`)
- Fixed formatter over-indenting lines after a single-line `[% IF x %]...[% END %]` block

### 0.1.4
- Add GitHub Actions workflow to publish the extension to Open VSX

### 0.1.3
- Enhance Template Toolkit snippet descriptions

### 0.1.2
- **Context-aware comment toggle** (`Cmd+/` / `Ctrl+/`) — automatically uses the correct comment style html, tt, js & css 
- Fixed block comment indentation — HTML comments now preserve leading whitespace
- Added space padding inside block comments: `<!-- content -->`

### 0.1.1
- **Bootstrap 5 IntelliSense** — class name completions and hover documentation inside `class="..."` attributes
- **TT data structure formatter** — formats Perl-style hashes and arrays (`{ key => value }`, `[ 'item' ]`)

### 0.1.0
- **Auto-format** on save and on paste for `.tt` files
- **Format Document** (`Shift+Alt+F`) powered by js-beautify HTML formatter with TT-aware block indentation
- **Format Selection** (`Ctrl+K Ctrl+F`) — format any selected range
- Emmet HTML expansion enabled by default in `.tt` files (`div>p` etc.)
- TT block directives (`IF`, `FOREACH`, `BLOCK`, `WRAPPER`, `ELSE`, `END`, …) now correctly indent their contents
- Added `embeddedLanguages` declaration for HTML+TT grammars (enables CSS/JS language services inside `<style>`/`<script>` blocks)
- Fixed tab-stop skip bug in `if` snippet

### 0.0.5
- Exclude extensions `.html` and` .css`

### 0.0.4
- README fix

### 0.0.3
- README fix

### 0.0.2
- repo link

### 0.0.1
- Initial release
