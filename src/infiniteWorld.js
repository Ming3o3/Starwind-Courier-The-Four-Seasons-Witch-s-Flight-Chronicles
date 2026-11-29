import * as THREE from 'three';
import { COMMON } from './pv/lib/index.js';
import { createBuildingMaterial } from './pv/valley/village.js';

const TAU = Math.PI * 2;
const V3 = THREE.Vector3;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Exact deterministic macro terrain shared identically with GLSL `farGroundAt(xz)` in `src/pv/lib/glsl.js`!
 * At (0, 0), cos(-0.35)*cos(-0.25)*24 + sin(1.1)*15 + cos(-0.65)*8.5 ≈ +42.5m hilltop shoulder overlooking a broad valley!
 */
export function macroTerrainAt(x, z) {
  return (
    24.0 * Math.cos(x * 0.0021 - 0.35) * Math.cos(z * 0.0019 - 0.25) +
    15.0 * Math.sin(x * 0.0043 - z * 0.0037 + 1.1) +
    8.5  * Math.cos(x * 0.0081 + z * 0.0089 - 0.65) +
    3.8  * Math.sin(x * 0.019 + 1.5) * Math.sin(z * 0.017 + 0.4) +
    1.6  * Math.cos(x * 0.046 - z * 0.041)
  );
}

export const BIOMES_META = {
  meadow: { id: 'meadow', label: '牧风花海谷', short: '花海风车', en: 'WINDMILL MEADOW' },
  town:   { id: 'town',   label: '科里科红顶镇', short: '红顶古镇', en: 'KORIKO TOWN' },
  lakes:  { id: 'lakes',  label: '澄镜花畔群湖', short: '澄镜群湖', en: 'MIRROR LAKES' },
  forest: { id: 'forest', label: '森罗古木幽谷', short: '古木幽谷', en: 'ANCIENT WOODS' },
  canyon: { id: 'canyon', label: '暮金巨石峡谷', short: '巨石峡谷', en: 'MONOLITH GORGE' },
};

function lakeRimFactor(ang, phase) {
  return 1.0 + 0.18 * Math.sin(ang * 3.0 + phase) + 0.11 * Math.cos(ang * 5.0 - phase * 1.6) + 0.08 * Math.sin(ang * 2.0 + phase * 0.7);
}

export const BIOME_KEYS = Object.keys(BIOMES_META);

// ============================================================================
// 1. Authentic `painted-valley` Procedural Art Factories (Trees, Stones, Houses, Water, FarWoods)
// ============================================================================

function createLeafTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  const random = mulberry(77);

  // Cohesive central gouache foliage cluster so mipmaps stay solid & plush without sub-pixel sparkle!
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + random() * 0.4;
    const d = random() * 44;
    const r = 34 + random() * 20;
    g.fillStyle = `rgb(${145 + Math.floor(random() * 95)},255,0)`;
    g.beginPath();
    g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r, 0, TAU);
    g.fill();
  }

  const leaf = (x, y, angle, len) => {
    const wid = len * (0.44 + random() * 0.18);
    g.fillStyle = `rgb(${135 + Math.floor(random() * 120)},255,0)`;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(-len * 0.05, -wid, len / 2, 0);
    g.quadraticCurveTo(-len * 0.05, wid, -len / 2, 0);
    g.fill();
    g.restore();
  };
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU * 2 + random() * 0.5;
    const d = 30 + random() * 68;
    leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (random() - 0.5) * 1.1, 36 + random() * 24);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function growTreeGeometry(seed, o) {
  const random = mulberry(seed);
  const tubes = [];
  const clumps = [];
  const lean = random() * TAU;
  const top = new V3(Math.cos(lean) * o.trunk * 0.1, o.trunk, Math.sin(lean) * o.trunk * 0.1);
  tubes.push({
    pts: [new V3(0, -0.8, 0), new V3(Math.cos(lean + 1) * o.girth * 0.25, o.trunk * 0.45, Math.sin(lean + 1) * o.girth * 0.25), top],
    r0: o.girth,
    r1: o.girth * 0.74,
    sides: 12,
    root: true,
  });
  const crownY = o.trunk + o.rise * 0.42;
  const full = lean + 2 + random() * 2;
  const reach = (a) => o.crown * (0.82 + 0.26 * Math.cos(a - full) + 0.1 * Math.sin(a * 3 + seed));
  for (let i = 0; i < o.limbs; i++) {
    const a = ((i + 0.15 + random() * 0.7) / o.limbs) * TAU;
    const elev = 0.38 + random() * 0.62;
    const len = reach(a) * (0.62 + 0.26 * random());
    const dir = new V3(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev));
    const side = new V3(-Math.sin(a), 0, Math.cos(a));
    const bend = (random() - 0.5) * len * 0.3;
    const mid = top.clone().addScaledVector(dir, len * 0.5).addScaledVector(side, bend).add(new V3(0, -len * 0.07, 0));
    const end = top.clone().addScaledVector(dir, len).addScaledVector(side, bend * 0.4).add(new V3(0, len * 0.14, 0));
    const q1 = top.clone().lerp(mid, 0.5).add(new V3((random() - 0.5) * len * 0.12, len * 0.05, (random() - 0.5) * len * 0.12));
    const q3 = mid.clone().lerp(end, 0.5).add(new V3((random() - 0.5) * len * 0.14, -len * 0.04, (random() - 0.5) * len * 0.14));
    const limb = new THREE.CatmullRomCurve3([top.clone().add(new V3(0, -o.girth * 0.5, 0)), q1, mid, q3, end]);
    tubes.push({ curve: limb, r0: o.girth * (0.36 + 0.12 * random()), r1: o.girth * 0.1, sides: 8 });
    clumps.push({ c: end, r: o.clump * (0.85 + 0.4 * random()) });
    const boughs = 2 + (random() < 0.5 ? 1 : 0);
    for (let j = 0; j < boughs; j++) {
      const from = limb.getPoint(0.4 + 0.45 * random());
      const a2 = a + (random() - 0.5) * 2.2;
      const e2 = 0.25 + random() * 0.85;
      const l2 = len * (0.34 + 0.26 * random());
      const d2 = new V3(Math.cos(a2) * Math.cos(e2), Math.sin(e2), Math.sin(a2) * Math.cos(e2));
      const end2 = from.clone().addScaledVector(d2, l2);
      const mid2 = from.clone().addScaledVector(d2, l2 * 0.5).add(new V3((random() - 0.5) * l2 * 0.2, l2 * 0.06, (random() - 0.5) * l2 * 0.2));
      tubes.push({ pts: [from, mid2, end2], r0: o.girth * 0.13, r1: o.girth * 0.035, sides: 6 });
      clumps.push({ c: end2, r: o.clump * (0.75 + 0.45 * random()) });
    }
  }
  for (let i = 0; i < o.fill; i++) {
    const a = random() * TAU;
    const up = Math.min(0.96, -0.3 + 1.3 * random());
    const ring = Math.sqrt(1 - up * up);
    const r = reach(a) * 0.8;
    clumps.push({ c: new V3(Math.cos(a) * ring * r, crownY + up * o.rise * 0.5, Math.sin(a) * ring * r), r: o.clump * (0.8 + 0.5 * random()) });
  }

  const pos = [], nor = [], bark = [], idx = [];
  for (const tube of tubes) {
    const curve = tube.curve ?? new THREE.CatmullRomCurve3(tube.pts);
    const rows = tube.root ? 12 : 8;
    const frames = curve.computeFrenetFrames(rows, false);
    const first = pos.length / 3;
    const phase = random() * TAU;
    const along = curve.getLength();
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const p = curve.getPoint(t);
      for (let i = 0; i <= tube.sides; i++) {
        const a = (i / tube.sides) * TAU;
        let r = tube.r0 + (tube.r1 - tube.r0) * t;
        if (tube.root) r *= 1 + 1.15 * Math.exp(-t * 7.5) * (0.62 + 0.38 * Math.sin(a * 5 + phase) * Math.sin(a * 2 + 1)) + 0.07 * Math.sin(a * 3 + t * 6 + phase);
        const n = frames.normals[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[j], Math.sin(a));
        pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        nor.push(n.x, n.y, n.z);
        bark.push(i / tube.sides, t * along);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < tube.sides; i++) {
        const a = first + j * (tube.sides + 1) + i;
        const b = a + tube.sides + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wood.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  wood.setAttribute('aBark', new THREE.Float32BufferAttribute(bark, 2));
  wood.setIndex(idx);

  const lp = [], luv = [], lball = [], lrand = [], lidx = [];
  const cp = [], cball = [], crand = [];
  const ico = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  const centre = new V3(0, crownY, 0);
  const x = new V3(), y = new V3(), n = new V3();
  for (const clump of clumps) {
    const phase = random();
    {
      const e = Math.hypot((clump.c.x - centre.x) / o.crown, (clump.c.y - centre.y) / (o.rise * 0.5), (clump.c.z - centre.z) / o.crown);
      const low = THREE.MathUtils.smoothstep((clump.c.y - centre.y) / (o.rise * 0.5), -0.9, 0.2);
      const open = THREE.MathUtils.clamp((0.22 + 0.78 * THREE.MathUtils.smoothstep(e, 0.4, 0.95)) * (0.55 + 0.45 * low), 0, 1);
      const tone = random();
      const r = clump.r * 0.7;
      for (let i = 0; i < ico.count; i++) {
        const nx = ico.getX(i), ny = ico.getY(i), nz = ico.getZ(i);
        const k = r * (0.9 + 0.2 * Math.sin(nx * 5 + phase * 9) * Math.sin(nz * 4 + ny * 3));
        cp.push(clump.c.x + nx * k, clump.c.y + ny * k * 0.82, clump.c.z + nz * k);
        cball.push(nx, ny, nz);
        crand.push(tone, phase, open, clump.c.y);
      }
    }
    for (let k = 0; k < o.cards; k++) {
      const up = 1 - (2 * (k + 0.5)) / o.cards;
      const ring = Math.sqrt(1 - up * up);
      const a = k * 2.39996 + phase * TAU;
      const dir = new V3(Math.cos(a) * ring, up, Math.sin(a) * ring).add(new V3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.5)).normalize();
      const at = clump.c.clone().addScaledVector(dir, clump.r * (0.62 + 0.42 * random()));
      n.copy(dir).add(new V3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.1)).normalize();
      x.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(n).normalize();
      y.crossVectors(n, x);
      const size = o.spray * (0.75 + 0.6 * random());
      const first = lp.length / 3;
      const e = Math.hypot((at.x - centre.x) / o.crown, (at.y - centre.y) / (o.rise * 0.5), (at.z - centre.z) / o.crown);
      const low = THREE.MathUtils.smoothstep((at.y - centre.y) / (o.rise * 0.5), -0.9, 0.2);
      const open = THREE.MathUtils.clamp((0.22 + 0.78 * THREE.MathUtils.smoothstep(e, 0.4, 0.95)) * (0.55 + 0.45 * low), 0, 1);
      const tone = random();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        lp.push(at.x + (x.x * sx + y.x * sy) * size * 0.5, at.y + (x.y * sx + y.y * sy) * size * 0.5, at.z + (x.z * sx + y.z * sy) * size * 0.5);
        luv.push(sx * 0.5 + 0.5, sy * 0.5 + 0.5);
        lball.push(dir.x, dir.y, dir.z);
        lrand.push(tone, phase, open, at.y);
      }
      lidx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
  leaves.setAttribute('aBall', new THREE.Float32BufferAttribute(lball, 3));
  leaves.setAttribute('aRand', new THREE.Float32BufferAttribute(lrand, 4));
  leaves.setIndex(lidx);

  const core = new THREE.BufferGeometry();
  core.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  core.setAttribute('aBall', new THREE.Float32BufferAttribute(cball, 3));
  core.setAttribute('aRand', new THREE.Float32BufferAttribute(crand, 4));
  return { wood, leaves, core, crown: o.crown, crownY, height: o.trunk + o.rise };
}

function createTreeMaterials(field, isMobile = false) {
  const leafTex = createLeafTexture();
  const leafVertex = /* glsl */ `
    ${COMMON}
    in vec3 aBall;
    in vec4 aRand;
    out vec2 vUv;
    out vec3 vWorld;
    out vec3 vBall;
    out vec3 vRand;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vBall = normalize(mat3(m) * aBall);
      float gust = gustAt(w.xz);
      float U = uWind.z;
      float high = smoothstep(1.0, 9.0, aRand.w);
      float sway = sin(uTime * (0.9 + 0.5 * aRand.y) + aRand.y * 37.0);
      w.xz += uWind.xy * (U * (0.012 + 0.05 * gust) + sway * 0.012 * U) * high;
      w.xyz += vBall * sin(uTime * (2.6 + 2.0 * aRand.x) + aRand.x * 61.0) * 0.004 * U * (0.4 + gust);
      vWorld = w.xyz;
      vUv = uv;
      vRand = aRand.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
  const leafFragment = /* glsl */ `
    ${COMMON}
    layout(location = 0) out vec4 outC;
    uniform sampler2D tLeaf;
    uniform float uUseA2C;
    in vec2 vUv;
    in vec3 vWorld;
    in vec3 vBall;
    in vec3 vRand;
    void main() {
      float dist = distance(vWorld, uCamPos);
      vec4 leaf = texture(tLeaf, vUv);
      float cut = mix(0.44, 0.22, smoothstep(16.0, 90.0, dist));
      float outAlpha = 0.5;
      if (uUseA2C > 0.5) {
        float a = clamp((leaf.g - cut) / max(fwidth(leaf.g), 1e-4) + 0.5, 0.0, 1.0);
        if (a < 0.28) discard;
        outAlpha = a;
      } else {
        if (leaf.g < cut) discard;
      }
      vec3 N = normalize(vBall);
      vec3 V = normalize(uCamPos - vWorld);
      float tone = dot(N, uSunDir) * 0.5 + 0.5;
      float fine = 1.0 - smoothstep(12.0, 46.0, dist);
      tone = tone * mix(0.5, 1.0, vRand.z) + ((vRand.x - 0.5) * 0.34 + (leaf.r / max(leaf.g, 0.1) - 0.75) * 0.38) * fine;
      vec3 col = mix(vec3(0.014, 0.1, 0.1), vec3(0.035, 0.2, 0.12), smoothstep(0.3, 0.42, tone));
      col = mix(col, vec3(0.1, 0.36, 0.12), smoothstep(0.56, 0.68, tone));
      col = mix(col, vec3(0.3, 0.56, 0.15), smoothstep(0.84, 0.92, tone));
      float treeVar = fract(vRand.y * 17.31);
      if (uSeason.x > 0.01 && treeVar < 0.48) {
        vec3 sak = mix(vec3(0.24, 0.10, 0.20), vec3(0.56, 0.24, 0.36), smoothstep(0.28, 0.42, tone));
        sak = mix(sak, vec3(0.88, 0.50, 0.62), smoothstep(0.54, 0.68, tone));
        sak = mix(sak, vec3(1.05, 0.78, 0.84), smoothstep(0.80, 0.90, tone));
        col = mix(col, sak, uSeason.x);
      }
      if (uSeason.y > 0.01) {
        bool crimson = treeVar < 0.46;
        vec3 aut = crimson
          ? mix(vec3(0.14, 0.04, 0.08), vec3(0.45, 0.10, 0.07), smoothstep(0.3, 0.44, tone))
          : mix(vec3(0.16, 0.11, 0.04), vec3(0.48, 0.30, 0.05), smoothstep(0.3, 0.44, tone));
        aut = mix(aut, crimson ? vec3(0.76, 0.20, 0.08) : vec3(0.80, 0.56, 0.08), smoothstep(0.56, 0.68, tone));
        aut = mix(aut, crimson ? vec3(0.96, 0.36, 0.12) : vec3(0.98, 0.78, 0.16), smoothstep(0.82, 0.92, tone));
        col = mix(col, aut, uSeason.y * (treeVar < 0.82 ? 1.0 : 0.35));
      }
      if (uSeason.z > 0.01) {
        float snowCap = smoothstep(0.05, 0.42, N.y + (vRand.x - 0.5) * 0.25) * uSeason.z;
        vec3 snowCol = mix(vec3(0.36, 0.50, 0.70), vec3(0.96, 0.98, 1.02), smoothstep(0.48, 0.66, tone));
        col = mix(col, snowCol, snowCap * 0.92);
      }
      float cloud = cloudAt(vWorld.xz + uSunDir.xz * 30.0);
      vec3 light = uSkyColor * 0.9 + uSunColor * (0.2 + 0.16 * smoothstep(0.5, 0.9, tone)) * mix(0.45, 1.0, clamp((cloud - 0.5) * 2.0, 0.0, 1.0));
      float through = pow(max(dot(-V, uSunDir), 0.0), 2.0);
      col = col * light + vec3(0.3, 0.5, 0.05) * uSunColor * through * (0.05 + 0.24 * vRand.x * vRand.x);
      // outAlpha >= 0.28 always avoids frame.js's < 0.23 cel-ink outline band (eliminates black speckle flicker!)
      outC = vec4(applyFog(col, vWorld), outAlpha);
    }
  `;
  const coreFragment = /* glsl */ `
    ${COMMON}
    layout(location = 0) out vec4 outC;
    in vec2 vUv;
    in vec3 vWorld;
    in vec3 vBall;
    in vec3 vRand;
    void main() {
      float dist = distance(vWorld, uCamPos);
      vec3 N = normalize(vBall);
      if (!gl_FrontFacing) N = -N;
      float fine = 1.0 - smoothstep(10.0, 36.0, dist);
      float n = mix(0.5, texture(tNoise, vWorld.xz * 0.45 + vWorld.y * 0.22).r, fine);
      float tone = dot(N, uSunDir) * 0.5 + 0.5;
      tone = tone * mix(0.5, 1.0, vRand.z) + (n - 0.5) * 0.28 - 0.04;
      vec3 col = mix(vec3(0.014, 0.1, 0.1), vec3(0.035, 0.19, 0.115), smoothstep(0.3, 0.42, tone));
      col = mix(col, vec3(0.09, 0.33, 0.11), smoothstep(0.58, 0.7, tone));
      float treeVar = fract(vRand.y * 17.31);
      if (uSeason.x > 0.01 && treeVar < 0.48) {
        vec3 sak = mix(vec3(0.22, 0.09, 0.18), vec3(0.52, 0.22, 0.34), smoothstep(0.3, 0.44, tone));
        sak = mix(sak, vec3(0.82, 0.44, 0.56), smoothstep(0.58, 0.7, tone));
        col = mix(col, sak, uSeason.x);
      }
      if (uSeason.y > 0.01 && treeVar < 0.82) {
        bool crimson = treeVar < 0.46;
        vec3 aut = crimson ? vec3(0.38, 0.09, 0.07) : vec3(0.44, 0.28, 0.05);
        col = mix(col, aut, uSeason.y);
      }
      if (uSeason.z > 0.01) {
        col = mix(col, vec3(0.42, 0.54, 0.72), smoothstep(0.1, 0.5, N.y) * uSeason.z * 0.8);
      }
      float cloud = cloudAt(vWorld.xz + uSunDir.xz * 30.0);
      col *= uSkyColor * 0.9 + uSunColor * (0.2 + 0.14 * smoothstep(0.5, 0.9, tone)) * mix(0.45, 1.0, clamp((cloud - 0.5) * 2.0, 0.0, 1.0));
      outC = vec4(applyFog(col, vWorld), 0.5);
    }
  `;
  const woodVertex = /* glsl */ `
    ${COMMON}
    in vec2 aBark;
    out vec3 vWorld;
    out vec3 vNormal;
    out vec2 vBark;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vWorld = w.xyz;
      vNormal = normalize(mat3(m) * normal);
      vBark = aBark;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
  const woodFragment = /* glsl */ `
    ${COMMON}
    layout(location = 0) out vec4 outC;
    in vec3 vWorld;
    in vec3 vNormal;
    in vec2 vBark;
    void main() {
      vec3 N = normalize(vNormal);
      float stroke = texture(tNoise, vec2(vBark.x * 3.0, vBark.y * 0.16)).r;
      float patchy = texture(tNoise, vec2(vBark.x * 0.9 + 0.3, vBark.y * 0.07)).g;
      vec3 col = mix(vec3(0.085, 0.062, 0.05), vec3(0.2, 0.16, 0.125), smoothstep(0.3, 0.7, stroke));
      col = mix(col, vec3(0.24, 0.23, 0.2), smoothstep(0.55, 0.75, patchy) * 0.6);
      float moss = smoothstep(0.45, 0.7, patchy * 0.6 + N.y * 0.5 - dot(N, uSunDir) * 0.2 + 0.25) * 0.75;
      col = mix(col, vec3(0.06, 0.13, 0.035), moss);
      float spot = smoothstep(0.56, 0.7, texture(tNoise, vec2(vBark.x * 1.7, vBark.y * 0.21) + uTime * vec2(0.011, 0.007)).b);
      float sun = smoothstep(-0.15, 0.6, dot(N, uSunDir)) * mix(0.1, 1.0, spot);
      vec3 c = col * (uSunColor * sun * 0.62 + mix(uBounceColor * 2.0, uSkyColor, N.y * 0.5 + 0.5) * 0.85);
      outC = vec4(applyFog(c, vWorld), 1.0);
    }
  `;
  const leafMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: leafVertex,
    fragmentShader: leafFragment,
    uniforms: { ...field.uniforms, tLeaf: { value: leafTex }, uUseA2C: { value: isMobile ? 0.0 : 1.0 } },
    side: THREE.DoubleSide,
    alphaToCoverage: !isMobile,
  });
  const coreMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: leafVertex,
    fragmentShader: coreFragment,
    uniforms: { ...field.uniforms },
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const woodMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: woodVertex,
    fragmentShader: woodFragment,
    uniforms: field.uniforms,
  });
  return { leafMat, coreMat, woodMat };
}

function noise3(x, y, z, seed) {
  const h = (i, j, k) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647) ^ Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h(ix, iy, iz), h(ix + 1, iy, iz), fx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy),
    l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy),
    fz
  );
}

function createStoneGeometry(seed) {
  const random = mulberry(seed);
  const cuts = [];
  for (let i = 0; i < 3; i++) {
    const a = random() * TAU;
    const up = -0.2 + 1.1 * random();
    const ring = Math.sqrt(Math.max(0, 1 - up * up));
    cuts.push([Math.cos(a) * ring, up, Math.sin(a) * ring, 0.62 + 0.25 * random()]);
  }
  const shape = (x, y, z) => {
    const r = 0.78 + 0.34 * noise3(x * 1.4 + 9, y * 1.4, z * 1.4, seed) + 0.1 * noise3(x * 4.1, y * 4.1 + 3, z * 4.1, seed + 7);
    let px = x * r, py = y * r * 0.72, pz = z * r;
    for (const [nx, ny, nz, d] of cuts) {
      const over = px * nx + py * ny + pz * nz - d;
      if (over > 0) { px -= nx * over; py -= ny * over; pz -= nz * over; }
    }
    return [px, Math.max(py, -0.35), pz];
  };
  const base = new THREE.IcosahedronGeometry(1, 2).attributes.position;
  const position = new Float32Array(base.count * 3);
  const normal = new Float32Array(base.count * 3);
  const v = new V3(), t1 = new V3(), t2 = new V3();
  for (let i = 0; i < base.count; i++) {
    v.fromBufferAttribute(base, i).normalize();
    const p = shape(v.x, v.y, v.z);
    position.set(p, i * 3);
    t1.set(v.y, -v.x, 0);
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0);
    t1.normalize();
    t2.crossVectors(v, t1);
    const e = 0.05;
    const a = shape(...v.clone().addScaledVector(t1, e).normalize().toArray());
    const b = shape(...v.clone().addScaledVector(t2, e).normalize().toArray());
    t1.set(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
    t2.set(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
    t1.cross(t2).normalize();
    if (t1.dot(v) < 0) t1.negate();
    normal.set([t1.x, t1.y, t1.z], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return geometry;
}

function createStoneMaterial(field) {
  const stoneVertex = /* glsl */ `
    ${COMMON}
    out vec3 vWorld;
    out vec3 vNormal;
    out vec3 vObj;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vWorld = w.xyz;
      vNormal = normalize(mat3(m) * normal);
      vObj = position * length(m[0].xyz) + m[3].xyz * 0.37;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
  const stoneFragment = /* glsl */ `
    ${COMMON}
    layout(location = 0) out vec4 outC;
    in vec3 vWorld;
    in vec3 vNormal;
    in vec3 vObj;
    void main() {
      vec3 N = normalize(vNormal);
      float n1 = texture(tNoise, vObj.xy * 0.31 + vObj.z * 0.17).r;
      float n2 = texture(tNoise, vObj.zx * 1.1 + vObj.y * 0.4).g;
      float open = cloudAt(vWorld.xz);
      float lit = smoothstep(0.02, 0.2, dot(N, uSunDir) + (n1 - 0.5) * 0.28) * smoothstep(0.42, 0.78, open);
      vec3 light = mix(vec3(0.38, 0.36, 0.33), vec3(0.56, 0.52, 0.45), n2 * 0.6 + n1 * 0.4);
      vec3 shade = mix(vec3(0.26, 0.30, 0.32), vec3(0.36, 0.38, 0.38), n2);
      float lichen = smoothstep(0.52, 0.66, N.y * 0.45 + n1 * 0.7);
      light = mix(light, mix(vec3(0.42, 0.47, 0.2), vec3(0.88, 0.92, 0.98), uSeason.z * 0.85), lichen * 0.75);
      shade = mix(shade, mix(vec3(0.09, 0.19, 0.12), vec3(0.42, 0.52, 0.68), uSeason.z * 0.8), lichen * 0.75);
      vec3 col = mix(shade * (uSkyColor * 1.25 + dot(uSkyColor, vec3(0.08))), light * (uSunColor * 0.36 + uSkyColor * 0.4), lit);
      float foot = 1.0 - smoothstep(0.0, 0.55, vWorld.y - groundAt(vWorld.xz));
      col = mix(col, vec3(0.03, 0.1, 0.035) * (uSkyColor + uSunColor * 0.25 * open), foot * 0.65);
      outC = vec4(applyFog(col, vWorld), 1.0);
    }
  `;
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: stoneVertex, fragmentShader: stoneFragment, uniforms: field.uniforms });
}

// Building shell helpers matching `src/pv/valley/village.js`
function buildHouseGeometries() {
  const FOOT = -2.2;
  const P = (x, y, z, u, r = 0, hl = 1e3) => Object.assign(new V3(x, y, z), { u, r, hl });
  const makeShell = (fn) => {
    const pos = [], nor = [], part = [], up = [], face = [];
    const n = new V3(), ab = new V3(), ac = new V3();
    const tri = (a, b, c, p) => {
      n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize();
      for (const v of [a, b, c]) {
        pos.push(v.x, v.y, v.z);
        nor.push(n.x, n.y, n.z);
        part.push(p);
        up.push(v.u);
        face.push(v.r, v.hl);
      }
    };
    const quad = (a, b, c, e, p) => { tri(a, b, c, p); tri(a, c, e, p); };
    const add = (geometry, p, upAt = () => -1, faceAt = () => [0, 1e3]) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const at = g.attributes.position;
      for (let i = 0; i < at.count; i++) {
        pos.push(at.getX(i), at.getY(i), at.getZ(i));
        nor.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
        part.push(p);
        up.push(upAt(at.getY(i)));
        face.push(...faceAt(at.getX(i), at.getY(i), at.getZ(i)));
      }
    };
    const walls = (w, d, h, cx = 0, cz = 0) => {
      const x = w / 2, z = d / 2;
      quad(P(cx - x, FOOT, cz + z, 0, -x, x), P(cx + x, FOOT, cz + z, 0, x, x), P(cx + x, h, cz + z, 1, x, x), P(cx - x, h, cz + z, 1, -x, x), 0);
      quad(P(cx + x, FOOT, cz - z, 0, x, x), P(cx - x, FOOT, cz - z, 0, -x, x), P(cx - x, h, cz - z, 1, -x, x), P(cx + x, h, cz - z, 1, x, x), 0);
      quad(P(cx + x, FOOT, cz + z, 0, z, z), P(cx + x, FOOT, cz - z, 0, -z, z), P(cx + x, h, cz - z, 1, -z, z), P(cx + x, h, cz + z, 1, z, z), 0);
      quad(P(cx - x, FOOT, cz - z, 0, -z, z), P(cx - x, FOOT, cz + z, 0, z, z), P(cx - x, h, cz + z, 1, z, z), P(cx - x, h, cz - z, 1, -z, z), 0);
    };
    const gable = (w, d, h, r, cx = 0, cz = 0) => {
      const x = w / 2, z = d / 2, o = 0.5, drop = o * (r / x);
      tri(P(cx - x, h, cz + z, -0.25, -x, x), P(cx + x, h, cz + z, -0.25, x, x), P(cx, h + r, cz + z, -0.45, 0, x), 0);
      tri(P(cx + x, h, cz - z, -0.25, x, x), P(cx - x, h, cz - z, -0.25, -x, x), P(cx, h + r, cz - z, -0.45, 0, x), 0);
      quad(P(cx + x + o, h - drop, cz + z + o, 0), P(cx + x + o, h - drop, cz - z - o, 0), P(cx, h + r, cz - z - o, 1), P(cx, h + r, cz + z + o, 1), 1);
      quad(P(cx - x - o, h - drop, cz - z - o, 0), P(cx - x - o, h - drop, cz + z + o, 0), P(cx, h + r, cz + z + o, 1), P(cx, h + r, cz - z - o, 1), 1);
    };
    const hip = (w, d, h, r, cx = 0, cz = 0) => {
      const o = 0.5, x = w / 2 + o, z = d / 2 + o, ridge = Math.max(0, d / 2 - w / 2), y = h - 0.3;
      const a = P(cx + x, y, cz + z, 0), b = P(cx + x, y, cz - z, 0), c = P(cx - x, y, cz - z, 0), e = P(cx - x, y, cz + z, 0);
      const r1 = P(cx, h + r, cz + ridge, 1), r2 = P(cx, h + r, cz - ridge, 1);
      quad(a, b, r2, r1, 1); quad(c, e, r1, r2, 1); tri(e, a, r1, 1); tri(b, c, r2, 1);
    };
    const cap = (s, y0, tall, cx = 0, cz = 0) => {
      const k = s / 2 + 0.35, top = P(cx, y0 + tall, cz, 1);
      const c = [P(cx - k, y0, cz + k, 0), P(cx + k, y0, cz + k, 0), P(cx + k, y0, cz - k, 0), P(cx - k, y0, cz - k, 0)];
      for (let i = 0; i < 4; i++) tri(c[i], c[(i + 1) % 4], top, 1);
    };
    const chimney = (cx, cz, y0, y1, s = 0.78) => {
      const k = s / 2, c = (x, y, z) => P(x, y, z, -1);
      quad(c(cx - k, y0, cz + k), c(cx + k, y0, cz + k), c(cx + k, y1, cz + k), c(cx - k, y1, cz + k), 2);
      quad(c(cx + k, y0, cz - k), c(cx - k, y0, cz - k), c(cx - k, y1, cz - k), c(cx + k, y1, cz - k), 2);
      quad(c(cx + k, y0, cz + k), c(cx + k, y0, cz - k), c(cx + k, y1, cz - k), c(cx + k, y1, cz + k), 2);
      quad(c(cx - k, y0, cz - k), c(cx - k, y0, cz + k), c(cx - k, y1, cz + k), c(cx - k, y1, cz - k), 2);
      quad(c(cx - k, y1, cz + k), c(cx + k, y1, cz + k), c(cx + k, y1, cz - k), c(cx - k, y1, cz - k), 2);
    };
    fn({ walls, gable, hip, cap, chimney, add });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 2));
    return g;
  };

  return {
    cottage: makeShell(({ walls, gable, chimney }) => { walls(7, 10, 3.6); gable(7, 10, 3.6, 3.4); chimney(0.9, -3.4, 5.2, 7.9); }),
    house: makeShell(({ walls, gable, chimney }) => { walls(7.5, 11, 6.4); gable(7.5, 11, 6.4, 3.6); chimney(-1.0, 3.9, 8.2, 11.0); chimney(1.3, -4.2, 7.9, 10.6, 0.8); }),
    wing: makeShell(({ walls, gable, chimney }) => { walls(7.5, 11, 6.2); gable(7.5, 11, 6.2, 3.6); walls(5.5, 7.5, 3.6, 6.2, -1); gable(5.5, 7.5, 3.6, 2.6, 6.2, -1); chimney(1.0, 4.0, 8.2, 11.0); }),
    tall: makeShell(({ walls, hip, chimney }) => { walls(7, 8.5, 9.4); hip(7, 8.5, 9.4, 3.4); chimney(2.0, 0.4, 10.6, 13.6); }),
    long: makeShell(({ walls, gable, chimney }) => { walls(8, 18, 4.8); gable(8, 18, 4.8, 4.2); chimney(-1.2, 6.2, 7.0, 9.8); }),
    church: makeShell(({ walls, gable, cap }) => { walls(9, 16, 8.2); gable(9, 16, 8.2, 5.0); walls(5, 5, 16.5, 0, 10.0); cap(5, 16.5, 8.0, 0, 10.0); }),
    slim: makeShell(({ walls, cap }) => { walls(4.0, 4.0, 19.5); cap(4.0, 19.5, 6.2); }),
    millTower: makeShell(({ add }) => {
      add(new THREE.CylinderGeometry(1.6, 2.7, 11.5, 8).translate(0, 4.8, 0), 0, (y) => (y + 1) / 12.5);
      add(new THREE.ConeGeometry(2.2, 3.1, 8).translate(0, 12.0, 0), 1, (y) => (y - 10.5) / 3.1);
    }),
    millSails: makeShell(({ add }) => {
      for (let k = 0; k < 4; k++) {
        add(new THREE.BoxGeometry(0.28, 8.2, 0.14).translate(0, 4.1, 0).rotateZ((k * Math.PI) / 2), 1);
        add(new THREE.BoxGeometry(1.55, 6.2, 0.06).translate(0.84, 4.8, 0.06).rotateZ((k * Math.PI) / 2), 0);
      }
    }),
    viaduct: makeShell(({ add }) => {
      // Multi-arch Roman stone viaduct spanning 36m across lake/valley!
      add(new THREE.BoxGeometry(36.0, 1.5, 3.2).translate(0, 8.6, 0), 0);
      add(new THREE.BoxGeometry(36.6, 0.48, 3.5).translate(0, 9.55, 0), 1);
      for (const px of [-15.0, -5.0, 5.0, 15.0]) {
        add(new THREE.BoxGeometry(2.1, 14.0, 2.9).translate(px, 2.2, 0), 0);
      }
      for (const ax of [-10.0, 0.0, 10.0]) {
        add(new THREE.TorusGeometry(4.0, 0.58, 8, 18, Math.PI).translate(ax, 4.2, 0), 0);
      }
    }),
    townArch: makeShell(({ walls, cap, add }) => {
      // Twin clocktower gate towers at +-10.5m connected by a covered overhead bridge gallery at Y=8.5..11.2m!
      walls(4.2, 4.2, 13.5, -10.5, 0);
      cap(4.2, 13.5, 4.8, -10.5, 0);
      walls(4.2, 4.2, 13.5, 10.5, 0);
      cap(4.2, 13.5, 4.8, 10.5, 0);
      add(new THREE.BoxGeometry(17.5, 2.2, 3.0).translate(0, 9.4, 0), 0);
      add(new THREE.BoxGeometry(18.2, 0.7, 3.4).translate(0, 10.8, 0), 1);
    }),
  };
}

// Exact 3D OBB + sloped-roof collision parts matching every shell in `buildHouseGeometries()`
const HOUSE_COLLIDER_SHAPES = {
  cottage: [
    { cx: 0, cz: 0, wallHx: 3.55, wallHz: 5.05, roofHx: 4.1, roofHz: 5.55, y0: -2.2, eaveY: 3.5, peakY: 7.25, roofType: 'gableZ' },
  ],
  house: [
    { cx: 0, cz: 0, wallHx: 3.8, wallHz: 5.55, roofHx: 4.3, roofHz: 6.05, y0: -2.2, eaveY: 6.3, peakY: 10.3, roofType: 'gableZ' },
  ],
  wing: [
    { cx: 0, cz: 0, wallHx: 3.8, wallHz: 5.55, roofHx: 4.3, roofHz: 6.05, y0: -2.2, eaveY: 6.1, peakY: 10.0, roofType: 'gableZ' },
    { cx: 6.2, cz: -1.0, wallHx: 2.8, wallHz: 3.8, roofHx: 3.3, roofHz: 4.3, y0: -2.2, eaveY: 3.5, peakY: 6.35, roofType: 'gableZ' },
  ],
  tall: [
    { cx: 0, cz: 0, wallHx: 3.55, wallHz: 4.3, roofHx: 4.05, roofHz: 4.8, y0: -2.2, eaveY: 9.2, peakY: 13.0, roofType: 'hip' },
  ],
  long: [
    { cx: 0, cz: 0, wallHx: 4.05, wallHz: 9.05, roofHx: 4.55, roofHz: 9.55, y0: -2.2, eaveY: 4.7, peakY: 9.2, roofType: 'gableZ' },
  ],
  church: [
    { cx: 0, cz: 0, wallHx: 4.55, wallHz: 8.05, roofHx: 5.05, roofHz: 8.55, y0: -2.2, eaveY: 8.1, peakY: 13.4, roofType: 'gableZ' },
    { cx: 0, cz: 10.0, wallHx: 2.55, wallHz: 2.55, roofHx: 2.9, roofHz: 2.9, y0: -2.2, eaveY: 16.5, peakY: 24.6, roofType: 'pyramid' },
  ],
  slim: [
    { cx: 0, cz: 0, wallHx: 2.05, wallHz: 2.05, roofHx: 2.4, roofHz: 2.4, y0: -2.2, eaveY: 19.5, peakY: 25.8, roofType: 'pyramid' },
  ],
  millTower: [
    { cx: 0, cz: 0, wallHx: 2.45, wallHz: 2.45, roofHx: 2.55, roofHz: 2.55, y0: -1.0, eaveY: 10.5, peakY: 13.9, roofType: 'pyramid' },
  ],
  townArch: [
    { cx: -10.5, cz: 0, wallHx: 2.15, wallHz: 2.15, roofHx: 2.5, roofHz: 2.5, y0: -2.2, eaveY: 13.5, peakY: 18.4, roofType: 'pyramid' },
    { cx: 10.5, cz: 0, wallHx: 2.15, wallHz: 2.15, roofHx: 2.5, roofHz: 2.5, y0: -2.2, eaveY: 13.5, peakY: 18.4, roofType: 'pyramid' },
    { cx: 0, cz: 0, wallHx: 8.6, wallHz: 1.55, roofHx: 9.1, roofHz: 1.75, y0: 8.3, eaveY: 10.45, peakY: 11.2, roofType: 'flat', isBridge: true },
  ],
  viaduct: [
    { cx: 0, cz: 0, wallHx: 18.0, wallHz: 1.65, roofHx: 18.3, roofHz: 1.8, y0: 7.8, eaveY: 9.4, peakY: 9.85, roofType: 'flat', isBridge: true },
  ],
};

const WALL_PALETTE = [
  [0.95, 0.92, 0.82],
  [0.92, 0.86, 0.68],
  [0.93, 0.89, 0.76],
  [0.90, 0.78, 0.56],
  [0.90, 0.76, 0.68],
];
const ROOF_PALETTE = [
  [0.86, 0.30, 0.10],
  [0.78, 0.20, 0.10],
  [0.92, 0.42, 0.13],
  [0.66, 0.20, 0.14],
  [0.84, 0.36, 0.20],
];
const SLATE_ROOF = [0.30, 0.34, 0.45];

function createFarTreeAtlas() {
  const cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cell * 4;
  canvas.height = cell;
  const g = canvas.getContext('2d');
  const random = mulberry(5150);
  const tone = (t) => `rgb(${t},${t},${t})`;
  const disc = (x, y, r, t) => { g.fillStyle = tone(t); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

  // Cell 0 & 1: dark fir stands
  for (let k = 0; k < 2; k++) {
    const ox = k * cell;
    for (let i = 0; i < 6; i++) {
      const fx = ox + 22 + i * 16 + random() * 8;
      const fh = 55 + random() * 64;
      for (let t = 0; t < 7; t++) {
        const f = (t + 1) / 7;
        const top = cell - 2 - fh * 0.94 + (t * fh * 0.85) / 7;
        const bot = top + (fh / 7) * 1.85;
        const half = fh * 0.22 * (0.2 + 0.8 * f);
        g.fillStyle = tone(64);
        g.beginPath(); g.moveTo(fx, top); g.lineTo(fx - half, bot); g.lineTo(fx + half, bot); g.closePath(); g.fill();
        g.fillStyle = tone(142);
        g.beginPath(); g.moveTo(fx, top + 1); g.lineTo(fx - half * 0.92, bot); g.lineTo(fx, bot); g.closePath(); g.fill();
      }
    }
  }
  // Cell 2 & 3: painted broadleaf mounds
  for (let k = 2; k < 4; k++) {
    const ox = k * cell;
    for (let i = 0; i < 10; i++) {
      const dx = (random() - 0.5) * 84;
      const mx = ox + 64 + dx;
      const my = cell - 22 - random() * 62 * (1 - Math.abs(dx) / 60);
      const mr = 14 + random() * 16;
      disc(mx, my, mr, 62);
      disc(mx - mr * 0.15, my - mr * 0.16, mr * 0.82, 134);
      disc(mx - mr * 0.28, my - mr * 0.28, mr * 0.42, 204);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createLakeMaterial(field, sky) {
  const vertex = /* glsl */ `
    out vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;
  const fragment = /* glsl */ `
    ${COMMON}
    precision highp samplerCube;
    layout(location = 0) out vec4 outC;
    in vec3 vWorld;
    uniform vec3 uZenith, uMid, uHorizon;
    uniform vec3 uClLit, uClMid, uClDark, uClUnder;
    uniform samplerCube tClouds;
    uniform vec4 uLake; // cx, cz, rx, rz
    uniform vec2 uAxis;
    uniform float uPhase;

    vec3 skyAt(vec3 d) {
      float h = max(d.y, 0.0);
      vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, pow(h, 0.8)));
      col = mix(col, uZenith, smoothstep(0.18, 0.85, h));
      vec4 cwRaw = texture(tClouds, d);
      if (cwRaw.a > 0.0005) {
        vec3 cw = clamp(cwRaw.rgb / cwRaw.a, 0.0, 1.0);
        vec3 inShade = mix(uClDark, uClMid, cw.x);
        vec3 cBody = mix(uClUnder, mix(inShade, uClLit, cw.y), cw.z);
        float cHaze = (1.0 - exp(-0.026 / max(h, 0.012))) * mix(1.0, 0.45, smoothstep(0.03, 0.35, h));
        vec3 cRgb = mix(cBody, uFogColor, clamp(cHaze, 0.0, 1.0)) * cwRaw.a;
        col = col * (1.0 - cwRaw.a) + cRgb;
      }
      return col;
    }

    float lakeRim(float ang) {
      return 1.0 + 0.18 * sin(ang * 3.0 + uPhase) + 0.11 * cos(ang * 5.0 - uPhase * 1.6) + 0.08 * sin(ang * 2.0 + uPhase * 0.7);
    }

    void main() {
      vec2 xz = vWorld.xz;
      float depth = vWorld.y - groundAt(xz);
      if (depth <= 0.0) discard;
      vec2 off = xz - uLake.xy;
      vec2 loc = vec2(dot(off, vec2(-uAxis.y, uAxis.x)) / uLake.z, dot(off, uAxis) / uLake.w);
      float ang = atan(loc.y, loc.x);
      if (length(loc) / lakeRim(ang) > 1.08) discard;

      vec3 V = normalize(uCamPos - vWorld);
      float dist = distance(uCamPos, vWorld);
      float U = uWind.z * (0.35 + 0.65 * gustAt(xz));
      vec2 flow = uWind.xy * uTime;
      vec2 r1 = texture(tNoiseHi, (xz - flow * 0.22) / 7.3).rg - 0.5;
      vec2 r2 = texture(tNoiseHi, (xz.yx + flow * 0.31) / 2.1 + 0.4).ba - 0.5;
      vec2 rip = (r1 + r2 * 0.6) * 0.038 * U * smoothstep(0.0, 0.5, depth) / (1.0 + dist * 0.012);
      vec3 N = normalize(vec3(rip.x, 1.0, rip.y));
      vec3 R = reflect(-V, N);
      R.y = abs(R.y);
      // Shinkai & Ghibli clear cerulean-emerald water sheen so lakes always read as vivid water in every weather!
      vec3 skyRef = skyAt(normalize(R + vec3(0.0, 0.3, 0.0)));
      vec3 cerulean = vec3(0.06, 0.32, 0.48) * (dot(uSkyColor, vec3(0.333)) * 2.2 + 0.28);
      vec3 mirror = mix(mix(skyRef, uMid * 1.05, 0.38), cerulean, 0.36);
      float shore = 1.0 - smoothstep(0.015, 0.11, R.y + r1.x * 0.03);
      mirror = mix(mirror, vec3(0.03, 0.14, 0.11) * (uSkyColor + uSunColor * 0.25), shore * 0.72);
      float fres = 0.08 + 0.92 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
      float shade = cloudAt(xz);
      vec3 bed = mix(vec3(0.06, 0.24, 0.22), vec3(0.015, 0.10, 0.16), smoothstep(0.0, 1.6, depth)) * (uSkyColor * 1.2 + uSunColor * 0.32 * shade + 0.12);
      vec3 col = mix(bed, mirror, clamp(fres * 1.15 + 0.22, 0.0, 1.0));
      float glint = pow(max(dot(R, uSunDir), 0.0), 320.0) * shade;
      col += uSunColor * glint * 2.8;
      // Soft foam/reed rim where grassy shore meets clear water
      col = mix(vec3(0.12, 0.28, 0.24) * (uSkyColor + uSunColor * 0.28 + 0.1), col, smoothstep(0.03, 0.28, depth));
      outC = vec4(mix(col, applyFog(col, vWorld), 0.55), smoothstep(0.0, 0.12, depth));
    }
  `;
  return (cx, cz, rx, rz, ax, az, phase = 0.0) => {
    const u = sky.uniforms;
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        ...field.uniforms,
        uZenith: u.uZenith,
        uMid: u.uMid,
        uHorizon: u.uHorizon,
        uClLit: u.uClLit,
        uClMid: u.uClMid,
        uClDark: u.uClDark,
        uClUnder: u.uClUnder,
        tClouds: u.tClouds,
        uLake: { value: new THREE.Vector4(cx, cz, rx, rz) },
        uAxis: { value: new THREE.Vector2(ax, az) },
        uPhase: { value: phase },
      },
      transparent: true,
      depthWrite: false,
    });
  };
}

// ============================================================================
// 2. Infinite Dynamic Route & 5-Biome Scene Streamer (`InfinitePaintedWorld`)
// ============================================================================

const SEG_LEN = 36.0;         // metres per route segment
const REGION_SEGS = 14;       // 14 * 36m = 504m per scene with 160m smooth cross-fade zones!
const GRID_CELL = 64.0;       // 64m spatial hash cell for O(1) heightAt & paintAt queries!

export class InfinitePaintedWorld {
  constructor(field, sky, scene, { isMobile = false } = {}) {
    this.field = field;
    this.sky = sky;
    this.scene = scene;
    this.isMobile = isMobile;

    this.group = new THREE.Group();
    scene.add(this.group);

    // Shared GPU art assets (mobile scales leaf card count by 0.62x with 1.18x larger brush dabs -> identical canopy volume, -38% overdraw!)
    const cMul = isMobile ? 0.62 : 1.0;
    const sMul = isMobile ? 1.18 : 1.0;
    this.treeMats = createTreeMaterials(field, isMobile);
    this.treeKinds = [
      growTreeGeometry(11, { trunk: 3.5, girth: 0.90, crown: 11.2, rise: 12.2, limbs: 6, clump: 2.6, fill: 22, cards: Math.round(68 * cMul), spray: 1.08 * sMul }),
      growTreeGeometry(23, { trunk: 2.6, girth: 0.42, crown: 5.6, rise: 8.2, limbs: 4, clump: 1.9, fill: 9, cards: Math.round(42 * cMul), spray: 1.15 * sMul }),
      growTreeGeometry(37, { trunk: 3.3, girth: 0.36, crown: 4.6, rise: 9.6, limbs: 4, clump: 1.7, fill: 10, cards: Math.round(42 * cMul), spray: 1.10 * sMul }),
      growTreeGeometry(51, { trunk: 2.2, girth: 0.50, crown: 6.6, rise: 7.2, limbs: 5, clump: 2.1, fill: 8, cards: Math.round(42 * cMul), spray: 1.15 * sMul }),
      growTreeGeometry(71, { trunk: 0.25, girth: 0.07, crown: 1.6, rise: 1.9, limbs: 3, clump: 0.82, fill: 7, cards: Math.round(24 * cMul), spray: 0.65 * sMul }),
      growTreeGeometry(83, { trunk: 0.20, girth: 0.06, crown: 2.2, rise: 1.5, limbs: 4, clump: 0.86, fill: 8, cards: Math.round(24 * cMul), spray: 0.65 * sMul }),
    ];
    this.stoneMat = createStoneMaterial(field);
    this.stoneGeos = [createStoneGeometry(11), createStoneGeometry(28), createStoneGeometry(45)];
    this.buildingMat = createBuildingMaterial(field);
    this.houseGeos = buildHouseGeometries();
    this.makeLakeMat = createLakeMaterial(field, sky);

    this._initSharedPropMaterials();
    this._initToroidalMaps();
    this._buildFarHorizonWoods();
    this._buildWeatherMeshes();

    this.chunks = new Map();
    this.segments = [];
    this.spatialCells = new Map();
    this.lakes = [];
    this.activeBuildings = [];

    this.routeS = 0;
    this.lightningCooldown = 2.2;
    this.activeStrikes = [];
    this.gustPhase = 0;
    this.currentCrosswind = 0;

    // Build initial route & bake initial 1024x1024 toroidal terrain window around (0, 0)
    this.reset('meadow');
  }

  _initSharedPropMaterials() {
    const simpleVert = /* glsl */ `
      ${COMMON}
      out vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `;
    const gateFrag = /* glsl */ `
      ${COMMON}
      layout(location = 0) out vec4 outC;
      uniform vec3 uCol;
      in vec3 vWorld;
      void main() {
        vec3 c = uCol * (uSunColor * 0.35 + uSkyColor * 0.55);
        outC = vec4(applyFog(c, vWorld), 0.42);
      }
    `;
    const starFrag = /* glsl */ `
      ${COMMON}
      layout(location = 0) out vec4 outC;
      uniform vec3 uTint;
      in vec3 vWorld;
      void main() {
        vec3 c = uTint * (uSunColor * 0.42 + uSkyColor * 0.5 + 0.35);
        outC = vec4(applyFog(c, vWorld), 0.19);
      }
    `;
    this.gateArchMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: simpleVert,
      fragmentShader: gateFrag,
      uniforms: { ...this.field.uniforms, uCol: { value: new THREE.Color(0.96, 0.93, 0.74) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.forkArchMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: simpleVert,
      fragmentShader: gateFrag,
      uniforms: { ...this.field.uniforms, uCol: { value: new THREE.Color(0.62, 0.96, 0.82) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.envMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: simpleVert,
      fragmentShader: starFrag,
      uniforms: { ...this.field.uniforms, uTint: { value: new THREE.Color(1.05, 0.98, 0.84) } },
      side: THREE.DoubleSide,
    });
    this.sealMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: simpleVert,
      fragmentShader: starFrag,
      uniforms: { ...this.field.uniforms, uTint: { value: new THREE.Color(0.92, 0.16, 0.16) } },
    });
    this.ringMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: simpleVert,
      fragmentShader: gateFrag,
      uniforms: { ...this.field.uniforms, uCol: { value: new THREE.Color(0.75, 0.94, 1.05) } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.envBoxGeo = new THREE.BoxGeometry(0.58, 0.40, 0.05);
    this.sealGeo = new THREE.SphereGeometry(0.085, 8, 8);
    this.boostRingGeo = new THREE.TorusGeometry(1.75, 0.042, 8, 32);
  }

  _initToroidalMaps() {
    this.RES = this.field.extent; // 1024 (power of two!)
    this.MASK = this.RES - 1;     // 1023
    this.SLOPE_RES = 512;
    this.SLOPE_MASK = 511;

    this.slopeData = new Uint8Array(this.SLOPE_RES * this.SLOPE_RES * 2);
    this.tSlope = new THREE.DataTexture(this.slopeData, this.SLOPE_RES, this.SLOPE_RES, THREE.RGFormat, THREE.UnsignedByteType);
    this.tSlope.minFilter = this.tSlope.magFilter = THREE.LinearFilter;
    this.tSlope.wrapS = this.tSlope.wrapT = THREE.RepeatWrapping;
    this.tSlope.unpackAlignment = 1;
    this.field.uniforms.tSlope.value = this.tSlope;

    this.shadeData = new Uint8Array(this.RES * this.RES);
    this.tShade = new THREE.DataTexture(this.shadeData, this.RES, this.RES, THREE.RedFormat, THREE.UnsignedByteType);
    this.tShade.minFilter = this.tShade.magFilter = THREE.LinearFilter;
    this.tShade.wrapS = this.tShade.wrapT = THREE.RepeatWrapping;
    this.tShade.unpackAlignment = 1;
    this.field.uniforms.tShade.value = this.tShade;

    this.winCenterX = 0;
    this.winCenterZ = 0;
    this.refreshQueue = []; // optional background Z/X rows to refresh when a Fork changes upcoming biome
  }

  _buildFarHorizonWoods() {
    // Painted forest billboards scattered 540m..2500m around the camera, moving smoothly ahead with the Witch!
    const COUNT = this.isMobile ? 900 : 1600;
    this.farCount = COUNT;
    this.farAt = new Float32Array(COUNT * 3);
    this.farDim = new Float32Array(COUNT * 2);
    this.farLook = new Float32Array(COUNT * 2);

    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.farAtAttr = new THREE.InstancedBufferAttribute(this.farAt, 3);
    this.farDimAttr = new THREE.InstancedBufferAttribute(this.farDim, 2);
    this.farLookAttr = new THREE.InstancedBufferAttribute(this.farLook, 2);
    quad.setAttribute('aAt', this.farAtAttr);
    quad.setAttribute('aDim', this.farDimAttr);
    quad.setAttribute('aLook', this.farLookAttr);
    quad.instanceCount = COUNT;

    const treeVert = /* glsl */ `
      ${COMMON}
      in vec3 aAt;
      in vec2 aDim;
      in vec2 aLook;
      out vec2 vUv;
      out vec3 vWorld;
      out float vTone;
      out float vKind;
      out vec2 vLocal;
      void main() {
        vec3 to = uCamPos - aAt;
        vec2 right = normalize(vec2(to.z, -to.x));
        vec3 world = aAt + vec3(right.x, 0.0, right.y) * position.x * aDim.x * 0.5 + vec3(0.0, position.y * aDim.y, 0.0);
        world.xz += uWind.xy * uWind.z * (0.015 + 0.05 * gustAt(aAt.xz)) * position.y * position.y;
        float cu = position.x * 0.5 + 0.5;
        if (dot(right, uSunDir.xz) > 0.0) cu = 1.0 - cu;
        vUv = vec2((aLook.x + clamp(cu, 0.008, 0.992)) / 4.0, position.y);
        vWorld = world;
        vTone = aLook.y;
        vKind = aLook.x;
        vLocal = vec2(cu, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `;
    const treeFrag = /* glsl */ `
      ${COMMON}
      layout(location = 0) out vec4 outC;
      uniform sampler2D tTrees;
      uniform float uUseA2C;
      in vec2 vUv;
      in vec3 vWorld;
      in float vTone;
      in float vKind;
      in vec2 vLocal;
      void main() {
        float dist = distance(vWorld, uCamPos);
        if (dist < 420.0) discard;
        vec4 t = texture(tTrees, vUv);
        float outAlpha = 0.5;
        if (uUseA2C > 0.5) {
          float a = clamp((t.a - 0.42) / max(fwidth(t.a), 1e-4) + 0.5, 0.0, 1.0) * smoothstep(420.0, 540.0, dist);
          if (a < 0.28) discard;
          outAlpha = a;
        } else {
          if (t.a < 0.42) discard;
        }
        float fir = step(vKind, 1.5);
        vec3 shade = mix(vec3(0.02, 0.13, 0.11), vec3(0.016, 0.11, 0.11), fir);
        vec3 half_ = mix(vec3(0.055, 0.26, 0.12), vec3(0.035, 0.2, 0.12), fir);
        vec3 light = mix(vec3(0.2, 0.47, 0.14), vec3(0.1, 0.34, 0.13), fir);
        if (uSeason.x > 0.01 && fir < 0.5 && vTone > 0.56) {
          shade = mix(shade, vec3(0.22, 0.10, 0.18), uSeason.x);
          half_ = mix(half_, vec3(0.58, 0.26, 0.38), uSeason.x);
          light = mix(light, vec3(0.92, 0.56, 0.66), uSeason.x);
        }
        if (uSeason.y > 0.01 && fir < 0.5) {
          bool redTree = vTone < 0.5;
          shade = mix(shade, redTree ? vec3(0.18, 0.05, 0.07) : vec3(0.20, 0.12, 0.04), uSeason.y);
          half_ = mix(half_, redTree ? vec3(0.52, 0.14, 0.08) : vec3(0.58, 0.36, 0.06), uSeason.y);
          light = mix(light, redTree ? vec3(0.84, 0.28, 0.10) : vec3(0.90, 0.66, 0.14), uSeason.y);
        }
        if (uSeason.z > 0.01) {
          half_ = mix(half_, vec3(0.45, 0.58, 0.76), uSeason.z * 0.7);
          light = mix(light, vec3(0.92, 0.96, 1.02), uSeason.z * 0.85);
        }
        float form = clamp(t.r * 0.55 + 0.45 * (0.5 + (0.5 - vLocal.x) * 0.9 + (vLocal.y - 0.5) * 0.7), 0.0, 1.0);
        vec3 col = mix(shade, half_, smoothstep(0.3, 0.46, form));
        col = mix(col, light, smoothstep(0.62, 0.78, form));
        col *= (0.8 + 0.4 * vTone) * mix(0.8, 1.2, smoothstep(0.1, 0.9, vUv.y));
        float cloud = cloudAt(vWorld.xz);
        col *= uSkyColor * 0.5 + dot(uSkyColor, vec3(0.22)) + uSunColor * (0.2 + 0.16 * smoothstep(0.5, 0.8, form)) * mix(0.4, 1.0, clamp((cloud - 0.5) * 2.0, 0.0, 1.0));
        outC = vec4(mix(col, applyFog(col, vWorld), 0.55), outAlpha);
      }
    `;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: treeVert,
      fragmentShader: treeFrag,
      uniforms: { ...this.field.uniforms, tTrees: { value: createFarTreeAtlas() }, uUseA2C: { value: this.isMobile ? 0.0 : 1.0 } },
      side: THREE.DoubleSide,
      alphaToCoverage: !this.isMobile,
    });
    this.farWoodsMesh = new THREE.Mesh(quad, mat);
    this.farWoodsMesh.frustumCulled = false;
    this.scene.add(this.farWoodsMesh);
    this.farAnchorX = 1e9;
    this.farAnchorZ = 1e9;
  }

  _refreshFarHorizonWoods(cx, cz) {
    if (Math.hypot(cx - this.farAnchorX, cz - this.farAnchorZ) < 260) return;
    this.farAnchorX = cx;
    this.farAnchorZ = cz;
    const cell = 110;
    const gx0 = Math.floor(cx / cell);
    const gz0 = Math.floor(cz / cell);
    let idx = 0;
    for (let dz = -22; dz <= 22 && idx < this.farCount; dz++) {
      for (let dx = -22; dx <= 22 && idx < this.farCount; dx++) {
        const gx = gx0 + dx;
        const gz = gz0 + dz;
        const dist = Math.hypot(dx * cell, dz * cell);
        if (dist < 470 || dist > 2450) continue;
        const rnd = mulberry((Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663)) >>> 0);
        const woodsVal = Math.sin(gx * 0.21 + 0.4) * Math.cos(gz * 0.19 - 0.7) * 0.5 + 0.5;
        if (woodsVal < 0.42 && rnd() > 0.14) continue;
        const n = woodsVal > 0.62 ? 2 : 1;
        for (let k = 0; k < n && idx < this.farCount; k++) {
          const x = (gx + rnd()) * cell;
          const z = (gz + rnd()) * cell;
          const fir = woodsVal > 0.66 || macroTerrainAt(x, z) > 16;
          const w = (fir ? 26 : 34) * (0.8 + 0.6 * rnd());
          this.farAt[idx * 3] = x;
          this.farAt[idx * 3 + 1] = macroTerrainAt(x, z) - 0.6;
          this.farAt[idx * 3 + 2] = z;
          this.farDim[idx * 2] = w;
          this.farDim[idx * 2 + 1] = w * (fir ? 1.15 : 0.78);
          this.farLook[idx * 2] = (fir ? 0 : 2) + (rnd() < 0.5 ? 0 : 1);
          this.farLook[idx * 2 + 1] = rnd();
          idx++;
        }
      }
    }
    this.farWoodsMesh.geometry.instanceCount = idx;
    this.farAtAttr.needsUpdate = true;
    this.farDimAttr.needsUpdate = true;
    this.farLookAttr.needsUpdate = true;
  }

  _buildWeatherMeshes() {
    const count = this.isMobile ? 750 : 1400;
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const wGeo = new THREE.InstancedBufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -1, 0, 0.5, -1, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    wGeo.setIndex([0, 1, 2, 0, 2, 3]);
    wGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    wGeo.instanceCount = count;

    const wVert = /* glsl */ `
      ${COMMON}
      in vec4 aSeed;
      uniform float uMode;
      out vec2 vQ;
      out vec3 vWorld;
      void main() {
        if (uMode < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 box = vec3(44.0, 24.0, 44.0);
        vec3 drift = uMode < 1.5
          ? vec3(uWind.x * 4.0, -28.0, uWind.y * 4.0) * uTime
          : uMode < 2.5
            ? vec3(uWind.x * 22.0, -2.5, uWind.y * 22.0) * uTime
            : vec3(uWind.x * 3.0 + sin(uTime + aSeed.w * 20.0), -4.2, uWind.y * 3.0) * uTime;
        vec3 p = aSeed.xyz * box + drift;
        p = mod(p - uCamPos + box * 0.5, box) - box * 0.5 + uCamPos;
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float w = uMode < 1.5 ? 0.014 : uMode < 2.5 ? 0.09 : 0.055;
        float h = uMode < 1.5 ? 0.42 : uMode < 2.5 ? 0.07 : 0.055;
        vec3 world = p + cr * position.x * w + cu * position.y * h;
        vQ = position.xy;
        vWorld = world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `;
    const wFrag = /* glsl */ `
      ${COMMON}
      layout(location = 0) out vec4 outC;
      uniform float uMode;
      in vec2 vQ;
      in vec3 vWorld;
      void main() {
        float r = length(vQ);
        if (uMode > 1.5 && r > 1.0) discard;
        vec3 col = uMode < 1.5 ? vec3(0.65, 0.78, 0.92) : uMode < 2.5 ? vec3(0.88, 0.62, 0.32) : vec3(0.95, 0.98, 1.04);
        col *= (uSunColor * 0.25 + uSkyColor * 0.75 + 0.18);
        float a = uMode < 1.5 ? 0.42 : 0.65 * (1.0 - r * r);
        outC = vec4(applyFog(col, vWorld), a);
      }
    `;
    this.precipMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: wVert,
      fragmentShader: wFrag,
      uniforms: { ...this.field.uniforms, uMode: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const precipMesh = new THREE.Mesh(wGeo, this.precipMat);
    precipMesh.frustumCulled = false;
    precipMesh.renderOrder = 7;
    this.scene.add(precipMesh);

    // ---- Towering 115m S-Curved Studio Ghibli Tornado + Helical Wind Ribbons + 220 Swirling Debris/Leaves ----
    this.tornadoGroup = new THREE.Group();
    this.tornadoGroup.visible = false;

    const spineUniforms = {
      ...this.field.uniforms,
      uSheath: { value: 0.0 },
    };

    const tVert = /* glsl */ `
      ${COMMON}
      uniform float uSheath;
      out vec3 vWorld;
      out vec3 vN;
      out vec3 vViewDir;
      out vec3 vLocal; // x: angle -pi..pi, y: hFrac 0..1, z: radius
      void main() {
        float hFrac = clamp(position.y / 115.0, 0.0, 1.0);
        //Flaring cloud-to-ground funnel profile: tight dancing foot -> sweeping bell into storm clouds!
        float rad = (1.35 + pow(hFrac, 1.68) * 25.0 + smoothstep(0.75, 1.0, hFrac) * 12.0) * (1.0 + uSheath * 0.28);
        float ang = atan(position.z, position.x);
        float lump = 1.0 + 0.11 * sin(hFrac * 18.0 - uTime * 7.5 + ang * 3.0) + 0.07 * cos(hFrac * 31.0 + uTime * 5.0 - ang * 2.0);
        float r = rad * lump;

        // Sinuous living S-curve bend along the 115m column!
        float bendEnv = sin(hFrac * 3.14159) * 5.2 + hFrac * 2.5;
        vec2 sway = vec2(
          sin(hFrac * 4.4 - uTime * 2.35) + 0.45 * cos(hFrac * 7.5 - uTime * 3.6),
          cos(hFrac * 3.7 - uTime * 1.95) + 0.40 * sin(hFrac * 6.8 - uTime * 3.1)
        ) * bendEnv;

        vec3 localPos = vec3(cos(ang) * r + sway.x, position.y, sin(ang) * r + sway.y);
        vec3 localNor = normalize(vec3(cos(ang), -0.22 * pow(hFrac, 0.7), sin(ang)));

        vec4 w = modelMatrix * vec4(localPos, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * localNor);
        vViewDir = normalize(uCamPos - w.xyz);
        vLocal = vec3(ang, hFrac, r);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `;
    const tFrag = /* glsl */ `
      ${COMMON}
      uniform float uSheath;
      layout(location = 0) out vec4 outC;
      in vec3 vWorld;
      in vec3 vN;
      in vec3 vViewDir;
      in vec3 vLocal;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(vViewDir);
        if (dot(N, V) < 0.0) N = -N;

        float hFrac = vLocal.y;
        float ang = vLocal.x;

        // Rapidly spiraling upward painterly brush-stroke bands!
        float spiral1 = sin(ang * 3.0 + hFrac * 26.0 - uTime * 11.5);
        float spiral2 = cos(ang * 5.0 - hFrac * 38.0 - uTime * 15.0);
        vec2 nUv = vec2(ang / 6.28318 * 2.0 + uTime * 0.45, hFrac * 3.5 - uTime * 0.85);
        float texN = texture(tNoise, nUv).r;
        float band = 0.5 + 0.28 * spiral1 + 0.16 * spiral2 + (texN - 0.5) * 0.45;

        // Cel-stepped Ghibli cloud tones + warm earthy/grassy dust kickup at the foot!
        float sunDot = dot(N, uSunDir) * 0.5 + 0.5;
        float tone = sunDot * 0.68 + band * 0.42;
        vec3 deepSlate = vec3(0.14, 0.21, 0.30);
        vec3 midCloud  = vec3(0.36, 0.46, 0.56);
        vec3 litCloud  = vec3(0.84, 0.90, 0.96);
        vec3 paint = mix(deepSlate, midCloud, smoothstep(0.32, 0.50, tone));
        paint = mix(paint, litCloud, smoothstep(0.66, 0.82, tone));

        // Earthy meadow dust & shredded grass tint swirled up near the ground (< 20m)
        float dustFoot = 1.0 - smoothstep(0.0, 0.22, hFrac);
        vec3 dustCol = mix(vec3(0.36, 0.34, 0.24), meadowGreen(0.55), 0.35);
        paint = mix(paint, dustCol, dustFoot * 0.52);

        vec3 lit = paint * (uSunColor * 0.36 + uSkyColor * 0.68 + 0.14);

        // Soft feathered silhouette (Fresnel) + seamless fade into clouds at top & dust at bottom!
        float fres = pow(clamp(abs(dot(N, V)), 0.0, 1.0), uSheath > 0.5 ? 1.85 : 1.15);
        float vertFade = smoothstep(0.0, 0.04, hFrac) * (1.0 - smoothstep(0.76, 0.99, hFrac));
        float streakAlpha = uSheath > 0.5
          ? smoothstep(0.46, 0.78, band) * 0.46
          : (0.72 + 0.24 * smoothstep(0.4, 0.7, band));
        float a = clamp(fres * vertFade * streakAlpha, 0.0, 0.92);
        if (a < 0.015) discard;
        outC = vec4(mix(lit, applyFog(lit, vWorld), 0.55), a);
      }
    `;

    const funnelGeo = new THREE.CylinderGeometry(1.0, 1.0, 115.0, 36, 52, true);
    funnelGeo.translate(0, 57.5, 0);
    const funnelCoreMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: tVert,
      fragmentShader: tFrag,
      uniforms: spineUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const funnelSheathMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: tVert,
      fragmentShader: tFrag,
      uniforms: { ...this.field.uniforms, uSheath: { value: 1.0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.funnelCore = new THREE.Mesh(funnelGeo, funnelCoreMat);
    this.funnelSheath = new THREE.Mesh(funnelGeo, funnelSheathMat);
    this.funnelCore.renderOrder = 6;
    this.funnelSheath.renderOrder = 6;
    this.tornadoGroup.add(this.funnelCore, this.funnelSheath);

    // 2. Helical Calligraphy Wind-Stream Ribbons + Ground Boiling Dust Skirt + 220 Orbiting Leaves/Debris!
    const debCount = 220;
    const debSeeds = new Float32Array(debCount * 4);
    for (let i = 0; i < debSeeds.length; i++) debSeeds[i] = Math.random();
    const debGeo = new THREE.InstancedBufferGeometry();
    debGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3));
    debGeo.setIndex([0, 1, 2, 0, 2, 3]);
    debGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(debSeeds, 4));
    debGeo.instanceCount = debCount;

    const debVert = /* glsl */ `
      ${COMMON}
      in vec4 aSeed;
      out vec2 vQ;
      out vec3 vWorld;
      out float vKind; // 0 leaf, 1 white wind-streak
      void main() {
        float isStreak = step(0.58, aSeed.w);
        float hFrac = fract(aSeed.y + uTime * (0.22 + 0.18 * aSeed.z));
        float y = hFrac * (isStreak > 0.5 ? 82.0 : 48.0) + 0.4;
        float yh = clamp(y / 115.0, 0.0, 1.0);

        // Follow the exact same S-curve spine as the funnel!
        float bendEnv = sin(yh * 3.14159) * 5.2 + yh * 2.5;
        vec2 sway = vec2(
          sin(yh * 4.4 - uTime * 2.35) + 0.45 * cos(yh * 7.5 - uTime * 3.6),
          cos(yh * 3.7 - uTime * 1.95) + 0.40 * sin(yh * 6.8 - uTime * 3.1)
        ) * bendEnv;

        float funnelR = 1.35 + pow(yh, 1.68) * 25.0;
        float orbitR = funnelR * (1.12 + aSeed.x * (isStreak > 0.5 ? 0.55 : 1.35)) + (1.0 - yh) * 2.4;
        float speed = (6.5 + 4.5 * (1.0 - yh)) * (0.8 + 0.4 * aSeed.z);
        float ang = aSeed.x * 6.28318 + uTime * speed;

        vec3 center = (modelMatrix * vec4(sway.x, y, sway.y, 1.0)).xyz;
        vec3 radial = vec3(cos(ang), 0.0, sin(ang));
        vec3 tangent = normalize(vec3(-sin(ang), 0.28, cos(ang)));
        vec3 pos = center + radial * orbitR;

        vec3 world;
        if (isStreak > 0.5) {
          // Soft feathered brush-stroke wind wisp hugging the circular vortex!
          float len = 0.85 + 1.15 * aSeed.z;
          float wid = 0.09 + 0.08 * aSeed.x;
          vec3 binorm = normalize(cross(tangent, radial));
          world = pos + tangent * (position.x * len) + binorm * (position.y * wid * 2.0);
        } else {
          // Tumbling meadow leaf / grass blade!
          float spin = uTime * 11.0 + aSeed.w * 30.0;
          vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec2 p2 = vec2(position.x * cos(spin) - position.y * sin(spin), position.x * sin(spin) + position.y * cos(spin));
          float sz = 0.16 + 0.18 * aSeed.z;
          world = pos + (cr * p2.x + cu * p2.y * 0.65) * sz;
        }
        vQ = position.xy;
        vWorld = world;
        vKind = isStreak + (1.0 - smoothstep(0.82, 1.0, hFrac)) * 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `;
    const debFrag = /* glsl */ `
      ${COMMON}
      layout(location = 0) out vec4 outC;
      in vec2 vQ;
      in vec3 vWorld;
      in float vKind;
      void main() {
        if (vKind > 0.5) {
          float a = (1.0 - abs(vQ.x)) * (1.0 - abs(vQ.y) * 2.0) * 0.58;
          if (a < 0.02) discard;
          vec3 c = vec3(0.92, 0.96, 1.02) * (uSunColor * 0.32 + uSkyColor * 0.75 + 0.22);
          outC = vec4(applyFog(c, vWorld), a);
        } else {
          float d = length(vQ * vec2(0.8, 1.6));
          if (d > 0.85) discard;
          vec3 leafCol = meadowGreen(0.65) * (uSunColor * 0.35 + uSkyColor * 0.65 + 0.12);
          outC = vec4(applyFog(leafCol, vWorld), 0.92);
        }
      }
    `;
    const debMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: debVert,
      fragmentShader: debFrag,
      uniforms: this.field.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.tornadoDebris = new THREE.Mesh(debGeo, debMat);
    this.tornadoDebris.frustumCulled = false;
    this.tornadoDebris.renderOrder = 7;
    this.tornadoGroup.add(this.tornadoDebris);
    this.tornadoRibbons = [];
    this.scene.add(this.tornadoGroup);
  }

  // ============================================================================
  // 3. Dynamic Endless Route & Multi-Biome Terrain/Paint Sculptor
  // ============================================================================

  _registerSegInGrid(seg) {
    const reach = seg.lake ? Math.max(96.0, Math.max(seg.lake.rx, seg.lake.rz) * 1.52) : 82.0;
    const minX = Math.min(seg.ax, seg.bx, seg.lake ? seg.lake.cx : seg.ax) - reach;
    const maxX = Math.max(seg.ax, seg.bx, seg.lake ? seg.lake.cx : seg.bx) + reach;
    const minZ = Math.min(seg.az, seg.bz, seg.lake ? seg.lake.cz : seg.az) - reach;
    const maxZ = Math.max(seg.az, seg.bz, seg.lake ? seg.lake.cz : seg.bz) + reach;
    const cx0 = Math.floor(minX / GRID_CELL);
    const cx1 = Math.floor(maxX / GRID_CELL);
    const cz0 = Math.floor(minZ / GRID_CELL);
    const cz1 = Math.floor(maxZ / GRID_CELL);
    seg._gridBounds = [cx0, cx1, cz0, cz1];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cz}`;
        let list = this.spatialCells.get(key);
        if (!list) { list = []; this.spatialCells.set(key, list); }
        if (!list.includes(seg)) list.push(seg);
      }
    }
  }

  _unregisterSegFromGrid(seg) {
    if (!seg._gridBounds) return;
    const [cx0, cx1, cz0, cz1] = seg._gridBounds;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${cx},${cz}`;
        const list = this.spatialCells.get(key);
        if (!list) continue;
        const idx = list.indexOf(seg);
        if (idx !== -1) list.splice(idx, 1);
        if (list.length === 0) this.spatialCells.delete(key);
      }
    }
    if (seg.lake) {
      const li = this.lakes.indexOf(seg.lake);
      if (li !== -1) this.lakes.splice(li, 1);
    }
  }

  _makeLakeSpec(cx, cz, rx, rz, ax, az, phase = 0.0) {
    // Anchor water level to the low side of the natural terrain around the basin so water never floats above downhill approaches!
    const h0 = macroTerrainAt(cx, cz);
    const h1 = macroTerrainAt(cx + ax * rz * 0.85, cz + az * rz * 0.85);
    const h2 = macroTerrainAt(cx - ax * rz * 0.85, cz - az * rz * 0.85);
    const h3 = macroTerrainAt(cx - az * rx * 0.85, cz + ax * rx * 0.85);
    const h4 = macroTerrainAt(cx + az * rx * 0.85, cz - ax * rx * 0.85);
    const lowH = Math.min(h0, h1, h2, h3, h4);
    return {
      cx, cz, rx, rz, ax, az, phase,
      waterY: lowH - 0.4,
      bedDepth: 4.5,
    };
  }

  _pickNextBiome(currentBiome) {
    const order = ['meadow', 'town', 'lakes', 'forest', 'canyon'];
    const curI = Math.max(0, order.indexOf(currentBiome));
    return order[(curI + 1) % order.length];
  }

  /** Deterministic region -> biome map so adjacent regions can cross-fade smoothly over 160 metres! */
  _getRegionBiome(regionIdx) {
    if (regionIdx <= 0) return this.regionBiomes.get(0) || 'meadow';
    let b = this.regionBiomes.get(regionIdx);
    if (!b) {
      const prev = this._getRegionBiome(regionIdx - 1);
      b = this._pickNextBiome(prev);
      this.regionBiomes.set(regionIdx, b);
    }
    return b;
  }

  /**
   * Returns smooth C1-continuous biome blend weights { meadow, town, lakes, forest, canyon } at arc-length `s`.
   * Cross-fades gracefully over +-80.6m (161m total!) across every 504m region boundary — ZERO abrupt cuts!
   */
  getBiomeWeightsAtS(s) {
    const w = { meadow: 0, town: 0, lakes: 0, forest: 0, canyon: 0 };
    if (s <= 0) {
      w[this._getRegionBiome(0)] = 1;
      return w;
    }
    const regionLen = REGION_SEGS * SEG_LEN; // 504m
    const rFloat = s / regionLen;
    const r = Math.floor(rFloat);
    const f = rFloat - r; // 0..1
    const FADE = 0.16;    // 0.16 * 504m = 80.6m each side (161.2m smooth transition zone!)
    const curB = this._getRegionBiome(r);

    if (f < FADE && r > 0) {
      const prevB = this._getRegionBiome(r - 1);
      const u = smoothstep(0, 1, 0.5 + 0.5 * (f / FADE)); // 0.5 -> 1.0
      w[prevB] += (1 - u);
      w[curB] += u;
    } else if (f > 1 - FADE) {
      const nextB = this._getRegionBiome(r + 1);
      const u = smoothstep(0, 1, 0.5 * ((f - (1 - FADE)) / FADE)); // 0.0 -> 0.5
      w[curB] += (1 - u);
      w[nextB] += u;
    } else {
      w[curB] = 1;
    }
    return w;
  }

  _appendNextSegment() {
    const idx = this.nextSegIndex++;
    const s0 = idx * SEG_LEN;
    const s1 = (idx + 1) * SEG_LEN;
    const regionIdx = Math.floor(Math.max(0, idx) / REGION_SEGS);
    const inRegion = ((idx % REGION_SEGS) + REGION_SEGS) % REGION_SEGS;

    const biome = idx < 0 ? this._getRegionBiome(0) : this._getRegionBiome(regionIdx);
    const rnd = mulberry(1009 + idx * 7919);

    // Pure straight-ahead flight along the scenic valley line with only imperceptible natural breeze micro-sway!
    const baseHeading = 0.6435; // atan2(0.6, 0.8)
    const targetH = baseHeading + (idx > 1 ? Math.sin(idx * 0.16) * 0.035 : 0);
    const yawDelta = THREE.MathUtils.clamp(targetH - this.genHeading, -0.025, 0.025);
    const h0 = this.genHeading;
    const h1 = h0 + yawDelta;
    this.genHeading = h1;

    const ax = this.genX;
    const az = this.genZ;
    const midH = (h0 + h1) * 0.5;
    const bx = ax + Math.sin(midH) * SEG_LEN;
    const bz = az + Math.cos(midH) * SEG_LEN;
    this.genX = bx;
    this.genZ = bz;

    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len, tz = dz / len;
    const rx = -tz, rz = tx;

    const seg = {
      idx, s0, s1,
      ax, az, bx, bz,
      tx, tz, rx, rz,
      len,
      yawDelta,
      biome,
      inRegion,
      regionIdx,
      lake: null,
    };

    // Place lakes inside the interior core of `lakes` regions (segments 4, 9 of 14) so lakes never straddle a boundary!
    if ((biome === 'lakes' && (inRegion === 4 || inRegion === 9)) || (biome === 'meadow' && idx === 6)) {
      const cx = (ax + bx) * 0.5 + rx * (biome === 'meadow' ? 16 : (rnd() - 0.5) * 14);
      const cz = (az + bz) * 0.5 + rz * (biome === 'meadow' ? 16 : (rnd() - 0.5) * 14);
      const lrx = biome === 'lakes' ? 44 + rnd() * 14 : 30;
      const lrz = biome === 'lakes' ? 56 + rnd() * 16 : 40;
      const lake = this._makeLakeSpec(cx, cz, lrx, lrz, tx, tz, rnd() * TAU);
      seg.lake = lake;
      this.lakes.push(lake);
    }

    this.segments.push(seg);
    this._registerSegInGrid(seg);
    return seg;
  }

  /** Fast O(1) query of world height & grass/flower/path map at any (x, z) in (-inf, +inf)! */
  sampleWorld(x, z) {
    let h = macroTerrainAt(x, z);
    let dry = 0.24;
    let growth = 1.0;
    let wet = 0.0;
    // Natural wildflower drifts everywhere in meadows
    const fNoise = Math.sin(x * 0.045 + 0.7) * Math.cos(z * 0.041 - 0.4) * 0.5 + 0.5;
    let flowers = fNoise > 0.48 ? Math.min(1, (fNoise - 0.48) * 1.9) : 0.12;

    const key = `${Math.floor(x / GRID_CELL)},${Math.floor(z / GRID_CELL)}`;
    const list = this.spatialCells.get(key);
    if (!list) return { h, dry, growth, wet, flowers };

    let bestDist = 1e9;
    let bestSeg = null;
    let bestT = 0;
    let bestSide = 0;

    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const vx = x - s.ax, vz = z - s.az;
      const t = Math.min(1, Math.max(0, (vx * s.tx + vz * s.tz) / s.len));
      const px = s.ax + s.tx * (t * s.len);
      const pz = s.az + s.tz * (t * s.len);
      const d = Math.hypot(x - px, z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestSeg = s;
        bestT = t;
        bestSide = (x - px) * s.rx + (z - pz) * s.rz;
      }
      // Carve organic multi-lobe natural mirror-lake basin if this segment owns a lake!
      if (s.lake) {
        const L = s.lake;
        const ox = x - L.cx, oz = z - L.cz;
        const u = (-ox * L.az + oz * L.ax) / L.rx;
        const v = (ox * L.ax + oz * L.az) / L.rz;
        const ang = Math.atan2(v, u);
        const rim = lakeRimFactor(ang, L.phase || 0);
        const ld = Math.hypot(u, v) / rim;
        if (ld < 1.38) {
          const shoreBlend = 1.0 - smoothstep(0.96, 1.38, ld);
          const bankH = L.waterY + 1.1;
          h = h * (1.0 - shoreBlend) + Math.max(bankH, h * 0.2 + bankH * 0.8) * shoreBlend;
          if (ld < 1.0) {
            // Guaranteed submerged bowl inside ld < 0.97 so the entire lake surface is deep, clear water!
            const inner = Math.max(0, 1.0 - Math.pow(ld / 0.97, 2.2));
            const bedH = L.waterY + 0.18 - (L.bedDepth + 0.35) * inner;
            const cupK = 1.0 - smoothstep(0.84, 1.0, ld);
            h = h * (1.0 - cupK) + bedH * cupK;
          }
          if (h < L.waterY - 0.03) {
            wet = 1.0;
            growth = 0.0;
            flowers = 0.0;
          } else if (ld < 1.24) {
            wet = Math.max(wet, 0.45);
            growth = 1.0;
            flowers = Math.max(flowers, 0.90);
          }
        }
      }
    }

    if (bestSeg && bestDist < 72.0) {
      const sAlong = bestSeg.s0 + bestT * SEG_LEN;
      const bw = this.getBiomeWeightsAtS(sAlong);

      // 1. Meadow & Town continuous footpath / promenade blend (dirt path gently widens into cobblestone street!)
      if (bw.meadow > 0.01 || bw.town > 0.01) {
        if (bw.town > 0.01) {
          const centerH = macroTerrainAt(
            bestSeg.ax + bestSeg.tx * bestT * SEG_LEN,
            bestSeg.az + bestSeg.tz * bestT * SEG_LEN
          );
          const flatK = (1.0 - smoothstep(26.0, 58.0, bestDist)) * bw.town;
          h = h + (centerH - h) * flatK * 0.88;
        }
        const meander = Math.sin(sAlong * 0.07) * 2.8 * (1.0 - bw.town * 0.85);
        const halfRoad = 1.65 * bw.meadow + 5.2 * bw.town;
        const pd = Math.abs(bestSide - meander);
        if (pd < halfRoad + 1.4 && wet < 0.3) {
          const pk = (1.0 - smoothstep(halfRoad - 0.8, halfRoad + 1.3, pd)) * Math.min(1, bw.meadow + bw.town);
          growth = Math.min(growth, 1.0 - pk * 0.90);
          dry = Math.max(dry, (0.55 * bw.meadow + 0.62 * bw.town) * pk);
          flowers *= (1.0 - pk);
        } else if (bw.meadow > 0.1 && pd < 16.0 && wet < 0.3) {
          flowers = Math.max(flowers, 0.72 * bw.meadow);
        }
      }

      // 2. Forest lush woodland tint ramps smoothly in & out
      if (bw.forest > 0.01 && wet < 0.5) {
        dry = dry * (1.0 - bw.forest) + 0.08 * bw.forest;
        wet = Math.max(wet, 0.35 * bw.forest);
        flowers = Math.max(flowers, 0.42 * bw.forest);
      }

      // 3. Canyon terraced valley walls rise & subside smoothly over 160m — ZERO cliff seams!
      if (bw.canyon > 0.01) {
        const wall = smoothstep(14.0, 38.0, bestDist) * (1.0 - smoothstep(48.0, 72.0, bestDist));
        const smoothTerrace = wall * 0.65 + (Math.floor(wall * 4.5) / 4.5) * 0.35;
        h += (wall * 15.0 + smoothTerrace * 9.5) * bw.canyon;
        dry = Math.max(dry, 0.68 * (1.0 - smoothstep(0.0, 52.0, bestDist)) * bw.canyon);
        if (bestDist > 13.0 && bestDist < 36.0) {
          growth = Math.min(growth, 1.0 - 0.65 * bw.canyon);
        }
      }
    }

    return { h, dry, growth, wet, flowers };
  }

  // ============================================================================
  // 4. Toroidal Map Baking & Incremental Row/Column Streaming
  // ============================================================================

  _bakeCell(ix, iz) {
    const x = ix + 0.5;
    const z = iz + 0.5;
    const s = this.sampleWorld(x, z);
    const wi = ix & this.MASK;
    const wj = iz & this.MASK;
    const k = wi + wj * this.RES;
    this.field.heights[k] = s.h;
    const m = k * 4;
    this.field.map[m]     = Math.round(255 * Math.min(1, Math.max(0, s.dry)));
    this.field.map[m + 1] = Math.round(255 * Math.min(1, Math.max(0, s.growth)));
    this.field.map[m + 2] = Math.round(255 * Math.min(1, Math.max(0, s.wet)));
    this.field.map[m + 3] = Math.round(255 * Math.min(1, Math.max(0, s.flowers)));
  }

  _bakeSlopeCell(sx, sz) {
    const x = sx * 2 + 1.0;
    const z = sz * 2 + 1.0;
    const hx = (this.field.heightAt(x + 16, z) - this.field.heightAt(x - 16, z)) / 32;
    const hz = (this.field.heightAt(x, z + 16) - this.field.heightAt(x, z - 16)) / 32;
    const wi = sx & this.SLOPE_MASK;
    const wj = sz & this.SLOPE_MASK;
    const k = (wi + wj * this.SLOPE_RES) * 2;
    this.slopeData[k]     = Math.round(255 * Math.min(1, Math.max(0, 0.5 + hx * 2)));
    this.slopeData[k + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + hz * 2)));
  }

  _bakeFullWindow(cx, cz) {
    this.winCenterX = Math.floor(cx);
    this.winCenterZ = Math.floor(cz);
    const half = this.RES >> 1;
    for (let j = -half; j < half; j++) {
      const iz = this.winCenterZ + j;
      for (let i = -half; i < half; i++) {
        this._bakeCell(this.winCenterX + i, iz);
      }
    }
    const shalf = this.SLOPE_RES >> 1;
    const scx = this.winCenterX >> 1;
    const scz = this.winCenterZ >> 1;
    for (let j = -shalf; j < shalf; j++) {
      for (let i = -shalf; i < shalf; i++) {
        this._bakeSlopeCell(scx + i, scz + j);
      }
    }
    this.field.tHeight.needsUpdate = true;
    this.field.tMap.needsUpdate = true;
    this.tSlope.needsUpdate = true;
    this.castAllShadows(this.sky.sunDir);
  }

  _streamToroidalWindow(cx, cz) {
    const targetX = Math.floor(cx);
    const targetZ = Math.floor(cz);
    const dx = targetX - this.winCenterX;
    const dz = targetZ - this.winCenterZ;
    // Stream in 16m steps (within the 512m - 495m = 17m far-blend margin) to cut 8MB GPU texture uploads by 63%!
    if (Math.abs(dx) < 16 && Math.abs(dz) < 16 && this.refreshQueue.length === 0) return;

    const half = this.RES >> 1;
    let dirty = false;

    if (Math.abs(dx) >= 240 || Math.abs(dz) >= 240) {
      this._bakeFullWindow(targetX, targetZ);
      return;
    }

    while (this.winCenterX !== targetX) {
      const step = targetX > this.winCenterX ? 1 : -1;
      const newX = step > 0 ? this.winCenterX + half : this.winCenterX - half - 1;
      this.winCenterX += step;
      const wx = newX & this.MASK;
      for (let j = -half; j < half; j++) {
        const iz = this.winCenterZ + j;
        this._bakeCell(newX, iz);
        this.shadeData[wx + (iz & this.MASK) * this.RES] = 0;
      }
      const sx = newX >> 1;
      const scz = this.winCenterZ >> 1;
      for (let j = -(this.SLOPE_RES >> 1); j < (this.SLOPE_RES >> 1); j++) {
        this._bakeSlopeCell(sx, scz + j);
      }
      dirty = true;
    }

    while (this.winCenterZ !== targetZ) {
      const step = targetZ > this.winCenterZ ? 1 : -1;
      const newZ = step > 0 ? this.winCenterZ + half : this.winCenterZ - half - 1;
      this.winCenterZ += step;
      const wz = newZ & this.MASK;
      for (let i = -half; i < half; i++) {
        const ix = this.winCenterX + i;
        this._bakeCell(ix, newZ);
        this.shadeData[(ix & this.MASK) + wz * this.RES] = 0;
      }
      const sz = newZ >> 1;
      const scx = this.winCenterX >> 1;
      for (let i = -(this.SLOPE_RES >> 1); i < (this.SLOPE_RES >> 1); i++) {
        this._bakeSlopeCell(scx + i, sz);
      }
      dirty = true;
    }

    // Drain up to 16 background Z-rows if a Fork just switched the upcoming scene!
    let drained = 0;
    while (this.refreshQueue.length > 0 && drained < 16) {
      const iz = this.refreshQueue.shift();
      for (let i = -half; i < half; i++) this._bakeCell(this.winCenterX + i, iz);
      const sz = iz >> 1, scx = this.winCenterX >> 1;
      for (let i = -(this.SLOPE_RES >> 1); i < (this.SLOPE_RES >> 1); i++) this._bakeSlopeCell(scx + i, sz);
      drained++;
      dirty = true;
    }

    if (dirty) {
      // Existing tree shadows use world-fixed toroidal indices (ix & 1023, iz & 1023) so they never shift;
      // wrapped outer strips were zeroed above and newly spawned chunks stamp their own shadows!
      this.tShade.needsUpdate = true;
      this.field.tHeight.needsUpdate = true;
      this.field.tMap.needsUpdate = true;
      this.tSlope.needsUpdate = true;
    }
  }

  _stampTreeShadow(x, z, kindIdx, scale, sunDir) {
    if (kindIdx > 3) return; // bushes don't need wide canopy shadow
    const kind = this.treeKinds[kindIdx];
    const flat = Math.hypot(sunDir.x, sunDir.z) || 1e-3;
    const sx = sunDir.x / flat, sz = sunDir.z / flat;
    const slope = flat / Math.max(sunDir.y, 0.14);
    const r = kind.crown * scale * 1.02;
    const long = Math.hypot(r, kind.height * 0.28 * scale * slope);
    const cx = x - sx * kind.crownY * scale * slope;
    const cz = z - sz * kind.crownY * scale * slope;
    const reach = Math.min(42, long + 2);
    const i0 = Math.floor(cx - reach), i1 = Math.ceil(cx + reach);
    const j0 = Math.floor(cz - reach), j1 = Math.ceil(cz + reach);
    for (let j = j0; j <= j1; j++) {
      const wj = j & this.MASK;
      const dz = (j + 0.5) - cz;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) - cx;
        const al = (dx * sx + dz * sz) / long;
        const ac = (-dx * sz + dz * sx) / r;
        const d = Math.hypot(al, ac);
        if (d >= 1.06) continue;
        const ang = Math.atan2(ac, al);
        const edge = 0.9 + 0.09 * Math.sin(ang * 5 + x) + 0.06 * Math.sin(ang * 9 + z);
        const v = Math.round(255 * (1 - smoothstep(edge - 0.16, edge + 0.04, d)));
        const at = (i & this.MASK) + wj * this.RES;
        if (v > this.shadeData[at]) this.shadeData[at] = v;
      }
    }
  }

  castAllShadows(sunDir) {
    this.shadeData.fill(0);
    for (const chunk of this.chunks.values()) {
      for (const [x, z, k, sc] of chunk.trees) {
        if (Math.abs(x - this.winCenterX) < 480 && Math.abs(z - this.winCenterZ) < 480) {
          this._stampTreeShadow(x, z, k, sc, sunDir);
        }
      }
    }
    this.tShade.needsUpdate = true;
  }

  // ============================================================================
  // 5. Chunked 3D Biome Landmark & Prop Spawner (Spawns Ahead, Disposes Behind!)
  // ============================================================================

  _spawnChunkForSegment(seg) {
    if (this.chunks.has(seg.idx)) return;
    const group = new THREE.Group();
    const trees = [];       // [x, z, kind, scale, turn]
    const stones = [];      // [x, z, size, turn, kind, tall, lean]
    const buildings = [];   // { x, z, y, turn, scale, shape, wall, roof }
    const windmills = [];   // { sailsMesh, baseQuat, angle }
    const collectibles = [];
    const obstacles = [];
    const turnGates = [];

    const rnd = mulberry(4001 + seg.idx * 12347);
    const b = seg.biome;
    const midS = (seg.s0 + seg.s1) * 0.5;
    const midX = (seg.ax + seg.bx) * 0.5;
    const midZ = (seg.az + seg.bz) * 0.5;
    const yaw = Math.atan2(-seg.tx, -seg.tz); // rig/building orientation along route

    // Helper: local offset (alongF 0..1, sideX metres) -> world (x, z, groundY)
    const atLocal = (f, lx) => {
      const x = seg.ax + seg.tx * (f * seg.len) + seg.rx * lx;
      const z = seg.az + seg.tz * (f * seg.len) + seg.rz * lx;
      return [x, z, this.field.heightAt(x, z)];
    };

    // Opening segment 0: place the iconic Great Old Tree beside the starting hilltop shoulder (exact Image-2 framing!)
    if (seg.idx === 0) {
      const [tx, tz] = atLocal(0.18, 12.5);
      trees.push([tx, tz, 0, 1.05, 2.2]);
      const [tx2, tz2] = atLocal(0.32, -16.5);
      trees.push([tx2, tz2, 1, 1.55, 0.8]);
    }

    // ---- Smoothly Cross-Faded Multi-Biome 3D Scenery & Obstacles ----
    const bw = this.getBiomeWeightsAtS(midS);
    const localGeosToDispose = [];
    const localMatsToDispose = [];

    // Any mirror lake carved on this segment is always spawned cleanly
    if (seg.lake) {
      const L = seg.lake;
      const reach = Math.max(L.rx, L.rz) * 1.45;
      const planeGeo = new THREE.PlaneGeometry(reach * 2, reach * 2, 1, 1);
      planeGeo.rotateX(-Math.PI / 2);
      const lakeMat = this.makeLakeMat(L.cx, L.cz, L.rx, L.rz, L.ax, L.az, L.phase);
      const lakeMesh = new THREE.Mesh(planeGeo, lakeMat);
      lakeMesh.position.set(L.cx, L.waterY, L.cz);
      lakeMesh.frustumCulled = false;
      lakeMesh.renderOrder = 5;
      group.add(lakeMesh);
      localGeosToDispose.push(planeGeo);
      localMatsToDispose.push(lakeMat);
    }

    // 1. Meadow Scenery (scales smoothly with bw.meadow)
    if (bw.meadow > 0.12) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.72 * bw.meadow) {
          const baseSide = side * (22 + rnd() * 44);
          const count = 1 + Math.round((1 + rnd() * 3) * bw.meadow);
          for (let i = 0; i < count; i++) {
            const [x, z] = atLocal(rnd(), baseSide + (rnd() - 0.5) * 14);
            trees.push([x, z, 1 + Math.floor(rnd() * 3), 1.15 + rnd() * 0.85, rnd() * TAU]);
          }
        }
        const nStones = Math.ceil(3 * bw.meadow);
        for (let i = 0; i < nStones; i++) {
          const [sx, sz] = atLocal(rnd(), side * (9 + rnd() * 26));
          stones.push([sx, sz, 0.4 + rnd() * 0.85, rnd() * TAU, i % 3, 0.75 + 0.4 * rnd(), (rnd() - 0.5) * 0.25]);
          if (rnd() < 0.65) trees.push([sx + 1.4, sz - 1.1, 4 + (i % 2), 0.7 + 0.7 * rnd(), rnd() * TAU]);
        }
      }
      if (bw.meadow > 0.65 && seg.idx >= 2 && seg.inRegion % 4 === 2) {
        const side = (seg.inRegion % 2 === 0 ? 1 : -1);
        const lx = side * (6.8 + rnd() * 3.0);
        const [wx, wz, wy] = atLocal(0.5, lx);
        const wYaw = yaw + side * 0.25;
        this._addWindmill(group, wx, wy, wz, wYaw, 1.15, windmills, buildings);
        // Rotating wooden sails disc slightly ahead of the stone windmill tower
        obstacles.push({ s: midS - 2.4, localX: lx, localY: 10.5, radiusX: 4.1, radiusY: 4.1, hit: false, nearMissed: false });
      }
      if (seg.idx === 4 || (bw.meadow > 0.5 && seg.inRegion === 8)) {
        const side = seg.idx === 4 ? -1 : 1;
        const [fx, fz, fy] = atLocal(0.5, side * 54);
        buildings.push(
          { x: fx, y: fy, z: fz, turn: yaw + 0.4, scale: 1.45, shape: 'house', wall: WALL_PALETTE[0], roof: ROOF_PALETTE[0] },
          { x: fx + 16, y: this.field.heightAt(fx + 16, fz + 8), z: fz + 8, turn: yaw + 1.8, scale: 1.25, shape: 'cottage', wall: WALL_PALETTE[2], roof: ROOF_PALETTE[2] }
        );
      }
    }

    // 2. Town Scenery (tapers organically from outskirts cottages bw.town~0.25 -> full bustling red-roof center bw.town>0.85 -> outskirts!)
    if (bw.town > 0.16) {
      const shapes = ['house', 'tall', 'wing', 'cottage', 'long'];
      for (const side of [-1, 1]) {
        for (const f of [0.24, 0.74]) {
          // Outskirts have sparser cottages set slightly further back; town core has full street frontage!
          if (rnd() > bw.town * 1.12) continue;
          const setback = (1.0 - bw.town) * 10.0;
          const sh = bw.town < 0.65 ? 'cottage'
            : (seg.inRegion === 6 && side === 1 && f < 0.5) ? 'church'
              : (seg.inRegion % 4 === 1 && f > 0.5 && side === -1) ? 'slim'
                : shapes[Math.floor(rnd() * shapes.length)];
          // Align long naves, churches & courtyard-wings along the boulevard (wing's +X annex pointing outward away from street!)
          const alignAlongStreet = sh === 'long' || sh === 'church' || sh === 'wing' || rnd() < 0.45;
          const baseTurn = alignAlongStreet
            ? yaw + (side > 0 ? 0 : Math.PI)
            : yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
          const streetOffset = alignAlongStreet ? 14.2 : 15.8;
          const lx = side * (streetOffset + setback + rnd() * 2.8);
          const [bx, bz, by] = atLocal(f, lx);
          buildings.push({
            x: bx, y: by, z: bz,
            turn: baseTurn + (rnd() - 0.5) * 0.14,
            scale: (0.98 + 0.22 * bw.town) + rnd() * 0.20,
            shape: sh,
            wall: WALL_PALETTE[Math.floor(rnd() * WALL_PALETTE.length)],
            roof: sh === 'church' ? SLATE_ROOF : ROOF_PALETTE[Math.floor(rnd() * ROOF_PALETTE.length)],
          });
        }
        if (bw.town > 0.55 && rnd() < bw.town) {
          const [ox, oz, oy] = atLocal(0.5, side * (32 + rnd() * 14));
          buildings.push({
            x: ox, y: oy, z: oz,
            turn: yaw + rnd() * 1.2,
            scale: 1.25 + rnd() * 0.35,
            shape: shapes[Math.floor(rnd() * shapes.length)],
            wall: WALL_PALETTE[Math.floor(rnd() * WALL_PALETTE.length)],
            roof: ROOF_PALETTE[Math.floor(rnd() * ROOF_PALETTE.length)],
          });
        }
        if (rnd() < 0.8) {
          const [tx, tz] = atLocal(0.5, side * (12.2 + (1.0 - bw.town) * 5.0));
          trees.push([tx, tz, 2, 0.85 + rnd() * 0.45, rnd() * TAU]);
        }
      }
      if (bw.town > 0.88 && (seg.inRegion === 5 || seg.inRegion === 10)) {
        const [ax, az, ay] = atLocal(0.5, 0);
        buildings.push({
          x: ax, y: ay, z: az,
          turn: yaw,
          scale: 1.0,
          shape: 'townArch',
          wall: WALL_PALETTE[0],
          roof: ROOF_PALETTE[1],
        });
      }
    }

    // 3. Lakeshore Groves & Boulders (scales smoothly with bw.lakes)
    if (bw.lakes > 0.15) {
      for (const side of [-1, 1]) {
        if (rnd() > bw.lakes * 1.15) continue;
        const bankOffset = seg.lake ? (seg.lake.rx * 1.18 + 8 + rnd() * 16) : (22 + rnd() * 24);
        const [tx, tz] = atLocal(0.3 + rnd() * 0.4, side * bankOffset);
        trees.push([tx, tz, 1 + Math.floor(rnd() * 3), 1.2 + rnd() * 0.65, rnd() * TAU]);
        const [bx, bz] = atLocal(rnd(), side * (bankOffset - 6 + rnd() * 8));
        trees.push([bx, bz, 4 + (seg.idx % 2), 0.85 + rnd() * 0.65, rnd() * TAU]);
        stones.push([bx + side * 1.8, bz, 0.55 + rnd() * 0.85, rnd() * TAU, 0, 0.72, 0.1]);
      }
    }

    // 4. Ancient Woodland (ramps smoothly from scattered edge trees -> deep overarching canopy -> clearing!)
    if (bw.forest > 0.12) {
      for (const side of [-1, 1]) {
        if (rnd() < bw.forest * 1.1) {
          const nearLx = side * (13.0 + (1.0 - bw.forest) * 8.0 + rnd() * 5.0);
          const [nx, nz] = atLocal(0.28 + rnd() * 0.4, nearLx);
          const isGiant = bw.forest > 0.55 && rnd() < 0.42;
          trees.push([nx, nz, isGiant ? 0 : 1 + Math.floor(rnd() * 3), (isGiant ? 0.92 : 1.35) * (0.75 + 0.3 * bw.forest), rnd() * TAU]);
        }
        const outerCount = Math.ceil(3 * bw.forest);
        for (let k = 0; k < outerCount; k++) {
          const [ox, oz] = atLocal(rnd(), side * (22 + rnd() * 38));
          trees.push([ox, oz, 1 + (k % 3), 1.25 + rnd() * 0.75, rnd() * TAU]);
        }
        if (bw.forest > 0.35) {
          const [ux, uz] = atLocal(rnd(), side * (9.0 + rnd() * 12));
          trees.push([ux, uz, 4 + (seg.idx % 2), 0.85 + rnd() * 0.7, rnd() * TAU]);
          stones.push([ux - side * 1.2, uz, 0.55 + rnd() * 0.9, rnd() * TAU, seg.idx % 3, 0.8, 0.12]);
        }
      }
      if (bw.forest > 0.75 && seg.inRegion % 3 === 1) {
        const side = seg.inRegion % 2 === 0 ? -1 : 1;
        const lx = side * (4.6 + rnd() * 2.5);
        const [px, pz] = atLocal(0.5, lx);
        trees.push([px, pz, 1, 1.32, rnd() * TAU]);
        obstacles.push({ s: midS, localX: lx, localY: 6.2, radiusX: 3.4, radiusY: 6.2, hit: false, nearMissed: false });
      }
    }

    // 5. Canyon Monoliths (stone scale ramps up smoothly from hillside boulders -> towering monoliths -> foothills!)
    if (bw.canyon > 0.12) {
      for (const side of [-1, 1]) {
        const nMono = Math.ceil(3 * bw.canyon);
        for (let k = 0; k < nMono; k++) {
          const [cx, cz] = atLocal(rnd(), side * (16 + rnd() * 26));
          const sz = (1.2 + 3.2 * bw.canyon) * (0.75 + 0.5 * rnd());
          stones.push([cx, cz, sz, rnd() * TAU, k % 3, 1.0 + 1.1 * bw.canyon * rnd(), (rnd() - 0.5) * 0.22]);
        }
      }
      if (bw.canyon > 0.78 && seg.inRegion % 3 === 2) {
        const lx = (rnd() - 0.5) * 10.0;
        const [mx, mz] = atLocal(0.5, lx);
        stones.push([mx, mz, 3.0, rnd() * TAU, 1, 2.6, 0.08]);
        obstacles.push({ s: midS, localX: lx, localY: 4.5, radiusX: 2.8, radiusY: 5.2, hit: false, nearMissed: false });
      }
    }

    // ---- Starlight Envelopes & Delicate Wind Boost Rings along the Straight Flight Path ----
    if (seg.idx >= 1) {
      const sideBias = Math.sin(seg.idx * 1.4) * 5.8;
      const hBias = 2.6 + (Math.cos(seg.idx * 1.1) * 0.5 + 0.5) * 3.8;
      for (const f of [0.28, 0.68]) {
        const lx = sideBias + (f - 0.48) * 3.2;
        const [ex, ez, ey] = atLocal(f, lx);
        const envGroup = new THREE.Group();
        envGroup.position.set(ex, ey + hBias, ez);
        envGroup.add(new THREE.Mesh(this.envBoxGeo, this.envMat));
        const seal = new THREE.Mesh(this.sealGeo, this.sealMat);
        seal.position.z = 0.04;
        envGroup.add(seal);
        group.add(envGroup);
        collectibles.push({ mesh: envGroup, worldPos: envGroup.position.clone(), collected: false, value: 100, isWindRing: false });
      }
      if (seg.idx % 3 === 0) {
        const [rx, rz, ry] = atLocal(0.5, -sideBias * 0.5);
        const rMesh = new THREE.Mesh(this.boostRingGeo, this.ringMat);
        rMesh.position.set(rx, ry + 4.2, rz);
        rMesh.lookAt(rx + seg.tx, ry + 4.2, rz + seg.tz);
        group.add(rMesh);
        collectibles.push({ mesh: rMesh, worldPos: rMesh.position.clone(), collected: false, value: 220, isWindRing: true });
      }
    }

    // ---- Batch Trees, Stones & Buildings into Per-Chunk InstancedMeshes ----
    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const tilt = new THREE.Quaternion();
    const up = new V3(0, 1, 0);
    const xAxis = new V3(1, 0, 0);

    this.treeKinds.forEach((kind, k) => {
      const mine = trees.filter((t) => t[2] === k);
      if (!mine.length) return;
      const leaves = new THREE.InstancedMesh(kind.leaves, this.treeMats.leafMat, mine.length);
      const wood = new THREE.InstancedMesh(kind.wood, this.treeMats.woodMat, mine.length);
      const core = new THREE.InstancedMesh(kind.core, this.treeMats.coreMat, mine.length);
      mine.forEach(([x, z, , sc, turn], i) => {
        quat.setFromAxisAngle(up, turn);
        mat4.compose(new V3(x, this.field.heightAt(x, z), z), quat, new V3(sc, sc * (0.94 + 0.08 * (i % 3)), sc));
        leaves.setMatrixAt(i, mat4);
        wood.setMatrixAt(i, mat4);
        core.setMatrixAt(i, mat4);
        this._stampTreeShadow(x, z, k, sc, this.sky.sunDir);
      });
      leaves.frustumCulled = wood.frustumCulled = core.frustumCulled = false;
      group.add(wood, core, leaves);
    });
    if (trees.length) this.tShade.needsUpdate = true;

    this.stoneGeos.forEach((sGeo, k) => {
      const mine = stones.filter((s) => s[4] === k);
      if (!mine.length) return;
      const mesh = new THREE.InstancedMesh(sGeo, this.stoneMat, mine.length);
      mine.forEach(([x, z, sz, turn, , tall, lean], i) => {
        quat.setFromAxisAngle(up, turn).multiply(tilt.setFromAxisAngle(xAxis, lean));
        mat4.compose(new V3(x, this.field.heightAt(x, z) + sz * 0.06, z), quat, new V3(sz, sz * tall, sz));
        mesh.setMatrixAt(i, mat4);
      });
      mesh.frustumCulled = false;
      group.add(mesh);
    });

    const buildingColliders = [];
    const byShape = new Map();
    for (const bld of buildings) {
      const col = this._buildColliderForBuilding(bld);
      if (col) buildingColliders.push(col);
      if (bld.skipBatch) continue;
      let arr = byShape.get(bld.shape);
      if (!arr) { arr = []; byShape.set(bld.shape, arr); }
      arr.push(bld);
    }
    // Ensure starlight envelopes & boost rings never spawn buried inside a roof or wall
    for (const colItem of collectibles) {
      const p = colItem.worldPos;
      for (const bCol of buildingColliders) {
        const dx = p.x - bCol.x, dz = p.z - bCol.z;
        if (dx * dx + dz * dz > bCol.maxR2) continue;
        for (const part of bCol.parts) {
          const rx = p.x - part.pcx, rz = p.z - part.pcz;
          const ux = rx * part.axX + rz * part.axZ;
          const uz = rx * part.azX + rz * part.azZ;
          if (Math.abs(ux) < part.roofHx + 1.0 && Math.abs(uz) < part.roofHz + 1.0) {
            if (part.isBridge) {
              if (p.y > part.minY - 1.3 && p.y < part.peakY + 1.5) {
                p.y = part.minY - 1.55;
                colItem.mesh.position.y = p.y;
              }
            } else {
              const rY = this._roofSurfaceY(part, ux, uz) + 1.55;
              if (p.y < rY) {
                p.y = rY;
                colItem.mesh.position.y = p.y;
              }
            }
          }
        }
      }
    }

    for (const [shapeName, mine] of byShape.entries()) {
      const baseGeo = this.houseGeos[shapeName];
      if (!baseGeo) continue;
      const instGeo = baseGeo.clone();
      localGeosToDispose.push(instGeo);
      const roof = new Float32Array(mine.length * 3);
      const wall = new Float32Array(mine.length * 3);
      const mesh = new THREE.InstancedMesh(instGeo, this.buildingMat, mine.length);
      mine.forEach((bld, i) => {
        quat.setFromAxisAngle(up, bld.turn);
        mat4.compose(new V3(bld.x, bld.y, bld.z), quat, new V3(bld.scale, bld.scale, bld.scale));
        mesh.setMatrixAt(i, mat4);
        roof.set(bld.roof, i * 3);
        wall.set(bld.wall, i * 3);
      });
      instGeo.setAttribute('aRoof', new THREE.InstancedBufferAttribute(roof, 3));
      instGeo.setAttribute('aWall', new THREE.InstancedBufferAttribute(wall, 3));
      mesh.frustumCulled = false;
      group.add(mesh);
    }

    this.group.add(group);
    this.chunks.set(seg.idx, {
      seg,
      group,
      trees,
      windmills,
      buildingColliders,
      collectibles,
      obstacles,
      turnGates,
      localGeosToDispose,
      localMatsToDispose,
    });
  }

  _buildColliderForBuilding(bld) {
    const defs = HOUSE_COLLIDER_SHAPES[bld.shape];
    if (!defs) return null;
    const cosT = Math.cos(bld.turn);
    const sinT = Math.sin(bld.turn);
    const sc = bld.scale;
    // Three.js Y-axis rotation: local +X -> (cosT, -sinT), local +Z -> (sinT, cosT)
    const axX = cosT, axZ = -sinT;
    const azX = sinT, azZ = cosT;
    let maxR = 0;
    const parts = defs.map((d) => {
      const pcx = bld.x + (d.cx * cosT + d.cz * sinT) * sc;
      const pcz = bld.z + (-d.cx * sinT + d.cz * cosT) * sc;
      const wallHx = d.wallHx * sc;
      const wallHz = d.wallHz * sc;
      const roofHx = d.roofHx * sc;
      const roofHz = d.roofHz * sc;
      const reach = Math.hypot(d.cx * sc, d.cz * sc) + Math.hypot(roofHx, roofHz) + 4.5;
      if (reach > maxR) maxR = reach;
      return {
        pcx, pcz,
        axX, axZ, azX, azZ,
        wallHx, wallHz,
        roofHx, roofHz,
        minY: bld.y + d.y0 * sc,
        eaveY: bld.y + d.eaveY * sc,
        peakY: bld.y + d.peakY * sc,
        roofType: d.roofType,
        isBridge: !!d.isBridge,
      };
    });
    return {
      x: bld.x,
      y: bld.y,
      z: bld.z,
      shape: bld.shape,
      maxR2: maxR * maxR,
      parts,
      hit: false,
      nearMissed: false,
    };
  }

  _roofSurfaceY(part, ux, uz) {
    if (part.roofType === 'gableZ') {
      const tX = Math.min(1, Math.abs(ux) / Math.max(0.1, part.roofHx));
      return part.peakY - (part.peakY - part.eaveY) * tX;
    }
    if (part.roofType === 'hip') {
      const t = Math.min(1, Math.max(Math.abs(ux) / Math.max(0.1, part.roofHx), Math.abs(uz) / Math.max(0.1, part.roofHz)));
      return part.peakY - (part.peakY - part.eaveY) * t;
    }
    if (part.roofType === 'pyramid') {
      const t = Math.min(1, Math.hypot(ux / Math.max(0.1, part.roofHx), uz / Math.max(0.1, part.roofHz)));
      return part.peakY - (part.peakY - part.eaveY) * t;
    }
    return part.peakY;
  }

  /**
   * Scheme 1 Solid 3D Building Interaction:
   * - Side walls: smooth cushion & zero-damage wall sliding along plaster facades
   * - Rooftops & eaves: warm thermal updraft lift over red-tile roofs + near-miss magic recharge
   * - Head-on front walls below eaves: deducts 1 black cat shield & smoothly glances/slides out into the street with zero interior clipping
   */
  resolveWitchBuildings(witch, worldPos, terrainY, bob, routeFrame, forwardStep, dt, callbacks = {}) {
    if (!this.activeBuildings.length) return terrainY;
    const PAD_XZ = 0.92;
    const PAD_ROOF = 0.62;
    const PAD_HEAD = 1.22;
    const maxX = witch.maxX ?? 14.0;
    const minY = witch.minY ?? 0.85;
    const maxY = witch.maxY ?? 17.5;

    let remainingPullBack = Math.max(0, forwardStep * 0.94);
    let wy = worldPos.y;

    for (let bi = 0; bi < this.activeBuildings.length; bi++) {
      const bld = this.activeBuildings[bi];
      const bdx = worldPos.x - bld.x;
      const bdz = worldPos.z - bld.z;
      if (bdx * bdx + bdz * bdz > bld.maxR2) continue;

      for (let pi = 0; pi < bld.parts.length; pi++) {
        const part = bld.parts[pi];
        const rx = worldPos.x - part.pcx;
        const rz = worldPos.z - part.pcz;
        const ux = rx * part.axX + rz * part.axZ;
        const uz = rx * part.azX + rz * part.azZ;
        const ax = Math.abs(ux);
        const az = Math.abs(uz);

        // 1. Overhead covered bridge underside (e.g. `townArch` at Y = 8.3..11.2m): pass cleanly underneath!
        if (part.isBridge && wy + PAD_HEAD <= part.minY + 0.55) {
          if (ax < part.wallHx + 0.6 && az < part.wallHz + PAD_XZ && wy + PAD_HEAD > part.minY) {
            wy = part.minY - PAD_HEAD;
            witch.localY = Math.max(minY, wy - terrainY - bob);
            if (witch.vy > 0) witch.vy = 0;
            worldPos.y = wy;
          }
          continue;
        }

        // 2. Warm Rooftop Updraft & Sloped Tile Skimming (when approaching at or near eave height, provided spire fits flight ceiling)
        const eaveMargin = (part.eaveY - terrainY < 4.4) ? 1.55 : 1.28;
        const canVaultRoof = (part.peakY - terrainY) <= maxY + 1.5;
        if (canVaultRoof && wy >= part.eaveY - eaveMargin) {
          if (ax < part.roofHx + 1.65 && az < part.roofHz + 2.35) {
            const roofY = this._roofSurfaceY(part, ux, uz);
            const targetClearY = roofY + PAD_ROOF;
            const inX = 1.0 - smoothstep(part.roofHx - 0.1, part.roofHx + 1.65, ax);
            const inZ = 1.0 - smoothstep(part.roofHz - 0.1, part.roofHz + 2.35, az);
            const aura = inX * inZ;
            if (aura > 0.01 && wy < targetClearY + 1.35) {
              const needLift = (targetClearY + 0.30) - wy;
              if (needLift > 0) {
                witch.vy = Math.max(witch.vy, Math.min(15.5, needLift * 6.8 * aura));
                wy += needLift * Math.min(1, dt * 8.5 * aura);
              }
            }
            if (ax < part.roofHx + 0.65 && az < part.roofHz + 0.85) {
              if (wy < targetClearY) {
                wy = targetClearY;
                if (witch.vy < 1.0) witch.vy = 1.0;
              }
              if (!bld.nearMissed && wy < targetClearY + 1.55) {
                bld.nearMissed = true;
                callbacks.onBuildingNearMiss?.();
              }
            }
            witch.localY = THREE.MathUtils.clamp(wy - terrainY - bob, minY, Math.max(maxY, wy - terrainY + 0.6));
            worldPos.y = terrainY + witch.localY + bob;
            wy = worldPos.y;
          }
          continue;
        }

        // 3. Solid Wall Zone (below eaves): compute exact lateral interval `[latEnter, latExit]` along `routeFrame.right`
        if (wy < part.minY - PAD_HEAD || wy > part.peakY + PAD_ROOF) continue;
        const P0 = routeFrame.point;
        const R = routeFrame.right;
        const T = routeFrame.tangent;
        const d0x = P0.x - part.pcx;
        const d0z = P0.z - part.pcz;
        const u0x = d0x * part.axX + d0z * part.axZ;
        const u0z = d0x * part.azX + d0z * part.azZ;
        const kx = R.x * part.axX + R.z * part.axZ;
        const kz = R.x * part.azX + R.z * part.azZ;

        const hx = part.wallHx + PAD_XZ;
        const hz = part.wallHz + PAD_XZ;

        let latEnter = -1e9, latExit = 1e9;
        if (Math.abs(kx) > 1e-5) {
          const t1 = (-hx - u0x) / kx;
          const t2 = (hx - u0x) / kx;
          latEnter = Math.max(latEnter, Math.min(t1, t2));
          latExit = Math.min(latExit, Math.max(t1, t2));
        } else if (Math.abs(u0x) >= hx) {
          continue;
        }
        if (Math.abs(kz) > 1e-5) {
          const t1 = (-hz - u0z) / kz;
          const t2 = (hz - u0z) / kz;
          latEnter = Math.max(latEnter, Math.min(t1, t2));
          latExit = Math.min(latExit, Math.max(t1, t2));
        } else if (Math.abs(u0z) >= hz) {
          continue;
        }
        if (latEnter >= latExit) continue;

        // Soft air cushion & near-miss detection right outside side walls
        const gapLeft = latEnter - witch.localX;
        const gapRight = witch.localX - latExit;
        if (gapLeft >= 0 || gapRight >= 0) {
          if (gapLeft >= 0 && gapLeft < 0.45 && witch.vx > 0) witch.vx *= Math.exp(-12.0 * dt);
          if (gapRight >= 0 && gapRight < 0.45 && witch.vx < 0) witch.vx *= Math.exp(-12.0 * dt);
          if (!bld.nearMissed && ((gapLeft >= 0 && gapLeft < 1.55) || (gapRight >= 0 && gapRight < 1.55))) {
            bld.nearMissed = true;
            callbacks.onBuildingNearMiss?.();
          }
          continue;
        }

        // Inside `[latEnter, latExit]`: determine penetrated wall face & outward normal
        const penX = hx - ax;
        const penZ = hz - az;
        let nx, nz, pen;
        if (penX <= penZ) {
          const sgn = ux >= 0 ? 1 : -1;
          nx = part.axX * sgn; nz = part.axZ * sgn; pen = penX;
        } else {
          const sgn = uz >= 0 ? 1 : -1;
          nx = part.azX * sgn; nz = part.azZ * sgn; pen = penZ;
        }
        const nAlong = nx * T.x + nz * T.z;
        const distToLeft = witch.localX - latEnter;
        const distToRight = latExit - witch.localX;

        const canExitLeft = latEnter >= -maxX + 0.35;
        const canExitRight = latExit <= maxX - 0.35;
        let exitX;
        if (canExitLeft && canExitRight) exitX = distToLeft <= distToRight ? latEnter : latExit;
        else if (canExitLeft) exitX = latEnter;
        else if (canExitRight) exitX = latExit;
        else exitX = Math.abs(latEnter) < Math.abs(latExit) ? latEnter : latExit;

        if (part.isBridge) {
          // Overhead bridge front impact: deduct shield (unless boosting) & guide cleanly under arch or over bridge roof
          if (witch.boostTimer > 0 || witch.overloadTimer > 0) {
            if (!bld.nearMissed) { bld.nearMissed = true; callbacks.onBuildingBoostGraze?.(); }
          } else if (!bld.hit) {
            bld.hit = true;
            callbacks.onBuildingHit?.();
          }
          const midBridgeY = 0.5 * (part.minY + part.peakY);
          if (wy < midBridgeY) {
            wy = part.minY - PAD_HEAD;
            witch.vy = Math.min(witch.vy, -3.5);
          } else {
            wy = part.peakY + PAD_ROOF;
            witch.vy = Math.max(witch.vy, 7.5);
          }
          witch.localY = THREE.MathUtils.clamp(wy - terrainY - bob, minY, maxY + 1.5);
          worldPos.y = terrainY + witch.localY + bob;
          wy = worldPos.y;
          continue;
        }

        const isHeadOnWall = nAlong < -0.48 && Math.min(distToLeft, distToRight) > 0.55;
        if (isHeadOnWall) {
          if (witch.boostTimer > 0 || witch.overloadTimer > 0) {
            if (!bld.nearMissed) { bld.nearMissed = true; callbacks.onBuildingBoostGraze?.(); }
          } else if (!bld.hit) {
            bld.hit = true;
            callbacks.onBuildingHit?.();
          }

          // Hold `routeS` flush at the front facade while smoothly glancing toward the open street corner or low eave!
          const needPull = (pen + 0.03) / Math.max(0.5, -nAlong);
          if (needPull > 0 && remainingPullBack > 0) {
            const stepBack = Math.min(needPull, remainingPullBack);
            this.routeS -= stepBack;
            remainingPullBack -= stepBack;
            const nf = this.getFrameAtS(this.routeS);
            routeFrame.point.copy(nf.point);
            routeFrame.tangent.copy(nf.tangent);
            routeFrame.right.copy(nf.right);
            routeFrame.curvatureX = nf.curvatureX;
          }

          const roofJump = (part.eaveY + PAD_ROOF) - wy;
          if (canVaultRoof && roofJump > 0 && roofJump < 1.85) {
            witch.vy = Math.max(witch.vy, 13.5);
            wy += Math.min(roofJump, 14.0 * dt);
            witch.localY = THREE.MathUtils.clamp(wy - terrainY - bob, minY, maxY + 1.5);
          } else {
            const slideDir = exitX < witch.localX ? -1 : 1;
            witch.vx = slideDir * Math.max(Math.abs(witch.vx), 21.5);
            const nextX = witch.localX + witch.vx * dt;
            witch.localX = slideDir < 0 ? Math.max(exitX - 0.03, nextX) : Math.min(exitX + 0.03, nextX);
            witch.vy = Math.max(witch.vy, 3.8);
          }

          // Recompute worldPos after holdback + slide; guarantee zero residual interior penetration
          const nxWorld = routeFrame.point.x + routeFrame.right.x * witch.localX;
          const nzWorld = routeFrame.point.z + routeFrame.right.z * witch.localX;
          const rx2 = nxWorld - part.pcx;
          const rz2 = nzWorld - part.pcz;
          const ux2 = rx2 * part.axX + rz2 * part.axZ;
          const uz2 = rx2 * part.azX + rz2 * part.azZ;
          if (Math.abs(ux2) < hx - 0.02 && Math.abs(uz2) < hz - 0.02 && wy < part.eaveY - 1.0) {
            witch.localX = THREE.MathUtils.clamp(exitX, -maxX, maxX);
          }
        } else {
          // Side-wall or corner brush: smooth zero-damage slide along the outer wall!
          witch.localX = THREE.MathUtils.clamp(exitX, -maxX, maxX);
          const midLat = 0.5 * (latEnter + latExit);
          const outSign = exitX <= midLat ? -1 : 1;
          if (witch.vx * outSign < 0) witch.vx = 0;
          if (!bld.nearMissed) {
            bld.nearMissed = true;
            callbacks.onBuildingNearMiss?.();
          }
        }

        // Sync worldXZ & terrainY immediately after any lateral/along adjustment
        worldPos.x = routeFrame.point.x + routeFrame.right.x * witch.localX;
        worldPos.z = routeFrame.point.z + routeFrame.right.z * witch.localX;
        terrainY = this.surfaceHeightAt(worldPos.x, worldPos.z);
        worldPos.y = terrainY + witch.localY + bob;
        wy = worldPos.y;
      }
    }
    return terrainY;
  }

  /** Prevents the 3rd-person chase camera from ever clipping inside house roofs, walls, or overhead bridges. */
  resolveCameraPosition(witchPos, camPos) {
    if (!this.activeBuildings.length) return;
    const CAM_PAD = 0.58;

    for (let bi = 0; bi < this.activeBuildings.length; bi++) {
      const bld = this.activeBuildings[bi];
      const bdx = camPos.x - bld.x;
      const bdz = camPos.z - bld.z;
      if (bdx * bdx + bdz * bdz > bld.maxR2 + 36.0) continue;

      for (let pi = 0; pi < bld.parts.length; pi++) {
        const part = bld.parts[pi];
        // Also check midpoint between witch and camera so narrow towers never occlude between them
        const mx = 0.5 * (witchPos.x + camPos.x) - part.pcx;
        const mz = 0.5 * (witchPos.z + camPos.z) - part.pcz;
        const mux = mx * part.axX + mz * part.axZ;
        const muz = mz * part.azX + mz * part.azZ;
        if (!part.isBridge && witchPos.y < part.eaveY - 0.5 && Math.abs(mux) < part.wallHx + 0.3 && Math.abs(muz) < part.wallHz + 0.3) {
          camPos.lerp(witchPos, 0.42);
        }

        const rx = camPos.x - part.pcx;
        const rz = camPos.z - part.pcz;
        const ux = rx * part.axX + rz * part.axZ;
        const uz = rx * part.azX + rz * part.azZ;
        const hx = part.roofHx + CAM_PAD;
        const hz = part.roofHz + CAM_PAD;
        if (Math.abs(ux) >= hx || Math.abs(uz) >= hz) continue;

        if (part.isBridge) {
          if (witchPos.y < part.minY) {
            if (camPos.y > part.minY - CAM_PAD) camPos.y = part.minY - CAM_PAD;
          } else if (camPos.y < part.peakY + CAM_PAD) {
            camPos.y = part.peakY + CAM_PAD;
          }
          continue;
        }

        const roofY = this._roofSurfaceY(part, ux, uz);
        if (camPos.y < roofY + CAM_PAD) {
          if (witchPos.y >= part.eaveY - 1.6) {
            camPos.y = roofY + CAM_PAD;
          } else {
            const penX = hx - Math.abs(ux);
            const penZ = hz - Math.abs(uz);
            if (penX <= penZ) {
              const s = ux >= 0 ? 1 : -1;
              camPos.x += part.axX * s * penX;
              camPos.z += part.axZ * s * penX;
            } else {
              const s = uz >= 0 ? 1 : -1;
              camPos.x += part.azX * s * penZ;
              camPos.z += part.azZ * s * penZ;
            }
          }
        }
      }
    }
  }

  _addWindmill(group, x, y, z, yaw, scale, windmills, buildings = null) {
    const up = new V3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    const mat4 = new THREE.Matrix4();

    const tGeo = this.houseGeos.millTower.clone();
    tGeo.setAttribute('aRoof', new THREE.InstancedBufferAttribute(new Float32Array([0.78, 0.24, 0.12]), 3));
    tGeo.setAttribute('aWall', new THREE.InstancedBufferAttribute(new Float32Array([0.95, 0.92, 0.84]), 3));
    const tower = new THREE.InstancedMesh(tGeo, this.buildingMat, 1);
    tower.setMatrixAt(0, mat4.compose(new V3(x, y, z), quat, new V3(scale, scale, scale)));
    tower.frustumCulled = false;

    const sGeo = this.houseGeos.millSails.clone();
    sGeo.setAttribute('aRoof', new THREE.InstancedBufferAttribute(new Float32Array([0.38, 0.22, 0.12]), 3));
    sGeo.setAttribute('aWall', new THREE.InstancedBufferAttribute(new Float32Array([0.96, 0.94, 0.88]), 3));
    const sails = new THREE.InstancedMesh(sGeo, this.buildingMat, 1);
    sails.setMatrixAt(0, new THREE.Matrix4());
    sails.position.set(x + Math.sin(yaw) * 2.1 * scale, y + 9.2 * scale, z + Math.cos(yaw) * 2.1 * scale);
    sails.scale.setScalar(scale);
    sails.quaternion.copy(quat);
    sails.frustumCulled = false;

    group.add(tower, sails);
    windmills.push({ sailsMesh: sails, baseQuat: quat, angle: (x + z) * 0.1, geos: [tGeo, sGeo] });
    if (buildings) {
      buildings.push({ x, y, z, turn: yaw, scale, shape: 'millTower', skipBatch: true });
    }
  }

  _disposeChunk(idx) {
    const ch = this.chunks.get(idx);
    if (!ch) return;
    this.group.remove(ch.group);
    for (const g of ch.localGeosToDispose) g.dispose();
    if (ch.localMatsToDispose) for (const m of ch.localMatsToDispose) m.dispose();
    for (const w of ch.windmills) for (const g of w.geos) g.dispose();
    this.chunks.delete(idx);
  }

  /**
   * Smoothly schedule `biomeId` for the upcoming region beyond the visible chunk horizon (~360m+ ahead)
   * so the player glides into the new landscape with a 160m cross-fade and ZERO visible pop-in!
   */
  setUpcomingBiome(biomeId) {
    if (!BIOMES_META[biomeId]) return;
    const curSegIdx = Math.floor(this.routeS / SEG_LEN);
    // Pick the earliest region boundary whose cross-fade starts at least 9 segments (~324m) ahead in the mist
    const nextRegion = Math.max(1, Math.ceil((curSegIdx + 12) / REGION_SEGS));
    this.regionBiomes.set(nextRegion, biomeId);
    // Clear subsequent auto-picked regions so they chain naturally after `biomeId`
    for (let r = nextRegion + 1; r < nextRegion + 8; r++) this.regionBiomes.delete(r);

    const fadeStartSeg = nextRegion * REGION_SEGS - 3; // start of the 160m cross-fade zone
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    let changed = false;
    for (const seg of this.segments) {
      if (seg.idx >= fadeStartSeg) {
        const newB = this._getRegionBiome(seg.regionIdx);
        seg.biome = newB;
        if (seg.lake) {
          const li = this.lakes.indexOf(seg.lake);
          if (li !== -1) this.lakes.splice(li, 1);
          seg.lake = null;
        }
        if (newB === 'lakes' && (seg.inRegion === 4 || seg.inRegion === 9)) {
          const cx = (seg.ax + seg.bx) * 0.5;
          const cz = (seg.az + seg.bz) * 0.5;
          const lake = this._makeLakeSpec(cx, cz, 48, 60, seg.tx, seg.tz, (seg.idx * 1.7) % TAU);
          seg.lake = lake;
          this.lakes.push(lake);
          this._registerSegInGrid(seg);
        }
        changed = true;
        const pad = seg.lake ? 105 : 78;
        minX = Math.min(minX, seg.ax - pad, seg.bx - pad);
        maxX = Math.max(maxX, seg.ax + pad, seg.bx + pad);
        minZ = Math.min(minZ, seg.az - pad, seg.bz - pad);
        maxZ = Math.max(maxZ, seg.az + pad, seg.bz + pad);
        if (this.chunks.has(seg.idx)) this._disposeChunk(seg.idx);
      }
    }
    if (!changed) return;

    const half = this.RES >> 1;
    const x0 = Math.max(this.winCenterX - half, Math.floor(minX));
    const x1 = Math.min(this.winCenterX + half - 1, Math.ceil(maxX));
    const z0 = Math.max(this.winCenterZ - half, Math.floor(minZ));
    const z1 = Math.min(this.winCenterZ + half - 1, Math.ceil(maxZ));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) this._bakeCell(ix, iz);
    }
    for (let sz = (z0 >> 1) - 1; sz <= (z1 >> 1) + 1; sz++) {
      for (let sx = (x0 >> 1) - 1; sx <= (x1 >> 1) + 1; sx++) this._bakeSlopeCell(sx, sz);
    }
    this.field.tHeight.needsUpdate = true;
    this.field.tMap.needsUpdate = true;
    this.tSlope.needsUpdate = true;
    this.castAllShadows(this.sky.sunDir);
  }

  /** Ground or water-surface height at (x, z), so Witch & Camera always skim above mirror lakes! */
  surfaceHeightAt(x, z) {
    let y = this.field.heightAt(x, z);
    const list = this.spatialCells.get(`${Math.floor(x / GRID_CELL)},${Math.floor(z / GRID_CELL)}`);
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const L = list[i].lake;
        if (!L) continue;
        const ox = x - L.cx, oz = z - L.cz;
        const u = (-ox * L.az + oz * L.ax) / L.rx;
        const v = (ox * L.ax + oz * L.az) / L.rz;
        if (u * u + v * v < 1.1) y = Math.max(y, L.waterY);
      }
    }
    return y;
  }

  reset(startBiome = 'meadow') {
    for (const idx of Array.from(this.chunks.keys())) this._disposeChunk(idx);
    for (const s of this.activeStrikes) this.scene.remove(s.group);
    this.activeStrikes = [];
    this.segments = [];
    this.spatialCells.clear();
    this.lakes = [];
    this.refreshQueue.length = 0;

    this.routeS = 0;
    this.regionBiomes = new Map([[0, startBiome]]);
    this.nextSegIndex = -3;
    // Start 3 segments behind (0,0) along HERO [0.6, 0.8] (heading = atan2(0.6, 0.8) = 0.6435 rad) so (0,0) is smooth!
    const hInit = Math.atan2(0.6, 0.8);
    this.genHeading = hInit;
    this.genX = -Math.sin(hInit) * SEG_LEN * 3;
    this.genZ = -Math.cos(hInit) * SEG_LEN * 3;

    // Generate 36 segments ahead (~1,296m > 512m*sqrt(2) toroidal window!) BEFORE baking initial terrain!
    while (this.nextSegIndex < 36) this._appendNextSegment();

    this._bakeFullWindow(0, 0);
    this._refreshFarHorizonWoods(0, 0);

    // Spawn 3D scenery chunks for segments -2..12 (~430m ahead!)
    this.activeBuildings.length = 0;
    for (const seg of this.segments) {
      if (seg.idx >= -2 && seg.idx <= 12) {
        this._spawnChunkForSegment(seg);
        if (seg.idx <= 2) {
          const ch = this.chunks.get(seg.idx);
          if (ch?.buildingColliders?.length) this.activeBuildings.push(...ch.buildingColliders);
        }
      }
    }
  }

  /** Smooth Catmull-Rom / Hermite interpolation of position, tangent, right, up & curvature at any continuous `s`! */
  getFrameAtS(s) {
    if (!this.segments.length) {
      return { point: new V3(0, macroTerrainAt(0, 0), 0), tangent: new V3(0.6, 0, 0.8), right: new V3(-0.8, 0, 0.6), up: new V3(0, 1, 0), curvatureX: 0, biome: 'meadow' };
    }
    const firstIdx = this.segments[0].idx;
    const rawPos = s / SEG_LEN - firstIdx;
    const i = Math.max(1, Math.min(this.segments.length - 3, Math.floor(rawPos)));
    const u = THREE.MathUtils.clamp(rawPos - i, 0, 1);

    const p0 = this.segments[i - 1];
    const p1 = this.segments[i];
    const p2 = this.segments[i + 1];
    const p3 = this.segments[i + 2];

    const catmull = (v0, v1, v2, v3, t) => {
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * ((2 * v1) + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3);
    };
    const x = catmull(p0.ax, p1.ax, p2.ax, p3.ax, u);
    const z = catmull(p0.az, p1.az, p2.az, p3.az, u);
    const uAhead = Math.min(1, u + 0.04);
    const xa = catmull(p0.ax, p1.ax, p2.ax, p3.ax, uAhead);
    const za = catmull(p0.az, p1.az, p2.az, p3.az, uAhead);

    let tx = xa - x, tz = za - z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;

    const tangent = new V3(tx, 0, tz);
    const right = new V3(-tz, 0, tx);
    const up = new V3(0, 1, 0);
    const point = new V3(x, this.field.heightAt(x, z), z);
    const curvatureX = THREE.MathUtils.lerp(p1.yawDelta, p2.yawDelta, u) * 3.2;

    return { point, tangent, right, up, curvatureX, biome: p1.biome };
  }

  /** Builds a dramatic 96m-tall 3D jagged multi-branching anime lightning bolt geometry (crossed ribbons for 360° visibility). */
  _buildForkedBoltGeometry(seed) {
    const rnd = mulberry(seed);
    const pos = [];
    const uv = []; // x: across 0..1, y: downward leader progress 0..1

    const addSegmentQuads = (p0, p1, w0, w1, u0, u1) => {
      const dir = new V3().subVectors(p1, p0);
      const len = dir.length() || 1e-3;
      dir.divideScalar(len);
      // Two perpendicular horizontal/sideways axes so the jagged bolt has volume from every camera angle!
      const n1 = new V3(-dir.z, 0, dir.x);
      if (n1.lengthSq() < 1e-4) n1.set(1, 0, 0);
      n1.normalize();
      const n2 = new V3().crossVectors(dir, n1).normalize();

      for (const axis of [n1, n2]) {
        const a = p0.clone().addScaledVector(axis, -w0);
        const b = p0.clone().addScaledVector(axis, w0);
        const c = p1.clone().addScaledVector(axis, w1);
        const d = p1.clone().addScaledVector(axis, -w1);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        uv.push(0, u0, 1, u0, 1, u1);
        pos.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
        uv.push(0, u0, 1, u1, 0, u1);
      }
    };

    // Main jagged anime lightning trunk from cloud base (y = 96m) down to ground impact (y = 0m) with crisp sharp kinks!
    const steps = 32;
    const trunkPts = [];
    let ox = (rnd() - 0.5) * 4.5;
    let oz = (rnd() - 0.5) * 4.5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = (1.0 - t) * 96.0;
      const env = Math.pow(Math.sin(t * Math.PI), 0.55);
      if (i > 0 && i < steps) {
        ox += (rnd() - 0.5) * 4.8;
        oz += (rnd() - 0.5) * 4.8;
      }
      const kinkX = (i > 0 && i < steps) ? ((i % 2 === 0 ? 1 : -1) * (0.45 + rnd() * 1.35)) : 0;
      const kinkZ = (i > 0 && i < steps) ? ((rnd() - 0.5) * 1.8) : 0;
      trunkPts.push(new V3(ox * env + kinkX, y, oz * env + kinkZ));
    }
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const w0 = 0.36 * (1.0 - 0.3 * t0);
      const w1 = 0.36 * (1.0 - 0.3 * t1);
      addSegmentQuads(trunkPts[i], trunkPts[i + 1], w0, w1, t0, t1);

      // Spawn 8 jagged forked secondary branches & twigs!
      if (i >= 3 && i <= 26 && (i % 3 === 1) && rnd() < 0.9) {
        let bp = trunkPts[i].clone();
        const bAngle = rnd() * TAU;
        const bSpread = 1.4 + rnd() * 1.9;
        const bSteps = 6 + Math.floor(rnd() * 5);
        for (let k = 0; k < bSteps; k++) {
          const kf0 = k / bSteps, kf1 = (k + 1) / bSteps;
          const nextBp = bp.clone().add(new V3(
            Math.cos(bAngle) * bSpread + (rnd() - 0.5) * 2.6,
            -(2.1 + rnd() * 2.4),
            Math.sin(bAngle) * bSpread + (rnd() - 0.5) * 2.6
          ));
          if (nextBp.y < 0.6) break;
          addSegmentQuads(bp, nextBp, 0.20 * (1 - kf0), 0.20 * (1 - kf1) * 0.55, t0 + kf0 * 0.18, t0 + kf1 * 0.18);
          bp = nextBp;
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }

  _spawnLightningStrike(routeFrame, witchLocalX) {
    const group = new THREE.Group();
    const lx = THREE.MathUtils.clamp(witchLocalX + (Math.random() - 0.5) * 8.5, -11.0, 11.0);
    const aheadDist = 38.0 + Math.random() * 10.0;
    const wx = routeFrame.point.x + routeFrame.tangent.x * aheadDist + routeFrame.right.x * lx;
    const wz = routeFrame.point.z + routeFrame.tangent.z * aheadDist + routeFrame.right.z * lx;
    const wy = this.surfaceHeightAt(wx, wz);
    group.position.set(wx, wy, wz);

    // 1. Sleek Anime Pre-Strike Ground Rune Ripple + Impact Shockwave Ring
    const ringVert = /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const ringFrag = /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 outC;
      uniform float uTime;
      uniform float uStruck;
      uniform float uAlpha;
      in vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        if (uStruck < 0.5) {
          // Concentric pulsing cerulean static rings before strike
          float outer = smoothstep(0.86, 0.94, r) * (1.0 - smoothstep(0.95, 1.0, r));
          float inner = smoothstep(0.42, 0.48, r) * (1.0 - smoothstep(0.49, 0.54, r));
          float dash = step(0.35, 0.5 + 0.5 * sin(atan(vUv.y, vUv.x) * 8.0 + uTime * 10.0));
          float a = (outer + inner * dash) * uAlpha;
          if (a < 0.02) discard;
          outC = vec4(vec3(0.75, 1.45, 2.8), a);
        } else {
          // Expanding bright electric shockwave ring on impact!
          float wave = smoothstep(0.72, 0.92, r) * (1.0 - smoothstep(0.93, 1.0, r));
          float coreGlow = exp(-r * r * 6.0) * 0.65;
          float a = (wave + coreGlow) * uAlpha;
          if (a < 0.015) discard;
          outC = vec4(vec3(1.8, 2.4, 4.2), a);
        }
      }
    `;
    const warnMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: ringVert,
      fragmentShader: ringFrag,
      uniforms: { uTime: { value: 0 }, uStruck: { value: 0 }, uAlpha: { value: 0.85 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const warnGeo = new THREE.PlaneGeometry(5.2, 5.2);
    const warnRing = new THREE.Mesh(warnGeo, warnMat);
    warnRing.rotation.x = -Math.PI * 0.5;
    warnRing.position.y = 0.25;
    warnRing.renderOrder = 7;
    group.add(warnRing);

    // 2. HDR Incandescent Core + Electric Cerulean-Violet Corona Forked Bolt!
    const boltVert = /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const boltFrag = /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 outC;
      uniform float uLeader; // 0..1 downward leader progress
      uniform float uFlash;  // multi-flicker intensity
      in vec2 vUv;
      void main() {
        if (vUv.y > uLeader) discard;
        float distFromCenter = abs(vUv.x - 0.5) * 2.0;
        // Razor-hot white core + soft electric blue-violet bloom halo!
        float core = 1.0 - smoothstep(0.0, 0.34, distFromCenter);
        float halo = pow(max(0.0, 1.0 - distFromCenter), 2.1);
        vec3 col = mix(vec3(0.62, 1.38, 4.4), vec3(6.2, 6.6, 8.8), core) * uFlash;
        float a = clamp(halo * min(1.0, uFlash * 1.15), 0.0, 1.0);
        if (a < 0.02) discard;
        outC = vec4(col, a);
      }
    `;
    const boltGeo = this._buildForkedBoltGeometry(((wx * 73) ^ (wz * 197) ^ Math.floor(Math.random() * 9999)) >>> 0);
    const boltMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: boltVert,
      fragmentShader: boltFrag,
      uniforms: { uLeader: { value: 0 }, uFlash: { value: 1.0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const boltMesh = new THREE.Mesh(boltGeo, boltMat);
    boltMesh.visible = false;
    boltMesh.frustumCulled = false;
    boltMesh.renderOrder = 8;
    group.add(boltMesh);

    this.scene.add(group);
    this.activeStrikes.push({
      group, warnRing, warnGeo, boltMesh, boltGeo,
      worldPos: group.position.clone(),
      timer: 1.05,
      struck: false,
      strikeAge: 0,
      duration: 0.48,
      resolvedPlayer: false,
    });
  }

  update(dt, time, forwardSpeed, seasonId, timeOfDayId, weatherId, witch, callbacks = {}) {
    const forwardStep = forwardSpeed * dt;
    this.routeS += forwardStep;
    const curSegIdx = Math.floor(this.routeS / SEG_LEN);

    // 1. Keep route generated 36 segments (~1,296m) ahead so every lake & biome is registered BEFORE toroidal baking!
    while (this.nextSegIndex < curSegIdx + 36) {
      this._appendNextSegment();
    }
    while (this.segments.length > 52 && this.segments[0].idx < curSegIdx - 9) {
      const old = this.segments.shift();
      this._disposeChunk(old.idx);
      this._unregisterSegFromGrid(old);
      if (old.regionIdx > 2) this.regionBiomes.delete(old.regionIdx - 3);
    }

    const routeFrame = this.getFrameAtS(this.routeS);

    // 2. Stream toroidal 1024x1024 height/paint/slope/shade maps & distant horizon woods around Witch!
    this._streamToroidalWindow(routeFrame.point.x, routeFrame.point.z);
    this._refreshFarHorizonWoods(routeFrame.point.x, routeFrame.point.z);

    // 3. Spawn 3D biome chunks up to 12 segments (~432m) ahead & dispose chunks > 6 segments (~216m) behind!
    for (const seg of this.segments) {
      if (seg.idx >= curSegIdx - 5 && seg.idx <= curSegIdx + 12) {
        this._spawnChunkForSegment(seg);
      } else if (seg.idx < curSegIdx - 6 && this.chunks.has(seg.idx)) {
        this._disposeChunk(seg.idx);
      }
    }

    // Cull chunks completely behind the 3rd-person chase camera; lake segments extend up to ~90m past seg.s1!
    for (const ch of this.chunks.values()) {
      const tailMargin = ch.seg.lake ? 130.0 : 24.0;
      ch.group.visible = ch.seg.s1 >= this.routeS - tailMargin;
    }

    // 4. Animate active chunks (spinning windmills & rotating starlight envelopes) & collect active nearby lists!
    const spinQuat = this._spinQuat || (this._spinQuat = new THREE.Quaternion());
    const zAxis = this._zAxis || (this._zAxis = new V3(0, 0, 1));
    const activeCollectibles = [];
    const activeObstacles = [];
    const activeGates = [];
    this.activeBuildings.length = 0;

    for (let idx = curSegIdx - 2; idx <= curSegIdx + 12; idx++) {
      const ch = this.chunks.get(idx);
      if (!ch) continue;
      for (const wm of ch.windmills) {
        wm.angle -= dt * 0.72;
        wm.sailsMesh.quaternion.copy(wm.baseQuat).multiply(spinQuat.setFromAxisAngle(zAxis, wm.angle));
      }
      if (Math.abs(idx - curSegIdx) <= 2) {
        for (const c of ch.collectibles) {
          if (!c.collected) {
            if (!c.isWindRing) c.mesh.rotation.y = time * 2.2;
            activeCollectibles.push(c);
          }
        }
        activeObstacles.push(...ch.obstacles);
        activeGates.push(...ch.turnGates);
        if (ch.buildingColliders.length) this.activeBuildings.push(...ch.buildingColliders);
      }
    }

    // 5. Weather precipitation & mechanics
    let pMode = 0;
    if (weatherId === 'rain' || weatherId === 'thunderstorm') pMode = 1;
    else if (weatherId === 'sandstorm') pMode = 2;
    else if (seasonId === 'winter') pMode = 3;
    this.precipMat.uniforms.uMode.value = pMode;

    const envModifiers = {
      liftMultiplier: weatherId === 'rain' ? 0.86 : 1.0,
      crosswindForce: 0,
      verticalDraft: routeFrame.biome === 'canyon' ? 2.2 * Math.sin(time * 1.8) : 0,
      tailwindBonus: 0,
      iceSlip: seasonId === 'winter',
      lanternIntensity: (timeOfDayId === 'night' || weatherId === 'thunderstorm' || weatherId === 'sandstorm') ? 1.0 : 0.0,
      shadowVisibility: timeOfDayId === 'night' ? 0.22 : (weatherId === 'thunderstorm' ? 0.35 : 1.0),
      resolveBuildingCollision: (wInst, wPos, tY, bob, rFrame, cDt) =>
        this.resolveWitchBuildings(wInst, wPos, tY, bob, rFrame, forwardStep, cDt, callbacks),
    };

    if (weatherId === 'sandstorm') {
      this.gustPhase += dt * 0.85;
      this.currentCrosswind = Math.sin(this.gustPhase) * 14.5;
      envModifiers.crosswindForce = this.currentCrosswind;
    } else if (weatherId === 'tornado') {
      this.currentCrosswind = Math.cos(time * 1.4) * 6.5;
      envModifiers.crosswindForce = this.currentCrosswind;
    } else {
      this.currentCrosswind = THREE.MathUtils.lerp(this.currentCrosswind, 0, dt * 3.0);
    }

    if (weatherId === 'thunderstorm') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 1.85 + Math.random() * 1.1;
        this._spawnLightningStrike(routeFrame, witch.localX);
      }
    }

    for (let i = this.activeStrikes.length - 1; i >= 0; i--) {
      const st = this.activeStrikes[i];
      if (!st.struck) {
        st.timer -= dt;
        st.warnRing.material.uniforms.uTime.value = time;
        st.warnRing.scale.setScalar(0.85 + Math.sin(time * 16.0) * 0.12);
        if (st.timer <= 0) {
          st.struck = true;
          st.boltMesh.visible = true;
          st.warnRing.material.uniforms.uStruck.value = 1.0;
          st.warnRing.scale.setScalar(0.6);
          this.field.bend(st.worldPos.x, st.worldPos.z, 3.4, 0, 0, 1.0);
          callbacks.onLightningFlash?.(st.worldPos);
        }
      } else {
        st.strikeAge += dt;
        const p = st.strikeAge / st.duration;
        // Rapid downward leader in first 0.06s, then authentic 24fps anime multi-flicker!
        st.boltMesh.material.uniforms.uLeader.value = Math.min(1.0, st.strikeAge / 0.055);
        const flicker = p < 0.16 ? 1.35
          : p < 0.28 ? 0.22
          : p < 0.48 ? 1.55
          : p < 0.62 ? 0.28
          : Math.max(0, (1.0 - p) * 2.2);
        st.boltMesh.material.uniforms.uFlash.value = flicker;

        // Expanding ground shockwave ring!
        st.warnRing.scale.setScalar(0.7 + p * 3.2);
        st.warnRing.material.uniforms.uAlpha.value = Math.max(0, (1.0 - p) * 0.95);

        if (!st.resolvedPlayer && p > 0.05 && p < 0.55) {
          const dist = Math.hypot(witch.root.position.x - st.worldPos.x, witch.root.position.z - st.worldPos.z);
          if (dist < 1.85) { st.resolvedPlayer = true; callbacks.onStrikeHit?.(); }
          else if (dist < 6.2) { st.resolvedPlayer = true; callbacks.onLightningOverload?.(); }
        }
        if (st.strikeAge >= st.duration) {
          this.scene.remove(st.group);
          st.boltGeo?.dispose();
          st.warnGeo?.dispose();
          st.boltMesh?.material?.dispose();
          st.warnRing?.material?.dispose();
          this.activeStrikes.splice(i, 1);
        }
      }
    }

    if (weatherId === 'tornado') {
      this.tornadoGroup.visible = true;
      const aheadS = this.routeS + 34.0 + Math.sin(time * 0.55) * 12.0;
      const fFrame = this.getFrameAtS(aheadS);
      const tLat = Math.sin(time * 0.78) * 7.8;
      const fx = fFrame.point.x + fFrame.right.x * tLat;
      const fz = fFrame.point.z + fFrame.right.z * tLat;
      const fy = this.surfaceHeightAt(fx, fz);
      this.tornadoGroup.position.set(fx, fy, fz);
      // Tornado carves a wide swirling wind-wake across the meadow grass!
      this.field.bend(fx, fz, 4.8, Math.cos(time * 9), Math.sin(time * 9), 0.95);

      const dFunnel = Math.hypot(witch.root.position.x - fx, witch.root.position.z - fz);
      if (dFunnel < 3.6) {
        if (witch.spinConfusionTimer <= 0.1) {
          witch.spinConfusionTimer = 1.8;
          callbacks.onTornadoCore?.();
        }
      } else if (dFunnel < 11.5) {
        envModifiers.tailwindBonus = 9.5;
        witch.magic = Math.min(100, witch.magic + dt * 18.0);
        callbacks.onTornadoSlipstream?.();
      }
    } else {
      this.tornadoGroup.visible = false;
    }

    return {
      routeFrame,
      biome: routeFrame.biome,
      envModifiers,
      crosswind: this.currentCrosswind,
      activeCollectibles,
      activeObstacles,
      activeGates,
    };
  }
}
