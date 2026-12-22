import * as THREE from 'three';
import { CELL_SIZE } from '../content/world/format';
import { GeometryBatch } from './GeometryBatch';
import type { TerrainMeshData } from './terrainMesh';

/** One cell's ground in the batch. */
export interface GroundTile {
  readonly cx: number;
  readonly cz: number;
  readonly res: number;
  /** Its place in the batch: a geometry and the instance that draws it, reused by the next cell of its size. */
  readonly slot: { geometry: number; instance: number };
}

/**
 * Room for the widest view (13 × 13 cells with its hysteresis ring) without growing: 26 fine cells
 * round the player, 40 at half that, the rest coarse. Vertices and indices per cell: terrainMesh.ts.
 */
const ROOM = { cells: 260, vertices: 240_000, indices: 1_350_000 };

/**
 * The ground of every loaded cell in one draw call. Each cell is culled by view on its own and drawn
 * nearest first. The cells of one resolution are all the same size, so a cell that leaves gives its
 * place in the buffers to the next one: a cell costs one small upload, whatever else is loaded.
 *
 * A cell stands at its south-west corner (its batching matrix), which is how the terrain shader finds
 * its fade in the horizon mask (TerrainChunk.ts).
 */
export class GroundBatch {
  readonly mesh: GeometryBatch;
  private readonly free = new Map<number, GroundTile['slot'][]>();
  private readonly at = new THREE.Matrix4();

  constructor(material: THREE.Material, room: { cells: number; vertices: number; indices: number } = ROOM) {
    this.mesh = new GeometryBatch(material, room.cells, room.vertices, room.indices);
    this.mesh.name = 'ground';
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    // After the props and bodies standing on it, which hide much of it.
    this.mesh.renderOrder = 1;
  }

  add(cx: number, cz: number, data: TerrainMeshData): GroundTile {
    const g = tileGeometry(data);
    let slot = this.free.get(data.res)?.pop();
    if (slot) this.mesh.setGeometryAt(slot.geometry, g);
    else {
      if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
      const geometry = this.mesh.put(g);
      slot = { geometry, instance: this.mesh.addInstance(geometry) };
    }
    this.mesh.setMatrixAt(slot.instance, this.at.makeTranslation(cx * CELL_SIZE, 0, cz * CELL_SIZE));
    this.mesh.setVisibleAt(slot.instance, true);
    return { cx, cz, res: data.res, slot };
  }

  remove(tile: GroundTile): void {
    this.mesh.setVisibleAt(tile.slot.instance, false);
    const list = this.free.get(tile.res);
    if (list) list.push(tile.slot);
    else this.free.set(tile.res, [tile.slot]);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.free.clear();
  }
}

/** The worker's arrays as a geometry, only to be copied into the batch: it never reaches the GPU itself. */
function tileGeometry(data: TerrainMeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
  g.setAttribute('wuv', new THREE.BufferAttribute(data.uv, 2));
  g.setAttribute('splat', new THREE.BufferAttribute(data.splat, 4, true));
  g.setIndex(new THREE.BufferAttribute(data.index, 1));
  // Bounds from the known extents, not a pass over every vertex.
  g.boundingBox = new THREE.Box3(new THREE.Vector3(0, data.minY, 0), new THREE.Vector3(CELL_SIZE, data.maxY, CELL_SIZE));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
