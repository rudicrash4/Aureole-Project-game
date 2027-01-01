import * as THREE from 'three';
import type { Character, Platform } from './types';

export interface Line { x1: number; y1: number; x2: number; y2: number; color: number }
const MAX_LINES = 4000;

/** Orthographic 2D renderer shared by the game and the editor viewports. */
export class Renderer2D {
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private platforms = new THREE.Group();
  private quad = new THREE.PlaneGeometry(1, 1);
  private solid = new THREE.MeshBasicMaterial({ color: 0x475569 });
  private oneway = new THREE.MeshBasicMaterial({ color: 0x0f766e });
  private edge = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  private character?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private color = new THREE.Color();
  view = { x: 0, y: 0, halfHeight: 5 };
  width = 1; height = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.gl.setClearColor(0x16213a);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_LINES * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_LINES * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 10;
    this.scene.add(this.platforms, this.lines);
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width); this.height = Math.max(1, height);
    this.gl.setSize(this.width, this.height, false);
  }

  setPlatforms(list: Platform[]) {
    this.platforms.clear();
    for (const p of list) {
      const group = new THREE.Group();
      group.position.set(p.x, p.y, 0); group.rotation.z = p.rotation;
      const body = new THREE.Mesh(this.quad, p.kind === 'oneway' ? this.oneway : this.solid);
      body.scale.set(p.w, p.h, 1);
      const top = new THREE.Mesh(this.quad, this.edge);
      top.scale.set(p.w, 0.08, 1); top.position.set(0, p.h / 2 - 0.04, 0);
      group.add(body, top);
      this.platforms.add(group);
    }
  }

  /** Builds GPU buffers for a character mesh. Call again after topology, UV or texture changes. */
  setCharacter(character: Character | null, image?: TexImageSource) {
    if (this.character) {
      this.scene.remove(this.character);
      this.character.geometry.dispose();
      this.character.material.map?.dispose();
      this.character.material.dispose();
      this.character = undefined;
    }
    if (!character || !image) return;
    const verts = character.mesh.vertices;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts.length * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(verts.flatMap(v => [v.u, 1 - v.v])), 2));
    g.setIndex(character.mesh.triangles.flat());
    const map = new THREE.Texture(image as any);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    this.character = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthTest: false }));
    this.character.frustumCulled = false; this.character.renderOrder = 5;
    this.scene.add(this.character);
  }

  updateCharacter(positions: Float32Array, x = 0, y = 0, facing = 1) {
    if (!this.character) return;
    const attr = this.character.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < Math.min(attr.count, positions.length / 2); i++) attr.setXY(i, positions[i * 2], positions[i * 2 + 1]);
    attr.needsUpdate = true;
    this.character.position.set(x, y, 0);
    this.character.scale.x = facing;
  }

  setLines(lines: Line[]) {
    const pos = this.lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.lines.geometry.getAttribute('color') as THREE.BufferAttribute;
    const n = Math.min(lines.length, MAX_LINES);
    for (let i = 0; i < n; i++) {
      const l = lines[i];
      this.color.setHex(l.color);
      pos.setXYZ(i * 2, l.x1, l.y1, 0); pos.setXYZ(i * 2 + 1, l.x2, l.y2, 0);
      col.setXYZ(i * 2, this.color.r, this.color.g, this.color.b); col.setXYZ(i * 2 + 1, this.color.r, this.color.g, this.color.b);
    }
    this.lines.geometry.setDrawRange(0, n * 2);
    pos.needsUpdate = col.needsUpdate = true;
  }

  render() {
    const { x, y, halfHeight } = this.view;
    const halfWidth = halfHeight * this.width / this.height;
    const c = this.camera;
    c.left = -halfWidth; c.right = halfWidth; c.top = halfHeight; c.bottom = -halfHeight;
    c.position.set(x, y, 5);
    c.updateProjectionMatrix();
    this.gl.render(this.scene, c);
  }

  dispose() {
    this.setCharacter(null);
    this.platforms.clear();
    this.quad.dispose(); this.solid.dispose(); this.oneway.dispose(); this.edge.dispose();
    this.lines.geometry.dispose(); this.lines.material.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
