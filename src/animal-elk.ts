import * as THREE from 'three';
import { blend, blob, bone, color, earLoft, furMaterial, hoof, jawPivot, limb, loft, smooth, solid, st, tube } from './animal-models';
import type { Rig, Tint, V3 } from './animal-models';

export interface ElkVariant { calf?: boolean; cow?: boolean }

/**
 * Elk (moose, Alces alces): tall and long-legged with a humped shoulder, a short thick neck, a long drooping face with an
 * overhanging muzzle, a throat bell and big mule-like ears. Bulls carry broad palmate antlers; calves are smaller and rusty.
 */
export function buildElk(rig: Rig, variant: ElkVariant = {}): void {
  const { animal, head } = rig;
  const calf = !!variant.calf, cow = !!variant.cow || calf;
  const coat = furMaterial({ key: calf ? 'elk-calf' : 'elk', seed: calf ? 63 : 61, length: 34, count: 4600, contrast: 0.3, bump: 1.3, angle: 0.5 });
  const back = color(calf ? '#8a5532' : cow ? '#4d3a2c' : '#33271f'), hump = color(calf ? '#7a4a2a' : cow ? '#3d2e23' : '#241b16'), flank = color(calf ? '#9a6540' : cow ? '#5c4635' : '#43342a');
  const leg = color(calf ? '#b79269' : '#9a8d7b'), dark = color('#211914'), muzzle = color(calf ? '#6b4a34' : '#4b3b2f'), belly = color(calf ? '#a07448' : '#4a3a2e');
  animal.userData.bodyHeight = 2;

  const torso: Tint = (t, n, out) => {
    blend(out, flank, smooth(n.y, 0.5, -0.1) * 0.5);
    blend(out, hump, smooth(n.y, 0.35, 0.95) * smooth(t, 0.2, 0.4) * smooth(t, 0.7, 0.5) * 0.9);
    blend(out, belly, smooth(-n.y, 0.4, 0.9) * 0.5);
    blend(out, leg, smooth(t, 0.2, 0.05) * smooth(-n.y, 0, 0.7) * 0.4);
  };
  rig.add(animal, loft([
    st(0, 1.5, 0.9, 0.18, 0.3), st(0, 1.58, 0.5, 0.3, 0.46), st(0, 1.5, 0.0, 0.3, 0.38), st(0, 1.48, -0.4, 0.2, 0.28), st(0, 1.42, -0.78, 0.12, 0.17), st(0, 1.37, -0.94, 0.05, 0.08),
  ], { radial: 18, steps: 6, capStart: 1, capEnd: 0.9, color: back, belly: belly, tint: torso }), coat);

  head.position.set(0, 1.64, 0.7); head.scale.setScalar(1.12);
  const neck: Tint = (t, n, out) => { blend(out, hump, smooth(n.y, 0, 0.9) * 0.55); blend(out, flank, 0.3); };
  rig.add(head, loft([st(0, 0, -0.2, 0.28, 0.35), st(0, 0.02, 0.05, 0.24, 0.3), st(0, -0.02, 0.36, 0.16, 0.2)], { radial: 16, steps: 6, color: back, belly: belly, tint: neck }), coat);
  const skull = new THREE.Group(); skull.position.set(0, -0.02, 0.36); skull.rotation.x = 0.95; head.add(skull);
  head.userData.skull = skull; head.userData.skullRest = 0.95;
  const face: Tint = (t, n, out) => {
    blend(out, muzzle, smooth(t, 0.4, 0.8) * 0.85);
    blend(out, leg, smooth(t, 0.55, 0.9) * smooth(-n.y, 0.1, 0.8) * 0.5);
    blend(out, dark, smooth(t, 0.9, 1) * 0.8);
  };
  rig.add(skull, loft([
    st(0, 0.02, -0.15, 0.12, 0.15), st(0, 0, 0.0, 0.13, 0.15), st(0, -0.04, 0.2, 0.105, 0.12), st(0, -0.07, 0.42, 0.11, 0.125), st(0, -0.09, 0.6, 0.125, 0.13), st(0, -0.095, 0.69, 0.11, 0.11),
  ], { radial: 16, steps: 6, capStart: 0.9, capEnd: 0.55, color: back, belly: muzzle, tint: face }), coat);
  // Soft overhanging upper lip and nostrils.
  rig.ellipsoid(skull, [0, -0.1, 0.69], [0.115, 0.075, 0.075], solid('#2a2019', 0.6));
  for (const side of [-1, 1]) rig.ellipsoid(skull, [side * 0.045, -0.085, 0.755], [0.024, 0.02, 0.016], solid('#0d0a08', 0.3));
  jawPivot(rig, skull, 0, -0.1, 0.02, [st(0, -0.02, 0.05, 0.07, 0.04), st(0, -0.03, 0.3, 0.075, 0.04), st(0, -0.04, 0.55, 0.07, 0.036), st(0, -0.045, 0.64, 0.05, 0.03)], coat, calf ? '#6b4a34' : '#4b3b2f', 0.4);

  // Throat bell, a hanging tuft of skin and hair that every elk carries below the jaw.
  const bell = blob(rig, head, [0, -0.3, 0.17], [0.045, calf ? 0.1 : 0.19, 0.05], coat, calf ? '#7a4a2a' : '#241b16');
  bell.rotation.x = 0.35;

  const earTint: Tint = (t, n, out) => {
    blend(out, color('#d9c3a5'), smooth(n.z, 0.2, 0.85) * smooth(t, 0.1, 0.4) * smooth(t, 0.9, 0.6) * 0.45);
    blend(out, dark, smooth(t, 0.82, 1) * 0.6);
  };
  for (const side of [-1, 1]) {
    rig.eye(skull, side * 0.118, 0.07, 0.04, 0.022, '#4b2c14');
    earLoft(rig, skull, [side * 0.1, 0.12, -0.12], side, [
      st(side * 0.1, 0.12, -0.12, 0.05, 0.02), st(side * 0.17, 0.24, -0.13, 0.085, 0.018), st(side * 0.25, 0.38, -0.14, 0.075, 0.015), st(side * 0.3, 0.5, -0.15, 0.006, 0.006),
    ], { side: [0, 0, 1], radial: 10, steps: 6, color: back, belly: back, tint: earTint }, coat);
  }

  if (!cow) {
    // Broad palmate antlers: a short beam, a wide flat palm and a fringe of forward tines.
    const antlers = new THREE.Group(); antlers.rotation.x = -0.95; antlers.scale.set(1.4, 1.35, 1.5); skull.add(antlers);
    const tint: Tint = (t, n, out) => { blend(out, color('#5b4a38'), smooth(t, 0.25, 0) * 0.9); blend(out, color('#d6c3a0'), smooth(t, 0.5, 1) * 0.55); out.multiplyScalar(0.82); };
    for (const side of [-1, 1]) {
      const stations = [
        st(side * 0.1, 0.2, -0.07, 0.03, 0.03), st(side * 0.26, 0.3, -0.1, 0.045, 0.04), st(side * 0.42, 0.38, -0.07, 0.1, 0.025),
        st(side * 0.6, 0.5, 0.0, 0.2, 0.022), st(side * 0.8, 0.6, 0.03, 0.23, 0.02), st(side * 0.96, 0.66, 0.0, 0.15, 0.018), st(side * 1.02, 0.67, -0.03, 0.04, 0.012),
      ];
      rig.add(antlers, loft(stations, { side: [0, 0, 1], radial: 12, steps: 6, capEnd: 0.5, color: '#ffffff', tint }), bone());
      for (const [x, z, length, lift] of [[0.52, 0.17, 0.2, 0.0], [0.64, 0.2, 0.26, 0.02], [0.76, 0.23, 0.3, 0.03], [0.88, 0.2, 0.26, 0.0], [0.97, 0.13, 0.18, -0.02]] as [number, number, number, number][]) {
        const y = 0.47 + (x - 0.52) * 0.42;
        tube(rig, antlers, ([[x * side, y, z], [(x + 0.03) * side, y + lift + 0.01, z + length * 0.55], [(x + 0.05) * side, y + lift, z + length]] as V3[]), [0.024, 0.014, 0.004], bone(), tint);
      }
      for (const [x, length] of [[0.55, 0.16], [0.72, 0.2], [0.88, 0.16]] as [number, number][]) {
        tube(rig, antlers, ([[x * side, 0.47 + (x - 0.52) * 0.42, -0.15], [(x + 0.03) * side, 0.5 + (x - 0.52) * 0.42, -0.15 - length * 0.55], [(x + 0.04) * side, 0.5 + (x - 0.52) * 0.42, -0.15 - length]] as V3[]), [0.02, 0.012, 0.004], bone(), tint);
      }
    }
  }

  const legTint: Tint = (t, n, out) => { blend(out, leg, smooth(t, 0.1, 0.4) * 0.92); blend(out, dark, smooth(t, 0.88, 1) * 0.6); };
  const hoofMaterial = solid('#1d1713', 0.42);
  for (const side of [-1, 1]) {
    const front = limb(rig, side * 0.18, 1.2, 0.5, [[0, 0, 0, 0.13], [0, -0.3, -0.01, 0.095], [0, -0.55, 0, 0.065], [0, -0.62, 0.0, 0.06], [0, -0.9, 0.01, 0.042], [0, -1.0, 0.03, 0.045], [0, -1.07, 0.05, 0.04]], side < 0 ? 0 : Math.PI, coat, { color: '#4a3b30', belly: '#8a7c6a', tint: legTint });
    hoof(rig, front, 0, -1.075, 0.05, 0.05, hoofMaterial);
    const hind = limb(rig, side * 0.18, 1.2, -0.62, [[0, 0, 0, 0.12], [0, -0.3, 0.12, 0.09], [0, -0.6, 0.04, 0.07], [0, -0.75, -0.1, 0.055], [0, -0.95, -0.05, 0.04], [0, -1.03, -0.02, 0.044], [0, -1.07, 0.02, 0.04]], side < 0 ? Math.PI : 0, coat, { color: '#4a3b30', belly: '#8a7c6a', tint: legTint });
    hoof(rig, hind, 0, -1.075, 0.02, 0.05, hoofMaterial);
  }
  blob(rig, animal, [0, 1.4, -0.98], [0.04, 0.07, 0.03], coat, calf ? '#9a6540' : '#33271f');
  if (calf) animal.userData.calf = true;
}
