import { BoxGeometry, Color, DirectionalLight, FogExp2, Group, HemisphereLight, Mesh, MeshStandardMaterial, Scene, Vector3 } from "three";
import { CollectibleManager } from "./collectibles";
import { CurrentManager, type CurrentVolume } from "./currents";
import { ObstacleManager } from "./obstacles";

export type ChunkPattern = "line" | "arc" | "scatter";

type CollectibleLane = {
  zStart: number;
  zEnd: number;
  pattern: ChunkPattern;
  lanes: number[];
};

type ObstacleSpec = {
  type: "rock" | "urchin" | "net";
  pos: Vector3;
  radius: number;
};

type ChunkTemplate = {
  level: number;
  collectibleLanes: CollectibleLane[];
  obstacles: ObstacleSpec[];
  currents: CurrentVolume[];
};

type ChunkInstance = {
  index: number;
  group: Group;
  startZ: number;
  endZ: number;
  level: number;
  corridor: Mesh;
};

const CHUNK_LENGTH = 60;
const TOTAL_CHUNKS = 5;
const corridorGeometry = new BoxGeometry(20, 0.5, CHUNK_LENGTH);

const templates: ChunkTemplate[] = [
  {
    level: 1,
    collectibleLanes: [
      { zStart: 0, zEnd: 40, pattern: "line", lanes: [-4, 0, 4] },
      { zStart: 40, zEnd: 60, pattern: "arc", lanes: [-2, 2, 0] },
    ],
    obstacles: [
      { type: "rock", pos: new Vector3(-3, -1.2, 25), radius: 1.4 },
      { type: "urchin", pos: new Vector3(3.5, -0.4, 45), radius: 1.0 },
    ],
    currents: [
      {
        center: new Vector3(0, 0.3, 30),
        radius: 4,
        direction: new Vector3(0.2, 0.1, 1).normalize(),
        strength: 2.5,
      },
    ],
  },
  {
    level: 2,
    collectibleLanes: [
      { zStart: 0, zEnd: 30, pattern: "scatter", lanes: [-4, -2, 0, 2, 4] },
      { zStart: 30, zEnd: 60, pattern: "line", lanes: [-3, 3] },
    ],
    obstacles: [
      { type: "net", pos: new Vector3(0, 0, 20), radius: 1.6 },
      { type: "rock", pos: new Vector3(-2, -1, 50), radius: 1.3 },
      { type: "urchin", pos: new Vector3(4, 1, 40), radius: 1.0 },
    ],
    currents: [
      {
        center: new Vector3(-2, 0.5, 18),
        radius: 3,
        direction: new Vector3(-0.4, 0.2, 1).normalize(),
        strength: 3.2,
      },
      {
        center: new Vector3(2.5, -0.3, 48),
        radius: 3.5,
        direction: new Vector3(0.3, -0.1, 1).normalize(),
        strength: 2.8,
      },
    ],
  },
  {
    level: 3,
    collectibleLanes: [
      { zStart: 0, zEnd: 25, pattern: "arc", lanes: [-3, -1, 1, 3] },
      { zStart: 25, zEnd: 60, pattern: "scatter", lanes: [-4, -2, 0, 2, 4] },
    ],
    obstacles: [
      { type: "net", pos: new Vector3(1.5, 0, 15), radius: 1.5 },
      { type: "rock", pos: new Vector3(-4, -1.5, 35), radius: 1.6 },
      { type: "urchin", pos: new Vector3(0, 1.2, 45), radius: 0.9 },
      { type: "net", pos: new Vector3(-1.5, -0.4, 55), radius: 1.4 },
    ],
    currents: [
      {
        center: new Vector3(0, 0.2, 32),
        radius: 4,
        direction: new Vector3(0, 0.3, 1).normalize(),
        strength: 3.6,
      },
      {
        center: new Vector3(-3, -0.2, 50),
        radius: 3.5,
        direction: new Vector3(-0.3, -0.1, 1).normalize(),
        strength: 3.1,
      },
    ],
  },
];

export class WorldManager {
  private chunks: ChunkInstance[] = [];
  private chunkGroup = new Group();
  private corridorMaterial = new MeshStandardMaterial({
    color: new Color(0x0d1a2b),
    roughness: 0.9,
    metalness: 0.05,
  });
  private corridorMeshPool: Mesh[] = [];
  private buoy?: Mesh;
  private buoySpawned = false;

  constructor(
    private readonly scene: Scene,
    private readonly collectibles: CollectibleManager,
    private readonly obstacles: ObstacleManager,
    private readonly currents: CurrentManager,
  ) {
    this.scene.add(this.chunkGroup);
    this.setupLights();
    this.setupFog();
    this.ensureBuoy();
  }

  reset() {
    this.chunks.forEach((chunk) => {
      chunk.corridor.visible = false;
      this.chunkGroup.remove(chunk.group);
    });
    this.chunks = [];
    this.collectibles.reset();
    this.obstacles.reset();
    this.currents.reset();
    this.buoySpawned = false;
    this.ensureBuoy();
    this.spawnInitialChunks();
  }

  update(playerZ: number) {
    const neededIndex = Math.floor(playerZ / CHUNK_LENGTH) + 2;
    while (this.chunks.length < Math.min(TOTAL_CHUNKS, neededIndex)) {
      this.spawnChunk(this.chunks.length);
    }

    const despawnThreshold = playerZ - CHUNK_LENGTH * 1.5;
    this.chunks = this.chunks.filter((chunk) => {
      if (chunk.endZ < despawnThreshold) {
        chunk.corridor.visible = false;
        this.chunkGroup.remove(chunk.group);
        return false;
      }
      return true;
    });

    if (!this.buoySpawned && playerZ > CHUNK_LENGTH * (TOTAL_CHUNKS - 1)) {
      this.spawnBuoy();
    }
  }

  getTotalLength() {
    return CHUNK_LENGTH * TOTAL_CHUNKS;
  }

  private spawnInitialChunks() {
    for (let i = 0; i < 2; i += 1) {
      this.spawnChunk(i);
    }
  }

  private spawnChunk(index: number) {
    const template = templates[Math.min(templates.length - 1, index)];
    const group = new Group();
    const zStart = index * CHUNK_LENGTH;
    const zEnd = zStart + CHUNK_LENGTH;
    group.position.z = zStart;

    const corridor = this.acquireCorridor();
    corridor.position.set(0, -1.8, zStart + CHUNK_LENGTH * 0.5);
    corridor.visible = true;
    group.add(corridor);

    const decoMaterial = new MeshStandardMaterial({
      color: 0x184762,
      roughness: 0.7,
      metalness: 0.1,
    });
    const kelpGeometry = new BoxGeometry(0.4, 6, 0.4);
    for (let i = 0; i < 6; i += 1) {
      const kelp = new Mesh(kelpGeometry, decoMaterial);
      kelp.position.set((Math.random() - 0.5) * 16, -0.5, zStart + Math.random() * CHUNK_LENGTH);
      kelp.scale.y = 0.6 + Math.random();
      group.add(kelp);
    }

    template.collectibleLanes.forEach((lane) => {
      spawnCollectibles(lane, zStart, this.collectibles);
    });

    template.obstacles.forEach((obstacle) => {
      const pos = obstacle.pos.clone();
      pos.z += zStart;
      this.obstacles.spawn(pos, obstacle.type, obstacle.radius);
    });

    template.currents.forEach((volume) => {
      const offsetVolume: CurrentVolume = {
        center: volume.center.clone().setZ(volume.center.z + zStart),
        radius: volume.radius,
        direction: volume.direction.clone(),
        strength: volume.strength,
      };
      this.currents.spawn(offsetVolume);
    });

    this.chunkGroup.add(group);
    this.chunks.push({ index, group, startZ: zStart, endZ: zEnd, level: template.level, corridor });
  }

  private setupLights() {
    const hemi = new HemisphereLight(0x70c8ff, 0x1a2430, 0.5);
    this.scene.add(hemi);
    const sun = new DirectionalLight(0xfff4d0, 1.1);
    sun.position.set(15, 30, -10);
    sun.castShadow = true;
    sun.shadow.camera.near = 0.1;
    sun.shadow.camera.far = 200;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);
  }

  private setupFog() {
    this.scene.fog = new FogExp2(0x0a1e2b, 0.015);
    this.scene.background = new Color(0x06111c);
  }

  private ensureBuoy() {
    if (this.buoy) {
      this.scene.remove(this.buoy);
    }
    const geometry = new BoxGeometry(1.5, 3, 1.5);
    const material = new MeshStandardMaterial({ color: 0xffa857, emissive: 0x452a0d, emissiveIntensity: 0.3 });
    this.buoy = new Mesh(geometry, material);
    this.buoy.position.set(0, 2.5, this.getTotalLength() + 15);
    this.buoy.visible = false;
    this.scene.add(this.buoy);
  }

  private spawnBuoy() {
    if (!this.buoy) return;
    this.buoy.visible = true;
    this.buoySpawned = true;
  }

  private acquireCorridor(): Mesh {
    const mesh = this.corridorMeshPool.find((entry) => !entry.visible);
    if (mesh) {
      return mesh;
    }
    const corridor = new Mesh(corridorGeometry, this.corridorMaterial);
    corridor.receiveShadow = true;
    this.corridorMeshPool.push(corridor);
    return corridor;
  }
}

function spawnCollectibles(lane: CollectibleLane, zStart: number, manager: CollectibleManager) {
  const span = lane.zEnd - lane.zStart;
  const count = Math.max(3, Math.round(span / 4));
  for (let i = 0; i < count; i += 1) {
    const t = i / count;
    const z = zStart + lane.zStart + t * span;
    const laneIndex = lane.lanes[i % lane.lanes.length];
    const xBase = laneIndex;
    const y = Math.sin((t + laneIndex) * Math.PI * 0.5) * 1.5;
    let x = xBase;
    if (lane.pattern === "arc") {
      x += Math.sin(t * Math.PI) * 2;
    } else if (lane.pattern === "scatter") {
      x += (Math.random() - 0.5) * 1.5;
    }
    manager.spawn(new Vector3(x, y, z), 1);
  }
}
