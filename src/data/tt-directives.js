/**
 * Template Toolkit Directive Documentation
 *
 * Documentation for TT directives used in hover provider.
 */

const TT_DIRECTIVES = {
    // Control flow
    'IF': {
        description: 'Conditional statement - executes block if condition is true.',
        syntax: '[% IF condition %]\n  ...\n[% END %]',
        examples: [
            '[% IF user.name %]',
            '[% IF count > 5 %]',
            '[% IF list.size %]'
        ],
        seeAlso: ['UNLESS', 'ELSIF', 'ELSE']
    },
    'UNLESS': {
        description: 'Negative conditional - executes block if condition is false.',
        syntax: '[% UNLESS condition %]\n  ...\n[% END %]',
        examples: [
            '[% UNLESS user.guest %]',
            '[% UNLESS errors %]'
        ],
        seeAlso: ['IF', 'ELSIF', 'ELSE']
    },
    'ELSIF': {
        description: 'Alternative condition in IF/UNLESS block.',
        syntax: '[% IF condition1 %]\n  ...\n[% ELSIF condition2 %]\n  ...\n[% END %]',
        examples: [
            '[% ELSIF user.admin %]'
        ],
        seeAlso: ['IF', 'ELSE']
    },
    'ELSE': {
        description: 'Default block when no IF/ELSIF conditions match.',
        syntax: '[% IF condition %]\n  ...\n[% ELSE %]\n  ...\n[% END %]',
        examples: [
            '[% ELSE %]'
        ],
        seeAlso: ['IF', 'ELSIF']
    },
    'END': {
        description: 'Closes a block directive (IF, FOREACH, BLOCK, etc.).',
        syntax: '[% END %]',
        examples: [
            '[% END %]'
        ],
        seeAlso: ['IF', 'FOREACH', 'BLOCK']
    },

    // Loops
    'FOREACH': {
        description: 'Iterate over a list or array, aliasing each item.',
        syntax: '[% FOREACH item IN list %]\n  ...\n[% END %]',
        examples: [
            '[% FOREACH user IN users %]',
            '[% FOREACH item IN [1, 2, 3] %]',
            '[% FOREACH key IN hash.keys %]'
        ],
        seeAlso: ['FOR', 'WHILE', 'LOOP']
    },
    'FOR': {
        description: 'Alias for FOREACH - iterate over items.',
        syntax: '[% FOR item IN list %]\n  ...\n[% END %]',
        examples: [
            '[% FOR i IN [1 .. 10] %]'
        ],
        seeAlso: ['FOREACH', 'WHILE']
    },
    'WHILE': {
        description: 'Loop while condition is true.',
        syntax: '[% WHILE condition %]\n  ...\n[% END %]',
        examples: [
            '[% WHILE i < 10 %]',
            '[% WHILE list.size %]'
        ],
        seeAlso: ['FOREACH', 'FOR']
    },

    // Switch/Case
    'SWITCH': {
        description: 'Multi-way branch based on value.',
        syntax: '[% SWITCH value %]\n  [% CASE match1 %]\n    ...\n  [% CASE match2 %]\n    ...\n[% END %]',
        examples: [
            '[% SWITCH user.role %]'
        ],
        seeAlso: ['CASE']
    },
    'CASE': {
        description: 'Match value in SWITCH block.',
        syntax: '[% CASE value %]\n  ...',
        examples: [
            '[% CASE "admin" %]',
            '[% CASE ["mod", "admin"] %]'
        ],
        seeAlso: ['SWITCH']
    },

    // Error handling
    'TRY': {
        description: 'Try block for error handling.',
        syntax: '[% TRY %]\n  ...\n[% CATCH type %]\n  ...\n[% FINAL %]\n  ...\n[% END %]',
        examples: [
            '[% TRY %]\n  [% INCLUDE file %]\n[% CATCH file %]\n  File not found\n[% END %]'
        ],
        seeAlso: ['CATCH', 'FINAL', 'THROW']
    },
    'CATCH': {
        description: 'Handle specific error type in TRY block.',
        syntax: '[% CATCH error_type %]\n  ...',
        examples: [
            '[% CATCH file %]',
            '[% CATCH dbi %]',
            '[% CATCH %]'
        ],
        seeAlso: ['TRY', 'FINAL']
    },
    'FINAL': {
        description: 'Always executes after TRY block, regardless of errors.',
        syntax: '[% FINAL %]\n  ...',
        examples: [
            '[% FINAL %]\n  [% db.disconnect %]'
        ],
        seeAlso: ['TRY', 'CATCH']
    },
    'THROW': {
        description: 'Throw an error/exception.',
        syntax: '[% THROW type message %]',
        examples: [
            '[% THROW user "Invalid user" %]',
            '[% THROW dbi.error "Connection failed" %]'
        ],
        seeAlso: ['TRY', 'CATCH']
    },

    // Blocks and macros
    'BLOCK': {
        description: 'Define a named block of content.',
        syntax: '[% BLOCK name %]\n  ...\n[% END %]',
        examples: [
            '[% BLOCK header %]',
            '[% BLOCK footer %]'
        ],
        seeAlso: ['INCLUDE', 'PROCESS', 'WRAPPER']
    },
    'MACRO': {
        description: 'Define a reusable macro with parameters.',
        syntax: '[% MACRO name(param1, param2) BLOCK %]\n  ...\n[% END %]',
        examples: [
            '[% MACRO greeting(name) BLOCK %]\n  Hello, [% name %]!\n[% END %]'
        ],
        seeAlso: ['BLOCK']
    },
    'WRAPPER': {
        description: 'Wrap content around a block.',
        syntax: '[% WRAPPER block_name %]\n  content\n[% END %]',
        examples: [
            '[% WRAPPER html/page %]\n  Page content\n[% END %]'
        ],
        seeAlso: ['BLOCK']
    },

    // Variables
    'SET': {
        description: 'Set a variable value.',
        syntax: '[% SET variable = value %]\nor\n[% variable = value %]',
        examples: [
            '[% SET name = "John" %]',
            '[% SET list = [1, 2, 3] %]',
            '[% SET hash = { a => 1, b => 2 } %]'
        ],
        seeAlso: ['GET', 'DEFAULT']
    },
    'GET': {
        description: 'Get/evaluate a variable or expression (explicit).',
        syntax: '[% GET variable %]',
        examples: [
            '[% GET user.name %]'
        ],
        seeAlso: ['SET', 'CALL']
    },
    'DEFAULT': {
        description: 'Set variable only if it is undefined.',
        syntax: '[% DEFAULT variable = value %]',
        examples: [
            '[% DEFAULT name = "Guest" %]'
        ],
        seeAlso: ['SET']
    },
    'CALL': {
        description: 'Call a subroutine but discard return value.',
        syntax: '[% CALL subroutine %]',
        examples: [
            '[% CALL cgi.header %]'
        ],
        seeAlso: ['GET']
    },

    // Template processing
    'INCLUDE': {
        description: 'Include another template, localizing variables.',
        syntax: '[% INCLUDE template %]\n[% INCLUDE template var1 = val1, var2 = val2 %]',
        examples: [
            '[% INCLUDE header %]',
            '[% INCLUDE "file.tt" %]'
        ],
        seeAlso: ['PROCESS', 'INSERT', 'BLOCK']
    },
    'PROCESS': {
        description: 'Process another template, inheriting current variables.',
        syntax: '[% PROCESS template %]',
        examples: [
            '[% PROCESS header %]',
            '[% PROCESS config %]'
        ],
        seeAlso: ['INCLUDE', 'BLOCK']
    },
    'INSERT': {
        description: 'Insert file content verbatim (no TT processing).',
        syntax: '[% INSERT filename %]',
        examples: [
            '[% INSERT "copyright.txt" %]'
        ],
        seeAlso: ['INCLUDE']
    },

    // Filters
    'FILTER': {
        description: 'Apply a filter to block content.',
        syntax: '[% FILTER filter_name %]\n  ...\n[% END %]',
        examples: [
            '[% FILTER html %]',
            '[% FILTER truncate(100) %]',
            '[% FILTER upper %]'
        ],
        seeAlso: ['| (filter operator)']
    },

    // Control
    'RETURN': {
        description: 'Return from current template/block.',
        syntax: '[% RETURN %]',
        examples: [
            '[% IF nothing_to_do; RETURN; END %]'
        ],
        seeAlso: ['STOP']
    },
    'STOP': {
        description: 'Stop all template processing.',
        syntax: '[% STOP %]',
        examples: [
            '[% STOP %]'
        ],
        seeAlso: ['RETURN']
    },
    'CLEAR': {
        description: 'Clear any output accumulated so far.',
        syntax: '[% CLEAR %]',
        examples: [
            '[% CLEAR %]'
        ],
        seeAlso: []
    },

    // Special
    'NEXT': {
        description: 'Skip to next iteration in a loop.',
        syntax: '[% NEXT %]',
        examples: [
            '[% FOREACH item IN list %]\n  [% IF item.skip; NEXT; END %]\n[% END %]'
        ],
        seeAlso: ['LAST']
    },
    'LAST': {
        description: 'Exit loop immediately.',
        syntax: '[% LAST %]',
        examples: [
            '[% FOREACH item IN list %]\n  [% IF item.done; LAST; END %]\n[% END %]'
        ],
        seeAlso: ['NEXT']
    },
    'USE': {
        description: 'Load a plugin module.',
        syntax: '[% USE plugin %]\n[% USE plugin as alias %]',
        examples: [
            '[% USE CGI %]',
            '[% USE dbi = DBI %]',
            '[% USE date = Date(format => "%Y-%m-%d") %]'
        ],
        seeAlso: []
    },
    'PERL': {
        description: 'Embed Perl code (if enabled).',
        syntax: '[% PERL %]\n  # Perl code\n[% END %]',
        examples: [
            '[% PERL %]\n  print "Hello from Perl";\n[% END %]'
        ],
        seeAlso: ['RAWPERL']
    },
    'RAWPERL': {
        description: 'Embed Perl code without TT preprocessing.',
        syntax: '[% RAWPERL %]\n  # Raw Perl code\n[% END %]',
        examples: [
            '[% RAWPERL %]\n  # TT directives like [% ... %] are not parsed\n[% END %]'
        ],
        seeAlso: ['PERL']
    }
};

/**
 * Get documentation for a directive
 * @param {string} directive - Directive name (uppercase)
 * @returns {{description: string, syntax: string, examples: string[], seeAlso: string[]} | undefined}
 */
function getDirectiveDocs(directive) {
    return TT_DIRECTIVES[directive.toUpperCase()];
}

/**
 * Get all directive names
 * @returns {string[]}
 */
function getAllDirectives() {
    return Object.keys(TT_DIRECTIVES);
}

module.exports = {
    TT_DIRECTIVES,
    getDirectiveDocs,
    getAllDirectives
};
