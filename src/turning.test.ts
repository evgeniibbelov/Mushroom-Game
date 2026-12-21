import { describe, expect, it } from 'vitest';
import { maxTurnRate, pivotSpeed, turnHeading, turnPose, updateYawRate } from './turning';

describe('turnPose', () => {
  it('shuffles the feet and leads with the head when turning on the spot', () => {
    const pose = turnPose({ yawRate: 1.2, speed: 0, length: 1.5 });
    expect(pose.pivot).toBe(true);
    expect(pose.phaseRate).toBeGreaterThan(0.3);
    expect(pose.headLead).toBeGreaterThan(0.2);
    expect(pose.tailSwing).toBeLessThan(0);
    expect(pose.stepScale).toBeLessThan(1);
  });
  it('mirrors for the other direction', () => {
    const a = turnPose({ yawRate: 1, speed: 0 }), b = turnPose({ yawRate: -1, speed: 0 });
    expect(b.headLead).toBeCloseTo(-a.headLead); expect(b.tailSwing).toBeCloseTo(-a.tailSwing);
  });
  it('does not pivot when standing still or walking', () => {
    expect(turnPose({ yawRate: 0.02, speed: 0 }).pivot).toBe(false);
    const walking = turnPose({ yawRate: 0.8, speed: 1.5 });
    expect(walking.pivot).toBe(false); expect(walking.phaseRate).toBe(0); expect(walking.stepScale).toBe(1);
    expect(Math.abs(walking.bank)).toBeGreaterThan(0);
    expect(pivotSpeed).toBeGreaterThan(0);
  });
  it('leads less on a slow turn than a fast one', () => {
    expect(Math.abs(turnPose({ yawRate: 0.3, speed: 0 }).headLead)).toBeLessThan(Math.abs(turnPose({ yawRate: 2, speed: 0 }).headLead));
  });
});

describe('turn rate', () => {
  it('big animals turn slower than small ones and slower when running', () => {
    expect(maxTurnRate(4)).toBeLessThan(maxTurnRate(0.5));
    expect(maxTurnRate(1, 10)).toBeLessThan(maxTurnRate(1, 0));
  });
  it('turnHeading never exceeds the cap and arrives', () => {
    let heading = 0; const cap = maxTurnRate(3, 0);
    for (let step = 0; step < 400; step++) { const next = turnHeading(heading, 3, 3, 0, 0.05); expect(Math.abs(next - heading)).toBeLessThanOrEqual(cap * 0.05 + 1e-9); heading = next; }
    expect(heading).toBeCloseTo(3, 1);
  });
  it('takes the short way round and measures the yaw rate across the wrap', () => {
    expect(turnHeading(3.0, -3.0, 1, 0, 0.05)).toBeGreaterThan(3.0);
    expect(updateYawRate(0, 3.1, -3.1, 0.1)).toBeGreaterThan(0);
  });
});

import { viewerFacingOffset } from './turning';
describe('viewerFacingOffset', () => {
  it('first looks straight, then alternates sides and widens, capped near 45 degrees', () => {
    expect(viewerFacingOffset(0, 5)).toBe(0);
    const a = viewerFacingOffset(1, 3), b = viewerFacingOffset(2, 3);
    expect(a).toBeGreaterThan(0.18); expect(a).toBeLessThan(0.4); expect(b).toBeLessThan(0); expect(Math.abs(b)).toBeGreaterThan(0.18);
    expect(Math.abs(viewerFacingOffset(3, 3))).toBeGreaterThan(Math.abs(a));
    for (let index = 0; index < 40; index++) expect(Math.abs(viewerFacingOffset(index, index * 1.7))).toBeLessThanOrEqual(0.79);
  });
  it('is stable for an animal', () => { expect(viewerFacingOffset(4, 9.1)).toBe(viewerFacingOffset(4, 9.1)); });
});
