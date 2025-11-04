import { Box3, Vector3 } from "three";

export type Capsule = {
  start: Vector3;
  end: Vector3;
  radius: number;
};

export type CollisionResult = {
  hit: boolean;
  penetration?: number;
  normal?: Vector3;
};

const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpDir = new Vector3();
const tmpClosest = new Vector3();

export const CAPSULE_HEIGHT = 1.6;

export function capsuleFromObject(position: Vector3, radius: number): Capsule {
  const halfHeight = CAPSULE_HEIGHT * 0.5;
  const start = new Vector3(position.x, position.y - halfHeight + radius, position.z);
  const end = new Vector3(position.x, position.y + halfHeight - radius, position.z);
  return { start, end, radius };
}

export function capsuleVsSphere(capsule: Capsule, center: Vector3, radius: number): CollisionResult {
  const distSq = capsuleSphereDistanceSq(capsule, center);
  const combined = capsule.radius + radius;
  if (distSq > combined * combined) {
    return { hit: false };
  }
  const closest = closestPointOnSegment(capsule.start, capsule.end, center, tmpClosest);
  const normal = tmpDir.copy(center).sub(closest);
  const distance = normal.length() || 1;
  normal.divideScalar(distance);
  return {
    hit: true,
    penetration: combined - distance,
    normal: normal.clone(),
  };
}

export function capsuleVsAABB(capsule: Capsule, box: Box3): CollisionResult {
  const closest = clampCapsuleToBox(capsule, box, tmpClosest);
  const distSq = capsuleSphereDistanceSq(capsule, closest);
  if (distSq > capsule.radius * capsule.radius) {
    return { hit: false };
  }
  const normal = tmpDir.copy(capsulePointClosest(capsule, closest, tmpA)).sub(closest);
  const distance = normal.length() || 1;
  normal.divideScalar(distance);
  return {
    hit: true,
    penetration: capsule.radius - distance,
    normal: normal.clone(),
  };
}

export function capsuleSphereDistanceSq(capsule: Capsule, point: Vector3): number {
  const closest = capsulePointClosest(capsule, point, tmpClosest);
  return closest.distanceToSquared(point);
}

function capsulePointClosest(capsule: Capsule, point: Vector3, target: Vector3): Vector3 {
  return closestPointOnSegment(capsule.start, capsule.end, point, target);
}

function closestPointOnSegment(a: Vector3, b: Vector3, point: Vector3, target: Vector3): Vector3 {
  tmpDir.copy(b).sub(a);
  const lengthSq = tmpDir.lengthSq();
  if (lengthSq === 0) {
    return target.copy(a);
  }
  const t = ((point.x - a.x) * tmpDir.x + (point.y - a.y) * tmpDir.y + (point.z - a.z) * tmpDir.z) / lengthSq;
  const clamped = Math.max(0, Math.min(1, t));
  return target.copy(tmpDir).multiplyScalar(clamped).add(a);
}

function clampCapsuleToBox(capsule: Capsule, box: Box3, target: Vector3): Vector3 {
  const closestSegmentPoint = capsulePointClosest(capsule, box.getCenter(tmpB), tmpA);
  target.set(
    clamp(closestSegmentPoint.x, box.min.x, box.max.x),
    clamp(closestSegmentPoint.y, box.min.y, box.max.y),
    clamp(closestSegmentPoint.z, box.min.z, box.max.z),
  );
  return target;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
