## packages/fluent-kit/src/catalogue.ts

# @vars: $id (string)
# @used: packages/fluent-kit/src/catalogue.ts:91
# @code: 2a8n1mwn
catalogue-dropped = { $id }: no source gives it, dropped (a generated file belongs to its sources: write it in another file)

# @used: packages/fluent-kit/src/catalogue.ts:28
# @code: 095tea58
catalogue-invalid-ftl = invalid FTL

# @used: packages/fluent-kit/src/catalogue.ts:29
# @code: 23rdd8n7
catalogue-single-message = the text isn't one FTL message (a line that starts a new entry?)

## packages/fluent-kit/src/check-output.ts

# @used: packages/fluent-kit/src/check-output.ts:13
# @code: 2dbac0wq
kind-todo = l10n-todo left

# @used: packages/fluent-kit/src/check-output.ts:15
# @code: 1djbgq68
kind-not-stamped = not stamped

# @used: packages/fluent-kit/src/check-output.ts:17
# @code: 0bwmakls
kind-unused = unused

# @used: packages/fluent-kit/src/check-output.ts:19
# @code: 2b3bfx32
kind-obsolete = obsolete

# @used: packages/fluent-kit/src/check-output.ts:21
# @code: 0toxjuuj
kind-stale = stale

# @used: packages/fluent-kit/src/check-output.ts:23
# @code: 0ycb8172
kind-missing-value = missing value

# @used: packages/fluent-kit/src/check-output.ts:25
# @code: 2e2usgef
kind-extra-value = extra value

# @used: packages/fluent-kit/src/check-output.ts:27
# @code: 16flhc71
kind-missing-attribute = missing attribute

# @used: packages/fluent-kit/src/check-output.ts:29
# @code: 1nv3krbx
kind-extra-attribute = extra attribute

# @used: packages/fluent-kit/src/check-output.ts:31
# @code: 2fn2swag
kind-missing-catalogue = missing catalogue

# @used: packages/fluent-kit/src/check-output.ts:33
# @code: 1vcegiw7
kind-missing-message = missing message

# @used: packages/fluent-kit/src/check-output.ts:35
# @code: 0oy3c9b1
kind-extra-element = extra element

# @used: packages/fluent-kit/src/check-output.ts:37
# @code: 21w3uu71
kind-missing-element = missing element

# @used: packages/fluent-kit/src/check-output.ts:39
# @code: 17ql1q1n
kind-unreachable-plural-variant = unreachable plural variant

# @used: packages/fluent-kit/src/check-output.ts:41
# @code: 1uk5o5d5
kind-unknown-source-id = unknown source id

# @used: packages/fluent-kit/src/check-output.ts:43
# @code: 0fatcx5r
kind-nonliteral-id = nonliteral id

# @used: packages/fluent-kit/src/check-output.ts:45
# @code: 17n3iivg
kind-hardcoded-text = hardcoded text

# @used: packages/fluent-kit/src/check-output.ts:47
# @code: 05jvf3mu
kind-module-level = t() at module level

# @used: packages/fluent-kit/src/check-output.ts:49
# @code: 0igqg2iu
kind-conflicting-variable-types = conflicting variable types

# @used: packages/fluent-kit/src/check-output.ts:51
# @code: 0j7irq6s
kind-translator-used-indirectly = translator used indirectly

# @used: packages/fluent-kit/src/check-output.ts:53
# @code: 1rbprm64
kind-message-in-generated-file = message in generated file

# @used: packages/fluent-kit/src/check-output.ts:55
# @code: 0os2c838
kind-other = other

# @vars: $where (string), $message (string)
# @used: packages/fluent-kit/src/check-output.ts:67
# @code: 13qsul72
cli-output-error = error: { $where }: { $message }

# @vars: $where (string), $message (string)
# @used: packages/fluent-kit/src/check-output.ts:70
# @code: 05rkjgs6
cli-output-warning = warn: { $where }: { $message }

# @vars: $count (number)
# @used: packages/fluent-kit/src/check-output.ts:83
# @code: 2ch4alm6
cli-summary = [l10n] { $count } warning(s):

# @vars: $count (number), $groups (string)
# @used: packages/fluent-kit/src/check-output.ts:90
# @code: 13q9us8h
cli-summary-other = [l10n] { $count } other warning(s): { $groups }

## packages/fluent-kit/src/check.ts

# @vars: $id (string), $what (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:35
# @code: 2b4xqoi6
check-unknown-variable = { $id }: { $what } uses ${ $name }, the code doesn't pass it

# @vars: $id (string), $what (string), $variable (string), $type ("date" | "list" | "string")
# @used: packages/fluent-kit/src/check.ts:44
# @code: 1es3w2fg
check-plural-type = { $id }: { $what } selects plural forms on ${ $variable }, a { $type }

# @vars: $id (string), $what (string), $key (string), $variable (string), $values (string)
# @used: packages/fluent-kit/src/check.ts:55
# @code: 1evlkdc6
check-variant-value = { $id }: { $what }'s variant [{ $key }] isn't a value of ${ $variable } ({ $values })

# @vars: $id (string), $what (string), $key (string), $variable (string), $locale (string), $categories (string)
# @used: packages/fluent-kit/src/check.ts:90
# @code: 28uoxscy
check-plural-variant = { $id }: { $what }'s variant [{ $key }] on ${ $variable } is never selected in { $locale } (it has { $categories }; an exact number is [0])

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:109
# @code: 22vfsfwq
check-missing-value = { $id }: the value is missing (the source has one)

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:118
# @code: 0fh3xfef
check-extra-value = { $id }: has a value, the source has only attributes (it never shows)

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:126
# @code: 0kacmjhw
check-missing-attribute = { $id }.{ $name }: missing

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:133
# @code: 0ci95bge
check-extra-attribute = { $id }.{ $name }: not in the source (it never shows)

# @vars: $id (string), $what (string), $term (string)
# @used: packages/fluent-kit/src/check.ts:155
# @code: 0ql5o1zf
check-unknown-term = { $id }: { $what } refers to an unknown term -{ $term }

# @vars: $id (string), $what (string), $message (string)
# @used: packages/fluent-kit/src/check.ts:162
# @code: 1jc5vykv
check-unknown-message = { $id }: { $what } refers to an unknown message { $message }

# @vars: $id (string), $what (string), $fn (string)
# @used: packages/fluent-kit/src/check.ts:169
# @code: 1i468dvb
check-unknown-function = { $id }: { $what } calls an unknown function { $fn }()

# @vars: $id (string), $first (string)
# @used: packages/fluent-kit/src/check.ts:210
# @code: 2d6pztu2
check-duplicate = { $id }: also defined at { $first } (that one is used)

# @used: packages/fluent-kit/src/check.ts:233
# @code: 0deftzbl
check-source-label = the source

# @used: packages/fluent-kit/src/check.ts:234
# @code: 12meq7og
check-translation-label = the translation

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:248
# @code: 0wgudyrn
check-todo = { $id }: l10n-todo left (check plural/gender forms, then remove the line)

# @used: packages/fluent-kit/src/check.ts:261
# @code: 2dcpf9gg
check-missing-catalogue = the catalogue is missing

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:280
# @code: 0y1aib71
check-obsolete = { $id }: obsolete (not in the source catalogue)

# @vars: $id (string), $locale (string)
# @used: packages/fluent-kit/src/check.ts:289
# @code: 2ffi2458
check-not-stamped = { $id }: not stamped (run `l10n stamp { $locale } { $id }` once reviewed)

# @vars: $id (string), $previous (string)
# @used: packages/fluent-kit/src/check.ts:298
# @code: 211rxus4
check-stale = { $id }: the source changed since it was translated (was: { $previous })

# @vars: $id (string), $tag (string)
# @used: packages/fluent-kit/src/check.ts:314
# @code: 1zff60ou
check-extra-element = { $id }: <{ $tag }> isn't an element the code gives (it shows as text)

# @vars: $id (string), $tag (string)
# @used: packages/fluent-kit/src/check.ts:324
# @code: 0x7thb4o
check-missing-element = { $id }: <{ $tag }> from the source is missing

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:338
# @code: 23bbhg9u
check-missing-refined = { $id }: missing (its source needs more than the code's text: terms or a refinement)

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:339
# @code: 0su3680q
check-missing = { $id }: missing

## packages/fluent-kit/src/cli.ts

# @vars: $message (string)
# @used: packages/fluent-kit/src/cli.ts:33
# @code: 1q4ars70
cli-usage-error =
    l10n: { $message }
    Run "l10n --help" for usage.

# @used: packages/fluent-kit/src/cli.ts:37
# @code: 19w2i2iw
cli-config-path = --config needs a path

# @vars: $error (string)
# @used: packages/fluent-kit/src/cli.ts:44
# @code: 24v6bxoa
cli-locale-load-error = l10n: cannot load CLI translations: { $error }

# @note: Keep command and option names and config filenames as written.
# @used: packages/fluent-kit/src/cli.ts:55
# @code: 07qsm9io
cli-help =
    Usage: l10n <command> [options]
    { "" }
    Commands:
      extract            write the source catalogues and .d.ts from the code (default)
                         refresh translation context and mark changed source texts for review
        --check          write nothing; exit 1 if anything would change
        -w, --watch      keep running and extract on every change
        --full           with --watch: type every file on every run
        --no-types       skip the TypeScript API (variables typed from the syntax)
      check              extraction up to date, then every catalogue and translation
        --summary        summarize warnings by kind and file
        --verbose        show each warning (the default unless configured otherwise)
        --changed[=ref]   detail warnings for staged entries vs HEAD, or working tree entries vs ref
      types              only the .d.ts, from the source catalogues on disk
      stamp <locale> [id…]  mark reviewed translations and clear their l10n-todo
        --all            explicitly stamp all translations for the locale
      prune              remove unused source messages and obsolete translations
        --dry-run        list removals without writing files
      merge <base> <ours> <theirs> [marker-size] [path]
                         Git merge driver for .ftl files: resolves conflicts
                         that differ only in @used lines
      setup-git          set up that driver in this repository's Git config
        --command=<cmd>  how Git runs l10n (default: node_modules/.bin/l10n)
    { "" }
    Options:
      --config <path>    the config file (default: the first of l10n.config.{ "{" }ts,mts,js,mjs{ "}" }
                         in the working directory)
      -h, --help         show this help
      -v, --version      show the version
    { "" }
    Exit codes: 0 done, 1 problems found, 2 usage, config or Git error.

# @vars: $command (string)
# @used: packages/fluent-kit/src/cli.ts:121
# @code: 0pyveoms
cli-unknown-command = unknown command "{ $command }"

# @vars: $flag (string), $command (string)
# @used: packages/fluent-kit/src/cli.ts:123
# @code: 1vxt0ng5
cli-unknown-option = unknown option "{ $flag }" for "{ $command }"

# @used: packages/fluent-kit/src/cli.ts:124
# @code: 0jdmh2js
cli-full-without-watch = --full only goes with --watch

# @used: packages/fluent-kit/src/cli.ts:125
# @code: 261ve57a
cli-check-with-watch = --check and --watch don't go together

# @used: packages/fluent-kit/src/cli.ts:126
# @code: 22dko6vz
cli-changed-option = use --changed or --changed=<ref> once

# @used: packages/fluent-kit/src/cli.ts:128
# @code: 0fh3vkz9
cli-output-option = choose one of --summary, --verbose and --changed

# @used: packages/fluent-kit/src/cli.ts:131
# @code: 26wxdgee
cli-stamp-locale = stamp needs a locale: l10n stamp <locale> [id…]

# @used: packages/fluent-kit/src/cli.ts:132
# @code: 0rvg08hc
cli-stamp-all-with-ids = --all and message ids don't go together

# @vars: $argument (string)
# @used: packages/fluent-kit/src/cli.ts:135
# @code: 01dsw50m
cli-unexpected-argument = unexpected argument "{ $argument }"

# @vars: $used (string), $ignored (string)
# @used: packages/fluent-kit/src/cli.ts:186
# @code: 1x0cp5yo
cli-config-ignored = l10n: using { $used }; ignored { $ignored } (pass --config to choose)

# @vars: $mode (string), $count (number)
# @used: packages/fluent-kit/src/cli.ts:212
# @code: 1rzzeij9
cli-watching = [l10n] watching ({ $mode }); { $count } file(s) written

# @used: packages/fluent-kit/src/cli.ts:216
# @code: 06biophs
cli-watch-full = every file typed on every run

# @used: packages/fluent-kit/src/cli.ts:217
# @code: 1qiiqzlq
cli-watch-incremental = only changed files typed again

# @vars: $files (string), $ms (string)
# @used: packages/fluent-kit/src/cli.ts:225
# @code: 28gmtdx6
cli-watch-result = [l10n] { $files } ({ $ms } ms)

# @used: packages/fluent-kit/src/cli.ts:227
# @code: 1ksg77ep
cli-watch-no-changes = nothing changed

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:239
# @code: 29p35v0l
cli-extract-written = written: { $files }

# @used: packages/fluent-kit/src/cli.ts:239
# @code: 1x5y57qe
cli-extract-up-to-date = up to date

# @vars: $status (string)
# @used: packages/fluent-kit/src/cli.ts:248
# @code: 2fwcwotm
cli-types-status = [l10n] types { $status }

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:252
# @code: 29p35v0l
types-written = written: { $files }

# @used: packages/fluent-kit/src/cli.ts:253
# @code: 1x5y57qe
types-up-to-date = up to date

# @note: The count is the number of stamps that will change. The locale is the target translation locale.
# @vars: $count (number), $locale (string)
# @used: packages/fluent-kit/src/cli.ts:262
# @code: 104dfan3
cli-stamping = [l10n] stamping { $count } translation(s) in { $locale }

# @vars: $message (string)
# @used: packages/fluent-kit/src/cli.ts:273
# @code: 1xs41nzu
cli-stamp-warning = warn: { $message }; pass message ids to stamp only selected translations, or --all to confirm bulk stamping

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:284
# @code: 018c6bqo
cli-stamped = [l10n] stamped: { $files }

# @used: packages/fluent-kit/src/cli.ts:284
# @code: 1t0gfv4n
stamp-no-changes = nothing

# @used: packages/fluent-kit/src/cli.ts:289
# @code: 0yqei6fq
cli-prune-planned = would remove

# @used: packages/fluent-kit/src/cli.ts:289
# @code: 1v7tpn74
cli-prune-removed = removed

# @vars: $action (string), $path (string), $id (string)
# @used: packages/fluent-kit/src/cli.ts:291
# @code: 09atq2o0
cli-prune-unused = [l10n] { $action } { $path }: { $id } (unused)

# @vars: $action (string), $path (string), $id (string)
# @used: packages/fluent-kit/src/cli.ts:293
# @code: 227l9l6e
cli-prune-obsolete = [l10n] { $action } { $path }: { $id } (obsolete)

# @used: packages/fluent-kit/src/cli.ts:295
# @code: 0hp6n7uf
cli-prune-empty = [l10n] nothing to prune

# @used: packages/fluent-kit/src/cli.ts:140
# @code: 04e9fe8u
cli-merge-arguments = merge needs three files: l10n merge <base> <ours> <theirs> [marker-size] [path]

# @vars: $size (string)
# @used: packages/fluent-kit/src/cli.ts:143
# @code: 141phx34
cli-merge-marker-size = the marker size must be a positive whole number, not "{ $size }"

# @used: packages/fluent-kit/src/cli.ts:155
# @code: 1cebid7c
cli-setup-git-command = use --command=<cmd> once

# @used: packages/fluent-kit/src/cli.ts:159
# @code: 020gwr65
cli-setup-git-no-repository = [l10n] not in a Git repository: merge driver not set up

# @vars: $driver (string)
# @used: packages/fluent-kit/src/cli.ts:162
# @code: 1asitzjb
cli-setup-git-done = [l10n] Git merge driver l10n: { $driver }

# @note: Keep the .gitattributes line as written.
# @vars: $line ("*.ftl merge=l10n")
# @used: packages/fluent-kit/src/cli.ts:165
# @code: 1w0x57a0
cli-setup-git-attributes = [l10n] no .gitattributes line uses it yet; add one for your catalogues, such as:
    { $line }

## packages/fluent-kit/src/ftl.ts

# @vars: $detail (string)
# @used: packages/fluent-kit/src/ftl.ts:138
# @code: 0cdme90l
check-invalid-ftl = invalid FTL: { $detail }

## packages/fluent-kit/src/project.ts

# @vars: $path (string)
# @used: packages/fluent-kit/src/project.ts:91
# @code: 08kddrj8
cli-config-not-found = config not found: { $path }

# @vars: $cwd (string), $names (string)
# @used: packages/fluent-kit/src/project.ts:97
# @code: 03bksqwy
cli-config-missing = no config in { $cwd }: create { $names } or pass --config <path>

# @vars: $path (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:143
# @code: 04bsat7s
cli-config-load = cannot load { $path }: { $detail }

# @vars: $path (string)
# @used: packages/fluent-kit/src/project.ts:150
# @code: 04q60qa4
cli-config-default = { $path }: the default export must be a config (defineConfig({ "{" } sourceLocale, locales, catalogues { "}" }))

# @vars: $id (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:384
# @code: 18wn8aou
cli-conflicting-id = { $id }: one id, two texts (the other at { $other })

# @vars: $id (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:385
# @code: 0dqpso90
cli-hash-collision = { $id }: hash collision with a different text at { $other }: give one of them an explicit id

# @vars: $id (string), $name (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:402
# @code: 0811vwba
cli-conflicting-types = { $id }: ${ $name } has another type than at { $other }

# @vars: $text (string)
# @used: packages/fluent-kit/src/project.ts:424
# @code: 11z8g01j
cli-hardcoded = hardcoded text “{ $text }”: show it through t() (or list it in code({ "{" } allow { "}" }) if it's a name)

# @vars: $kind (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:450
# @code: 1w3t56ph
cli-source-error = the { $kind } source failed: { $detail }

# @vars: $id (string), $name (string), $type (string)
# @used: packages/fluent-kit/src/project.ts:488
# @code: 1ykrdf4e
cli-variable-type = { $id }: ${ $name } is { $type }: pass a number, a Date, a string (or wrap: number(x), date(x))

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/project.ts:501
# @code: 1brzh2m2
cli-call-variable = { $id }: the text uses ${ $name }, the call doesn't pass it

# @used: packages/fluent-kit/src/project.ts:559
# @code: 0zmjb9mg
cli-out-of-date = out of date: run `l10n extract`

# @vars: $path (string), $locale (string), $patterns (string)
# @used: packages/fluent-kit/src/project.ts:574
# @code: 1nmvf5se
cli-generated-path = { $path } isn't one of the catalogue's files in { $locale } ({ $patterns })

# @vars: $plugin (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:713
# @code: 0l6ny2db
cli-plugin-error = plugin { $plugin } failed: { $detail }

# @vars: $locale (string), $ids (string)
# @used: packages/fluent-kit/src/project.ts:747
# @code: 2di1ivrq
cli-stamp-unknown = no translation with a source in { $locale } for: { $ids }

## packages/fluent-kit/src/scan.ts

# @vars: $detail (string)
# @used: packages/fluent-kit/src/scan.ts:364
# @code: 1xekxup3
scan-parse = parse: { $detail }

# @used: packages/fluent-kit/src/scan.ts:445
# @code: 1o2jcmhg
scan-module-level = t() at module level won't follow a language switch: call it during render (msg() defines a text ahead)

# @used: packages/fluent-kit/src/scan.ts:471
# @code: 0k2gm2gx
scan-descriptor-literals = id, context, comment and attributes must be literals (no ids built at run time)

# @used: packages/fluent-kit/src/scan.ts:480
# @code: 0lbwaz3r
scan-text-explicit-id = a text that isn't a literal needs an explicit id (its text must be in the source catalogue)

# @used: packages/fluent-kit/src/scan.ts:491
# @code: 1xlkzwr3
scan-literal-text = the text must be a literal (no ids built at run time): use msg() maps or t.byId for ids from data

# @vars: $key (string)
# @used: packages/fluent-kit/src/scan.ts:509
# @code: 1w1e1p89
scan-localized-literal = <Localized { $key }> must be a literal

# @vars: $name (string)
# @used: packages/fluent-kit/src/scan.ts:526
# @code: 0unxdjqs
scan-indirect-call = { $name } not called directly (aliased or passed around): the extractor can't see its texts

## packages/fluent-kit/src/uses.ts

# @vars: $id (string)
# @used: packages/fluent-kit/src/uses.ts:89
# @code: 193vo69e
check-unknown-id = { $id }: the code asks for it, no source catalogue has it

# @vars: $part (string)
# @used: packages/fluent-kit/src/uses.ts:97
# @code: 1b4g0cd1
check-nonliteral-id = { $part }: not a literal id: narrow the part to a union of literals, or pass the value to the message as a variable

# @vars: $id (string)
# @used: packages/fluent-kit/src/uses.ts:116
# @code: 05ynmorv
check-unused = { $id }: unused (no code names it)

## packages/fluent-kit/src/merge.ts

# @vars: $error (string)
# @used: packages/fluent-kit/src/merge.ts:97
# @code: 10kxnlfc
merge-git-missing = cannot run git: { $error }

# @vars: $error (string)
# @used: packages/fluent-kit/src/merge.ts:114
# @code: 17yrv0wc
merge-failed = git merge-file failed: { $error }

# @vars: $key ("merge.l10n.driver" | "merge.l10n.name"), $error (string)
# @used: packages/fluent-kit/src/merge.ts:157
# @code: 1039xx88
setup-git-config-failed = git config { $key } failed: { $error }
