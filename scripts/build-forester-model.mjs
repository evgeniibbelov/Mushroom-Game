// Builds public/assets/forester/forester.glb: a Ready Player Me style male avatar (face, beard, mouthOpen morph)
// plus Mixamo Idle/Walk/Run animations from the three.js examples, retargeted to the avatar skeleton by bone name.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { Matrix4, Quaternion, Vector3 } from 'three';

const base = 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/';
const sources = fileURLToPath(new URL('../.asset-sources/forester/', import.meta.url));
const output = fileURLToPath(new URL('../public/assets/forester/forester.glb', import.meta.url));
await mkdir(sources, { recursive: true }); await mkdir(dirname(output), { recursive: true });
for (const file of ['readyplayer.me.glb', 'Soldier.glb']) {
  if (existsSync(sources + file)) continue;
  const response = await fetch(base + file);
  if (!response.ok) throw new Error(`${response.status} ${file}`);
  await writeFile(sources + file, new Uint8Array(await response.arrayBuffer()));
}
const io = new NodeIO();
const avatar = await io.read(sources + 'readyplayer.me.glb');
const soldier = await io.read(sources + 'Soldier.glb');
const strip = name => name.replace(/^mixamorig:?/, '');
const quat = values => new Quaternion(values[0], values[1], values[2], values[3]);

function restWorld(node) {
  const chain = []; for (let current = node; current; current = current.getParentNode()) chain.unshift(current);
  const result = new Quaternion();
  for (const item of chain) result.multiply(quat(item.getRotation()));
  return result;
}
const targets = new Map(avatar.getRoot().listNodes().map(node => [node.getName(), node]));
const sourceBones = new Map(soldier.getRoot().listNodes().filter(node => node.getName().startsWith('mixamorig')).map(node => [strip(node.getName()), node]));
const sourceHips = sourceBones.get('Hips'), targetHips = targets.get('Hips');
function worldScale(node) { let scale = 1; for (let current = node.getParentNode(); current; current = current.getParentNode()) scale *= current.getScale()[1]; return scale; }
const sourceParentRotation = restWorld(sourceHips.getParentNode());
const sourceHipsHeight = new Vector3(...sourceHips.getTranslation()).applyQuaternion(sourceParentRotation).y * worldScale(sourceHips);
const hipRatio = targetHips.getTranslation()[1] / sourceHipsHeight;

const turn = new Quaternion(0, 1, 0, 0);
const restMatrix = node => { const chain = []; for (let current = node; current; current = current.getParentNode()) chain.unshift(current);
  const matrix = new Matrix4(); for (const item of chain) matrix.multiply(new Matrix4().compose(new Vector3(...item.getTranslation()), quat(item.getRotation()), new Vector3(...item.getScale()))); return matrix; };
const restPosition = node => new Vector3().setFromMatrixPosition(restMatrix(node));
// Rest direction of each bone (towards its first child present in both skeletons), used to cancel the T-pose / A-pose difference.
const childName = node => { // same child on both skeletons: hands point at the middle finger
  const children = node.listChildren().map(child => child.getName()).filter(name => sourceBones.has(name));
  return children.find(name => /HandMiddle1$/.test(name)) ?? children[0];
};
const boneDirection = (node, name, flip) => {
  if (!name) return null;
  const child = flip ? sourceBones.get(name) : targets.get(name);
  const direction = restPosition(child).sub(restPosition(node)).normalize();
  return flip ? direction.applyQuaternion(turn) : direction;
};
const sourceByTarget = new Map();
// Finger joints are left at the avatar's own rest pose: Mixamo finger axes do not match, which splays the thumb.
const targetBones = [...targets.values()].filter(node => sourceBones.has(node.getName()) && !/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(node.getName()));
const worldOf = (node, local) => { // animated world rotation of a node given a map of animated local rotations
  const chain = []; for (let current = node; current; current = current.getParentNode()) chain.unshift(current);
  const result = new Quaternion(); for (const item of chain) result.multiply(local.get(item) ?? quat(item.getRotation())); return result;
};
const hipTarget = targetHips.getTranslation();
for (const clip of soldier.getRoot().listAnimations()) {
  if (!['Idle', 'Walk', 'Run'].includes(clip.getName())) continue;
  const rotations = new Map(), hips = { values: null };
  let times = null;
  for (const channel of clip.listChannels()) {
    const bone = strip(channel.getTargetNode()?.getName() ?? ''), sampler = channel.getSampler();
    if (!sourceBones.has(bone)) continue;
    if (channel.getTargetPath() === 'rotation') { rotations.set(bone, sampler.getOutput().getArray()); times ??= sampler.getInput().getArray(); }
    else if (channel.getTargetPath() === 'translation' && bone === 'Hips') hips.values = sampler.getOutput().getArray();
  }
  const frames = times.length, outputs = new Map(targetBones.map(node => [node, new Float32Array(frames * 4)]));
  const restSource = new Map([...sourceBones].map(([bone, node]) => [bone, restWorld(node)]));
  const hipOut = new Float32Array(frames * 3), hipRest = new Vector3(...sourceHips.getTranslation()).applyQuaternion(sourceParentRotation).y * worldScale(sourceHips);
  for (let frame = 0; frame < frames; frame++) {
    const sourceLocal = new Map([...sourceBones].map(([bone, node]) => [node, rotations.has(bone) ? quat(rotations.get(bone).subarray(frame * 4, frame * 4 + 4)) : quat(node.getRotation())]));
    const targetLocal = new Map();
    for (const node of targetBones) { // listNodes order has children before parents in this file, so evaluate by depth
      void node;
    }
    const byDepth = [...targetBones].sort((first, second) => depth(first) - depth(second));
    for (const node of byDepth) {
      const bone = node.getName(), source = sourceBones.get(bone);
      const animatedSource = worldOf(source, sourceLocal);
      // the Mixamo source faces -Z, the avatar +Z: conjugate the world-space delta by a half turn about Y
      const delta = animatedSource.clone().multiply(restSource.get(bone).clone().invert());
      // Align the avatar's rest bone direction with the source's so an A-pose avatar is not pushed past its target angle.
      const name = childName(node);
      const targetDirection = boneDirection(node, name, false), sourceDirection = boneDirection(source, name, true);
      const align = targetDirection && sourceDirection ? new Quaternion().setFromUnitVectors(targetDirection, sourceDirection) : new Quaternion();
      const animatedTarget = turn.clone().multiply(delta).multiply(turn.clone().invert()).multiply(align).multiply(restWorld(node));
      const parentWorld = node.getParentNode() ? worldOf(node.getParentNode(), targetLocal) : new Quaternion();
      const local = parentWorld.clone().invert().multiply(animatedTarget).normalize();
      targetLocal.set(node, local);
      outputs.get(node).set([local.x, local.y, local.z, local.w], frame * 4);
    }
    if (hips.values) {
      const height = new Vector3(...hips.values.subarray(frame * 3, frame * 3 + 3)).applyQuaternion(sourceParentRotation).y * worldScale(sourceHips);
      hipOut.set([0, hipTarget[1] + (height - hipRest) * hipRatio, hipTarget[2]], frame * 3);
    }
  }
  // Mixamo clips carry a constant heading offset; remove the mean yaw of the hips so every clip faces +Z.
  const hipsOut = outputs.get(targetHips), headings = [];
  for (let frame = 0; frame < frames; frame++) { const forward = new Vector3(0, 0, 1).applyQuaternion(quat(hipsOut.subarray(frame * 4, frame * 4 + 4))); headings.push(Math.atan2(forward.x, forward.z)); }
  const mean = Math.atan2(headings.reduce((sum, value) => sum + Math.sin(value), 0), headings.reduce((sum, value) => sum + Math.cos(value), 0));
  const fix = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -mean);
  for (let frame = 0; frame < frames; frame++) { const q = fix.clone().multiply(quat(hipsOut.subarray(frame * 4, frame * 4 + 4))); hipsOut.set([q.x, q.y, q.z, q.w], frame * 4); }
  const animation = avatar.createAnimation(clip.getName().toLowerCase());
  const add = (node, path, type, array) => {
    const input = avatar.createAccessor().setType('SCALAR').setArray(new Float32Array(times));
    const out = avatar.createAccessor().setType(type).setArray(array);
    const sampler = avatar.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
    animation.addSampler(sampler).addChannel(avatar.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(sampler));
  };
  for (const [node, array] of outputs) add(node, 'rotation', 'VEC4', array);
  if (hips.values) add(targetHips, 'translation', 'VEC3', hipOut);
}
function depth(node) { let count = 0; for (let current = node.getParentNode(); current; current = current.getParentNode()) count++; return count; }
await io.write(output, avatar);
console.log('wrote', output, avatar.getRoot().listAnimations().map(a => `${a.getName()}:${a.listChannels().length}`).join(' '));
