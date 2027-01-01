export interface Region { id: string; name: string; x: number; y: number; w: number; h: number; pivotX: number; pivotY: number }
export interface Bone { id: string; name: string; parent: string | null; x: number; y: number; rotation: number; scaleX: number; scaleY: number; length: number }
export interface Weight { bone: string; w: number }
export interface Vertex { x: number; y: number; u: number; v: number; weights: Weight[] }
export type Triangle = [number, number, number];
export type Channel = 'rotation' | 'x' | 'y' | 'scaleX' | 'scaleY';
export type Interp = 'linear' | 'step' | 'smooth';
export interface Keyframe { t: number; v: number; interp: Interp }
export interface Track { bone: string; channel: Channel; keys: Keyframe[] }
export interface Clip { id: string; name: string; duration: number; loop: boolean; tracks: Track[] }
export type AnimState = 'idle' | 'run' | 'jump' | 'rise' | 'apex' | 'fall' | 'land';
export const ANIM_STATES: AnimState[] = ['idle', 'run', 'jump', 'rise', 'apex', 'fall', 'land'];
export interface Character {
  schemaVersion: number; type: 'character'; id: string; name: string;
  texture: { path: string; width: number; height: number };
  regions: Region[]; bones: Bone[];
  mesh: { vertices: Vertex[]; triangles: Triangle[] };
  lookBones: { bone: string; weight: number }[];
  stateClips: Record<AnimState, string>;
  animations: Clip[];
}
export type PlatformKind = 'solid' | 'oneway';
/** x,y = centre in world units; rotation in radians, counter-clockwise. */
export interface Platform { id: string; x: number; y: number; w: number; h: number; rotation: number; kind: PlatformKind }
export interface PhysicsConfig {
  bodyWidth: number; bodyHeight: number; runSpeed: number; groundAccel: number; groundFriction: number;
  airAccel: number; gravity: number; jumpSpeed: number; thrustAccel: number; thrustMaxRise: number;
  maxSpeedX: number; maxRiseSpeed: number; maxFallSpeed: number; coyoteTime: number; jumpBuffer: number;
}
export interface Scene {
  schemaVersion: number; type: 'scene'; id: string; name: string;
  spawn: { x: number; y: number };
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  killY: number; platforms: Platform[]; physics?: Partial<PhysicsConfig>;
}
export interface ManifestEntry { id: string; type: 'character' | 'scene'; path: string; dependencies: string[] }
export interface Manifest { schemaVersion: number; engineVersion: string; assets: ManifestEntry[] }
export interface Issue { asset: string; path: string; message: string }
