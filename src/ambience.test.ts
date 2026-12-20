import { describe, expect, it } from 'vitest';
import { ambientVoices, regionsAt } from './ambience';
import { desert } from './desert';
import { lake } from './lake';
import { bog } from './bog';
import { mountain } from './mountain';

describe('ambience regions', () => {
  it('tells the countries apart', () => {
    expect(regionsAt(0, 0).forest).toBeGreaterThan(0.8);
    expect(regionsAt(0, 0).desert).toBe(0);
    expect(regionsAt((desert.x0 + desert.x1) / 2, 0).desert).toBeGreaterThan(0.8);
    expect(regionsAt((desert.x0 + desert.x1) / 2, 0).forest).toBeLessThan(0.2);
    expect(regionsAt(lake.x, lake.z).shore).toBe(1);
    expect(regionsAt(bog.x, bog.z).bog).toBeGreaterThan(0.8);
    expect(regionsAt(mountain.x, mountain.z).alpine).toBeGreaterThan(0.5);
  });
  it('gives every country its own distant voices', () => {
    for (const info of Object.values(ambientVoices)) expect(info.voices.length).toBeGreaterThan(1);
  });
});
