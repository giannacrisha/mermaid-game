import { Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Object3D } from "three";
import type { Capsule } from "./collisions";
import { capsuleVsSphere } from "./collisions";

type ObstacleType = "rock" | "urchin" | "net";

type Obstacle = {
  mesh: Mesh;
  radius: number;
  type: ObstacleType;
  active: boolean;
};

const geometries: Record<ObstacleType, SphereGeometry> = {
  rock: new SphereGeometry(1, 12, 12),
  urchin: new SphereGeometry(0.7, 10, 10),
  net: new SphereGeometry(1.2, 12, 12),
};

export class ObstacleManager {
  private pool: Obstacle[] = [];
  private active: Obstacle[] = [];
  private group = new Group();
  private colorSafe = false;

  constructor(private readonly parent: Object3D) {
    this.parent.add(this.group);
  }

  reset() {
    this.active.forEach((obstacle) => this.release(obstacle));
    this.active = [];
  }

  setColorSafeMode(enabled: boolean) {
    this.colorSafe = enabled;
    this.active.forEach((obstacle) => {
      const material = obstacle.mesh.material as MeshStandardMaterial;
      material.emissive = new Color(enabled ? 0xff5c5c : 0x180f0f);
      material.emissiveIntensity = enabled ? 0.8 : 0.2;
    });
  }

  spawn(position: Vector3, type: ObstacleType, radius = 1.2) {
    const obstacle = this.acquire(type, radius);
    obstacle.mesh.position.copy(position);
    obstacle.mesh.visible = true;
    obstacle.active = true;
    obstacle.radius = radius;
    this.active.push(obstacle);
  }

  update(capsule: Capsule, onHit: (type: ObstacleType) => void, despawnZ: number) {
    for (const obstacle of this.active) {
      if (!obstacle.active) continue;
      if (obstacle.mesh.position.z < despawnZ) {
        this.release(obstacle);
        continue;
      }
      const collision = capsuleVsSphere(capsule, obstacle.mesh.position, obstacle.radius);
      if (collision.hit) {
        onHit(obstacle.type);
        this.release(obstacle);
      }
    }
    this.active = this.active.filter((obstacle) => obstacle.active);
  }

  private acquire(type: ObstacleType, radius: number): Obstacle {
    const candidate = this.pool.find((obstacle) => !obstacle.active && obstacle.type === type);
    if (candidate) {
      candidate.radius = radius;
      return candidate;
    }

    const material = new MeshStandardMaterial({
      color: type === "rock" ? 0x33434b : type === "urchin" ? 0x6c1a7c : 0x0f4b5c,
      roughness: 0.85,
      metalness: 0.05,
      emissive: this.colorSafe ? new Color(0xff5c5c) : new Color(0x180f0f),
      emissiveIntensity: this.colorSafe ? 0.8 : 0.2,
    });
    const mesh = new Mesh(geometries[type], material);
    mesh.scale.setScalar(type === "net" ? 1.6 : 1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    const obstacle: Obstacle = { mesh, radius, type, active: false };
    this.pool.push(obstacle);
    return obstacle;
  }

  private release(obstacle: Obstacle) {
    obstacle.active = false;
    obstacle.mesh.visible = false;
  }
}
