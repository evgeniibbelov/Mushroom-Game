import { describe, expect, it } from 'vitest';
import { MushroomCollection, russianNames, scientificNames, species } from './mushrooms';
import type { MushroomKind } from './mushrooms';

function collection() {
  return new MushroomCollection([
    { kind: 'porcini', position: { x: 0, y: 0, z: 0 } },
    { kind: 'fly-agaric', position: { x: 1, y: 0, z: 0 } },
    { kind: 'chanterelle', position: { x: 2, y: 0, z: 0 } },
  ]);
}

describe('mushroom decisions', () => {
  it('can leave an inspected mushroom fallen at a new position without revealing it or scoring', () => {
    const game = collection(); game.inspect(0);
    expect(game.cancel({ x: 4, y: 1, z: 2 })).toBe(true);
    expect(game.specimens[0]).toMatchObject({ location: 'world', fallen: true, position: { x: 4, y: 1, z: 2 }, revealed: false });
    expect(game.score).toBe(0); expect(game.inspect(0)).toBe(true);
  });
  for (const animal of ['wolf', 'bear'] as const) {
    it(`deducts 20 once after a ${animal} warning, ends the walk and resets cleanly`, () => {
      const game = collection();
      expect(game.endWalk(animal)).toBe(true);
      expect(game.gameOverReason).toBe(animal);
      expect(game.score).toBe(-20);
      expect(game.inspect(0)).toBe(false);
      expect(game.endWalk(animal)).toBe(false);
      expect(game.score).toBe(-20);
      game.reset();
      expect(game.gameOverReason).toBeNull();
      expect(game.inspect(0)).toBe(true);
    });
  }
  it('does not reveal identification while holding a mushroom', () => {
    const game = collection();
    expect(game.inspect(0)).toBe(true);
    expect(game.held?.revealed).toBe(false);
    expect(game.inspect(1)).toBe(false);
  });

  it('keeps either classification without overriding the player', () => {
    const game = collection();
    game.inspect(0);
    expect(game.decide('keep')).toMatchObject({ edible: true, correct: true });
    game.inspect(1);
    expect(game.decide('keep')).toMatchObject({ edible: false, correct: false });
    expect(game.basket.size).toBe(2);
  });

  it('cannot add an already collected mushroom twice', () => {
    const game = collection();
    game.inspect(0);
    game.decide('keep');
    expect(game.inspect(0)).toBe(false);
    expect(game.decide('keep')).toBeNull();
    expect(game.basket.size).toBe(1);
  });

  it('discards to the ground and allows collecting the same instance later', () => {
    const game = collection();
    game.inspect(1);
    expect(game.decide('discard', { x: 4, y: 0, z: 3 })).toMatchObject({ correct: true });
    expect(game.specimens[1].position).toEqual({ x: 4, y: 0, z: 3 });
    expect(game.inspect(1)).toBe(true);
    expect(game.held?.revealed).toBe(true);
    game.decide('keep');
    expect(game.basket.size).toBe(1);
  });

  it('cancel preserves location and does not reveal or record a choice', () => {
    const game = collection();
    const before = { ...game.specimens[0].position };
    game.inspect(0);
    expect(game.cancel()).toBe(true);
    expect(game.specimens[0]).toMatchObject({ position: before, location: 'world', revealed: false, decisions: [] });
  });

  it('rejects discard without a landing position', () => {
    const game = collection();
    game.inspect(0);
    expect(game.decide('discard')).toBeNull();
    expect(game.heldId).toBe(0);
  });

  it('reset restores spawns, basket, identification and history', () => {
    const game = collection();
    game.inspect(0);
    game.decide('keep');
    game.inspect(1);
    game.decide('discard', { x: 8, y: 0, z: 5 });
    expect(game.inspect(2)).toBe(true);
    game.reset();
    expect(game.basket.size).toBe(0);
    expect(game.heldId).toBeNull();
    expect(game.specimens.every(item => item.location === 'world' && !item.revealed && item.decisions.length === 0)).toBe(true);
    expect(game.specimens[1].position).toEqual(game.specimens[1].origin);
    expect(game.score).toBe(0);
    expect(game.gameOver).toBe(false);
  });

  it('has sixteen edible and thirteen inedible game species with Russian and scientific names', () => {
    expect(Object.values(species).filter(item => item.edible)).toHaveLength(16);
    expect(Object.values(species).filter(item => !item.edible)).toHaveLength(13);
    for (const kind of Object.keys(species) as MushroomKind[]) {
      expect(russianNames[kind]).toBeTruthy();
      expect(scientificNames[kind]).toBeTruthy();
    }
  });

  it('awards 10 for rejecting a poisonous mushroom, but not again for the same specimen', () => {
    const game = collection(); game.inspect(1);
    expect(game.decide('discard', { x: 2, y: 0, z: 1 })).toMatchObject({ points: 10, score: 10 });
    game.inspect(1);
    expect(game.decide('discard', { x: 3, y: 0, z: 1 })).toMatchObject({ points: 0, score: 10 });
    game.inspect(1); game.cancel({ x: 4, y: 0, z: 1 });
    expect(game.score).toBe(10);
    game.reset(); game.inspect(1); game.cancel({ x: 1, y: 0, z: 1 });
    expect(game.score).toBe(10);
    game.inspect(1);
    expect(game.decide('keep')).toMatchObject({ points: -20, score: -10, gameOver: true });
  });

  it('applies the warning penalty even when the resulting score is nonnegative', () => {
    const game = collection(); game.inspect(0); game.decide('keep'); game.inspect(2); game.decide('keep');
    game.inspect(1); game.decide('discard', { x: 0, y: 0, z: 1 });
    expect(game.score).toBe(30);
    game.endWalk('wolf');
    expect(game.score).toBe(10); expect(game.gameOver).toBe(true);
  });

  it('awards 10 for edible, deducts 20 for poisonous and ends below zero', () => {
    const game = collection();
    game.inspect(0);
    expect(game.decide('keep')).toMatchObject({ points: 10, score: 10, gameOver: false });
    game.inspect(1);
    expect(game.decide('keep')).toMatchObject({ points: -20, score: -10, gameOver: true });
    expect(game.inspect(2)).toBe(false);
    expect(game.decide('keep')).toBeNull();
    game.reset();
    expect(game.inspect(2)).toBe(true);
  });

  it('does not award points for discard, cancel or repeated decisions', () => {
    const game = collection();
    game.inspect(0);
    game.cancel();
    expect(game.score).toBe(0);
    game.inspect(0);
    game.decide('discard', { x: 0, y: 0, z: 2 });
    expect(game.score).toBe(0);
    game.inspect(0);
    game.decide('keep');
    game.decide('keep');
    expect(game.score).toBe(10);
  });

  it('allows zero points and ends immediately if the first kept mushroom is poisonous', () => {
    const game = collection();
    expect(game.gameOver).toBe(false);
    game.inspect(1);
    expect(game.decide('keep')).toMatchObject({ score: -20, gameOver: true });
  });

  it('assigns stable plausible fresh weights to all species', () => {
    const spawns = (Object.keys(species) as MushroomKind[]).map(kind => ({ kind, position: { x: 0, y: 0, z: 0 } }));
    const game = new MushroomCollection(spawns);
    const repeat = new MushroomCollection(spawns);
    for (const item of game.specimens) {
      expect(item.weightGrams).toBeGreaterThanOrEqual(species[item.kind].weightRange[0]);
      expect(item.weightGrams).toBeLessThanOrEqual(species[item.kind].weightRange[1]);
      expect(item.weightGrams).toBe(repeat.specimens[item.id].weightGrams);
    }
  });

  it('groups basket counts and weights by species without duplicate membership', () => {
    const game = new MushroomCollection(Array.from({ length: 4 }, (_, index) => ({ kind: index < 3 ? 'porcini' as const : 'chanterelle' as const, position: { x: index, y: 0, z: 0 } })));
    for (let id = 0; id < 4; id++) { game.inspect(id); game.decide('keep'); }
    expect(game.basketSummary.map(item => item.count)).toEqual([3, 1]);
    expect(game.totalWeightGrams).toBe(game.specimens.reduce((total, specimen) => total + specimen.weightGrams, 0));
    const weight = game.totalWeightGrams;
    expect(game.inspect(0)).toBe(false);
    expect(game.totalWeightGrams).toBe(weight);
    game.reset();
    expect(game.totalWeightGrams).toBe(0);
    expect(game.basketSummary).toEqual([]);
  });

  it('warns only above 2 kg and does not lose weight when a discarded mushroom is picked again', () => {
    const game = new MushroomCollection(Array.from({ length: 30 }, () => ({ kind: 'porcini' as const, position: { x: 0, y: 0, z: 0 } })));
    let before = 0;
    for (const specimen of game.specimens) {
      game.inspect(specimen.id);
      if (specimen.id === 0) {
        const weight = specimen.weightGrams;
        game.decide('discard', { x: 1, y: 0, z: 1 });
        game.inspect(specimen.id);
        expect(game.held!.weightGrams).toBe(weight);
      }
      game.decide('keep');
      expect(game.overweight).toBe(game.totalWeightGrams > 2000);
      if (game.overweight) { expect(before).toBeLessThanOrEqual(2000); break; }
      before = game.totalWeightGrams;
    }
    expect(game.overweight).toBe(true);
  });

  it('does not warn at exactly 2 kg, then warns above it', () => {
    const game = new MushroomCollection(Array.from({ length: 21 }, () => ({ kind: 'porcini' as const, position: { x: 0, y: 0, z: 0 } })));
    for (const specimen of game.specimens) specimen.weightGrams = 100;
    for (let id = 0; id < 20; id++) { game.inspect(id); game.decide('keep'); }
    expect(game.totalWeightGrams).toBe(2000);
    expect(game.overweight).toBe(false);
    game.inspect(20);
    game.decide('keep');
    expect(game.totalWeightGrams).toBe(2100);
    expect(game.overweight).toBe(true);
  });
});