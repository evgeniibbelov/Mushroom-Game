import { describe, expect, it } from 'vitest';
import { lakesideCalls, synthLakesideCall } from './lakeside-voice';

describe('lakeside voices', () => {
  for (const call of lakesideCalls) {
    it(`${call} is well formed and varies by seed`, () => {
      const rate = 22050, clips = [1, 2, 7].map(seed => synthLakesideCall(call, rate, seed, 2));
      for (const clip of clips) {
        expect(clip.length).toBe(Math.round(rate * 2));
        let peak = 0;
        for (const value of clip) { expect(Number.isFinite(value)).toBe(true); peak = Math.max(peak, Math.abs(value)); }
        expect(peak).toBeGreaterThan(0.3); expect(peak).toBeLessThanOrEqual(1);
        expect(Math.abs(clip[clip.length - 1])).toBeLessThan(0.01);
      }
      expect(clips[0].some((value, index) => value !== clips[1][index])).toBe(true);
      expect(clips[0]).toEqual(synthLakesideCall(call, rate, 1, 2));
    });
  }
});
