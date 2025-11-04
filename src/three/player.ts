import {
  AnimationMixer,
  type AnimationAction,
  Box3,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Capsule } from "./collisions";
import { capsuleFromObject, CAPSULE_HEIGHT } from "./collisions";
import { inputManager } from "./input";
import { useGameStore } from "@/state/gameStore";

const PLAYER_MODEL_PATH = "/models/mermaid.glb";

const tmpVec = new Vector3();
const tmpQuat = new Quaternion();
const tmpLook = new Vector3();

export type PlayerUpdateContext = {
  delta: number;
  currents: Vector3;
  currentBoost: number;
};

export class PlayerController {
  readonly group = new Group();
  readonly collider: Capsule;
  readonly forward = new Vector3(0, 0, 1);
  readonly velocity = new Vector3();

  private baseSpeed = 4;
  private sprintBonus = 2.5;
  private dashStrength = 14;
  private dashCooldown = 0;
  private dashTimer = 0;
  private dashDuration = 0.35;
  private oxygenDrain = 2.4;
  private staminaDrain = 20;
  private staminaRecovery = 14;
  private tilt = 0;
  private cameraTarget = new Object3D();
  private cameraOffset = new Vector3(0, 1.2, -5.5);
  private mixer?: AnimationMixer;
  private swimAction?: AnimationAction;
  private modelBounds = new Box3();

  constructor(private readonly camera: PerspectiveCamera) {
    this.group.position.set(0, 0, 0);
    this.group.add(this.cameraTarget);
    this.collider = capsuleFromObject(this.group.position, 0.4);
    this.loadModel();
  }

  reset() {
    this.group.position.set(0, 0, 0);
    this.velocity.set(0, 0, this.baseSpeed);
    this.forward.set(0, 0, 1);
    this.dashCooldown = 0;
    this.dashTimer = 0;
  }

  update(context: PlayerUpdateContext): Capsule {
    const { delta, currents, currentBoost } = context;
    const input = inputManager.sample();
    const state = useGameStore.getState();
    const { actions } = state;

    const staminaAvailable = state.stamina > 0.01;
    const sprinting = input.sprint && staminaAvailable;
    const speedTarget = this.baseSpeed + (sprinting ? this.sprintBonus : 0) + currentBoost;
    this.velocity.z = lerp(this.velocity.z, speedTarget, 1 - Math.exp(-delta * 4));

    if (sprinting) {
      actions.spendStamina(this.staminaDrain * delta);
    } else {
      actions.regenStamina(this.staminaRecovery * delta);
    }

    const dashTriggered = input.dash && this.dashCooldown <= 0;
    if (dashTriggered) {
      this.dashTimer = this.dashDuration;
      this.dashCooldown = 2;
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    if (this.dashTimer > 0) {
      const dashPhase = this.dashTimer / this.dashDuration;
      const dashVelocity = this.dashStrength * easeOutQuad(dashPhase);
      this.velocity.z += dashVelocity * delta;
      this.dashTimer -= delta;
    }

    const strafe = clamp(input.lateral, -1, 1);
    const lift = clamp(input.vertical, -1, 1);

    const strafeSpeed = 4.5;
    const verticalSpeed = 3.2;

    this.group.position.x += (strafe * strafeSpeed + currents.x) * delta;
    this.group.position.y += (lift * verticalSpeed + currents.y) * delta;
    this.group.position.z += this.velocity.z * delta + currents.z * delta;

    this.group.position.x = clamp(this.group.position.x, -6, 6);
    this.group.position.y = clamp(this.group.position.y, -3.5, 3.5);

    tmpVec.copy(this.forward).multiplyScalar(this.velocity.z * delta);
    this.forward.add(tmpVec.multiplyScalar(0.02)).normalize();

    this.applyTilt(strafe, lift, delta);

    this.updateCamera(delta);
    this.updateCollider();

    const oxygenDrain = this.oxygenDrain * delta * (currentBoost > 0 ? 0.65 : 1);
    actions.drainOxygen(oxygenDrain);

    if (state.oxygen <= 0 || state.lives <= 0) {
      this.velocity.z = 0;
    }

    return this.collider;
  }

  private applyTilt(strafe: number, lift: number, delta: number) {
    const tiltTarget = -strafe * 0.35;
    this.tilt = lerp(this.tilt, tiltTarget, 1 - Math.exp(-delta * 6));
    tmpQuat.setFromAxisAngle(tmpVec.set(0, 0, 1), this.tilt);
    this.group.quaternion.slerp(tmpQuat, 1 - Math.exp(-delta * 10));

    if (this.modelBounds) {
      this.group.rotation.x = lerp(this.group.rotation.x, lift * 0.2, 1 - Math.exp(-delta * 6));
    }
  }

  private updateCamera(delta: number) {
    const reducedMotion = useGameStore.getState().accessibility.reducedMotion;
    const lookAhead = reducedMotion ? 0 : clamp(this.velocity.z * 0.35, 0.5, 2.5);
    tmpLook.copy(this.group.position).addScaledVector(this.forward, lookAhead);
    const desiredPosition = tmpVec.copy(this.group.position).add(this.cameraOffset);
    if (!reducedMotion) {
      desiredPosition.x += Math.sin(performance.now() * 0.001) * 0.2;
      desiredPosition.y += Math.sin(performance.now() * 0.0008) * 0.15;
    }
    this.camera.position.lerp(desiredPosition, 1 - Math.exp(-delta * 3));
    this.camera.lookAt(tmpLook);
  }

  private updateCollider() {
    const { start, end, radius } = capsuleFromObject(this.group.position, 0.4);
    this.collider.start.copy(start);
    this.collider.end.copy(end);
    this.collider.radius = radius;
  }

  private async loadModel() {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync(PLAYER_MODEL_PATH);
      const scene = clone(gltf.scene || new Object3D());
      scene.traverse((child: Object3D) => {
        child.frustumCulled = false;
      });
      this.group.add(scene);
      if (gltf.animations.length > 0) {
        this.mixer = new AnimationMixer(scene);
        this.swimAction = this.mixer.clipAction(gltf.animations[0]);
        this.swimAction.play();
      }
      this.modelBounds.setFromObject(scene);
    } catch (error) {
      console.warn("Mermaid model missing, using capsule surrogate", error);
      const geometry = new CapsuleGeometry(0.4, CAPSULE_HEIGHT - 0.8, 8, 16);
      const material = new MeshStandardMaterial({ color: 0x77b7ff, emissive: 0x1a2e4f, emissiveIntensity: 0.4 });
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      const fin = new Mesh(
        geometry.clone(),
        new MeshStandardMaterial({ color: 0x99e1ff, transparent: true, opacity: 0.65 }),
      );
      fin.scale.set(1.3, 0.2, 0.6);
      fin.position.set(0, -0.6, -0.7);
      this.group.add(fin);
    }
  }

  updateMixer(delta: number) {
    this.mixer?.update(delta);
  }
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function easeOutQuad(t: number) {
  return 1 - (1 - t) * (1 - t);
}
