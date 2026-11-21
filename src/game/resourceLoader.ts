import * as THREE from 'three';
import { createInitialArenaBlocks } from './arenaLayout';
import { buildProceduralTextures, ProceduralTexturePack } from './textures';
import { ArenaId, DestructibleBlueprint } from './types';

interface RawTextureBuffer {
  width: number;
  height: number;
  data: ArrayBuffer;
}

export interface PreparedArenaData {
  arenaId: ArenaId;
  blocks: DestructibleBlueprint[];
  cragCount: number;
  cragMatrices: Float32Array;
  cragColors: Float32Array;
}

interface PendingTask<T> {
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
  onProgress?: (ratio: number) => void;
}

function makeDataTexture(
  raw: RawTextureBuffer,
  opts: {
    srgb?: boolean;
    repeat?: number;
    anisotropy?: number;
    wrap?: boolean;
  }
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    new Uint8Array(raw.data),
    raw.width,
    raw.height,
    THREE.RGBAFormat
  );
  tex.flipY = true;
  if (opts.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (opts.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (opts.repeat && opts.repeat > 1) {
    tex.repeat.set(opts.repeat, opts.repeat);
  }
  if (opts.anisotropy) {
    tex.anisotropy = opts.anisotropy;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export class AsyncResourceLoader {
  private worker: Worker | null = null;
  private taskIdSeq = 1;
  private pending = new Map<number, PendingTask<unknown>>();
  private arenaCache = new Map<ArenaId, PreparedArenaData>();
  private disposed = false;

  constructor() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./resourceWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (event: MessageEvent) => {
          const msg = event.data;
          if (!msg || typeof msg.id !== 'number') return;
          const task = this.pending.get(msg.id);
          if (!task) return;

          if (msg.type === 'progress') {
            task.onProgress?.(Number(msg.progress ?? 0));
            return;
          }

          this.pending.delete(msg.id);
          task.resolve(msg);
        };
        this.worker.onerror = () => {
          // Reject active worker tasks so callers seamlessly fall back
          for (const task of this.pending.values()) {
            task.reject(new Error('Resource worker error'));
          }
          this.pending.clear();
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
  }

  public async loadProceduralTextures(
    maxAniso: number,
    onProgress?: (ratio: number) => void
  ): Promise<ProceduralTexturePack> {
    if (!this.worker || this.disposed) {
      onProgress?.(0.5);
      const pack = buildProceduralTextures(maxAniso);
      onProgress?.(1);
      return pack;
    }

    try {
      const id = this.taskIdSeq++;
      const res = (await new Promise<Record<string, unknown>>((resolve, reject) => {
        this.pending.set(id, {
          resolve: resolve as (v: unknown) => void,
          reject,
          onProgress,
        });
        this.worker!.postMessage({ id, type: 'generateTextures' });
      })) as {
        textures: {
          floorAlbedo: RawTextureBuffer;
          floorBump: RawTextureBuffer;
          stoneAlbedo: RawTextureBuffer;
          stoneBump: RawTextureBuffer;
          crackedEmissive: RawTextureBuffer;
          crystalAlbedo: RawTextureBuffer;
          contactShadow: RawTextureBuffer;
          particleGlow: RawTextureBuffer;
        };
      };

      const t = res.textures;
      const floorAlbedo = makeDataTexture(t.floorAlbedo, {
        srgb: true,
        wrap: true,
        repeat: 9,
        anisotropy: maxAniso,
      });
      const floorBump = makeDataTexture(t.floorBump, {
        wrap: true,
        repeat: 9,
        anisotropy: maxAniso,
      });
      const stoneAlbedo = makeDataTexture(t.stoneAlbedo, {
        srgb: true,
        wrap: true,
        anisotropy: maxAniso,
      });
      const stoneBump = makeDataTexture(t.stoneBump, {
        wrap: true,
        anisotropy: maxAniso,
      });
      const crackedEmissive = makeDataTexture(t.crackedEmissive, {
        srgb: true,
        wrap: true,
      });
      const crystalAlbedo = makeDataTexture(t.crystalAlbedo, {
        srgb: true,
        anisotropy: maxAniso,
      });
      const contactShadow = makeDataTexture(t.contactShadow, {});
      const particleGlow = makeDataTexture(t.particleGlow, { srgb: true });

      return {
        floorAlbedo,
        floorBump,
        stoneAlbedo,
        stoneBump,
        crackedEmissive,
        crystalAlbedo,
        contactShadow,
        particleGlow,
        dispose: () => {
          floorAlbedo.dispose();
          floorBump.dispose();
          stoneAlbedo.dispose();
          stoneBump.dispose();
          crackedEmissive.dispose();
          crystalAlbedo.dispose();
          contactShadow.dispose();
          particleGlow.dispose();
        },
      };
    } catch {
      onProgress?.(1);
      return buildProceduralTextures(maxAniso);
    }
  }

  public async prepareArena(
    arenaId: ArenaId,
    onProgress?: (ratio: number) => void
  ): Promise<PreparedArenaData> {
    const cached = this.arenaCache.get(arenaId);
    if (cached) {
      onProgress?.(1);
      return {
        arenaId: cached.arenaId,
        blocks: cached.blocks.map((b) => ({ ...b })),
        cragCount: cached.cragCount,
        cragMatrices: cached.cragMatrices,
        cragColors: cached.cragColors,
      };
    }

    if (!this.worker || this.disposed) {
      onProgress?.(1);
      return {
        arenaId,
        blocks: createInitialArenaBlocks(arenaId),
        cragCount: 0,
        cragMatrices: new Float32Array(0),
        cragColors: new Float32Array(0),
      };
    }

    try {
      const id = this.taskIdSeq++;
      const res = (await new Promise<Record<string, unknown>>((resolve, reject) => {
        this.pending.set(id, {
          resolve: resolve as (v: unknown) => void,
          reject,
          onProgress,
        });
        this.worker!.postMessage({ id, type: 'prepareArena', arenaId });
      })) as {
        arenaId: ArenaId;
        blocks: DestructibleBlueprint[];
        cragCount: number;
        cragMatrices: ArrayBuffer;
        cragColors: ArrayBuffer;
      };

      const prepared: PreparedArenaData = {
        arenaId: res.arenaId,
        blocks: res.blocks,
        cragCount: res.cragCount,
        cragMatrices: new Float32Array(res.cragMatrices),
        cragColors: new Float32Array(res.cragColors),
      };
      this.arenaCache.set(arenaId, prepared);

      return {
        arenaId: prepared.arenaId,
        blocks: prepared.blocks.map((b) => ({ ...b })),
        cragCount: prepared.cragCount,
        cragMatrices: prepared.cragMatrices,
        cragColors: prepared.cragColors,
      };
    } catch {
      onProgress?.(1);
      return {
        arenaId,
        blocks: createInitialArenaBlocks(arenaId),
        cragCount: 0,
        cragMatrices: new Float32Array(0),
        cragColors: new Float32Array(0),
      };
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const task of this.pending.values()) {
      task.reject(new Error('Loader disposed'));
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.arenaCache.clear();
  }
}
