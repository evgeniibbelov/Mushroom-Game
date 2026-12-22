import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import englishLines from './forester-lines.json';
import russianLines from './forester-lines.ru.json';
import { language } from './i18n';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export type ForesterMode = 'absent' | 'patrolling' | 'approaching' | 'questioning' | 'leaving';
export type DialogueKind = 'greeting' | 'introduction' | 'rules' | 'statement';
const lines: typeof englishLines = language === 'ru' ? russianLines : englishLines;
export interface DialogueLine { id: keyof typeof englishLines; kind: DialogueKind; text: string }
const line = (id: keyof typeof englishLines, kind: DialogueKind): DialogueLine => ({ id, kind, text: lines[id] });
export interface ForestInspection { messages: string[]; fine: number; totalFines: number; firstMeeting: boolean; dialogue: DialogueLine[] }
export interface PlayerState { x: number; z: number; moving: boolean; quiet: boolean; fx?: number; fz?: number; wet?: boolean }

/** Distance in metres at which the forester stands in front of the person he is speaking to. */
export const MEETING_DISTANCE = 4.2;

const repeatGreetings = ['greeting-1', 'greeting-2', 'greeting-3', 'greeting-4'] as const;

/** Unit vector the person is facing on the ground plane. */
function facing(player: PlayerState): { x: number; z: number } {
  const length = Math.hypot(player.fx ?? 0, player.fz ?? -1) || 1;
  return { x: (player.fx ?? 0) / length, z: (player.fz ?? -1) / length };
}

/** The spot directly in front of the person where the forester stops to talk. */
export function meetingSpot(player: PlayerState): { x: number; z: number } {
  const front = facing(player);
  return { x: player.x + front.x * MEETING_DISTANCE, z: player.z + front.z * MEETING_DISTANCE };
}

export class Forester {
  mode: ForesterMode = 'absent';
  position = { x: 0, z: 0 };
  destination = { x: 0, z: 0 };
  totalFines = 0;
  warnings = { weight: false, disturbance: false };
  private lastDisturbance = 0;
  private timer = 0;
  private nextVisit = 65 + Math.random() * 35;
  private assessed = false;
  private met = false;
  private rounding = 0;
  private closeTime = 0;
  /** Current walking speed in metres per second; drives the idle/walk/run animation blend. */
  speed = 0;
  /** Temporary detour set by the world when he is stuck behind water or trees; he heads here before resuming his goal. */
  waypoint: { x: number; z: number } | null = null;
  private waypointAge = 0;
  detour(point: { x: number; z: number }): void { this.waypoint = point; this.waypointAge = 0; }
  /** Optional waypoint on the way to `to`: the world sets it so he walks the lake path to the pier instead of cutting through the shore. */
  route: ((from: { x: number; z: number }, to: { x: number; z: number }) => { x: number; z: number } | null) | null = null;

  update(delta: number, player: PlayerState, visible: boolean): void {
    this.timer += delta;
    if (this.mode === 'questioning') { this.waypoint = null; return; }
    if (this.mode === 'absent') {
      this.waypoint = null;
      if (this.timer < this.nextVisit) return;
      const angle = Math.random() * Math.PI * 2;
      this.position = { x: Math.max(-99, Math.min(99, player.x + Math.cos(angle) * 78)), z: Math.max(-99, Math.min(99, player.z + Math.sin(angle) * 78)) };
      this.destination = { x: player.x + Math.cos(angle + 1) * 35, z: player.z + Math.sin(angle + 1) * 35 };
      this.mode = 'patrolling'; this.timer = 0; this.assessed = false; this.rounding = 0; this.closeTime = 0;
    }
    const distance = Math.hypot(player.x - this.position.x, player.z - this.position.z);
    if (this.mode !== 'leaving' && visible && distance < 50 && ((player.moving && !player.quiet) || distance < 12)) this.mode = 'approaching';
    if (this.mode === 'approaching') {
      const spot = meetingSpot(player), front = facing(player);
      const offsetX = this.position.x - player.x, offsetZ = this.position.z - player.z;
      const ahead = offsetX * front.x + offsetZ * front.z;
      this.closeTime = distance < MEETING_DISTANCE + 1.5 && ahead > -0.5 ? this.closeTime + delta : 0;
      if (distance > 58 || (distance > 22 && player.quiet && !visible)) this.mode = 'patrolling';
      else if (this.closeTime > 1.2) {
        // Close enough for a while but the spot in front keeps swinging away (mouse turns, shore): just start talking where he stands.
        this.destination = { x: player.x, z: player.z }; this.mode = 'questioning'; this.speed = 0; this.closeTime = 0; return;
      } else if (!player.wet && (Math.hypot(spot.x - this.position.x, spot.z - this.position.z) < 0.4 || (distance < MEETING_DISTANCE + 0.5 && ahead > 1.2))) {
        this.position = { ...spot }; this.destination = { x: player.x, z: player.z }; this.mode = 'questioning'; this.speed = 0; return;
      } else if (ahead < 1.0 && distance < 14) {
        // Behind or beside the person: walk round at arm's length so the meeting happens face to face.
        if (!this.rounding) this.rounding = offsetX * -front.z + offsetZ * front.x >= 0 ? 1 : -1;
        this.destination = { x: player.x - front.z * this.rounding * 3 + front.x * 1.2, z: player.z + front.x * this.rounding * 3 + front.z * 1.2 };
      } else { this.rounding = 0; this.destination = spot; }
    }
    if (this.timer > 95 && this.mode !== 'approaching') this.mode = 'leaving';
    if (this.mode === 'leaving') this.destination = { x: this.position.x >= 0 ? 108 : -108, z: this.position.z >= 0 ? 108 : -108 };
    // Some goals lie beyond a pass he must use (the lake path): head for the way in first.
    if (this.waypoint) {
      this.waypointAge += delta;
      if (this.waypointAge > 7 || Math.hypot(this.waypoint.x - this.position.x, this.waypoint.z - this.position.z) < 1.5) this.waypoint = null;
    }
    const target = this.waypoint ?? this.route?.(this.position, this.destination) ?? this.destination;
    const dx = target.x - this.position.x, dz = target.z - this.position.z;
    const remaining = Math.hypot(dx, dz);
    const step = Math.min(remaining, delta * (this.mode === 'approaching' ? 3.8 : 1.7));
    this.speed = delta > 0 ? step / delta : 0;
    if (remaining > 0) { this.position.x += dx / remaining * step; this.position.z += dz / remaining * step; }
    if (this.mode === 'leaving' && (remaining < 2 || this.timer > 145)) { this.mode = 'absent'; this.timer = 0; this.nextVisit = 80 + Math.random() * 60; }
    else if (this.mode === 'patrolling' && Math.hypot(this.destination.x - this.position.x, this.destination.z - this.position.z) < 2) this.destination = { x: -this.destination.x, z: -this.destination.z };
  }

  inspect(weightGrams: number, disturbances: number): ForestInspection | null {
    if (this.mode !== 'questioning' || this.assessed) return null;
    this.assessed = true;
    const statements: DialogueLine[] = [];
    let fine = 0;
    if (weightGrams > 2000) {
      if (this.warnings.weight) { fine += 1000; statements.push(line('weight-fine', 'statement')); }
      else { this.warnings.weight = true; statements.push(line('weight-warning', 'statement')); }
    }
    if (disturbances > this.lastDisturbance) {
      if (this.warnings.disturbance) { fine += 1000; statements.push(line('wildlife-fine', 'statement')); }
      else { this.warnings.disturbance = true; statements.push(line('wildlife-warning', 'statement')); }
    }
    this.lastDisturbance = disturbances;
    this.totalFines += fine;
    if (!statements.length) statements.push(line('all-clear', 'statement'));
    const firstMeeting = !this.met; this.met = true;
    const dialogue: DialogueLine[] = [firstMeeting ? line('greeting-first', 'greeting') : line(repeatGreetings[Math.floor(Math.random() * repeatGreetings.length)], 'greeting')];
    if (firstMeeting) dialogue.push(line('introduction', 'introduction'), line('rules', 'rules'));
    dialogue.push(...statements);
    return { messages: statements.map(statement => statement.text), fine, totalFines: this.totalFines, firstMeeting, dialogue };
  }

  release(): void { if (this.mode === 'questioning') { this.mode = 'leaving'; this.timer = 96; } }
  reset(): void {
    this.mode = 'absent'; this.timer = 0; this.nextVisit = 65 + Math.random() * 35;
    this.totalFines = 0; this.warnings = { weight: false, disturbance: false }; this.lastDisturbance = 0; this.assessed = false; this.met = false; this.rounding = 0; this.speed = 0;
  }
}


export const FORESTER_MODEL_URL = '/assets/forester/forester.glb';

type Action = 'idle' | 'walk' | 'run';
export interface ForesterRig {
  mixer: THREE.AnimationMixer;
  actions: Record<Action, THREE.AnimationAction>;
  bones: Partial<Record<'head' | 'neck' | 'spine' | 'rightArm' | 'rightForeArm' | 'leftArm' | 'leftForeArm', THREE.Object3D>>;
  mouth: THREE.Mesh[];
  talk: number;
  mouthOpen: number;
  clock: number;
}

/** Empty root now; the skinned human is attached by `attachForesterModel` once the GLB has loaded. */
export function createForesterMesh(): THREE.Group {
  const person = new THREE.Group();
  person.name = 'Forester';
  return person;
}

export function foresterRig(person: THREE.Object3D): ForesterRig | undefined {
  return person.userData.rig as ForesterRig | undefined;
}

/**
 * Relaxed hand: the avatar's rest pose is a flat, splayed hand with the thumb jutting out. Mixamo finger
 * tracks are not used (their axes differ), so each finger gets a gentle staggered curl and the thumb
 * folds in towards the index finger. Applied once; the joints are not animated.
 */
const fingerCurl: Record<string, number[]> = { Index: [0.22, 0.3, 0.2], Middle: [0.28, 0.36, 0.24], Ring: [0.34, 0.4, 0.26], Pinky: [0.4, 0.42, 0.3] };
const thumbFold = [0.5, 0.4, 0.25];
/** Thumb flexion (about the joint's z axis): lays the thumb against the side of the index finger instead of jutting out. */
const thumbFlex = [-0.25, -0.25, -0.25];
export function relaxHands(model: THREE.Object3D): void {
  const turn = new THREE.Quaternion(), euler = new THREE.Euler();
  for (const [side, sign] of [['Left', 1], ['Right', -1]] as const) {
    for (const [finger, curls] of Object.entries(fingerCurl)) curls.forEach((curl, joint) => {
      const bone = model.getObjectByName(`${side}Hand${finger}${joint + 1}`);
      bone?.quaternion.multiply(turn.setFromEuler(euler.set(0, 0, curl * sign)));
    });
    thumbFold.forEach((fold, joint) => {
      const bone = model.getObjectByName(`${side}HandThumb${joint + 1}`);
      bone?.quaternion.multiply(turn.setFromEuler(euler.set(0, fold * sign, 0))).multiply(turn.setFromEuler(euler.set(0, 0, thumbFlex[joint] * sign)));
    });
  }
}

const tint = (material: THREE.MeshStandardMaterial, color: string, roughness = 0.95) => {
  material.map = null; material.color.set(color); material.roughness = roughness; material.metalness = 0; material.needsUpdate = true;
};

/**
 * Clones the loaded avatar under `person`, dresses it in forest-service colours and sets up
 * idle/walk/run clips. Face, beard and teeth meshes keep their `mouthOpen` morph for speech.
 */
export function attachForesterModel(person: THREE.Group, gltf: Pick<GLTF, 'scene' | 'animations'>): ForesterRig {
  const model = cloneSkinned(gltf.scene) as THREE.Object3D;
  model.name = 'ForesterBody';
  const mouth: THREE.Mesh[] = [];
  model.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(material => material.clone()) as THREE.MeshStandardMaterial[];
    mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
    const name = mesh.name;
    if (name === 'Wolf3D_Outfit_Top') for (const material of materials) tint(material, '#4d6343');
    else if (name === 'Wolf3D_Outfit_Bottom') for (const material of materials) tint(material, '#5b5a45');
    else if (name === 'Wolf3D_Outfit_Footwear') for (const material of materials) tint(material, '#2c2824', 0.7);
    if (mesh.morphTargetDictionary && 'mouthOpen' in mesh.morphTargetDictionary) mouth.push(mesh);
  });
  relaxHands(model);
  person.add(model);
  const find = (name: string) => model.getObjectByName(name) ?? undefined;
  const mixer = new THREE.AnimationMixer(model);
  const action = (name: Action): THREE.AnimationAction => {
    const clip = gltf.animations.find(candidate => candidate.name.toLowerCase() === name);
    if (!clip) throw new Error(`Forester model has no "${name}" animation`);
    const result = mixer.clipAction(clip); result.play(); result.setEffectiveWeight(name === 'idle' ? 1 : 0); return result;
  };
  const rig: ForesterRig = {
    mixer, actions: { idle: action('idle'), walk: action('walk'), run: action('run') }, mouth, talk: 0, mouthOpen: 0, clock: Math.random() * 10,
    bones: { head: find('Head'), neck: find('Neck'), spine: find('Spine2'), rightArm: find('RightArm'), rightForeArm: find('RightForeArm'), leftArm: find('LeftArm'), leftForeArm: find('LeftForeArm') },
  };
  person.userData.rig = rig;
  return rig;
}

const turnQuaternion = new THREE.Quaternion(), worldQuaternion = new THREE.Quaternion(), parentQuaternion = new THREE.Quaternion(), forward = new THREE.Vector3();
const heading = (quaternion: THREE.Quaternion) => { forward.set(0, 0, 1).applyQuaternion(quaternion); return Math.atan2(forward.x, forward.z); };

/**
 * The Mixamo idle turns the torso and head several tens of degrees away from the hips. Rotate the bone back about the
 * vertical so he looks where his body points (and so at the person he faces), keeping a little of the natural variation.
 */
function squareUp(person: THREE.Object3D, bone: THREE.Object3D | undefined, amount: number): void {
  if (!bone?.parent) return;
  person.updateWorldMatrix(true, false); bone.parent.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(worldQuaternion);
  const error = Math.atan2(Math.sin(heading(worldQuaternion) - heading(person.getWorldQuaternion(turnQuaternion))), Math.cos(heading(worldQuaternion) - heading(person.getWorldQuaternion(turnQuaternion))));
  bone.parent.getWorldQuaternion(parentQuaternion);
  bone.quaternion.copy(parentQuaternion.invert().multiply(turnQuaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -error * amount)).multiply(worldQuaternion));
}

const gestureOffset = new THREE.Quaternion(), gestureEuler = new THREE.Euler();
function nudge(bone: THREE.Object3D | undefined, x: number, y: number, z: number): void {
  if (!bone) return;
  bone.quaternion.multiply(gestureOffset.setFromEuler(gestureEuler.set(x, y, z)));
}

/**
 * Advances the skeleton. `speed` (m/s) blends idle → walk → run; while `speaking` the head, torso and
 * right hand add small conversational gestures on top and the mouth opens and closes with the syllables.
 */
export function animateForester(person: THREE.Object3D, delta: number, speed: number, speaking: boolean, mouthLevel?: number): void {
  const rig = foresterRig(person);
  if (!rig) return;
  rig.clock += delta;
  const blend = 1 - Math.exp(-delta * 7);
  const targets: Record<Action, number> = { idle: speed < 0.15 ? 1 : 0, walk: speed >= 0.15 && speed < 2.6 ? 1 : 0, run: speed >= 2.6 ? 1 : 0 };
  for (const name of ['idle', 'walk', 'run'] as const) {
    const action = rig.actions[name];
    action.setEffectiveWeight(THREE.MathUtils.lerp(action.getEffectiveWeight(), targets[name], blend));
  }
  rig.actions.walk.timeScale = THREE.MathUtils.clamp(speed / 1.45, 0.6, 1.5);
  rig.actions.run.timeScale = THREE.MathUtils.clamp(speed / 3.9, 0.7, 1.3);
  rig.mixer.update(delta);
  squareUp(person, rig.bones.spine, 0.9); squareUp(person, rig.bones.head, 0.9);

  rig.talk = THREE.MathUtils.lerp(rig.talk, speaking ? 1 : 0, 1 - Math.exp(-delta * 5));
  const t = rig.clock, talk = rig.talk * (1 - Math.min(1, speed));
  // Syllable-rate mouth movement with slower phrase envelopes; closes fully between phrases.
  const syllables = Math.max(0, Math.sin(t * 13.5) * 0.55 + Math.sin(t * 8.1 + 1) * 0.45);
  const phrase = 0.55 + 0.45 * Math.sin(t * 1.7);
  // Real audio level when a recording is playing; otherwise an imitation of syllables.
  const mouthTarget = mouthLevel !== undefined ? Math.min(1, mouthLevel) : speaking ? Math.min(1, syllables * phrase * 1.1) : 0;
  rig.mouthOpen = THREE.MathUtils.lerp(rig.mouthOpen, mouthTarget, 1 - Math.exp(-delta * 30));
  for (const mesh of rig.mouth) mesh.morphTargetInfluences![mesh.morphTargetDictionary!.mouthOpen] = rig.mouthOpen * 0.7;
  if (talk > 0.001) {
    nudge(rig.bones.head, 0.05 * Math.sin(t * 2.3) * talk, 0.08 * Math.sin(t * 1.1) * talk, 0.03 * Math.sin(t * 1.7) * talk);
    nudge(rig.bones.spine, 0.02 * Math.sin(t * 1.4) * talk, 0.03 * Math.sin(t * 0.9) * talk, 0);
    const emphasis = Math.max(0, Math.sin(t * 1.9)) * talk;
    nudge(rig.bones.rightArm, -0.18 * emphasis, 0, 0.05 * emphasis);
    nudge(rig.bones.rightForeArm, -0.4 * emphasis, 0, 0);
  }
}
