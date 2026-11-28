import * as THREE from 'three';
import { COMMON } from './pv/lib/index.js';
import { Cloak } from './pv/valley/cloak.js';

/**
 * Authentic painted-valley Cel-Shaded & Inked Witch on Broomstick + Real Verlet Cloth Cloak + Black Cat Jiji
 * Uses wanderer.js's exact 3-tone cel shader & small alpha IDs (< 0.23) so frame.js's final pass
 * inks crisp dark-warm anime lines around every part and excludes her from Kuwahara blurring!
 */

const celFragment = /* glsl */ `
${COMMON}
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec2 uInk;
uniform float uInside;
uniform vec3 uTrim;
uniform float uEmissive;
in vec3 vWorld;
in vec3 vN;
in float vFold;
in vec2 vCloth;
layout(location = 0) out vec4 outC;
void main() {
  if (uEmissive > 0.01) {
    outC = vec4(uLit * uEmissive, uInk.x);
    return;
  }
  vec3 N = normalize(vN);
  bool back = dot(N, uCamPos - vWorld) < 0.0;
  if (back) N = -N;

  float open = smoothstep(0.35, 0.6, openAt(vWorld.xz));
  float lit = smoothstep(0.0, 0.035, dot(N, uSunDir) + 0.06) * open;
  if (back && uInside > 0.5) lit = 0.0;

  float deep = 0.0;
  if (uInside > 0.5) {
    float across = vCloth.x * 5.0 + 0.2 * sin(vCloth.x * 23.0);
    float wedge = abs(fract(across) - 0.5);
    float rise = smoothstep(0.28, 1.0, vCloth.y);
    deep = (1.0 - smoothstep(0.13 * rise, 0.13 * rise + 0.012, wedge)) * step(0.3, vCloth.y);
    deep = max(deep, smoothstep(0.011, 0.014, back ? -vFold : vFold));
  }

  vec3 litPaint = uLit;
  vec3 shadePaint = uShade;
  if (uInside > 0.5 && !back && vCloth.y > 0.93) {
    litPaint = uTrim;
    shadePaint = uTrim * vec3(0.66, 0.6, 0.7);
  }

  vec3 sun = uSunColor * 0.42 + uSkyColor * 0.3;
  float grey = dot(uSkyColor, vec3(0.333));
  vec3 sky = mix(uSkyColor, vec3(grey), 0.8) * 1.15 + 0.2;

  vec3 col = mix(shadePaint * sky, litPaint * sun, lit * (1.0 - deep));
  col = mix(col, shadePaint * sky * vec3(0.64, 0.64, 0.8), deep * (1.0 - lit));
  outC = vec4(applyFog(col, vWorld), uInk.x);
}
`;

const celVertex = /* glsl */ `
in float aFold;
out vec3 vWorld;
out vec3 vN;
out float vFold;
out vec2 vCloth;
void main() {
  vFold = aFold;
  vCloth = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// Linear-light cel paint pairs [in sunlight, in cool shade] — exact wanderer.js palette + Kiki witch accents!
const PALETTE = {
  CLOAK: [[0.14, 0.32, 0.64], [0.07, 0.13, 0.40]],
  HAT: [[0.95, 0.74, 0.34], [0.66, 0.46, 0.26]],
  RIBBON: [[0.82, 0.12, 0.13], [0.44, 0.06, 0.10]],
  DRESS: [[0.09, 0.13, 0.28], [0.04, 0.06, 0.16]],
  SKIN: [[0.95, 0.68, 0.50], [0.62, 0.36, 0.30]],
  HAIR: [[0.24, 0.14, 0.08], [0.11, 0.06, 0.06]],
  BAG: [[0.52, 0.27, 0.12], [0.26, 0.13, 0.08]],
  WOOD: [[0.42, 0.23, 0.11], [0.20, 0.10, 0.06]],
  STRAW: [[0.88, 0.64, 0.24], [0.54, 0.36, 0.15]],
  GOLD: [[0.95, 0.76, 0.28], [0.58, 0.42, 0.14]],
  CAT: [[0.06, 0.06, 0.09], [0.03, 0.03, 0.06]],
  STOCKING: [[0.92, 0.88, 0.80], [0.56, 0.54, 0.64]],
  LANTERN: [[1.8, 1.25, 0.45], [1.2, 0.8, 0.25]],
};

// Distinct alpha IDs < 0.23 so frame.js inks clean dark lines where parts meet!
const INK = {
  CLOAK: 0.03,
  HAT: 0.055,
  RIBBON: 0.075,
  HAIR: 0.095,
  CAT: 0.115,
  WOOD: 0.135,
  STRAW: 0.155,
  DRESS: 0.17,
  BAG: 0.185,
  STOCKING: 0.20,
  SKIN: 0.215,
  GOLD: 0.145,
  LANTERN: 0.195,
};

export class PaintedWitchController {
  constructor(field, scene) {
    this.field = field;
    this.scene = scene;

    this.group = new THREE.Group();
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.group.add(this.root);
    scene.add(this.group);

    // Continuous smooth flight-simulator cross-section offsets relative to Valley Route
    this.localX = 0.0;
    this.localY = 2.8; // Cruising gracefully over the grass & flowers!
    this.vx = 0.0;
    this.vy = 0.0;

    this.maxX = 14.0;
    this.minY = 0.85;
    this.maxY = 16.5;

    this.roll = 0;
    this.pitch = 0;
    this.yawOffset = 0;

    this.baseSpeed = 19.5;
    this.currentSpeed = 19.5;
    this.boostTimer = 0;
    this.overloadTimer = 0;
    this.invulnTimer = 0;
    this.spinConfusionTimer = 0;

    this.magic = 75;
    this.shields = 3;
    this.maxShields = 3;

    this.prevWorldPos = new THREE.Vector3();
    this.worldVel = new THREE.Vector3();
    this.lanternAngleX = 0;
    this.lanternVelX = 0;

    this._buildWitchAndCloak();
    this._buildWindRibbons();
  }

  _paintMat(part, { inside = 0, emissive = 0 } = {}) {
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      uniforms: {
        ...this.field.uniforms,
        uLit: { value: new THREE.Color(...PALETTE[part][0]) },
        uShade: { value: new THREE.Color(...PALETTE[part][1]) },
        uInk: { value: new THREE.Vector2(INK[part], INK[part]) },
        uInside: { value: inside },
        uTrim: { value: new THREE.Color(0.95, 0.78, 0.40) },
        uEmissive: { value: emissive },
      },
      vertexShader: celVertex,
      fragmentShader: celFragment,
    });
  }

  _buildWitchAndCloak() {
    // 1. Curved Gnarled Willow Broomstick (-Z is forward!)
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.06, -1.55),
      new THREE.Vector3(0, -0.02, -0.55),
      new THREE.Vector3(0, 0.0, 0.45),
      new THREE.Vector3(0, 0.03, 1.15),
    ]);
    const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 20, 0.042, 8, false), this._paintMat('WOOD'));
    this.rig.add(shaft);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 16), this._paintMat('GOLD'));
    ring.position.set(0, 0.03, 1.08);
    this.rig.add(ring);

    // Sleek Lathe Broom Bristles
    const bristlePts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.075, 0.08),
      new THREE.Vector2(0.165, 0.34),
      new THREE.Vector2(0.18, 0.64),
      new THREE.Vector2(0.115, 0.90),
      new THREE.Vector2(0.0, 1.04),
    ];
    const bristleGeo = new THREE.LatheGeometry(bristlePts, 16);
    bristleGeo.rotateX(Math.PI * 0.5);
    bristleGeo.scale(1.05, 0.82, 1.0);
    const bristle = new THREE.Mesh(bristleGeo, this._paintMat('STRAW'));
    bristle.position.set(0, 0.03, 1.06);
    this.rig.add(bristle);

    // 2. Hanging Brass Lantern at Broom Nose
    this.lanternPivot = new THREE.Group();
    this.lanternPivot.position.set(0, 0.06, -1.52);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 6), this._paintMat('GOLD'));
    hook.position.y = -0.09;
    this.lanternPivot.add(hook);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.08, 8), this._paintMat('GOLD'));
    cap.position.y = -0.18;
    this.lanternPivot.add(cap);
    this.lanternMat = this._paintMat('LANTERN', { emissive: 0.0 });
    this.lanternBulb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), this.lanternMat);
    this.lanternBulb.position.y = -0.25;
    this.lanternPivot.add(this.lanternBulb);
    this.rig.add(this.lanternPivot);

    // 3. Seated Witch Figure + Virtual Skeleton Bones for Real Verlet Cloak!
    this.witchGroup = new THREE.Group();
    this.witchGroup.position.set(0, 0.04, -0.08);
    this.rig.add(this.witchGroup);

    // Torso & Navy Witch Dress
    const skirtGeo = new THREE.CylinderGeometry(0.13, 0.31, 0.72, 16);
    skirtGeo.translate(0, 0.42, 0.04);
    this.witchGroup.add(new THREE.Mesh(skirtGeo, this._paintMat('DRESS')));

    // Messenger Satchel
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.19, 0.11), this._paintMat('BAG'));
    bag.position.set(0.23, 0.38, 0.15);
    bag.rotation.z = -0.18;
    this.witchGroup.add(bag);

    // Slender Arms & Legs
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.44, 8), this._paintMat('SKIN'));
      arm.position.set(side * 0.15, 0.56, -0.22);
      arm.rotation.x = 0.88;
      arm.rotation.z = side * 0.18;
      this.witchGroup.add(arm);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.035, 0.44, 8), this._paintMat('STOCKING'));
      leg.position.set(side * 0.11, 0.04, 0.13);
      leg.rotation.x = -0.48;
      leg.rotation.z = side * 0.08;
      this.witchGroup.add(leg);

      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), this._paintMat('RIBBON'));
      boot.scale.set(0.9, 0.75, 1.35);
      boot.position.set(side * 0.125, -0.15, 0.24);
      this.witchGroup.add(boot);
    }

    // Head, Hair, Wide Sun/Witch Hat (exact wanderer.js lathe profile!) + Crimson Ribbon Bow!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.94, -0.06);
    this.witchGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), this._paintMat('SKIN'));
    this.headGroup.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.182, 14, 12), this._paintMat('HAIR'));
    hair.position.set(0, 0.02, 0.035);
    hair.scale.set(1.05, 1.0, 1.1);
    this.headGroup.add(hair);

    // Wide Straw/Traveler Sun-Hat from wanderer.js (Image 2's iconic silhouette!) + Red Witch Ribbon Band & Bow!
    const hatProfile = [
      [0, 0.165], [0.05, 0.152], [0.098, 0.115], [0.122, 0.05],
      [0.13, 0.0], [0.22, -0.035], [0.31, -0.072], [0.38, -0.10]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    this.hat = new THREE.Mesh(new THREE.LatheGeometry(hatProfile, 28), this._paintMat('HAT'));
    this.hat.position.set(0, 0.13, 0.01);
    this.hat.rotation.x = 0.08;
    this.headGroup.add(this.hat);

    // Crimson Hat Band & Back Ribbon Bow
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.018, 8, 22), this._paintMat('RIBBON'));
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 0.012;
    this.hat.add(band);

    for (const side of [-1, 1]) {
      const bowLoop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), this._paintMat('RIBBON'));
      bowLoop.scale.set(1.3, 0.72, 0.42);
      bowLoop.position.set(side * 0.095, 0.02, 0.135);
      this.hat.add(bowLoop);
    }

    // 4. Black Cat Companion "墨球 / Jiji" perched behind Witch on broom!
    this.catGroup = new THREE.Group();
    this.catGroup.position.set(0, 0.07, 0.76);
    const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), this._paintMat('CAT'));
    catBody.scale.set(0.88, 1.25, 0.95);
    catBody.position.y = 0.13;
    this.catGroup.add(catBody);

    this.catHead = new THREE.Group();
    this.catHead.position.set(0, 0.30, -0.01);
    this.catHead.add(new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), this._paintMat('CAT')));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.12, 6), this._paintMat('CAT'));
      ear.position.set(side * 0.062, 0.115, 0);
      ear.rotation.z = -side * 0.16;
      this.catHead.add(ear);
    }
    const catCollar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 6, 14), this._paintMat('RIBBON'));
    catCollar.rotation.x = Math.PI * 0.5;
    catCollar.position.y = 0.21;
    this.catGroup.add(catCollar);
    this.catGroup.add(this.catHead);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.06, 0.09),
      new THREE.Vector3(0.05, 0.15, 0.22),
      new THREE.Vector3(-0.04, 0.28, 0.27),
    ]);
    this.catTail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.019, 6, false), this._paintMat('CAT'));
    this.catGroup.add(this.catTail);
    this.rig.add(this.catGroup);

    // 5. Virtual Bone Hierarchy for painted-valley's Real Verlet Cloak (`Cloak`)!
    // Note: in Cloak.readBody(), Z = X cross Y points toward the character's FRONT, and -Z is BACK!
    // Since our rig faces -Z (front) and +Z (back), upperarm_l at +X (-0.19? Wait: left of -Z is -X! (-X - +X) = -X, (-X) cross (+Y) = -Z = FRONT!!).
    const mkBone = (x, y, z) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      this.witchGroup.add(o);
      return o;
    };
    this.bones = {
      pelvis: mkBone(0, 0.28, 0.04),
      spine_02: mkBone(0, 0.52, 0.0),
      spine_03: mkBone(0, 0.68, -0.02),
      neck_01: mkBone(0, 0.82, -0.04),
      upperarm_l: mkBone(-0.18, 0.74, -0.03),
      upperarm_r: mkBone(0.18, 0.74, -0.03),
      lowerarm_l: mkBone(-0.16, 0.56, -0.18),
      hand_l: mkBone(-0.12, 0.44, -0.34),
      lowerarm_r: mkBone(0.16, 0.56, -0.18),
      hand_r: mkBone(0.12, 0.44, -0.34),
      thigh_l: mkBone(-0.12, 0.18, 0.12),
      calf_l: mkBone(-0.13, -0.02, 0.22),
      foot_l: mkBone(-0.13, -0.16, 0.28),
      thigh_r: mkBone(0.12, 0.18, 0.12),
      calf_r: mkBone(0.13, -0.02, 0.22),
      foot_r: mkBone(0.13, -0.16, 0.28),
    };

    this.root.updateMatrixWorld(true);
    this.cloak = new Cloak(this.bones);
    this.cloak.hat = this.hat;

    const { cols, rows } = this.cloak;
    this.cloakGeo = new THREE.BufferGeometry();
    this.cloakGeo.setAttribute('position', new THREE.BufferAttribute(this.cloak.p, 3).setUsage(THREE.DynamicDrawUsage));
    this.cloakGeo.setAttribute('normal', new THREE.BufferAttribute(this.cloak.normals, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let j = 0; j + 1 < rows; j++) {
      for (let i = 0; i + 1 < cols; i++) {
        const k = i + j * cols;
        idx.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
      }
    }
    this.cloakGeo.setIndex(idx);
    const where = new Float32Array(cols * rows * 2);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) where.set([i / (cols - 1), j / (rows - 1)], (i + j * cols) * 2);
    }
    this.cloakGeo.setAttribute('uv', new THREE.BufferAttribute(where, 2));
    this.cloakFolds = new Float32Array(cols * rows);
    this.cloakGeo.setAttribute('aFold', new THREE.BufferAttribute(this.cloakFolds, 1).setUsage(THREE.DynamicDrawUsage));

    // World-space cloak mesh (just like wanderer.js!)
    this.cloakMesh = new THREE.Mesh(this.cloakGeo, this._paintMat('CLOAK', { inside: 1 }));
    this.cloakMesh.frustumCulled = false;
    this.scene.add(this.cloakMesh);
  }

  _buildWindRibbons() {
    // 1. Calligraphic Spiraling Anime Wind-Wisps (3 slender corkscrewing wind threads with broken brush-stroke dashes!)
    this.trailCount = 34;
    this.trails = [];

    const trailVert = /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const trailFrag = /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 outC;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uPhase;
      in vec2 vUv;
      void main() {
        // Tapered calligraphy brush tip at both head & tail + flowing anime wind-stroke segments!
        float env = smoothstep(0.0, 0.14, vUv.x) * pow(max(0.0, 1.0 - vUv.x), 1.65);
        float cross = sin(vUv.y * 3.14159);
        float stroke = smoothstep(0.18, 0.58, 0.5 + 0.5 * sin(vUv.x * 13.0 - uTime * 15.0 + uPhase));
        float a = env * cross * cross * stroke * uOpacity;
        if (a < 0.008) discard;
        outC = vec4(uColor, a);
      }
    `;

    for (let t = 0; t < 3; t++) {
      const positions = new Float32Array(this.trailCount * 2 * 3);
      const uvs = new Float32Array(this.trailCount * 2 * 2);
      const indices = [];
      for (let i = 0; i < this.trailCount; i++) {
        const u = i / (this.trailCount - 1);
        uvs[i * 4] = u; uvs[i * 4 + 1] = 0;
        uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
        if (i < this.trailCount - 1) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: {
          uColor: { value: new THREE.Color(1.05, 1.06, 1.02) },
          uOpacity: { value: 0.22 },
          uTime: { value: 0 },
          uPhase: { value: t * 2.094 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: trailVert,
        fragmentShader: trailFrag,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      const history = Array.from({ length: this.trailCount }, () => new THREE.Vector3());
      this.trails.push({ mesh, geo, mat, phase: t * 2.094, history });
    }

    // 2. Twinkling Starlight & Wind-Firefly Motes drifting from the Broom Bristles!
    this.moteCount = 64;
    this.motes = Array.from({ length: this.moteCount }, (_, i) => ({
      pos: new THREE.Vector3(0, -999, 0),
      vel: new THREE.Vector3(),
      age: (i / this.moteCount) * 0.75,
      life: 0.55 + (i % 5) * 0.1,
      size: 0.055 + (i % 4) * 0.022,
      tint: i % 3 === 0 ? 1.0 : 0.0, // 1 = warm gold starlight, 0 = soft sky-ivory wind mote
      phase: i * 1.37,
    }));
    this.moteData = new Float32Array(this.moteCount * 4); // x, y, z, size
    this.moteMeta = new Float32Array(this.moteCount * 2); // alpha, tint

    const mGeo = new THREE.InstancedBufferGeometry();
    mGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    mGeo.setIndex([0, 1, 2, 0, 2, 3]);
    this.motePosAttr = new THREE.InstancedBufferAttribute(this.moteData, 4).setUsage(THREE.DynamicDrawUsage);
    this.moteMetaAttr = new THREE.InstancedBufferAttribute(this.moteMeta, 2).setUsage(THREE.DynamicDrawUsage);
    mGeo.setAttribute('aMote', this.motePosAttr);
    mGeo.setAttribute('aMeta', this.moteMetaAttr);
    mGeo.instanceCount = this.moteCount;

    const moteVert = /* glsl */ `
      in vec4 aMote;
      in vec2 aMeta;
      out vec2 vQ;
      out vec2 vMeta;
      void main() {
        if (aMeta.x <= 0.01) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 world = aMote.xyz + (cr * position.x + cu * position.y) * aMote.w;
        vQ = position.xy;
        vMeta = aMeta;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `;
    const moteFrag = /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 outC;
      in vec2 vQ;
      in vec2 vMeta;
      void main() {
        // 4-pointed anime star-glint diamond + soft glowing center!
        float d = length(vQ);
        if (d > 1.0) discard;
        float star = exp(-(abs(vQ.x) * 4.2 + abs(vQ.y) * 4.2)) + 0.55 * exp(-d * d * 7.5);
        float a = clamp(star, 0.0, 1.0) * vMeta.x;
        if (a < 0.015) discard;
        vec3 col = mix(vec3(0.92, 0.98, 1.15), vec3(1.55, 1.28, 0.62), vMeta.y);
        outC = vec4(col, a);
      }
    `;
    const moteMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: moteVert,
      fragmentShader: moteFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.moteMesh = new THREE.Mesh(mGeo, moteMat);
    this.moteMesh.frustumCulled = false;
    this.moteMesh.renderOrder = 6;
    this.scene.add(this.moteMesh);
  }

  placeAt(worldPos, routeFrame) {
    this.root.position.copy(worldPos);
    const basisMat = new THREE.Matrix4().makeBasis(routeFrame.right, routeFrame.up, routeFrame.tangent.clone().negate());
    this.root.quaternion.setFromRotationMatrix(basisMat);
    this.root.updateMatrixWorld(true);
    this.prevWorldPos.copy(worldPos);
    this.cloak.started = false;
    this.cloak.start();
    for (const tr of this.trails) {
      for (const p of tr.history) p.copy(worldPos);
    }
  }

  reset(worldPos, routeFrame) {
    this.localX = 0;
    this.localY = 2.8;
    this.vx = 0;
    this.vy = 0;
    this.roll = 0;
    this.pitch = 0;
    this.magic = 75;
    this.shields = 3;
    this.boostTimer = 0;
    this.overloadTimer = 0;
    this.invulnTimer = 0;
    this.spinConfusionTimer = 0;
    if (worldPos && routeFrame) this.placeAt(worldPos, routeFrame);
  }

  triggerBoost() {
    if (this.magic >= 25 && this.boostTimer <= 0.1) {
      this.magic = Math.max(0, this.magic - 28);
      this.boostTimer = 1.65;
      this.invulnTimer = Math.max(this.invulnTimer, 1.65);
      return true;
    }
    return false;
  }

  triggerLightningOverload() {
    this.overloadTimer = 2.8;
    this.invulnTimer = Math.max(this.invulnTimer, 2.8);
    this.magic = Math.min(100, this.magic + 35);
  }

  takeDamage() {
    if (this.invulnTimer > 0) return false;
    this.shields -= 1;
    this.invulnTimer = 2.0;
    return true;
  }

  update(dt, time, input, envModifiers, routeFrame, sunDir, valleyWind) {
    const clampedDt = Math.min(dt, 0.045);

    if (this.spinConfusionTimer > 0) this.spinConfusionTimer -= clampedDt;
    const controlSign = this.spinConfusionTimer > 0 ? -1 : 1;

    const steerX = input.moveX * controlSign;
    const steerY = input.moveY * controlSign;

    const accelX = 36.0;
    const accelY = 28.0 * (envModifiers.liftMultiplier || 1.0);
    const drag = envModifiers.iceSlip ? 2.4 : 4.2;

    this.vx += (steerX * accelX + (envModifiers.crosswindForce || 0)) * clampedDt;
    this.vy += (steerY * accelY + (envModifiers.verticalDraft || 0)) * clampedDt;
    this.vx *= Math.exp(-drag * clampedDt);
    this.vy *= Math.exp(-drag * clampedDt);

    this.localX = THREE.MathUtils.clamp(this.localX + this.vx * clampedDt, -this.maxX, this.maxX);
    this.localY = THREE.MathUtils.clamp(this.localY + this.vy * clampedDt, this.minY, this.maxY);

    if (this.boostTimer > 0) this.boostTimer -= clampedDt;
    if (this.overloadTimer > 0) this.overloadTimer -= clampedDt;
    if (this.invulnTimer > 0) this.invulnTimer -= clampedDt;

    const diveBonus = THREE.MathUtils.clamp(-this.vy * 0.22, -2.0, 4.0);
    let targetSpeed = this.baseSpeed + diveBonus + (envModifiers.tailwindBonus || 0);
    if (this.overloadTimer > 0) targetSpeed *= 1.5;
    else if (this.boostTimer > 0) targetSpeed *= 1.38;
    this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, targetSpeed, 5.0 * clampedDt);

    // Position relative to real undulating terrain (or mirror-lake water surface) under her!
    const worldXZ = routeFrame.point.clone().addScaledVector(routeFrame.right, this.localX);
    const groundY = this.field.heightAt(worldXZ.x, worldXZ.z);
    const surfaceY = envModifiers.surfaceHeightAt ? envModifiers.surfaceHeightAt(worldXZ.x, worldXZ.z) : groundY;
    const terrainY = Math.max(groundY, surfaceY);
    const worldPos = new THREE.Vector3(
      worldXZ.x,
      terrainY + this.localY + Math.sin(time * 3.2) * 0.06,
      worldXZ.z
    );

    this.worldVel.subVectors(worldPos, this.prevWorldPos).divideScalar(Math.max(clampedDt, 0.001));
    this.prevWorldPos.copy(worldPos);
    this.root.position.copy(worldPos);

    const basisMat = new THREE.Matrix4().makeBasis(routeFrame.right, routeFrame.up, routeFrame.tangent.clone().negate());
    this.root.quaternion.setFromRotationMatrix(basisMat);

    const curveBank = (routeFrame.curvatureX || 0) * -0.45;
    const targetRoll = THREE.MathUtils.clamp(-this.vx * 0.055 + curveBank, -0.78, 0.78);
    const targetPitch = THREE.MathUtils.clamp(this.vy * 0.042, -0.42, 0.44);
    const targetYaw = THREE.MathUtils.clamp(-this.vx * 0.02, -0.22, 0.22);

    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, 7.5 * clampedDt);
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, 7.5 * clampedDt);
    this.yawOffset = THREE.MathUtils.lerp(this.yawOffset, targetYaw, 6.5 * clampedDt);

    const spinRoll = this.spinConfusionTimer > 0 ? Math.sin(this.spinConfusionTimer * 12.0) * 0.72 : 0;
    this.rig.rotation.set(this.pitch, this.yawOffset, this.roll + spinRoll);

    // Lantern swing & real grass illumination at Night / Storm!
    const lanternTarget = -this.roll * 0.82 + Math.sin(time * 4.2) * 0.05;
    this.lanternVelX += (lanternTarget - this.lanternAngleX) * 30.0 * clampedDt;
    this.lanternVelX *= Math.exp(-5.5 * clampedDt);
    this.lanternAngleX += this.lanternVelX * clampedDt;
    this.lanternPivot.rotation.z = this.lanternAngleX;

    const lampPower = envModifiers.lanternIntensity || 0;
    this.lanternMat.uniforms.uEmissive.value = lampPower > 0.1 ? 1.35 : 0.0;

    this.root.updateMatrixWorld(true);

    const lanternWorld = new THREE.Vector3();
    this.lanternBulb.getWorldPosition(lanternWorld);
    this.field.setLamp(lanternWorld.x, lanternWorld.y, lanternWorld.z, lampPower * 2.4);

    // Low-altitude broom slipstream parts & bends the 3D grass blades underneath!!
    if (this.localY < 2.2) {
      this.field.setPusher(0, worldPos.x, terrainY + 0.25, worldPos.z, 1.35 * (2.3 - this.localY));
      if (this.localY < 1.55) {
        this.field.bend(worldPos.x, worldPos.z, 0.95, routeFrame.tangent.x * 8, routeFrame.tangent.z * 8, 0.75);
      }
    } else {
      this.field.setPusher(0, 0, -999, 0, 0);
    }

    // Crisp painted anime shadow on the meadow grass below (wanderer.js uWalker!)
    const sunFlat = Math.hypot(sunDir.x, sunDir.z);
    const shadowDarkness = THREE.MathUtils.clamp(0.68 - this.localY * 0.032, 0.14, 0.68) * (envModifiers.shadowVisibility ?? 1.0);
    this.field.uniforms.uWalker.value.set(
      worldPos.x,
      worldPos.z,
      shadowDarkness,
      Math.min(7.5, Math.max(1.6, (1.6 * sunFlat) / Math.max(0.08, sunDir.y)))
    );

    // Update Real 19x14 Verlet Cloth Cloak with valley gusts + seated slipstream!
    const backDir = routeFrame.tangent.clone().negate();
    // Exact Galilean-invariant slipstream: worldVel cancels vertex motion at any speed, leaving a pure trailing Ghibli breeze!
    const sideCross = THREE.MathUtils.clamp(-(envModifiers.crosswindForce || 0) * 0.18, -2.5, 2.5);
    const airFn = (x, y, z, out) => {
      const gust = 0.5 + 0.5 * Math.sin(time * 2.6 + x * 0.15 + z * 0.15);
      const trailWind = 5.4 + 2.2 * gust;
      out.set(
        this.worldVel.x + backDir.x * trailWind + routeFrame.right.x * sideCross,
        this.worldVel.y + 1.8 + 0.8 * gust,
        this.worldVel.z + backDir.z * trailWind + routeFrame.right.z * sideCross
      );
      return out;
    };
    this.cloak.update(clampedDt, airFn, this.field.heightAt);

    // Compute painted fold wedges (exact wanderer.js formula!)
    const { cols, rows, p, normals } = this.cloak;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (i + j * cols) * 3;
        const l = (Math.max(i - 1, 0) + j * cols) * 3;
        const r = (Math.min(i + 1, cols - 1) + j * cols) * 3;
        this.cloakFolds[i + j * cols] =
          (p[l] + p[r] - 2 * p[k]) * normals[k] +
          (p[l + 1] + p[r + 1] - 2 * p[k + 1]) * normals[k + 1] +
          (p[l + 2] + p[r + 2] - 2 * p[k + 2]) * normals[k + 2];
      }
    }
    this.cloakGeo.attributes.aFold.needsUpdate = true;
    this.cloakGeo.attributes.position.needsUpdate = true;
    this.cloakGeo.attributes.normal.needsUpdate = true;

    // Cat balance & tail wave
    this.catGroup.rotation.z = -this.roll * 0.45;
    this.catHead.rotation.y = Math.sin(time * 1.9) * 0.22 - this.yawOffset * 0.8;
    this.catTail.rotation.z = Math.sin(time * 5.6) * 0.25;

    // Invulnerability blink on hit
    const vis = !(this.invulnTimer > 0 && this.boostTimer <= 0 && this.overloadTimer <= 0 && Math.floor(time * 16) % 2 === 1);
    this.witchGroup.visible = vis;
    this.cloakMesh.visible = vis;

    // Update Calligraphic Corkscrew Anime Wind-Wisps & Twinkling Starlight Motes!
    const rigQuat = this.rig.getWorldQuaternion(new THREE.Quaternion());
    const ribbonRight = new THREE.Vector3(1, 0, 0).applyQuaternion(rigQuat);
    const ribbonUp = new THREE.Vector3(0, 1, 0).applyQuaternion(rigQuat);
    const isBoosted = this.boostTimer > 0 || this.overloadTimer > 0;
    const maneuver = THREE.MathUtils.clamp((Math.abs(this.vx) + Math.abs(this.vy)) / 12.0, 0, 1);
    const ribbonWidth = isBoosted ? 0.052 : (0.016 + maneuver * 0.022);
    const baseOpacity = isBoosted ? 0.68 : (0.11 + maneuver * 0.28);

    const bristleTip = new THREE.Vector3(0, 0.04, 1.52);
    this.rig.localToWorld(bristleTip);

    for (const tr of this.trails) {
      const ang = time * (isBoosted ? 11.0 : 6.2) + tr.phase;
      const spiralR = isBoosted ? 0.22 : (0.09 + maneuver * 0.11);
      const emitPos = bristleTip.clone()
        .addScaledVector(ribbonRight, Math.cos(ang) * spiralR)
        .addScaledVector(ribbonUp, Math.sin(ang) * spiralR * 0.75);

      for (let i = this.trailCount - 1; i > 0; i--) {
        tr.history[i].copy(tr.history[i - 1]);
        // Gentle outward air-turbulence curl as the wisp drifts back
        const swirl = time * 4.5 + i * 0.28 + tr.phase;
        tr.history[i].x += Math.cos(swirl) * 0.008;
        tr.history[i].y += (Math.sin(swirl) * 0.006 + 0.003);
      }
      tr.history[0].copy(emitPos);

      tr.mat.uniforms.uTime.value = time;
      if (this.overloadTimer > 0) tr.mat.uniforms.uColor.value.setRGB(0.85, 1.25, 2.2);
      else if (this.boostTimer > 0) tr.mat.uniforms.uColor.value.setRGB(1.45, 1.28, 0.78);
      else tr.mat.uniforms.uColor.value.setRGB(1.02, 1.06, 1.12);
      tr.mat.uniforms.uOpacity.value = baseOpacity;

      const posArr = tr.geo.attributes.position.array;
      for (let i = 0; i < this.trailCount; i++) {
        const pt = tr.history[i];
        const u = i / (this.trailCount - 1);
        // Active S-dancing anime wind-curl wave along the ribbon so it never looks like a straight line!
        const waveA = time * 13.0 - u * 11.5 + tr.phase;
        const waveAmp = (0.04 + 0.26 * u) * (isBoosted ? 1.35 : 0.85);
        const wx = pt.x + ribbonRight.x * Math.cos(waveA) * waveAmp + ribbonUp.x * Math.sin(waveA) * waveAmp * 0.65;
        const wy = pt.y + ribbonRight.y * Math.cos(waveA) * waveAmp + ribbonUp.y * Math.sin(waveA) * waveAmp * 0.65;
        const wz = pt.z + ribbonRight.z * Math.cos(waveA) * waveAmp + ribbonUp.z * Math.sin(waveA) * waveAmp * 0.65;
        const taper = Math.sin(Math.min(1, u * 3.5) * Math.PI * 0.5) * (1.0 - u) * ribbonWidth;
        const idx = i * 6;
        posArr[idx] = wx - ribbonRight.x * taper;
        posArr[idx + 1] = wy - ribbonRight.y * taper;
        posArr[idx + 2] = wz - ribbonRight.z * taper;
        posArr[idx + 3] = wx + ribbonRight.x * taper;
        posArr[idx + 4] = wy + ribbonRight.y * taper;
        posArr[idx + 5] = wz + ribbonRight.z * taper;
      }
      tr.geo.attributes.position.needsUpdate = true;
    }

    // Update Twinkling Starlight & Wind-Firefly Motes behind Broom!
    const speedActive = this.worldVel.lengthSq() > 4.0 ? 1.0 : 0.35;
    for (let i = 0; i < this.moteCount; i++) {
      const m = this.motes[i];
      m.age += clampedDt;
      if (m.age >= m.life) {
        m.age = 0;
        const a = time * 9.0 + m.phase;
        const rad = 0.04 + (Math.sin(m.phase * 7.1) * 0.5 + 0.5) * 0.16;
        m.pos.copy(bristleTip)
          .addScaledVector(ribbonRight, Math.cos(a) * rad)
          .addScaledVector(ribbonUp, Math.sin(a) * rad);
        m.vel.set(
          backDir.x * (2.2 + (i % 4) * 0.8) + Math.cos(a + 1.5) * 0.9,
          0.35 + Math.sin(a * 1.7) * 0.65,
          backDir.z * (2.2 + (i % 4) * 0.8) + Math.sin(a + 1.5) * 0.9
        );
      } else {
        m.pos.addScaledVector(m.vel, clampedDt);
        m.pos.y += Math.sin(time * 6.0 + m.phase) * 0.25 * clampedDt;
      }
      const lifeU = m.age / m.life;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 18.0 + m.phase * 5.0);
      const alpha = Math.sin(lifeU * Math.PI) * twinkle * speedActive * (isBoosted ? 0.95 : 0.62);
      const scale = m.size * (isBoosted ? 1.55 : 1.0) * (1.0 - 0.35 * lifeU);
      this.moteData[i * 4] = m.pos.x;
      this.moteData[i * 4 + 1] = m.pos.y;
      this.moteData[i * 4 + 2] = m.pos.z;
      this.moteData[i * 4 + 3] = scale;
      this.moteMeta[i * 2] = alpha;
      this.moteMeta[i * 2 + 1] = this.overloadTimer > 0 ? 0.15 : m.tint;
    }
    this.motePosAttr.needsUpdate = true;
    this.moteMetaAttr.needsUpdate = true;

    return { worldPos, terrainY, lanternWorld };
  }
}
