# Localization

Supported locales are `en` and `cs`.

## UI strings

Edit `packages/shared/src/i18n.ts`. The Czech dictionary is typed as `Record<TranslationKey, string>`, so TypeScript reports missing keys. Tests also verify that every key exists in both languages.

Use variables with `{name}` placeholders and pass values through `translate` or the client's `t` helper.

## Story chapters

Edit `packages/shared/src/content.ts`. Keep chapter IDs, order and requirements aligned between `storyChapters.en` and `storyChapters.cs`. A test checks that both languages contain the same chapter IDs.

## Arena opponents

Localized opponent names are in `arenaOpponents`. Add entries to both locale records.

## Adding a language

1. Add the locale to `locales` in `packages/shared/src/types.ts`.
2. Add a dictionary and story record for the new locale.
3. Update the database locale constraint and account validation.
4. Add language controls to the client.
5. Run `npm test`, `npm run typecheck` and `npm run build`.
