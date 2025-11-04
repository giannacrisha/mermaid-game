declare module "*.glsl?raw" {
  const content: string;
  export default content;
}

declare module "three/examples/jsm/utils/SkeletonUtils.js" {
  import type { Object3D } from "three";
  export function clone<T extends Object3D>(source: T): T;
}
