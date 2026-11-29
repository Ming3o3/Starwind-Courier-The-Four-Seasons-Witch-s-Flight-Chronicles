// The sky and the light that goes with it, extended from painted-valley's exact linear-light system
// to support Morning, Noon/Afternoon (Image 2 default!), Sunset, Starlit Night, and 5 Special Weathers.
import * as THREE from 'three';
import { COMMON } from '../lib/index.js';
import { createBackdrop } from './backdrop.js';
import { createClouds } from './clouds.js';
import { HERO } from './world.js';

// e: degrees the sun is above the horizon (-12 = starlit night)
const KEYS = [
  {
    // starlit night
    e: -12,
    sun: [0.42, 0.56, 0.92], // cool moonbeams
    amb: [0.06, 0.11, 0.25],
    bounce: [0.02, 0.03, 0.06],
    zenith: [0.006, 0.018, 0.075],
    mid: [0.016, 0.045, 0.14],
    horizon: [0.045, 0.095, 0.22],
    glow: [0.22, 0.32, 0.55],
    fog: [0.035, 0.075, 0.17],
    fogSun: [0.08, 0.14, 0.28],
    haze: 0.00022,
    cloudLit: [0.24, 0.34, 0.54],
    cloudMid: [0.12, 0.18, 0.32],
    cloudShade: [0.055, 0.085, 0.18],
    cloudUnder: [0.035, 0.055, 0.13],
    exposure: 1.08,
  },
  {
    // sunset
    e: 2,
    sun: [2.5, 0.95, 0.34],
    amb: [0.2, 0.24, 0.5],
    bounce: [0.08, 0.06, 0.04],
    zenith: [0.028, 0.085, 0.36],
    mid: [0.34, 0.33, 0.56],
    horizon: [1.12, 0.56, 0.24],
    glow: [2.2, 0.9, 0.3],
    fog: [0.6, 0.42, 0.42],
    fogSun: [1.8, 0.8, 0.3],
    haze: 0.00017,
    cloudLit: [1.6, 0.74, 0.4],
    cloudMid: [0.82, 0.4, 0.42],
    cloudShade: [0.27, 0.22, 0.45],
    cloudUnder: [0.16, 0.14, 0.34],
    exposure: 1.12,
  },
  {
    // golden hour / morning dawn
    e: 13,
    sun: [3.0, 2.05, 1.08],
    amb: [0.3, 0.38, 0.64],
    bounce: [0.12, 0.11, 0.05],
    zenith: [0.032, 0.16, 0.48],
    mid: [0.18, 0.41, 0.68],
    horizon: [0.96, 0.76, 0.48],
    glow: [1.5, 0.92, 0.4],
    fog: [0.62, 0.6, 0.6],
    fogSun: [1.4, 0.95, 0.52],
    haze: 0.0002,
    cloudLit: [1.46, 1.14, 0.76],
    cloudMid: [0.82, 0.66, 0.6],
    cloudShade: [0.34, 0.36, 0.54],
    cloudUnder: [0.22, 0.24, 0.44],
    exposure: 1.0,
  },
  {
    // afternoon (Image 2 exact signature hour = 15.5!)
    e: 27,
    sun: [2.75, 2.4, 1.8],
    amb: [0.3, 0.45, 0.78],
    bounce: [0.1, 0.15, 0.05],
    zenith: [0.04, 0.26, 0.62],
    mid: [0.095, 0.4, 0.72],
    horizon: [0.46, 0.7, 0.82],
    glow: [0.7, 0.62, 0.42],
    fog: [0.42, 0.68, 0.84],
    fogSun: [0.85, 0.84, 0.78],
    haze: 0.00017,
    cloudLit: [1.26, 1.2, 1.08],
    cloudMid: [0.62, 0.74, 0.86],
    cloudShade: [0.37, 0.51, 0.7],
    cloudUnder: [0.3, 0.44, 0.64],
    exposure: 1,
  },
  {
    // high noon
    e: 50,
    sun: [2.7, 2.55, 2.2],
    amb: [0.3, 0.47, 0.82],
    bounce: [0.1, 0.16, 0.05],
    zenith: [0.035, 0.25, 0.62],
    mid: [0.08, 0.39, 0.72],
    horizon: [0.38, 0.7, 0.84],
    glow: [0.5, 0.5, 0.45],
    fog: [0.4, 0.67, 0.85],
    fogSun: [0.66, 0.78, 0.9],
    haze: 0.00017,
    cloudLit: [1.24, 1.22, 1.16],
    cloudMid: [0.62, 0.74, 0.86],
    cloudShade: [0.37, 0.51, 0.7],
    cloudUnder: [0.3, 0.44, 0.64],
    exposure: 1,
  },
];

const WEATHER_TINTS = {
  clear: null,
  rain: {
    mix: 0.55,
    sunScale: 0.48,
    amb: [0.22, 0.30, 0.44],
    zenith: [0.06, 0.14, 0.28],
    mid: [0.16, 0.26, 0.38],
    horizon: [0.34, 0.44, 0.52],
    fog: [0.32, 0.42, 0.50],
    haze: 0.00052,
    cloudLit: [0.68, 0.74, 0.82],
    cloudMid: [0.38, 0.45, 0.54],
    cloudShade: [0.20, 0.26, 0.36],
    cloudUnder: [0.15, 0.20, 0.28],
  },
  thunderstorm: {
    mix: 0.82,
    sunScale: 0.24,
    amb: [0.11, 0.15, 0.28],
    zenith: [0.018, 0.032, 0.09],
    mid: [0.05, 0.08, 0.16],
    horizon: [0.12, 0.16, 0.26],
    fog: [0.10, 0.14, 0.22],
    haze: 0.00085,
    cloudLit: [0.30, 0.34, 0.45],
    cloudMid: [0.16, 0.19, 0.28],
    cloudShade: [0.07, 0.09, 0.16],
    cloudUnder: [0.045, 0.06, 0.12],
  },
  sandstorm: {
    mix: 0.88,
    sunScale: 0.55,
    amb: [0.42, 0.28, 0.14],
    zenith: [0.36, 0.20, 0.08],
    mid: [0.66, 0.40, 0.16],
    horizon: [0.92, 0.62, 0.28],
    fog: [0.78, 0.50, 0.22],
    haze: 0.0028,
    cloudLit: [1.05, 0.74, 0.42],
    cloudMid: [0.72, 0.48, 0.24],
    cloudShade: [0.45, 0.28, 0.14],
    cloudUnder: [0.34, 0.20, 0.10],
  },
  tornado: {
    mix: 0.58,
    sunScale: 0.52,
    amb: [0.20, 0.28, 0.38],
    zenith: [0.04, 0.11, 0.24],
    mid: [0.14, 0.24, 0.34],
    horizon: [0.32, 0.42, 0.46],
    fog: [0.28, 0.38, 0.44],
    haze: 0.00068,
    cloudLit: [0.64, 0.70, 0.76],
    cloudMid: [0.34, 0.42, 0.48],
    cloudShade: [0.16, 0.22, 0.30],
    cloudUnder: [0.11, 0.16, 0.24],
  },
};

function blend(e, weatherId = 'clear') {
  let a = KEYS[0];
  let b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    if (e >= KEYS[i].e && e <= KEYS[i + 1].e) {
      a = KEYS[i];
      b = KEYS[i + 1];
      break;
    }
  }
  if (e <= KEYS[0].e) b = a;
  if (e >= b.e) a = b;
  const t = a === b ? 0 : (e - a.e) / (b.e - a.e);
  const out = {};
  for (const k of Object.keys(a)) out[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t;

  const wt = WEATHER_TINTS[weatherId];
  if (wt) {
    const m = wt.mix;
    out.sun = out.sun.map((v) => v * wt.sunScale);
    for (const key of ['amb', 'zenith', 'mid', 'horizon', 'fog', 'cloudLit', 'cloudMid', 'cloudShade', 'cloudUnder']) {
      if (wt[key]) out[key] = out[key].map((v, i) => v + (wt[key][i] - v) * m);
    }
    out.fogSun = out.fog.map((v, i) => v * 0.7 + out.fogSun[i] * 0.3);
    out.haze = out.haze + (wt.haze - out.haze) * m;
  }
  return out;
}

export const SUNSET = 23.0;

function sunAt(hour, out) {
  const [dx, dz] = HERO;
  if (hour > 20.5) {
    // Night: place gentle moon direction above the valley so slopes & clouds keep sculptural form!
    const nightT = Math.min(1, (hour - 20.5) / 2.0);
    const el = THREE.MathUtils.degToRad(26);
    const left = THREE.MathUtils.degToRad(52);
    const hx = Math.cos(left) * dx + Math.sin(left) * dz;
    const hz = Math.cos(left) * dz - Math.sin(left) * dx;
    out.set(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    return 2 - 14 * nightT; // smoothly drops from +2 to -12 to select Starlit Night key!
  }
  const t = THREE.MathUtils.clamp((hour - 12) / 8.5, 0, 1);
  const e = 64 - 62 * t ** 1.25;
  const left = THREE.MathUtils.degToRad(88 - 64 * t);
  const el = THREE.MathUtils.degToRad(e);
  const hx = Math.cos(left) * dx + Math.sin(left) * dz;
  const hz = Math.cos(left) * dz - Math.sin(left) * dx;
  out.set(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
  return e;
}

const vertex = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const fragment = /* glsl */ `
${COMMON}
precision highp samplerCube;
layout(location = 0) out vec4 outC;
in vec3 vDir;
uniform vec3 uZenith, uMid, uHorizon, uGlow;
uniform vec3 uClLit, uClMid, uClDark, uClUnder;
uniform float uSheetFlash;
uniform samplerCube tClouds;
uniform sampler2D tBack0, tBack1, tBack2;
uniform vec3 uBankLit, uBankShade;
uniform vec2 uBackdropEl;

void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, pow(h, 0.8)));
  col = mix(col, uZenith, smoothstep(0.18, 0.85, h));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uGlow * (pow(sd, 6.0) * 0.05 + pow(sd, 90.0) * 0.3 + pow(sd, 1400.0) * 1.4) + uSunColor * smoothstep(0.99982, 0.99995, sd) * 8.0;

  // Starfield & Winter Aurora at Night!
  if (uSeason.w > 0.02 && h > 0.02) {
    vec2 suv = floor(d.xz / (d.y + 0.38) * 180.0);
    float sn = hash12(suv);
    if (sn > 0.988) {
      float tw = 0.55 + 0.45 * sin(uTime * 2.8 + sn * 90.0);
      col += vec3(0.85, 0.92, 1.1) * tw * uSeason.w * smoothstep(0.02, 0.25, h);
    }
    if (uSeason.z > 0.2) {
      float w1 = sin(d.x * 6.0 + uTime * 0.35 + sin(d.z * 4.0)) * 0.5 + 0.5;
      float w2 = sin(d.x * 13.0 - uTime * 0.55 + d.z * 5.0) * 0.5 + 0.5;
      float aur = pow(w1 * w2, 1.6) * smoothstep(0.06, 0.28, h) * smoothstep(0.75, 0.30, h);
      col += mix(vec3(0.08, 0.55, 0.38), vec3(0.28, 0.16, 0.62), w2) * aur * uSeason.w * uSeason.z;
    }
  }

  // Painted Rainbow Arch in Rain!
  if (uRainbow > 0.01 && h > 0.0) {
    float bowAng = acos(clamp(dot(d, normalize(vec3(0.6, 0.14, 0.8))), -1.0, 1.0));
    float tb = (bowAng - 0.46) / 0.07;
    if (tb > 0.0 && tb < 1.0) {
      vec3 rb = 0.5 + 0.5 * cos(6.28318 * (tb * 0.82 + vec3(0.0, 0.33, 0.67)));
      col += rb * sin(tb * 3.14159) * smoothstep(0.0, 0.16, h) * uRainbow * 0.26;
    }
  }

  vec4 cwRaw = texture(tClouds, d);
  if (cwRaw.a > 0.0005) {
    vec3 cw = clamp(cwRaw.rgb / cwRaw.a, 0.0, 1.0);
    vec3 inShade = mix(uClDark, uClMid, cw.x);
    vec3 cBody = mix(uClUnder, mix(inShade, uClLit, cw.y), cw.z);
    // Sheet-lightning internal cloud glow during thunderstorms!
    if (uSheetFlash > 0.005) {
      cBody += vec3(0.65, 0.85, 1.55) * uSheetFlash * (0.35 + 0.65 * (1.0 - cw.z));
    }
    float cHaze = (1.0 - exp(-0.026 / max(h, 0.012))) * mix(1.0, 0.45, smoothstep(0.03, 0.35, h));
    vec3 cRgb = mix(cBody, uFogColor, clamp(cHaze, 0.0, 1.0)) * cwRaw.a;
    cRgb += uGlow * pow(sd, 40.0) * 0.5 * cwRaw.a * (1.0 - cwRaw.a) * 4.0;
    col = col * (1.0 - cwRaw.a) + cRgb;
  }
  float v = (asin(clamp(d.y, -1.0, 1.0)) - uBackdropEl.x) / (uBackdropEl.y - uBackdropEl.x);
  float done = 0.0;
  if (v < 1.0) {
    vec2 uv = vec2(atan(d.z, d.x) / TAU + 0.5, max(v, 0.0));
    vec4 b0 = textureLod(tBack0, uv, 0.0);
    if (b0.a > 0.002) {
      vec4 b1 = textureLod(tBack1, uv, 0.0);
      vec4 b2 = textureLod(tBack2, uv, 0.0);
      float inv = 1.0 / b0.a;
      float bank = clamp(b2.b * inv, 0.0, 1.0);
      float w = inv / max(1.0 - bank, 1e-3);
      vec3 ambient = uSkyColor * 0.6 + dot(uSkyColor, vec3(0.38));
      vec3 inLight = b0.rgb * w;
      vec3 inShade = b1.rgb * w;
      if (uSeason.z > 0.02) {
        inLight = mix(inLight, vec3(0.95, 0.97, 1.0), uSeason.z * 0.65);
        inShade = mix(inShade, vec3(0.62, 0.70, 0.82), uSeason.z * 0.55);
      }
      vec3 land = mix(inShade * inShade * ambient, inLight * inLight * (uSunColor * 0.42 + uSkyColor * 0.35), clamp(b1.a * w, 0.0, 1.0));
      vec3 air = mix(uFogColor, uFogSunColor, pow(sd, 6.0) * 0.45);
      land = mix(land, air, 1.0 - pow(1.0 - clamp(b2.r * w, 0.0, 0.996), uFogDensity / 0.00015));
      land = mix(land, vec3(0.86, 0.92, 1.0) * (uSkyColor * 0.5 + uSunColor * 0.26), clamp(b2.g * w, 0.0, 1.0));
      vec3 cloud = mix(uBankShade, uBankLit, clamp(b2.a * inv / max(bank, 1e-3), 0.0, 1.0) * (0.2 + 0.8 * smoothstep(0.04, 0.4, uSunDir.y)));
      land = mix(land, mix(cloud, air, 0.18), bank);
      col = mix(col, land, b0.a);
      done = b0.a * (1.0 - bank);
    }
  }
  outC = vec4(col, 1.0 - 0.75 * done);
}
`;

const colour = () => new THREE.Color();

export function createSkyParts(renderer, { cloudSize = 1024, cloudSteps = 150, liveClouds = true, backdropWidth = 4096 } = {}) {
  const clouds = createClouds(renderer, HERO, { size: cloudSize, steps: cloudSteps, live: liveClouds });
  const afternoon = new THREE.Vector3();
  sunAt(16, afternoon);
  const groundRes = backdropWidth <= 2048 ? 1024 : (backdropWidth > 4096 ? 4096 : 2048);
  const backdrop = createBackdrop(renderer, HERO, [afternoon.x, afternoon.z], { width: backdropWidth, ground: groundRes });
  const sunDir = new THREE.Vector3();
  const c = { fog: colour(), lit: colour(), mid: colour(), shade: colour(), under: colour() };
  const parts = {
    clouds,
    backdrop,
    drawn: false,
    light(hour = 15.5) {
      if (!parts.drawn) {
        sunAt(15.5, sunDir);
        clouds.setLight({ sunDir });
        clouds.drawAll();
        parts.drawn = true;
      }
    },
  };
  return parts;
}

export function createSky(renderer, field, { parts = null, ...options } = {}) {
  if (!parts) parts = createSkyParts(renderer, options);
  const { clouds, backdrop } = parts;
  const uniforms = {
    ...field.uniforms,
    uZenith: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uClLit: { value: new THREE.Color(1.26, 1.2, 1.08) },
    uClMid: { value: new THREE.Color(0.62, 0.74, 0.86) },
    uClDark: { value: new THREE.Color(0.37, 0.51, 0.70) },
    uClUnder: { value: new THREE.Color(0.30, 0.44, 0.64) },
    uSheetFlash: { value: 0 },
    tClouds: { value: clouds.texture },
    tBack0: { value: backdrop.textures[0] },
    tBack1: { value: backdrop.textures[1] },
    tBack2: { value: backdrop.textures[2] },
    uBackdropEl: { value: new THREE.Vector2(backdrop.el[0], backdrop.el[1]) },
    uBankLit: { value: new THREE.Color() },
    uBankShade: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const sunDir = new THREE.Vector3(0.6, 0.45, 0.65).normalize();
  const targetSunDir = sunDir.clone();
  const tgt = {
    sun: colour(), amb: colour(), bounce: colour(), fog: colour(), fogSun: colour(),
    zenith: colour(), mid: colour(), horizon: colour(), glow: colour(),
    cloudLit: colour(), cloudMid: colour(), cloudShade: colour(), cloudUnder: colour(),
    bankLit: colour(), bankShade: colour(),
    haze: 0.00017, cloudGroundShade: 0.15, exposure: 1.0,
  };
  const cur = {
    sun: colour(), amb: colour(), bounce: colour(), fog: colour(), fogSun: colour(),
    haze: 0.00017, cloudGroundShade: 0.15,
  };
  let initialized = false;

  const sky = {
    mesh,
    uniforms,
    clouds,
    backdrop,
    hour: 15.5,
    weather: 'clear',
    exposure: 1,
    sunDir,
    elevation: 0,
    onSunShadowShift: null,
    triggerLightningSheet(strength = 1.0) {
      uniforms.uSheetFlash.value = Math.max(uniforms.uSheetFlash.value, strength);
    },
    apply(hour = sky.hour, weatherId = sky.weather, instant = false) {
      sky.hour = hour;
      sky.weather = weatherId;
      const e = sunAt(hour, targetSunDir);
      sky.elevation = e;
      const k = blend(e, weatherId);

      tgt.sun.setRGB(...k.sun);
      tgt.amb.setRGB(...k.amb);
      tgt.bounce.setRGB(...k.bounce);
      tgt.fog.setRGB(...k.fog);
      tgt.fogSun.setRGB(...k.fogSun);
      tgt.zenith.setRGB(...k.zenith);
      tgt.mid.setRGB(...k.mid);
      tgt.horizon.setRGB(...k.horizon);
      tgt.glow.setRGB(...k.glow);
      tgt.cloudLit.setRGB(...k.cloudLit);
      tgt.cloudMid.setRGB(...k.cloudMid);
      tgt.cloudShade.setRGB(...k.cloudShade);
      tgt.cloudUnder.setRGB(...k.cloudUnder);
      tgt.bankLit.setRGB(...k.cloudLit);
      tgt.bankShade.setRGB(...k.cloudMid.map((m, i) => m * 0.35 + k.cloudShade[i] * 0.65));
      tgt.haze = k.haze;
      tgt.cloudGroundShade = weatherId === 'clear' ? 0.15 : 0.32;
      tgt.exposure = k.exposure;

      parts.light(15.5);

      if (instant || !initialized) {
        initialized = true;
        sunDir.copy(targetSunDir);
        cur.sun.copy(tgt.sun);
        cur.amb.copy(tgt.amb);
        cur.bounce.copy(tgt.bounce);
        cur.fog.copy(tgt.fog);
        cur.fogSun.copy(tgt.fogSun);
        cur.haze = tgt.haze;
        cur.cloudGroundShade = tgt.cloudGroundShade;
        uniforms.uZenith.value.copy(tgt.zenith);
        uniforms.uMid.value.copy(tgt.mid);
        uniforms.uHorizon.value.copy(tgt.horizon);
        uniforms.uGlow.value.copy(tgt.glow);
        uniforms.uClLit.value.copy(tgt.cloudLit);
        uniforms.uClMid.value.copy(tgt.cloudMid);
        uniforms.uClDark.value.copy(tgt.cloudShade);
        uniforms.uClUnder.value.copy(tgt.cloudUnder);
        uniforms.uBankLit.value.copy(tgt.bankLit);
        uniforms.uBankShade.value.copy(tgt.bankShade);
        sky.exposure = tgt.exposure;
        field.setLight({
          sunDir,
          sunColor: cur.sun,
          skyColor: cur.amb,
          bounceColor: cur.bounce,
          fogColor: cur.fog,
          fogSunColor: cur.fogSun,
          fogDensity: cur.haze,
          cloudShade: cur.cloudGroundShade,
        });
      }
    },
    setHour(hour, instant = false) {
      sky.apply(hour, sky.weather, instant);
    },
    setWeather(weatherId, instant = false) {
      sky.apply(sky.hour, weatherId, instant);
    },
    update(dt, camera) {
      mesh.position.copy(camera.position);
      mesh.scale.setScalar(camera.far * 0.5);
      if (dt > 0 && initialized) {
        // Silky 2.5s atmospheric crossfade across all sky, cloud, sun & haze parameters!
        const s = 1.0 - Math.exp(-dt * 1.15);
        const prevSunY = sunDir.y;
        sunDir.lerp(targetSunDir, s).normalize();
        cur.sun.lerp(tgt.sun, s);
        cur.amb.lerp(tgt.amb, s);
        cur.bounce.lerp(tgt.bounce, s);
        cur.fog.lerp(tgt.fog, s);
        cur.fogSun.lerp(tgt.fogSun, s);
        cur.haze += (tgt.haze - cur.haze) * s;
        cur.cloudGroundShade += (tgt.cloudGroundShade - cur.cloudGroundShade) * s;

        uniforms.uZenith.value.lerp(tgt.zenith, s);
        uniforms.uMid.value.lerp(tgt.mid, s);
        uniforms.uHorizon.value.lerp(tgt.horizon, s);
        uniforms.uGlow.value.lerp(tgt.glow, s);
        uniforms.uClLit.value.lerp(tgt.cloudLit, s);
        uniforms.uClMid.value.lerp(tgt.cloudMid, s);
        uniforms.uClDark.value.lerp(tgt.cloudShade, s);
        uniforms.uClUnder.value.lerp(tgt.cloudUnder, s);
        uniforms.uBankLit.value.lerp(tgt.bankLit, s);
        uniforms.uBankShade.value.lerp(tgt.bankShade, s);
        sky.exposure += (tgt.exposure - sky.exposure) * s;

        if (uniforms.uSheetFlash.value > 0.001) {
          uniforms.uSheetFlash.value *= Math.exp(-dt * 9.5);
        } else {
          uniforms.uSheetFlash.value = 0;
        }

        field.setLight({
          sunDir,
          sunColor: cur.sun,
          skyColor: cur.amb,
          bounceColor: cur.bounce,
          fogColor: cur.fog,
          fogSunColor: cur.fogSun,
          fogDensity: cur.haze,
          cloudShade: cur.cloudGroundShade,
        });

        if (Math.abs(sunDir.y - prevSunY) > 0.035 && sky.onSunShadowShift) {
          sky.onSunShadowShift(sunDir);
        }
      }
      clouds.update(dt);
    },
  };
  return sky;
}
