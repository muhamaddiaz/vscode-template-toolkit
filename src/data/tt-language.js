// @ts-check
'use strict';

/**
 * Static data for Template Toolkit language IntelliSense: directives and
 * virtual methods, each with a short description shown in completion and hover.
 *
 * @module data/tt-language
 */

/**
 * TT directives (uppercase keywords). Descriptions are intentionally concise.
 * @type {Record<string, string>}
 */
const TT_DIRECTIVES = {
    GET: 'Evaluate and print a value. `[% GET foo %]` is the same as `[% foo %]`.',
    CALL: 'Evaluate an expression but discard the result (used for side effects).',
    SET: 'Assign a value to a variable. `[% SET x = 1 %]` is the same as `[% x = 1 %]`.',
    DEFAULT: 'Assign a value only if the variable is currently undefined or false.',
    INSERT: 'Insert the raw, unprocessed contents of a file.',
    INCLUDE: 'Process a template or block in a copy of the current variables and print the result.',
    PROCESS: 'Process a template or block in the current variable scope and print the result.',
    WRAPPER: 'Wrap the enclosed block with another template; the block is passed as `content`.',
    BLOCK: 'Define a named, reusable block: `[% BLOCK name %]...[% END %]`.',
    IF: 'Conditionally process a block: `[% IF expr %]...[% END %]`.',
    UNLESS: 'Process a block unless the expression is true.',
    ELSIF: 'An additional condition following `IF`/`UNLESS`.',
    ELSE: 'The fallback block for `IF`/`UNLESS`/`SWITCH`.',
    SWITCH: 'Multi-way branch on a value using `CASE` blocks.',
    CASE: 'A branch within a `SWITCH` (`[% CASE value %]` or `[% CASE DEFAULT %]`).',
    FOREACH: 'Iterate over a list: `[% FOREACH item IN list %]...[% END %]`.',
    FOR: 'Alias for `FOREACH`.',
    WHILE: 'Loop while an expression is true: `[% WHILE expr %]...[% END %]`.',
    FILTER: 'Post-process the enclosed block through a filter: `[% FILTER html %]...[% END %]`.',
    USE: 'Load and instantiate a plugin: `[% USE plugin %]`.',
    MACRO: 'Define a parameterised, reusable directive: `[% MACRO name(args) BLOCK %]...[% END %]`.',
    PERL: 'Embed raw Perl code (requires `EVAL_PERL`).',
    RAWPERL: 'Embed raw Perl whose output is added directly to the document.',
    TRY: 'Begin exception handling: `[% TRY %]...[% CATCH %]...[% END %]`.',
    THROW: 'Raise an exception: `[% THROW type "message" %]`.',
    CATCH: 'Handle an exception thrown within a `TRY` block.',
    FINAL: 'A block within `TRY` that always runs after `TRY`/`CATCH`.',
    LAST: 'Break out of the innermost `FOREACH`/`WHILE` loop.',
    NEXT: 'Skip to the next iteration of the innermost loop.',
    RETURN: 'Stop processing the current template and return to the caller.',
    STOP: 'Stop processing the entire template immediately.',
    CLEAR: 'Clear the output buffer of the enclosing block.',
    META: 'Define template metadata: `[% META title = "..." %]`.',
    TAGS: 'Change the tag delimiters for the rest of the template.',
    DEBUG: 'Control debugging output.',
    END: 'Close the innermost block directive (`IF`/`FOREACH`/`BLOCK`/...).',
};

/**
 * TT virtual methods, keyed by method name. `cat` groups them for display; when
 * a name applies to more than one type the categories are combined.
 * @type {Record<string, { cat: string, doc: string }>}
 */
const TT_VMETHODS = {
    // Scalar / text
    defined: { cat: 'Scalar/List/Hash', doc: 'True if the value (or item) is defined.' },
    length: { cat: 'Scalar', doc: 'Number of characters in the string.' },
    upper: { cat: 'Scalar', doc: 'Convert the string to UPPERCASE.' },
    lower: { cat: 'Scalar', doc: 'Convert the string to lowercase.' },
    ucfirst: { cat: 'Scalar', doc: 'Capitalise the first character.' },
    lcfirst: { cat: 'Scalar', doc: 'Lowercase the first character.' },
    trim: { cat: 'Scalar', doc: 'Remove leading and trailing whitespace.' },
    collapse: { cat: 'Scalar', doc: 'Collapse whitespace runs to a single space (and trim).' },
    html: { cat: 'Scalar', doc: 'Escape HTML metacharacters (`< > & "`).' },
    uri: { cat: 'Scalar', doc: 'URI-escape the string.' },
    url: { cat: 'Scalar', doc: 'URL-escape the string (less aggressive than `uri`).' },
    replace: { cat: 'Scalar', doc: '`replace(search, sub)` — replace matches of a regex.' },
    remove: { cat: 'Scalar', doc: '`remove(search)` — remove matches of a regex.' },
    match: { cat: 'Scalar', doc: '`match(re)` — return captured substrings (or true/false).' },
    search: { cat: 'Scalar', doc: '`search(re)` — true if the string matches the regex.' },
    split: { cat: 'Scalar', doc: '`split(re)` — split into a list on a regex or string.' },
    repeat: { cat: 'Scalar', doc: '`repeat(n)` — repeat the string n times.' },
    substr: { cat: 'Scalar', doc: '`substr(offset, length)` — extract a substring.' },
    chunk: { cat: 'Scalar', doc: '`chunk(n)` — split into a list of n-character chunks.' },
    format: { cat: 'Scalar', doc: '`format(fmt)` — format using a printf-style pattern.' },

    // List
    first: { cat: 'List', doc: 'The first element of the list.' },
    last: { cat: 'List', doc: 'The last element of the list.' },
    size: { cat: 'List/Hash/Scalar', doc: 'Number of elements (1 for a scalar).' },
    max: { cat: 'List', doc: 'The index of the last element (size - 1).' },
    join: { cat: 'List', doc: '`join(sep)` — join elements into a string.' },
    reverse: { cat: 'List', doc: 'The elements in reverse order.' },
    grep: { cat: 'List', doc: '`grep(re)` — elements matching a regex.' },
    unique: { cat: 'List', doc: 'The list with duplicate elements removed.' },
    merge: { cat: 'List/Hash', doc: 'Combine with one or more other lists/hashes.' },
    slice: { cat: 'List', doc: '`slice(from, to)` — extract a sublist.' },
    splice: { cat: 'List', doc: '`splice(off, len, list)` — remove/insert elements.' },
    push: { cat: 'List', doc: '`push(x)` — append an element (mutates the list).' },
    pop: { cat: 'List', doc: 'Remove and return the last element.' },
    shift: { cat: 'List', doc: 'Remove and return the first element.' },
    unshift: { cat: 'List', doc: '`unshift(x)` — prepend an element.' },
    item: { cat: 'List/Hash', doc: '`item(n)` — the element at an index or key.' },
    empty: { cat: 'List/Hash', doc: 'True if there are no elements/entries.' },

    // List + Hash
    sort: { cat: 'List/Hash', doc: 'Sort alphabetically (optionally by a key).' },
    nsort: { cat: 'List/Hash', doc: 'Sort numerically (optionally by a key).' },
    list: { cat: 'List/Hash/Scalar', doc: 'Return the value as a list.' },
    hash: { cat: 'List/Scalar', doc: 'Return the value as a hash.' },

    // Hash
    keys: { cat: 'Hash', doc: 'A list of the hash keys.' },
    values: { cat: 'Hash', doc: 'A list of the hash values.' },
    each: { cat: 'Hash', doc: 'A list of alternating key/value pairs.' },
    items: { cat: 'Hash', doc: 'A list of alternating key/value pairs.' },
    pairs: { cat: 'Hash', doc: 'A list of `{ key, value }` hashes, sorted by key.' },
    exists: { cat: 'Hash', doc: '`exists(key)` — true if the key exists.' },
    delete: { cat: 'Hash', doc: '`delete(key)` — remove a key from the hash.' },
    import: { cat: 'Hash', doc: '`import(hash)` — merge another hash in.' },
};

/** @returns {string[]} All directive keywords. */
function getDirectives() {
    return Object.keys(TT_DIRECTIVES);
}

/** @returns {string[]} All virtual-method names. */
function getVirtualMethods() {
    return Object.keys(TT_VMETHODS);
}

module.exports = {
    TT_DIRECTIVES,
    TT_VMETHODS,
    getDirectives,
    getVirtualMethods,
};
