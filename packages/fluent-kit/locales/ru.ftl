### Русский перевод интерфейса l10n.

## packages/fluent-kit/src/catalogue.ts

# @vars: $id (string)
# @used: packages/fluent-kit/src/catalogue.ts:91
# en: { $id }: no source gives it, dropped (a generated file belongs to its sources: write it in another file)
catalogue-dropped = { $id }: запись будет удалена, так как её нет в источниках. Перенесите рукописную запись в другой файл

# @used: packages/fluent-kit/src/catalogue.ts:28
# en: invalid FTL
catalogue-invalid-ftl = ошибка синтаксиса FTL

# @used: packages/fluent-kit/src/catalogue.ts:29
# en: the text isn't one FTL message (a line that starts a new entry?)
catalogue-single-message = текст должен содержать одно сообщение FTL. Проверьте, не начинается ли новая запись на одной из строк

## packages/fluent-kit/src/check-output.ts

# @used: packages/fluent-kit/src/check-output.ts:13
# en: l10n-todo left
kind-todo = осталась пометка l10n-todo

# @used: packages/fluent-kit/src/check-output.ts:15
# en: not stamped
kind-not-stamped = перевод не отмечен

# @used: packages/fluent-kit/src/check-output.ts:17
# en: unused
kind-unused = не используется

# @used: packages/fluent-kit/src/check-output.ts:19
# en: obsolete
kind-obsolete = устарел

# @used: packages/fluent-kit/src/check-output.ts:21
# en: stale
kind-stale = исходник изменился

# @used: packages/fluent-kit/src/check-output.ts:23
# en: missing value
kind-missing-value = нет значения

# @used: packages/fluent-kit/src/check-output.ts:25
# en: extra value
kind-extra-value = лишнее значение

# @used: packages/fluent-kit/src/check-output.ts:27
# en: missing attribute
kind-missing-attribute = нет атрибута

# @used: packages/fluent-kit/src/check-output.ts:29
# en: extra attribute
kind-extra-attribute = лишний атрибут

# @used: packages/fluent-kit/src/check-output.ts:31
# en: missing catalogue
kind-missing-catalogue = нет каталога

# @used: packages/fluent-kit/src/check-output.ts:33
# en: missing message
kind-missing-message = нет сообщения

# @used: packages/fluent-kit/src/check-output.ts:35
# en: extra element
kind-extra-element = лишний элемент

# @used: packages/fluent-kit/src/check-output.ts:37
# en: missing element
kind-missing-element = нет элемента

# @used: packages/fluent-kit/src/check-output.ts:39
# en: unreachable plural variant
kind-unreachable-plural-variant = недостижимая форма числа

# @used: packages/fluent-kit/src/check-output.ts:41
# en: unknown source id
kind-unknown-source-id = неизвестный ID

# @used: packages/fluent-kit/src/check-output.ts:43
# en: nonliteral id
kind-nonliteral-id = ID не является литералом

# @used: packages/fluent-kit/src/check-output.ts:45
# en: hardcoded text
kind-hardcoded-text = текст задан напрямую

# @used: packages/fluent-kit/src/check-output.ts:47
# en: t() at module level
kind-module-level = t() на уровне модуля

# @used: packages/fluent-kit/src/check-output.ts:49
# en: conflicting variable types
kind-conflicting-variable-types = разные типы переменных

# @used: packages/fluent-kit/src/check-output.ts:51
# en: translator used indirectly
kind-translator-used-indirectly = непрямой вызов функции перевода

# @used: packages/fluent-kit/src/check-output.ts:53
# en: message in generated file
kind-message-in-generated-file = рукописная запись в генерируемом файле

# @used: packages/fluent-kit/src/check-output.ts:55
# en: other
kind-other = прочие

# @vars: $where (string), $message (string)
# @used: packages/fluent-kit/src/check-output.ts:67
# en: error: { $where }: { $message }
cli-output-error = ошибка: { $where }: { $message }

# @vars: $where (string), $message (string)
# @used: packages/fluent-kit/src/check-output.ts:70
# en: warn: { $where }: { $message }
cli-output-warning = предупреждение: { $where }: { $message }

# @vars: $count (number)
# @used: packages/fluent-kit/src/check-output.ts:83
# en: [l10n] { $count } warning(s):
cli-summary = [l10n] { $count ->
        [one] { $count } предупреждение:
        [few] { $count } предупреждения:
        [many] { $count } предупреждений:
       *[other] { $count } предупреждения:
    }

# @vars: $count (number), $groups (string)
# @used: packages/fluent-kit/src/check-output.ts:90
# en: [l10n] { $count } other warning(s): { $groups }
cli-summary-other = [l10n] Прочие предупреждения ({ $count }): { $groups }

## packages/fluent-kit/src/check.ts

# @vars: $id (string), $what (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:35
# en: { $id }: { $what } uses ${ $name }, the code doesn't pass it
check-unknown-variable = { $id }: { $what } использует ${ $name }, но код её не передаёт

# @vars: $id (string), $what (string), $variable (string), $type ("date" | "list" | "string")
# @used: packages/fluent-kit/src/check.ts:44
# en: { $id }: { $what } selects plural forms on ${ $variable }, a { $type }
check-plural-type = { $id }: { $what } выбирает форму числа по ${ $variable } (тип { $type })

# @vars: $id (string), $what (string), $key (string), $variable (string), $values (string)
# @used: packages/fluent-kit/src/check.ts:55
# en: { $id }: { $what }'s variant [{ $key }] isn't a value of ${ $variable } ({ $values })
check-variant-value = { $id }: { $what } содержит вариант [{ $key }], которого нет среди значений ${ $variable } ({ $values })

# @vars: $id (string), $what (string), $key (string), $variable (string), $locale (string), $categories (string)
# @used: packages/fluent-kit/src/check.ts:90
# en: { $id }: { $what }'s variant [{ $key }] on ${ $variable } is never selected in { $locale } (it has { $categories }; an exact number is [0])
check-plural-variant = { $id }: { $what } содержит недостижимый вариант [{ $key }] для ${ $variable } в локали { $locale } (категории: { $categories }; для точного числа используйте [0])

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:109
# en: { $id }: the value is missing (the source has one)
check-missing-value = { $id }: нет значения, которое есть в исходнике

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:118
# en: { $id }: has a value, the source has only attributes (it never shows)
check-extra-value = { $id }: значение не будет показано, так как у исходника есть только атрибуты

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:126
# en: { $id }.{ $name }: missing
check-missing-attribute = { $id }.{ $name }: атрибут отсутствует

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/check.ts:133
# en: { $id }.{ $name }: not in the source (it never shows)
check-extra-attribute = { $id }.{ $name }: атрибута нет в исходнике, поэтому он не будет показан

# @vars: $id (string), $what (string), $term (string)
# @used: packages/fluent-kit/src/check.ts:155
# en: { $id }: { $what } refers to an unknown term -{ $term }
check-unknown-term = { $id }: { $what } ссылается на неизвестный термин -{ $term }

# @vars: $id (string), $what (string), $message (string)
# @used: packages/fluent-kit/src/check.ts:162
# en: { $id }: { $what } refers to an unknown message { $message }
check-unknown-message = { $id }: { $what } ссылается на неизвестное сообщение { $message }

# @vars: $id (string), $what (string), $fn (string)
# @used: packages/fluent-kit/src/check.ts:169
# en: { $id }: { $what } calls an unknown function { $fn }()
check-unknown-function = { $id }: { $what } вызывает неизвестную функцию { $fn }()

# @vars: $id (string), $first (string)
# @used: packages/fluent-kit/src/check.ts:210
# en: { $id }: also defined at { $first } (that one is used)
check-duplicate = { $id }: используется первое определение из { $first }

# @used: packages/fluent-kit/src/check.ts:233
# en: the source
check-source-label = исходник

# @used: packages/fluent-kit/src/check.ts:234
# en: the translation
check-translation-label = перевод

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:248
# en: { $id }: l10n-todo left (check plural/gender forms, then remove the line)
check-todo = { $id }: осталась пометка l10n-todo (проверьте формы числа и рода, затем удалите строку)

# @used: packages/fluent-kit/src/check.ts:261
# en: the catalogue is missing
check-missing-catalogue = каталог отсутствует

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:280
# en: { $id }: obsolete (not in the source catalogue)
check-obsolete = { $id }: устарел (записи нет в исходном каталоге)

# @vars: $id (string), $locale (string)
# @used: packages/fluent-kit/src/check.ts:289
# en: { $id }: not stamped (run `l10n stamp { $locale } { $id }` once reviewed)
check-not-stamped = { $id }: перевод не отмечен (после проверки выполните `l10n stamp { $locale } { $id }`)

# @vars: $id (string), $previous (string)
# @used: packages/fluent-kit/src/check.ts:298
# en: { $id }: the source changed since it was translated (was: { $previous })
check-stale = { $id }: исходный текст изменился после перевода (было: { $previous })

# @vars: $id (string), $tag (string)
# @used: packages/fluent-kit/src/check.ts:314
# en: { $id }: <{ $tag }> isn't an element the code gives (it shows as text)
check-extra-element = { $id }: код не передаёт элемент <{ $tag }>, поэтому он будет показан как текст

# @vars: $id (string), $tag (string)
# @used: packages/fluent-kit/src/check.ts:324
# en: { $id }: <{ $tag }> from the source is missing
check-missing-element = { $id }: отсутствует элемент <{ $tag }> из исходника

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:338
# en: { $id }: missing (its source needs more than the code's text: terms or a refinement)
check-missing-refined = { $id }: перевод отсутствует (исходник использует термины или отличается от текста в коде)

# @vars: $id (string)
# @used: packages/fluent-kit/src/check.ts:339
# en: { $id }: missing
check-missing = { $id }: перевод отсутствует

## packages/fluent-kit/src/cli.ts

# @vars: $message (string)
# @used: packages/fluent-kit/src/cli.ts:33
# en: l10n: { $message }
# en: Run "l10n --help" for usage.
cli-usage-error =
    l10n: { $message }
    Справка доступна по команде "l10n --help".

# @used: packages/fluent-kit/src/cli.ts:37
# en: --config needs a path
cli-config-path = для --config нужен путь к файлу

# @vars: $error (string)
# @used: packages/fluent-kit/src/cli.ts:44
# en: l10n: cannot load CLI translations: { $error }
cli-locale-load-error = l10n: не удалось загрузить переводы CLI: { $error }

# @note: Keep command and option names and config filenames as written.
# @used: packages/fluent-kit/src/cli.ts:55
# en: Usage: l10n <command> [options]
# en: { "" }
# en: Commands:
# en:   extract            write the source catalogues and .d.ts from the code (default)
# en:                      refresh translation context and mark changed source texts for review
# en:     --check          write nothing; exit 1 if anything would change
# en:     -w, --watch      keep running and extract on every change
# en:     --full           with --watch: type every file on every run
# en:     --no-types       skip the TypeScript API (variables typed from the syntax)
# en:   check              extraction up to date, then every catalogue and translation
# en:     --summary        summarize warnings by kind and file
# en:     --verbose        show each warning (the default unless configured otherwise)
# en:     --changed[=ref]   detail warnings for staged entries vs HEAD, or working tree entries vs ref
# en:   types              only the .d.ts, from the source catalogues on disk
# en:   stamp <locale> [id…]  mark reviewed translations and clear their l10n-todo
# en:     --all            explicitly stamp all translations for the locale
# en:   prune              remove unused source messages and obsolete translations
# en:     --dry-run        list removals without writing files
# en:   merge <base> <ours> <theirs> [marker-size] [path]
# en:                      Git merge driver for .ftl files: resolves conflicts
# en:                      that differ only in @used lines
# en:   setup-git          set up that driver in this repository's Git config
# en:     --command=<cmd>  how Git runs l10n (default: node_modules/.bin/l10n)
# en: { "" }
# en: Options:
# en:   --config <path>    the config file (default: the first of l10n.config.{ "{" }ts,mts,js,mjs{ "}" }
# en:                      in the working directory)
# en:   -h, --help         show this help
# en:   -v, --version      show the version
# en: { "" }
# en: Exit codes: 0 done, 1 problems found, 2 usage, config or Git error.
cli-help =
    Использование: l10n <команда> [параметры]
    { "" }
    Команды:
      extract              записать исходные каталоги и .d.ts из кода (по умолчанию)
                           обновить контекст и пометить переводы изменившихся исходников
        --check            проверить актуальность файлов и вернуть код 1 при расхождении
        -w, --watch        повторять извлечение при каждом изменении
        --full             с --watch: заново определять типы во всех файлах
        --no-types         определять типы переменных по синтаксису без API TypeScript
      check                проверить актуальность извлечения, каталоги и переводы
        --summary          сгруппировать предупреждения по видам и файлам
        --verbose          показать каждое предупреждение (режим по умолчанию)
        --changed[=ref]    подробно показать предупреждения для изменений в индексе
                           относительно HEAD или в рабочем дереве относительно ref
      types                записать только .d.ts из исходных каталогов на диске
      stamp <locale> [id…]  отметить проверенные переводы и снять их пометки l10n-todo
        --all              явно отметить все переводы локали
      prune                удалить неиспользуемые исходники и устаревшие переводы
        --dry-run          показать, что будет удалено
      merge <base> <ours> <theirs> [marker-size] [path]
                           драйвер слияния Git для .ftl: разрешает конфликты,
                           в которых различаются только строки @used
      setup-git            настроить этот драйвер в конфигурации Git репозитория
        --command=<cmd>    как Git запускает l10n (по умолчанию node_modules/.bin/l10n)
    { "" }
    Параметры:
      --config <path>      файл конфигурации (по умолчанию первый из l10n.config.{ "{" }ts,mts,js,mjs{ "}" }
                           в рабочем каталоге)
      -h, --help           показать справку
      -v, --version        показать версию
    { "" }
    Коды выхода: 0 — успех, 1 — найдены проблемы, 2 — ошибка вызова, конфигурации или Git.

# @vars: $command (string)
# @used: packages/fluent-kit/src/cli.ts:121
# en: unknown command "{ $command }"
cli-unknown-command = неизвестная команда "{ $command }"

# @vars: $flag (string), $command (string)
# @used: packages/fluent-kit/src/cli.ts:123
# en: unknown option "{ $flag }" for "{ $command }"
cli-unknown-option = неизвестный параметр "{ $flag }" для команды "{ $command }"

# @used: packages/fluent-kit/src/cli.ts:124
# en: --full only goes with --watch
cli-full-without-watch = --full можно указать только вместе с --watch

# @used: packages/fluent-kit/src/cli.ts:125
# en: --check and --watch don't go together
cli-check-with-watch = --check и --watch нельзя указать вместе

# @used: packages/fluent-kit/src/cli.ts:126
# en: use --changed or --changed=<ref> once
cli-changed-option = укажите --changed или --changed=<ref> один раз

# @used: packages/fluent-kit/src/cli.ts:128
# en: choose one of --summary, --verbose and --changed
cli-output-option = выберите один параметр: --summary, --verbose или --changed

# @used: packages/fluent-kit/src/cli.ts:131
# en: stamp needs a locale: l10n stamp <locale> [id…]
cli-stamp-locale = укажите локаль: l10n stamp <locale> [id…]

# @used: packages/fluent-kit/src/cli.ts:132
# en: --all and message ids don't go together
cli-stamp-all-with-ids = --all нельзя использовать вместе с ID сообщений

# @vars: $argument (string)
# @used: packages/fluent-kit/src/cli.ts:135
# en: unexpected argument "{ $argument }"
cli-unexpected-argument = неожиданный аргумент "{ $argument }"

# @vars: $used (string), $ignored (string)
# @used: packages/fluent-kit/src/cli.ts:186
# en: l10n: using { $used }; ignored { $ignored } (pass --config to choose)
cli-config-ignored = l10n: выбран { $used }; пропущены { $ignored } (выберите файл через --config)

# @vars: $mode (string), $count (number)
# @used: packages/fluent-kit/src/cli.ts:212
# en: [l10n] watching ({ $mode }); { $count } file(s) written
cli-watching = [l10n] отслеживаем изменения ({ $mode }); записано файлов: { $count }

# @used: packages/fluent-kit/src/cli.ts:216
# en: every file typed on every run
cli-watch-full = типы во всех файлах определяются заново

# @used: packages/fluent-kit/src/cli.ts:217
# en: only changed files typed again
cli-watch-incremental = типы определяются заново только в изменённых файлах

# @vars: $files (string), $ms (string)
# @used: packages/fluent-kit/src/cli.ts:225
# en: [l10n] { $files } ({ $ms } ms)
cli-watch-result = [l10n] { $files } ({ $ms } мс)

# @used: packages/fluent-kit/src/cli.ts:227
# en: nothing changed
cli-watch-no-changes = изменений нет

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:239
# en: written: { $files }
cli-extract-written = записано: { $files }

# @used: packages/fluent-kit/src/cli.ts:239
# en: up to date
cli-extract-up-to-date = файлы актуальны

# @vars: $status (string)
# @used: packages/fluent-kit/src/cli.ts:248
# en: [l10n] types { $status }
cli-types-status = [l10n] типы { $status }

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:252
# en: written: { $files }
types-written = записаны: { $files }

# @used: packages/fluent-kit/src/cli.ts:253
# en: up to date
types-up-to-date = актуальны

# @note: The count is the number of stamps that will change. The locale is the target translation locale.
# @vars: $count (number), $locale (string)
# @used: packages/fluent-kit/src/cli.ts:262
# en: [l10n] stamping { $count } translation(s) in { $locale }
cli-stamping = [l10n] Локаль { $locale }. { $count ->
        [one] Будет отмечен { $count } перевод
        [few] Будут отмечены { $count } перевода
        [many] Будут отмечены { $count } переводов
       *[other] Будут отмечены { $count } перевода
    }

# @vars: $message (string)
# @used: packages/fluent-kit/src/cli.ts:273
# en: warn: { $message }; pass message ids to stamp only selected translations, or --all to confirm bulk stamping
cli-stamp-warning = предупреждение: { $message }. Укажите ID проверенных переводов или подтвердите массовую отметку через --all

# @vars: $files (string)
# @used: packages/fluent-kit/src/cli.ts:284
# en: [l10n] stamped: { $files }
cli-stamped = [l10n] обновлены отметки: { $files }

# @used: packages/fluent-kit/src/cli.ts:284
# en: nothing
stamp-no-changes = изменений нет

# @used: packages/fluent-kit/src/cli.ts:289
# en: would remove
cli-prune-planned = будет удалено

# @used: packages/fluent-kit/src/cli.ts:289
# en: removed
cli-prune-removed = удалено

# @vars: $action (string), $path (string), $id (string)
# @used: packages/fluent-kit/src/cli.ts:291
# en: [l10n] { $action } { $path }: { $id } (unused)
cli-prune-unused = [l10n] { $action } { $path }: { $id } (не используется)

# @vars: $action (string), $path (string), $id (string)
# @used: packages/fluent-kit/src/cli.ts:293
# en: [l10n] { $action } { $path }: { $id } (obsolete)
cli-prune-obsolete = [l10n] { $action } { $path }: { $id } (устарел)

# @used: packages/fluent-kit/src/cli.ts:295
# en: [l10n] nothing to prune
cli-prune-empty = [l10n] удалять нечего

# @used: packages/fluent-kit/src/cli.ts:140
# en: merge needs three files: l10n merge <base> <ours> <theirs> [marker-size] [path]
cli-merge-arguments = merge нужны три файла: l10n merge <base> <ours> <theirs> [marker-size] [path]

# @vars: $size (string)
# @used: packages/fluent-kit/src/cli.ts:143
# en: the marker size must be a positive whole number, not "{ $size }"
cli-merge-marker-size = размер маркера должен быть целым положительным числом, а не "{ $size }"

# @used: packages/fluent-kit/src/cli.ts:155
# en: use --command=<cmd> once
cli-setup-git-command = укажите --command=<cmd> один раз

# @used: packages/fluent-kit/src/cli.ts:159
# en: [l10n] not in a Git repository: merge driver not set up
cli-setup-git-no-repository = [l10n] не репозиторий Git: драйвер слияния не настроен

# @vars: $driver (string)
# @used: packages/fluent-kit/src/cli.ts:162
# en: [l10n] Git merge driver l10n: { $driver }
cli-setup-git-done = [l10n] драйвер слияния Git l10n: { $driver }

# @note: Keep the .gitattributes line as written.
# @vars: $line ("*.ftl merge=l10n")
# @used: packages/fluent-kit/src/cli.ts:165
# en: [l10n] no .gitattributes line uses it yet; add one for your catalogues, such as:
# en: { $line }
cli-setup-git-attributes = [l10n] ни одна строка .gitattributes его пока не использует; добавьте строку для своих каталогов, например:
    { $line }

## packages/fluent-kit/src/ftl.ts

# @vars: $detail (string)
# @used: packages/fluent-kit/src/ftl.ts:138
# en: invalid FTL: { $detail }
check-invalid-ftl = ошибка синтаксиса FTL: { $detail }

## packages/fluent-kit/src/project.ts

# @vars: $path (string)
# @used: packages/fluent-kit/src/project.ts:91
# en: config not found: { $path }
cli-config-not-found = файл конфигурации не найден: { $path }

# @vars: $cwd (string), $names (string)
# @used: packages/fluent-kit/src/project.ts:97
# en: no config in { $cwd }: create { $names } or pass --config <path>
cli-config-missing = в { $cwd } нет файла конфигурации. Создайте один из файлов ({ $names }) или укажите --config <path>

# @vars: $path (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:143
# en: cannot load { $path }: { $detail }
cli-config-load = не удалось загрузить { $path }: { $detail }

# @vars: $path (string)
# @used: packages/fluent-kit/src/project.ts:150
# en: { $path }: the default export must be a config (defineConfig({ "{" } sourceLocale, locales, catalogues { "}" }))
cli-config-default = { $path }: экспорт по умолчанию должен содержать конфигурацию (defineConfig({ "{" } sourceLocale, locales, catalogues { "}" }))

# @vars: $id (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:384
# en: { $id }: one id, two texts (the other at { $other })
cli-conflicting-id = { $id }: один ID соответствует двум текстам (второй в { $other })

# @vars: $id (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:385
# en: { $id }: hash collision with a different text at { $other }: give one of them an explicit id
cli-hash-collision = { $id }: хеш совпадает с хешем другого текста в { $other }. Задайте одному из текстов явный ID

# @vars: $id (string), $name (string), $other (string)
# @used: packages/fluent-kit/src/project.ts:402
# en: { $id }: ${ $name } has another type than at { $other }
cli-conflicting-types = { $id }: тип ${ $name } отличается от типа в { $other }

# @vars: $text (string)
# @used: packages/fluent-kit/src/project.ts:424
# en: hardcoded text “{ $text }”: show it through t() (or list it in code({ "{" } allow { "}" }) if it's a name)
cli-hardcoded = текст «{ $text }» задан напрямую. Используйте t() или добавьте текст в code({ "{" } allow { "}" }), если это название

# @vars: $kind (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:450
# en: the { $kind } source failed: { $detail }
cli-source-error = сбой источника { $kind }: { $detail }

# @vars: $id (string), $name (string), $type (string)
# @used: packages/fluent-kit/src/project.ts:488
# en: { $id }: ${ $name } is { $type }: pass a number, a Date, a string (or wrap: number(x), date(x))
cli-variable-type = { $id }: ${ $name } имеет тип { $type }. Передайте число, Date, строку или используйте number(x), date(x)

# @vars: $id (string), $name (string)
# @used: packages/fluent-kit/src/project.ts:501
# en: { $id }: the text uses ${ $name }, the call doesn't pass it
cli-call-variable = { $id }: в тексте используется ${ $name }, но вызов её не передаёт

# @used: packages/fluent-kit/src/project.ts:559
# en: out of date: run `l10n extract`
cli-out-of-date = файл устарел, выполните `l10n extract`

# @vars: $path (string), $locale (string), $patterns (string)
# @used: packages/fluent-kit/src/project.ts:574
# en: { $path } isn't one of the catalogue's files in { $locale } ({ $patterns })
cli-generated-path = { $path } не входит в каталог локали { $locale } ({ $patterns })

# @vars: $plugin (string), $detail (string)
# @used: packages/fluent-kit/src/project.ts:713
# en: plugin { $plugin } failed: { $detail }
cli-plugin-error = сбой плагина { $plugin }: { $detail }

# @vars: $locale (string), $ids (string)
# @used: packages/fluent-kit/src/project.ts:747
# en: no translation with a source in { $locale } for: { $ids }
cli-stamp-unknown = в локали { $locale } не найдены переводы с исходником для ID: { $ids }

## packages/fluent-kit/src/scan.ts

# @vars: $detail (string)
# @used: packages/fluent-kit/src/scan.ts:364
# en: parse: { $detail }
scan-parse = ошибка разбора: { $detail }

# @used: packages/fluent-kit/src/scan.ts:445
# en: t() at module level won't follow a language switch: call it during render (msg() defines a text ahead)
scan-module-level = t() на уровне модуля не реагирует на смену языка. Вызывайте t() при рендеринге, а для объявления текста заранее используйте msg()

# @used: packages/fluent-kit/src/scan.ts:471
# en: id, context, comment and attributes must be literals (no ids built at run time)
scan-descriptor-literals = id, context, comment и attributes должны быть литералами. Не вычисляйте ID во время исполнения

# @used: packages/fluent-kit/src/scan.ts:480
# en: a text that isn't a literal needs an explicit id (its text must be in the source catalogue)
scan-text-explicit-id = для текста, заданного не литералом, нужен явный ID и запись в исходном каталоге

# @used: packages/fluent-kit/src/scan.ts:491
# en: the text must be a literal (no ids built at run time): use msg() maps or t.byId for ids from data
scan-literal-text = текст должен быть литералом. Для ID из данных используйте словарь msg() или t.byId

# @vars: $key (string)
# @used: packages/fluent-kit/src/scan.ts:509
# en: <Localized { $key }> must be a literal
scan-localized-literal = <Localized { $key }> требует литерал

# @vars: $name (string)
# @used: packages/fluent-kit/src/scan.ts:526
# en: { $name } not called directly (aliased or passed around): the extractor can't see its texts
scan-indirect-call = { $name } вызывается через псевдоним или передаётся как значение, поэтому тексты извлечь невозможно

## packages/fluent-kit/src/uses.ts

# @vars: $id (string)
# @used: packages/fluent-kit/src/uses.ts:89
# en: { $id }: the code asks for it, no source catalogue has it
check-unknown-id = { $id }: код обращается к записи, которой нет в исходных каталогах

# @vars: $part (string)
# @used: packages/fluent-kit/src/uses.ts:97
# en: { $part }: not a literal id: narrow the part to a union of literals, or pass the value to the message as a variable
check-nonliteral-id = { $part }: ID не является литералом. Сузьте тип до объединения литералов или передайте значение в сообщение как переменную

# @vars: $id (string)
# @used: packages/fluent-kit/src/uses.ts:116
# en: { $id }: unused (no code names it)
check-unused = { $id }: не используется (в коде нет обращений к записи)

## packages/fluent-kit/src/merge.ts

# @vars: $error (string)
# @used: packages/fluent-kit/src/merge.ts:97
# en: cannot run git: { $error }
merge-git-missing = не удалось запустить git: { $error }

# @vars: $error (string)
# @used: packages/fluent-kit/src/merge.ts:114
# en: git merge-file failed: { $error }
merge-failed = git merge-file завершился с ошибкой: { $error }

# @vars: $key ("merge.l10n.driver" | "merge.l10n.name"), $error (string)
# @used: packages/fluent-kit/src/merge.ts:157
# en: git config { $key } failed: { $error }
setup-git-config-failed = git config { $key } завершился с ошибкой: { $error }
