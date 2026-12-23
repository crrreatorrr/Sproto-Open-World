import * as THREE from 'three';
import { patchSpringWater } from './Water';

/** The polished glass and falls share one draw with the pool. In the surface
 * UV band, the lens is separated from the pool by height (metres). Its vertical
 * coordinate runs down from the crown. Keep the normal spring spray and jets. */
export function patchAuroraWater(material: THREE.Material): void {
  if (material.userData.auroraWater) return;
  patchSpringWater(material);
  material.userData.auroraWater = true;
  const spring = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    spring.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
  if (vSpringUv.x < 0.25 && vSpringPoint.y > 2.7) {
    vec3 posLens = vSpringPoint;
    float lon = atan(posLens.z, posLens.x);
    float hLens = posLens.y - 5.07;
    float phase = lon * 2.0 + 0.31 * uWaterTime;
    float curl = hLens - 0.82*sin(phase) - 0.17*sin(phase*2.0+0.7*uWaterTime);
    float curtain = min(abs(curl-0.74),abs(curl+0.73));
    float fold = 0.5+0.5*sin(41.0*lon + 0.8*hLens + 0.6*sin(15.0*lon + uWaterTime));
    float ribbon = exp(-curtain*6.8);
    float veil = exp(-2.8*curtain) * (0.13+0.44*fold);
    vec3 lightLens = mix(vec3(0.001,0.006,0.086), vec3(0.003,0.094,0.69),
      0.44-0.15*hLens+0.16*sin(7.0*lon+0.9*hLens));
    lightLens += vec3(0.0,0.53,0.47)*veil + vec3(0.025,1.52,0.18)*ribbon;
    lightLens += vec3(0.39,0.82,0.11)*smoothstep(0.52,1.0,ribbon);

    // Water follows great circles down the glass. The moving dashes accelerate
    // towards the widest part, where they join the separate falling strands.
    float pathLens = 36.0*lon+0.39*sin(4.0*hLens+7.0*lon+uWaterTime);
    float streak = smoothstep(0.91,1.0,cos(pathLens));
    float drops = smoothstep(0.50,1.0,sin(54.0*vSpringUv.y-12.0*uWaterTime+sin(11.0*lon)*7.0));
    float fleck = smoothstep(0.968,1.0,sin(77.0*lon+sin(hLens*7.0)))
                * smoothstep(0.94,1.0,sin(31.0*hLens+10.0*uWaterTime+sin(23.0*lon)));
    float rim = pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),3.5);
    outgoingLight = lightLens + vec3(0.62,0.88,1.0)*(0.63*rim + fleck*2.4
        + streak*(0.12+0.99*drops)*smoothstep(-1.4,0.35,hLens)) + outgoingLight*0.031;
  } else if (vSpringUv.x < 0.25) {
    vec2 pool = vSpringPoint.xz;
    float cells = sin(9.0*pool.x + sin(6.0*pool.y+uWaterTime)) +
                  sin(11.0*pool.y+sin(6.0*pool.x-uWaterTime));
    outgoingLight += vec3(0.12,0.51,0.7)*exp(-10.0*abs(cells));
    outgoingLight += vec3(0.0,0.31,0.29)*exp(-3.1*abs(length(pool)-1.36));
  }
  #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'aurora-lens-v1';
}
