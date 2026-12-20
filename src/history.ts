export type AttemptResult = 'playing' | 'score' | 'wolf' | 'bear' | 'adder' | 'snow-leopard' | 'scorpion' | 'savanna' | 'restarted' | 'left';
export interface AttemptRecord {
  id: string;
  startedAt: string;
  endedAt: string | null;
  score: number;
  result: AttemptResult;
}
type HistoryStorage = Pick<Storage, 'getItem' | 'setItem'>;
const storageKey = 'understory.attempts.v1';
const results: AttemptResult[] = ['playing', 'score', 'wolf', 'bear', 'adder', 'snow-leopard', 'scorpion', 'savanna', 'restarted', 'left'];

function browserStorage(): HistoryStorage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export class AttemptHistory {
  readonly records: AttemptRecord[] = [];
  persistent = false;
  private activeId: string | null = null;
  private readonly storage: HistoryStorage | undefined;

  constructor(storage: HistoryStorage | undefined = browserStorage()) {
    this.storage = storage;
    try {
      const saved: unknown = JSON.parse(storage?.getItem(storageKey) ?? '[]');
      if (Array.isArray(saved)) for (const entry of saved) {
        if (!entry || typeof entry !== 'object') continue;
        const record = entry as Partial<AttemptRecord>;
        if (typeof record.id !== 'string' || typeof record.startedAt !== 'string' || !Number.isFinite(Date.parse(record.startedAt)) || !Number.isSafeInteger(record.score) || !results.includes(record.result as AttemptResult)) continue;
        if (record.endedAt !== null && (typeof record.endedAt !== 'string' || !Number.isFinite(Date.parse(record.endedAt)))) continue;
        this.records.push({ id: record.id, startedAt: record.startedAt, endedAt: record.result === 'playing' ? new Date().toISOString() : record.endedAt!, score: record.score!, result: record.result === 'playing' ? 'left' : record.result! });
      }
    } catch {}
    this.save();
  }

  begin(): AttemptRecord {
    if (this.activeId) this.finish('restarted', this.current!.score);
    const record: AttemptRecord = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, startedAt: new Date().toISOString(), endedAt: null, score: 0, result: 'playing' };
    this.records.unshift(record); this.activeId = record.id; this.save();
    return record;
  }

  get current(): AttemptRecord | undefined { return this.records.find(record => record.id === this.activeId); }

  update(score: number): void {
    const record = this.current;
    if (!record || !Number.isSafeInteger(score) || record.score === score) return;
    record.score = score; this.save();
  }

  finish(result: Exclude<AttemptResult, 'playing'>, score: number): void {
    const record = this.current;
    if (!record || !Number.isSafeInteger(score)) return;
    record.score = score; record.result = result; record.endedAt = new Date().toISOString();
    this.activeId = null; this.save();
  }

  private save(): void {
    try {
      if (!this.storage) { this.persistent = false; return; }
      this.storage.setItem(storageKey, JSON.stringify(this.records)); this.persistent = true;
    } catch { this.persistent = false; }
  }
}