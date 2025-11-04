import { Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Object3D } from "three";
import type { Capsule } from "./collisions";
import { capsuleSphereDistanceSq } from "./collisions";

const geometry = new SphereGeometry(0.4, 16, 16);

type Collectible = {
  mesh: Mesh;
  active: boolean;
  value: number;
  radius: number;
};

export class CollectibleManager {
  private pool: Collectible[] = [];
  private activeList: Collectible[] = [];
  private group = new Group();
  private streakWindow = 1.5;
  private streakTimer = 0;
  private colorSafe = false;

  constructor(private readonly parent: Object3D) {
    this.parent.add(this.group);
  }

  reset() {
    this.activeList.forEach((collectible) => this.release(collectible));
    this.activeList = [];
    this.streakTimer = 0;
  }

  setColorSafeMode(enabled: boolean) {
    this.colorSafe = enabled;
    this.activeList.forEach((collectible) => {
      const material = collectible.mesh.material as MeshStandardMaterial;
      material.color = new Color(enabled ? 0xfff45b : 0x80d0ff);
      material.emissiveIntensity = enabled ? 0.9 : 0.5;
    });
  }

  spawn(position: Vector3, value = 1) {
    const collectible = this.acquire();
    collectible.active = true;
    collectible.value = value;
    collectible.mesh.position.copy(position);
    collectible.mesh.visible = true;
    this.activeList.push(collectible);
  }

  update(
    capsule: Capsule,
    delta: number,
    onCollect: (value: number, withinStreak: boolean) => void,
    despawnZ: number,
  ) {
    this.streakTimer = Math.max(0, this.streakTimer - delta);
    for (const collectible of this.activeList) {
      if (!collectible.active) continue;
      if (collectible.mesh.position.z < despawnZ) {
        this.release(collectible);
        continue;
      }
      const distSq = capsuleSphereDistanceSq(capsule, collectible.mesh.position);
      if (distSq <= collectible.radius * collectible.radius) {
        const withinStreak = this.streakTimer > 0;
        this.streakTimer = this.streakWindow;
        onCollect(collectible.value, withinStreak);
        this.release(collectible);
      }
    }
    this.activeList = this.activeList.filter((collectible) => collectible.active);
  }

  private acquire(): Collectible {
    const pooled = this.pool.find((collectible) => !collectible.active);
    if (pooled) {
      return pooled;
    }
    const material = new MeshStandardMaterial({
      color: this.colorSafe ? 0xfff45b : 0x80d0ff,
      emissive: this.colorSafe ? 0xffd94d : 0x3d7eff,
      emissiveIntensity: this.colorSafe ? 0.9 : 0.5,
      metalness: 0.1,
      roughness: 0.25,
    });
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.scale.setScalar(0.9);
    this.group.add(mesh);
    const collectible: Collectible = { mesh, active: false, value: 1, radius: 0.8 };
    this.pool.push(collectible);
    return collectible;
  }

  private release(collectible: Collectible) {
    collectible.active = false;
    collectible.mesh.visible = false;
  }
}
