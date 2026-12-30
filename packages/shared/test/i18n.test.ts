import { describe, expect, it } from 'vitest';
import {
  hasTranslation,
  locales,
  storyChapters,
  translate,
  translationKeys
} from '../src/index.js';

describe('localization', () => {
  it('contains every translation key in both languages', () => {
    for (const locale of locales) {
      for (const key of translationKeys) {
        expect(hasTranslation(locale, key), `${locale}:${key}`).toBe(true);
      }
    }
  });

  it('keeps story chapters aligned across languages', () => {
    expect(storyChapters.cs.map((chapter) => chapter.id)).toEqual(
      storyChapters.en.map((chapter) => chapter.id)
    );
  });

  it('interpolates variables', () => {
    expect(translate('en', 'chapter', { number: 2 })).toBe('Chapter 2');
    expect(translate('cs', 'chapter', { number: 2 })).toBe('Kapitola 2');
  });
});
