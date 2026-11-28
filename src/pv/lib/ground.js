// The ground under the grass: soil up close, with the shade of what stands on it, the straw of what was mown and
// the ash of what burnt; far off, where no blades are drawn, it takes the colour of the grass itself.
import * as THREE from 'three';
import { COMMON, FIRE_RAMP, LEAF_LIGHT } from './glsl.js';

const vertex = /* glsl */ `
${COMMON}
uniform vec2 uGroundOrigin;
out vec3 vWorld;
out vec3 vNormal;
void main() {
  vec2 xz = uGroundOrigin + position.xz;
  float h = groundAt(xz);
  vNormal = normalize(vec3(groundAt(xz - vec2(1.0, 0.0)) - groundAt(xz + vec2(1.0, 0.0)), 2.0, groundAt(xz - vec2(0.0, 1.0)) - groundAt(xz + vec2(0.0, 1.0))));
  vWorld = vec3(xz.x, h, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const fragment = /* glsl */ `
${COMMON}
${LEAF_LIGHT}
${FIRE_RAMP}
layout(location = 0) out vec4 outC;
uniform sampler2D tSoil;
uniform sampler2D tSoilN;
uniform sampler2D tDirt;
uniform sampler2D tDirtN;
uniform float uHeight;
in vec3 vWorld;
in vec3 vNormal;

void main() {
  vec2 uvE = extentUv(vWorld.xz);
  float dist = distance(vWorld, uCamPos);
  // Beyond the 450m toroidal near-map, synthesize natural meadow/field/forest map values cleanly!
  vec4 m = dist < 440.0 ? texture(tMap, uvE) : vec4(0.22, 1.0, 0.0, 0.25);
  vec2 suv = stateUv(vWorld.xz);
  vec4 st = dist < 115.0 ? texture(tState, suv) : vec4(0.5, 0.5, 1.0, 1.0);
  vec4 fr = vec4(0.0);
  vec3 V = normalize(uCamPos - vWorld);

  // two sizes of the same soil, mixed by a slow noise, so no repeat shows
  vec2 u1 = vWorld.xz / 1.9;
  vec2 u2 = vWorld.xz.yx / 5.7 + 0.37;
  float blend = smoothstep(0.3, 0.7, texture(tNoise, vWorld.xz / 11.0).a);
  vec3 soil = mix(texture(tSoil, u1).rgb, texture(tSoil, u2).rgb, 0.3 + 0.4 * blend) * 0.85;
  vec3 dirt = mix(texture(tDirt, u1 * 0.8).rgb, texture(tDirt, u2).rgb, 0.3 + 0.4 * blend);
  float bare = 1.0 - smoothstep(0.12, 0.5, m.g + (texture(tNoise, vWorld.xz / 2.3).r - 0.5) * 0.2);
  vec3 albedo = mix(soil, vec3(0.5, 0.43, 0.27) * (0.85 + 0.3 * texture(tStrokes, vWorld.xz / 9.0).r), bare);
  vec3 nt = mix(texture(tSoilN, u1).xyz, texture(tDirtN, u1 * 0.8).xyz, bare) * 2.0 - 1.0;
  float detail = 1.0 - smoothstep(12.0, 40.0, dist);
  vec3 N = normalize(vNormal + vec3(nt.x, 0.0, nt.y) * 0.2 * detail);
  albedo *= mix(1.0, 0.5, m.b);

  float charred = smoothstep(0.1, 0.8, fr.g);
  float standing = m.g * smoothstep(0.05, 0.3, st.b) * (1.0 - charred);
  float mown = m.g * (1.0 - smoothstep(0.08, 0.3, st.b)) * (1.0 - charred);
  // under the grass the soil is mostly hidden: last year's dead blades lie on it, and low green things grow between
  float under = texture(tNoise, vWorld.xz / 0.37).r;
  float low = texture(tNoise, vWorld.xz / 1.1 + 0.6).b;
  vec3 litter = mix(vec3(0.026, 0.085, 0.03), vec3(0.018, 0.06, 0.034), smoothstep(0.4, 0.62, low)) * (0.7 + 0.6 * under);
  albedo = mix(albedo, litter, m.g * (1.0 - bare));
  // mown, it is a mat of stubble and clippings
  albedo = mix(albedo, mix(vec3(0.075, 0.105, 0.028), vec3(0.2, 0.17, 0.07), smoothstep(0.3, 0.7, m.r)) * (0.7 + 0.6 * texture(tNoise, vWorld.xz / 0.7).b), mown * 0.82);
  float fleck = hash12(floor(vWorld.xz * 70.0));
  float ashN = texture(tNoise, vWorld.xz / 3.7).g * 0.6 + texture(tNoise, vWorld.xz.yx / 0.83 + 0.3).a * 0.4;
  vec3 ash = mix(vec3(0.010, 0.009, 0.009), vec3(0.12, 0.115, 0.11), smoothstep(0.42, 0.72, ashN) * 0.5 + step(0.975, fleck) * 0.5);
  albedo = mix(albedo, ash, charred);

  float cloud = cloudAt(vWorld.xz);
  float glow = texture(tGlow, suv).g + lampAt(vWorld) * mix(1.0, 0.35, standing);
  float shade = mix(1.0, 0.3, standing);
  vec3 c = albedo * (uSunColor * cloud * max(dot(N, uSunDir), 0.0) * shade + mix(uBounceColor, uSkyColor, N.y * 0.5 + 0.5) * mix(1.0, 0.4, standing));
  c += albedo * uFireColor * glow;
  // embers left in the ash, and the ground lit from just above while it burns
  // a few points of it still glow, each round, each breathing in its own time
  vec2 sp = vWorld.xz * 38.0;
  vec2 sc = floor(sp);
  float sr = hash12(sc);
  vec2 off = sp - sc - 0.5 - (vec2(hash12(sc + 3.0), hash12(sc + 5.0)) - 0.5) * 0.5;
  float spark = step(0.955, sr) * exp(-dot(off, off) * 22.0) * (0.35 + 0.65 * sin(uTime * (1.0 + 2.5 * hash12(sc + 7.0)) + sr * 60.0)) * detail;
  c += vec3(2.2, 0.42, 0.03) * fr.b * (max(spark, 0.0) * 2.4 + 0.025);
  c += fireRamp(0.55) * fr.r * 0.5;

  // beyond the last blades the ground is the grass
  float farK = max(m.g, 0.88 * smoothstep(50.0, 200.0, dist)) * (1.0 - charred);
  if (farK > 0.0) {
    float gust = gustAt(vWorld.xz);
    float U = uWind.z;
    float dry = smoothstep(0.3, 0.7, m.r) * (1.0 - 0.5 * m.b);
    float rel = slopeRel(mix(landNormal(vWorld.xz), normalize(vNormal), smoothstep(400.0, 485.0, dist)));
    vec3 g = meadowGreen(0.6 + 0.1 * gust * min(U / 6.0, 1.0) + (rel - 0.5) * mix(0.6, 0.4, smoothstep(150.0, 450.0, dist))) * mix(vec3(1.0), meadowTint(vWorld.xz), 0.5 * (1.0 - smoothstep(40.0, 110.0, dist)));
    g = mix(g, vec3(0.44, 0.47, 0.17), dry * 0.45);
    // seen from off, a meadow is not one green: darker tufts stand in it, and where flowers grow it is dusted
    // with their colour
    float tuft = texture(tNoise, vWorld.xz / 3.1).g * 0.6 + texture(tNoise, vWorld.xz / 0.83 + 0.2).r * 0.4;
    g *= mix(1.0, 0.76, smoothstep(0.52, 0.62, tuft) * smoothstep(9.0, 30.0, dist) * (1.0 - smoothstep(50.0, 130.0, dist)));
    float drift = smoothstep(0.42, 0.7, texture(tNoise, vWorld.xz / 23.0).g);
    float away = smoothstep(30.0, 110.0, dist);
    float dust = m.a * (0.16 + 0.84 * drift) * smoothstep(0.5, 0.62, mix(texture(tNoise, vWorld.xz / 0.6).a, 0.54, away) + 0.2 * drift);
    float kn = texture(tWhite, vWorld.xz / (7.0 * 256.0)).r * 3.999;
    vec3 heads = kn < 1.0 ? vec3(0.8, 0.8, 0.74) : kn < 2.0 ? vec3(0.85, 0.62, 0.02) : kn < 3.0 ? vec3(0.86, 0.34, 0.55) : vec3(0.93, 0.88, 0.8);
    heads = mix(heads, vec3(0.88, 0.76, 0.7), smoothstep(60.0, 180.0, dist));
    g = mix(g, heads, dust * 0.5 * smoothstep(20.0, 34.0, dist) * (1.0 - smoothstep(80.0, 170.0, dist)));

    // Infinite procedural pastoral patchwork fields, hedgerows & dark forest masses across the far valley (> 220m)
    float farPlain = smoothstep(220.0, 480.0, dist);
    if (farPlain > 0.001) {
      vec2 warp = (texture(tNoiseHi, vWorld.xz / 680.0 + 0.31).rg - 0.5) * 1.1;
      vec3 cell = paintCells(vWorld.xz / 155.0 + warp);
      float fieldMask = smoothstep(0.44, 0.62, texture(tNoiseHi, vWorld.xz / 1350.0 + 0.13).r) * (1.0 - smoothstep(8.0, 26.0, abs(vWorld.y)));
      vec3 crop = cell.y < 0.34
        ? meadowGreen(0.74) * vec3(1.12, 1.06, 0.82)
        : cell.y < 0.64
          ? meadowGreen(0.48) * vec3(0.88, 0.98, 0.94)
          : mix(vec3(0.42, 0.39, 0.16), meadowGreen(0.62), uSeason.z * 0.85);
      // Dark blue-green hedgerow lines bordering the patchwork fields
      float hedge = (1.0 - smoothstep(0.018, 0.055, cell.x)) * step(0.32, cell.z);
      crop = mix(crop, mix(vec3(0.035, 0.15, 0.075), vec3(0.36, 0.46, 0.62), uSeason.z * 0.75), hedge * 0.82);
      g = mix(g, crop, farPlain * fieldMask * 0.78);

      // Ragged dark forest floor masses on distant slopes
      float woodsNoise = texture(tNoiseHi, vWorld.xz / 920.0 + 0.57).b * 0.68 + texture(tNoiseHi, vWorld.xz / 190.0 + 0.21).r * 0.32;
      float woods = smoothstep(0.54, 0.68, woodsNoise) * smoothstep(320.0, 680.0, dist);
      vec3 forestFloor = mix(vec3(0.03, 0.14, 0.075), vec3(0.06, 0.20, 0.085), texture(tNoiseHi, vWorld.xz / 55.0).g);
      if (uSeason.y > 0.01) forestFloor = mix(forestFloor, vec3(0.18, 0.09, 0.05), uSeason.y * 0.65);
      if (uSeason.z > 0.01) forestFloor = mix(forestFloor, vec3(0.38, 0.50, 0.68), uSeason.z * 0.72);
      g = mix(g, forestFloor, woods * 0.85);
    }

    g = paintGround(g, vWorld.xz, dist, 0.0);
    float sx = strokeCoord(vWorld);
    g = landStrokes(g, vWorld.xz, dist, sx, fwidth(sx));
    float sy = strokeCoord2(vWorld.xz);
    g = landStrokes(g, vWorld.xz, dist, sy, fwidth(sy));
    g = mix(g, mix(vec3(0.1, 0.14, 0.035), vec3(0.24, 0.2, 0.085), dry), mown / max(m.g, 1e-3) * 0.8);
    vec3 lit = g * meadowLight(cloud * slopeSun(rel)) + g * uFireColor * glow * 0.5;

    // Winding sky-mirroring distant river ribbons across low plains (> 460m)
    if (dist > 440.0) {
      float rCurve = 240.0 * sin(vWorld.z * 0.0017 + 0.8) + 95.0 * cos(vWorld.z * 0.0043 - 1.1);
      float rd = abs(mod(vWorld.x - rCurve + 900.0, 1800.0) - 900.0);
      float rWidth = 14.0 + 7.0 * texture(tNoiseHi, vWorld.xz / 420.0).g;
      float rMask = (1.0 - smoothstep(rWidth - 2.5, rWidth + 2.0, rd)) * smoothstep(450.0, 680.0, dist) * (1.0 - smoothstep(4.0, 14.0, vWorld.y));
      if (rMask > 0.005) {
        vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
        vec3 rMirror = mix(uFogColor * 1.06, uSkyColor * 1.45, smoothstep(0.0, 0.5, R.y)) + uSunColor * pow(max(dot(R, uSunDir), 0.0), 90.0) * 0.45;
        lit = mix(lit, rMirror, rMask * 0.9);
      }
    }

    // nearer, between the blades that are drawn, it is the dim green under them
    c = mix(c, lit * mix(0.78, 1.0, smoothstep(8.0, 60.0, dist)), farK);
  }
  outC = vec4(applyFog(c, vWorld), mix(1.0, 0.4, smoothstep(120.0, 200.0, dist)));
}
`;

/** A square grid whose cells are 1 m near the middle and grow outwards, so one mesh reaches the 6.5 km horizon. */
function warpedGrid(inner = 84, outer = 92, growth = 1.068) {
  const line = [0];
  for (let i = 1; i <= inner; i++) line.push(i);
  let step = 1;
  for (let i = 0; i < outer; i++) {
    step *= growth;
    line.push(line[line.length - 1] + step);
  }
  const coords = [...line.slice(1).reverse().map((v) => -v), ...line];
  const n = coords.length;
  const positions = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      positions[(i + j * n) * 3] = coords[i];
      positions[(i + j * n) * 3 + 2] = coords[j];
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = i + j * n;
      indices[k++] = a;
      indices[k++] = a + n;
      indices[k++] = a + 1;
      indices[k++] = a + 1;
      indices[k++] = a + n;
      indices[k++] = a + n + 1;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

export function createGround(shared, textures, { height = 0.52, extentMin, texel }) {
  const uniforms = {
    ...shared,
    uGroundOrigin: { value: new THREE.Vector2() },
    tSoil: { value: textures.soil },
    tSoilN: { value: textures.soilNormal },
    tDirt: { value: textures.dirt },
    tDirtN: { value: textures.dirtNormal },
    uHeight: { value: height },
  };
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms });
  const mesh = new THREE.Mesh(warpedGrid(), material);
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    /** Keeps the fine middle of the grid under the camera, its vertices on the height map's texel centres. */
    follow(x, z) {
      uniforms.uGroundOrigin.value.set(
        extentMin[0] + (Math.floor((x - extentMin[0]) / texel) + 0.5) * texel,
        extentMin[1] + (Math.floor((z - extentMin[1]) / texel) + 0.5) * texel,
      );
    },
  };
}

/** Procedural warm painted soil & footpath earth textures (replaces Git-LFS external JPGs cleanly). */
export function flatTextures() {
  const makeAlbedo = (r0, g0, b0, seed) => {
    const sz = 128;
    const data = new Uint8Array(sz * sz * 4);
    let s = seed >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < sz * sz; i++) {
      const v = 0.86 + rnd() * 0.28;
      data[i * 4] = Math.min(255, Math.round(r0 * v));
      data[i * 4 + 1] = Math.min(255, Math.round(g0 * v));
      data[i * 4 + 2] = Math.min(255, Math.round(b0 * v));
      data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, sz, sz);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const oneNormal = () => {
    const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  };
  return {
    soil: makeAlbedo(74, 52, 36, 101),
    soilNormal: oneNormal(),
    dirt: makeAlbedo(132, 110, 78, 202),
    dirtNormal: oneNormal()
  };
}

/** The CC0 ground pictures in `base` (ambientCG's Ground048 and Ground103), set up to repeat. */
export async function loadGroundTextures(renderer, base = './textures/') {
  const loader = new THREE.TextureLoader();
  const load = async (file, srgb) => {
    const t = await loader.loadAsync(base + file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [soil, soilNormal, dirt, dirtNormal] = await Promise.all([load('Ground048_Color.jpg', true), load('Ground048_NormalGL.jpg'), load('Ground103_Color.jpg', true), load('Ground103_NormalGL.jpg')]);
  return { soil, soilNormal, dirt, dirtNormal };
}
