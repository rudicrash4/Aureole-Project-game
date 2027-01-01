import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import type { Character, Issue, Manifest, Scene } from './types';
import { validateCharacter, validateScene } from './validate';
import { ENGINE_VERSION, SCHEMA_VERSION } from './version';

export interface CharacterAsset { data: Character; texture: Uint8Array }
export interface AssetPackage { characters: CharacterAsset[]; scenes: Scene[] }
export type ReadFile = (path: string) => Promise<Uint8Array | undefined>;

export function buildManifest(pack: AssetPackage): Manifest {
  return {
    schemaVersion: SCHEMA_VERSION, engineVersion: ENGINE_VERSION,
    assets: [
      ...pack.characters.map(c => ({ id: c.data.id, type: 'character' as const, path: `characters/${c.data.id}/character.json`, dependencies: [`characters/${c.data.id}/${c.data.texture.path}`] })),
      ...pack.scenes.map(s => ({ id: s.id, type: 'scene' as const, path: `scenes/${s.id}/scene.json`, dependencies: [] })),
    ],
  };
}

export function packageFiles(pack: AssetPackage): Record<string, Uint8Array> {
  const json = (v: unknown) => strToU8(JSON.stringify(v, null, 1));
  const files: Record<string, Uint8Array> = { 'manifest.json': json(buildManifest(pack)) };
  for (const c of pack.characters) {
    files[`characters/${c.data.id}/character.json`] = json(c.data);
    files[`characters/${c.data.id}/${c.data.texture.path}`] = c.texture;
  }
  for (const s of pack.scenes) files[`scenes/${s.id}/scene.json`] = json(s);
  return files;
}
export const zipPackage = (pack: AssetPackage): Uint8Array => zipSync(packageFiles(pack), { level: 6 });

export class AssetError extends Error {
  constructor(public issues: Issue[]) { super(issues.map(i => `${i.asset} › ${i.path}: ${i.message}`).join('\n')); this.name = 'AssetError'; }
}

const safePath = (p: unknown): p is string => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.includes('..') && !p.includes(':') && !p.includes('\\');

/** Loads and validates every asset listed in manifest.json. Throws AssetError listing all problems. */
export async function readPackage(read: ReadFile): Promise<AssetPackage> {
  const issues: Issue[] = [];
  const fail = (asset: string, path: string, message: string) => { issues.push({ asset, path, message }); };
  const parse = async (path: string, asset: string): Promise<any> => {
    const bytes = await read(path);
    if (!bytes) { fail(asset, path, 'missing file'); return undefined; }
    try { return JSON.parse(strFromU8(bytes)); } catch (e) { fail(asset, path, `invalid JSON: ${(e as Error).message}`); return undefined; }
  };
  const manifest = await parse('manifest.json', 'manifest');
  if (manifest && manifest.schemaVersion !== SCHEMA_VERSION) fail('manifest', 'schemaVersion', `unsupported schema version ${manifest.schemaVersion}`);
  if (manifest && !Array.isArray(manifest.assets)) fail('manifest', 'assets', 'must be an array');
  if (issues.length) throw new AssetError(issues);

  const pack: AssetPackage = { characters: [], scenes: [] };
  const seen = new Set<string>();
  for (const entry of manifest.assets) {
    const id = String(entry?.id);
    if (seen.has(`${entry?.type}:${id}`)) { fail('manifest', 'assets', `duplicate asset id "${id}"`); continue; }
    seen.add(`${entry?.type}:${id}`);
    if (!safePath(entry?.path)) { fail(id, 'path', 'must be a relative path'); continue; }
    const data = await parse(entry.path, id);
    if (!data) continue;
    if (data.id !== entry.id) fail(id, 'id', `manifest id does not match file id "${data.id}"`);
    if (entry.type === 'character') {
      const found = validateCharacter(data);
      issues.push(...found);
      if (!safePath(data.texture?.path)) { fail(id, 'texture.path', 'must be a relative path'); continue; }
      const texPath = entry.path.replace(/[^/]*$/, '') + data.texture.path;
      const texture = await read(texPath);
      if (!texture) fail(id, 'texture.path', `missing file ${texPath}`);
      else if (!found.length) pack.characters.push({ data, texture });
    } else if (entry.type === 'scene') {
      const found = validateScene(data);
      issues.push(...found);
      if (!found.length) pack.scenes.push(data);
    } else fail(id, 'type', `unknown asset type "${entry.type}"`);
  }
  if (issues.length) throw new AssetError(issues);
  return pack;
}

export function readZip(bytes: Uint8Array): Promise<AssetPackage> {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: f => { total += f.originalSize; if (total > 64 * 1024 * 1024) throw new Error('package is larger than 64 MB'); return true; },
  });
  return readPackage(async p => files[p]);
}

export function readUrl(base: string): Promise<AssetPackage> {
  return readPackage(async p => {
    const res = await fetch(base + p);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : undefined;
  });
}

export function loadImage(bytes: Uint8Array): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('texture could not be decoded')); };
    img.src = url;
  });
}
