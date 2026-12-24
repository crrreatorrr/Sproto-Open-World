import * as THREE from 'three';

/** The cloth's colour, and the hem's: where the cloth ends, at the neck, the wrists and the ankles. */
const CLOTH = new THREE.Color(0x7433cc);
const HEM = new THREE.Color(0xe8a020);

/** The bones the robe leaves bare. All four player bodies have them, with Mixamo's prefix or without. */
const BARE = /^(mixamorig:?)?(neck|head|(left|right)(hand|foot|toe))/i;
const HIPS = /^(mixamorig:?)?hips$/i;

/**
 * A plain multiply, as a staff's tint, turns the wizard's black cloth and the blue shirt black. So the
 * robe keeps the light and the dark that are painted there and gives them its own colour. `vColor`: how
 * much of the vertex is cloth, and how much is hem: both end in an edge, as cloth does.
 */
const TINT = /* glsl */ `
#include <map_fragment>
float robeShade = sqrt(max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b));
vec3 robeCloth = mix(vec3(${CLOTH.toArray().map((n) => n.toFixed(4)).join(', ')}), vec3(${HEM.toArray().map((n) => n.toFixed(4)).join(', ')}), smoothstep(0.5, 0.62, vColor.g));
diffuseColor.rgb = mix(diffuseColor.rgb, robeCloth * (0.48 + 0.95 * robeShade), smoothstep(0.35, 0.65, vColor.r));
`;

/** A body in its robe: the mesh as it was, and what the robe puts in its place. */
interface Dress {
  mesh: THREE.SkinnedMesh;
  bare: THREE.BufferGeometry;
  own: THREE.Material;
  robed: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  on: boolean;
}

/**
 * The Warlock Robe: a tint, as every robe of this game is, but only of what the player wears. How much
 * of it a vertex takes is how much the body's clothed bones hold it, so it fits every body with the
 * player's skeleton and moves with it. The geometry shares all its buffers with the bare one and adds
 * three bytes to a vertex: no second draw, no copy of the body, no picture.
 */
export class WarlockRobe {
  private dress: Dress | null = null;

  /** `compile`: makes an object's shaders before it is drawn. The robe is on once that is done. */
  constructor(private readonly compile: (o: THREE.Object3D) => Promise<void>) {}

  /** It is on the body now (QA). */
  get shown(): boolean {
    return this.dress?.on === true;
  }

  /** Dress the body under `root`. Called every frame: a body whose download was repeated is a new one. */
  update(root: THREE.Object3D): void {
    if (this.dress && under(this.dress.mesh, root)) return;
    this.takeOff();
    const mesh = bodyOf(root);
    if (!mesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    const bare = mesh.geometry, own = mesh.material;
    const dress: Dress = (this.dress = { mesh, bare, own, robed: robedGeometry(bare, mesh.skeleton.bones), material: tinted(own), on: false });
    const probe = new THREE.SkinnedMesh(dress.robed, dress.material);
    probe.bind(mesh.skeleton, mesh.bindMatrix);
    void this.compile(probe).catch(() => {}).then(() => {
      if (this.dress !== dress) return;
      mesh.geometry = dress.robed;
      mesh.material = dress.material;
      dress.on = true;
    });
  }

  /** Everything as it was before, the memory too. */
  takeOff(): void {
    const { dress } = this;
    if (!dress) return;
    this.dress = null;
    if (dress.on) {
      dress.mesh.geometry = dress.bare;
      dress.mesh.material = dress.own;
    }
    dress.material.dispose();
    // The shared buffers belong to the bare geometry: only the robe's own bytes go.
    dress.robed.setIndex(null);
    for (const name of Object.keys(dress.robed.attributes)) if (name !== 'color') dress.robed.deleteAttribute(name);
    dress.robed.dispose();
  }
}

function under(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = o; at; at = at.parent) if (at === root) return true;
  return false;
}

/** The skinned mesh with the player's skeleton. A stand-in for a body that did not load has none. */
function bodyOf(root: THREE.Object3D): THREE.SkinnedMesh | null {
  let found: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!found && m.isSkinnedMesh && m.geometry.getAttribute('skinWeight') && m.skeleton.bones.some((b) => HIPS.test(b.name))) found = m;
  });
  return found;
}

/** The body's own material with the robe's tint. What lights the body up (BodyGlow) and burns it away stays in charge of both. */
function tinted(own: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = own.clone();
  m.emissive = own.emissive;
  m.vertexColors = true;
  const before = own.onBeforeCompile, key = own.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(own, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', TINT).replace('#include <color_fragment>', '');
  };
  m.customProgramCacheKey = () => `${key}+robe`;
  return m;
}

function robedGeometry(bare: THREE.BufferGeometry, bones: readonly THREE.Bone[]): THREE.BufferGeometry {
  const robed = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(bare.attributes)) robed.setAttribute(name, attribute);
  robed.setIndex(bare.index);
  robed.boundingBox = bare.boundingBox;
  robed.boundingSphere = bare.boundingSphere;
  const cloth = bones.map((b) => !BARE.test(b.name));
  const joint = bare.getAttribute('skinIndex'), weight = bare.getAttribute('skinWeight');
  const share = new Uint8Array(joint.count * 3);
  for (let v = 0; v < joint.count; v++) {
    let held = 0, all = 0;
    for (let k = 0; k < 4; k++) {
      const w = weight.getComponent(v, k);
      all += w;
      if (cloth[joint.getComponent(v, k)]) held += w;
    }
    const on = all > 0 ? held / all : 0;
    share[v * 3] = 255 * THREE.MathUtils.smoothstep(on, 0.3, 0.45);
    share[v * 3 + 1] = 255 * (1 - THREE.MathUtils.smoothstep(on, 0.78, 0.92));
  }
  robed.setAttribute('color', new THREE.BufferAttribute(share, 3, true));
  return robed;
}
