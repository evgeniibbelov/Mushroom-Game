import { describe, expect, it } from 'vitest';
import { AttemptHistory } from './history';

function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

describe('attempt history', () => {
  it('records final historical scores across walks and browser sessions without duplicate endings', () => {
    const saved = storage(); const history = new AttemptHistory(saved);
    history.begin(); history.update(30); history.finish('wolf', 10); history.finish('wolf', -10);
    history.begin(); history.update(20); history.finish('restarted', 20);
    expect(history.records).toHaveLength(2);
    const reloaded = new AttemptHistory(saved);
    expect(reloaded.records.map(record => [record.result, record.score])).toEqual([['restarted', 20], ['wolf', 10]]);
    expect(reloaded.persistent).toBe(true);
  });
  it('preserves the latest score when an unfinished attempt is reopened after a reload', () => {
    const saved = storage(); const history = new AttemptHistory(saved);
    history.begin(); history.update(40);
    const reloaded = new AttemptHistory(saved);
    expect(reloaded.records[0]).toMatchObject({ result: 'left', score: 40 });
    expect(reloaded.records[0].endedAt).not.toBeNull();
  });
  it('ignores malformed saved data and survives unavailable browser storage', () => {
    const history = new AttemptHistory({ getItem: () => 'not JSON', setItem: () => { throw new Error('Storage disabled'); } });
    history.begin(); history.update(10); history.finish('score', -10);
    expect(history.records[0].score).toBe(-10); expect(history.persistent).toBe(false);
  });
});