import { describe, expect, it } from 'vitest';
import english from './forester-lines.json';
import russian from './forester-lines.ru.json';
import { collectedText, plural, t } from './i18n';
import { animalNames } from './wildlife';
import { russianNames } from './mushrooms';

const recordings = Object.keys(import.meta.glob('../public/assets/forester/voice/ru/*.wav', { query: '?url' }));

describe('languages', () => {
  it('keeps English text unchanged by default', () => {
    expect(t('Begin walk')).toBe('Begin walk');
    expect(collectedText(1)).toBe('1 mushroom collected');
    expect(collectedText(3)).toBe('3 mushrooms collected');
  });

  it('chooses the right Russian plural form', () => {
    const word = (n: number) => plural(n, 'гриб', 'гриба', 'грибов');
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(word)).toEqual(['гриб', 'гриба', 'гриба', 'грибов', 'грибов', 'грибов', 'грибов', 'гриб', 'гриба', 'грибов', 'гриб', 'грибов']);
  });

  it('has a Russian forester line and recording for every English one', () => {
    expect(Object.keys(russian).sort()).toEqual(Object.keys(english).sort());
    for (const id of Object.keys(english)) {
      expect(russian[id as keyof typeof russian], id).toMatch(/[а-яё]/i);
      expect(recordings.some(path => path.endsWith(`/${id}.wav`)), id).toBe(true);
    }
  });

  it('names every animal and mushroom in Russian', () => {
    for (const [kind, names] of Object.entries(animalNames)) expect(names.russian, kind).toMatch(/[а-яё]/i);
    for (const [kind, name] of Object.entries(russianNames)) expect(name, kind).toMatch(/[а-яё]/i);
  });
});
