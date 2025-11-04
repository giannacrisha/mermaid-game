import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type Object3D,
} from "three";
import type { Capsule } from "./collisions";
import { capsuleSphereDistanceSq } from "./collisions";

export type CurrentVolume = {
  center: Vector3;
  radius: number;
  direction: Vector3;
  strength: number;
};

type CurrentInstance = {
  mesh: Mesh;
  glow: Mesh;
  active: boolean;
  volume: CurrentVolume;
};

const geometry = new SphereGeometry(2.6, 16, 16);

export class CurrentManager {
  private pool: CurrentInstance[] = [];
  private active: CurrentInstance[] = [];
  private group = new Group();
  private highlightGroup = new Group();

  constructor(parent: Object3D) {
    parent.add(this.group);
    parent.add(this.highlightGroup);
  }

  reset() {
    this.active.forEach((current) => this.release(current));
    this.active = [];
  }

  spawn(volume: CurrentVolume) {
    const instance = this.acquire();
    instance.volume = volume;
    instance.mesh.position.copy(volume.center);
    instance.mesh.scale.setScalar(volume.radius / 2.6);
    instance.mesh.visible = true;
    instance.glow.position.copy(volume.center);
    instance.glow.scale.setScalar(volume.radius / 2.6 + 0.4);
    instance.glow.visible = true;
    instance.active = true;
    this.active.push(instance);
  }

  evaluate(capsule: Capsule): { force: Vector3; boost: number; inCurrent: boolean } {
    const force = new Vector3();
    let boost = 0;
    let inCurrent = false;
    for (const current of this.active) {
      if (!current.active) continue;
      if (current.mesh.position.z < capsule.start.z - 10) {
        this.release(current);
        continue;
      }
      const distSq = capsuleSphereDistanceSq(capsule, current.mesh.position);
      if (distSq <= current.volume.radius * current.volume.radius) {
        const influence = 1 - Math.sqrt(distSq) / current.volume.radius;
        force.addScaledVector(current.volume.direction, current.volume.strength * influence);
        boost += current.volume.strength * 1.2 * influence;
        inCurrent = true;
      }
    }
    return { force, boost, inCurrent };
  }

  private acquire(): CurrentInstance {
    const instance = this.pool.find((item) => !item.active);
    if (instance) {
      return instance;
    }
    const material = new MeshStandardMaterial({
      color: 0x4dd2ff,
      transparent: true,
      opacity: 0.28,
      emissive: new Color(0x153b4f),
      emissiveIntensity: 0.7,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 1;
    mesh.visible = false;
    this.group.add(mesh);

    const highlightMaterial = new MeshBasicMaterial({
      color: 0xaee8ff,
      transparent: true,
      opacity: 0.35,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const highlight = new Mesh(geometry.clone(), highlightMaterial);
    highlight.visible = false;
    this.highlightGroup.add(highlight);

    const volume: CurrentVolume = {
      center: new Vector3(),
      radius: 3,
      direction: new Vector3(0, 0, 1),
      strength: 2,
    };
    const instanceRecord: CurrentInstance = { mesh, glow: highlight, active: false, volume };
    this.pool.push(instanceRecord);
    return instanceRecord;
  }

  private release(current: CurrentInstance) {
    current.active = false;
    current.mesh.visible = false;
    current.glow.visible = false;
  }
}
