import * as THREE from 'three';

/** The GLB already includes the cut and emission. Add narrow mint highlights
 * that travel independently across its polished faces as it turns in play. */
export function polishEmerald(gem: THREE.Object3D): void {
  gem.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return;
    const material = obj.material;
    material.toneMapped = false;
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 eye = normalize(vViewPosition);
        vec3 reflected = reflect(-eye, normal);
        float grazing = pow(1.0 - clamp(dot(normal,eye),0.0,1.0), 3.0);
        float glint = pow(max(0.0, dot(reflected, normalize(vec3(-0.58,0.70,0.42)))), 74.0);
        float rim = pow(max(0.0, dot(reflected, normalize(vec3(0.83,-0.39,0.15)))), 48.0);
        outgoingLight += vec3(0.28,1.0,0.51) * (0.36*grazing + 0.68*glint + 0.27*rim);
        #include <opaque_fragment>
      `);
    };
  });
}
