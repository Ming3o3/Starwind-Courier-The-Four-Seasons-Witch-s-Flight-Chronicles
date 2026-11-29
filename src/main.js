import * as THREE from 'three';
import { createField, createFrame } from './pv/lib/index.js';
import { flatTextures } from './pv/lib/ground.js';
import { createFluff } from './pv/valley/dressing.js';
import { createSky, createSkyParts } from './pv/valley/sky.js';
import { createStrokes } from './pv/valley/strokes.js';

import { PaintedWitchController } from './pvWitch.js';
import { BIOMES_META, InfinitePaintedWorld, macroTerrainAt } from './infiniteWorld.js';
import { GhibliAudioEngine } from './audioEngine.js';

const SEASONS_META = {
  spring: { label: '春 · 樱吹雪', en: 'SPRING', vec: [1, 0, 0] },
  summer: { label: '夏 · 苍翠风', en: 'SUMMER', vec: [0, 0, 0] },
  autumn: { label: '秋 · 暮枫金', en: 'AUTUMN', vec: [0, 1, 0] },
  winter: { label: '冬 · 晴雪峰', en: 'WINTER', vec: [0, 0, 1] },
};

const TIMES_META = {
  morning: { label: '朝雾', en: 'DAWN',      hour: 18.4, night: 0 },
  noon:    { label: '白昼', en: 'NOON',      hour: 15.5, night: 0 },
  dusk:    { label: '黄昏', en: 'TWILIGHT',  hour: 20.1, night: 0 },
  night:   { label: '星夜', en: 'STARLIGHT', hour: 22.5, night: 1 },
};

const WEATHERS_META = {
  clear:        { label: '晴风',   en: 'CLEAR',  wind: 4.5 },
  rain:         { label: '细雨虹', en: 'RAIN',   wind: 6.8 },
  thunderstorm: { label: '雷云',   en: 'STORM',  wind: 10.5 },
  sandstorm:    { label: '黄砂',   en: 'HAZE',   wind: 11.5 },
  tornado:      { label: '龙卷',   en: 'VORTEX', wind: 12.0 },
};

const $ = (id) => document.getElementById(id);

function spaceCharacters(str) {
  return str.split('').join(' ');
}

async function bootPaintedValleyWitchGame() {
  const startBtn = $('btn-start');
  const startLabel = $('btn-start-label');
  const setProgress = async (pct, msg) => {
    if (startLabel) startLabel.textContent = `${msg} (${Math.round(pct * 100)}%)`;
    else if (startBtn) startBtn.textContent = `${msg} (${Math.round(pct * 100)}%)`;
    await new Promise((r) => setTimeout(r, 0));
  };

  const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (window.matchMedia?.('(pointer: coarse)').matches && Math.max(window.innerWidth, window.innerHeight) <= 1280);
  if (isMobileDevice) {
    document.body.classList.add('is-mobile');
  }

  const canvas = $('game-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    if (startLabel) startLabel.textContent = '当前设备不支持 WebGL 2';
    return;
  }
  const maxDpr = isMobileDevice ? 1.25 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 40000);

  window.addEventListener('resize', () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  const gpuDone = () => {
    const gl = renderer.getContext();
    if (!gl.fenceSync) return Promise.resolve();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return Promise.resolve();
    gl.flush();
    return new Promise((done) => {
      let tries = 0;
      const check = () => {
        const st = gl.clientWaitSync(sync, 0, 0);
        if (st === gl.TIMEOUT_EXPIRED && ++tries < 200) return void setTimeout(check, 4);
        gl.deleteSync(sync);
        done();
      };
      check();
    });
  };

  await setProgress(0.14, '正在描绘远方雪山与层云');
  const EXTENT = 1024;
  const initialHour = 15.5;

  const skyParts = createSkyParts(renderer, {
    cloudSize: isMobileDevice ? 512 : 1024,
    cloudSteps: isMobileDevice ? 96 : 165,
    liveClouds: false,
    backdropWidth: isMobileDevice ? 2048 : 4096,
  });

  const skyReady = (async () => {
    await skyParts.clouds.compile();
    await skyParts.backdrop.compile();
    skyParts.backdrop.paint();
    await gpuDone();
    skyParts.light(initialHour, 'clear');
    await gpuDone();
  })();

  await setProgress(0.40, '正在铺设无尽草海与野花');
  const emptyBaked = {
    heights: new Float32Array(EXTENT * EXTENT),
    map: new Uint8Array(EXTENT * EXTENT * 4),
  };

  const field = createField({
    heightAt: macroTerrainAt,
    extent: EXTENT,
    extentRes: EXTENT,
    size: 256,
    baked: emptyBaked,
    textures: flatTextures(),
    density: isMobileDevice ? 0.56 : 0.86,
    height: 0.5,
    seed: 3,
    clippings: false,
    mobile: isMobileDevice,
  });
  scene.add(field.group);
  field.uniforms.tStrokes.value = createStrokes(renderer);
  field.uniforms.uFloor.value.set(0.6, 0.8, 0, 0);

  await setProgress(0.64, '正在构筑晴空航线与五境风貌');
  const defaultPaintRadius = isMobileDevice ? 2 : 3;
  const frame = createFrame(renderer, field, { samples: isMobileDevice ? 0 : 4, bloom: 0.1 });
  frame.paint = defaultPaintRadius;

  const sky = createSky(renderer, field, { parts: skyParts });
  const fluff = createFluff(field, isMobileDevice ? 140 : 280);
  scene.add(sky.mesh, fluff);

  await setProgress(0.78, '正在堆叠夏日积雨云');
  await skyReady;
  sky.apply(initialHour, 'clear', true);

  const routeWorld = new InfinitePaintedWorld(field, sky, scene, { isMobile: isMobileDevice });
  sky.onSunShadowShift = (sd) => routeWorld.castAllShadows(sd);
  const witch = new PaintedWitchController(field, scene);
  const audio = new GhibliAudioEngine();

  const valleyWind = { angle: Math.atan2(0.8, 0.6) + 0.9, speed: 4.5 };
  field.setWind(valleyWind.angle, valleyWind.speed);

  const startFrame = routeWorld.getFrameAtS(0);
  const startPos = new THREE.Vector3(
    startFrame.point.x,
    field.heightAt(startFrame.point.x, startFrame.point.z) + 2.6,
    startFrame.point.z
  );
  witch.reset(startPos, startFrame);

  const camPos = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();
  const _camWantPos = new THREE.Vector3();
  const _camWantLook = new THREE.Vector3();
  const _camBankUp = new THREE.Vector3();
  let camShake = 0;
  let strikeFlashTimer = 0;
  const strikeFlashPos = new THREE.Vector3();

  const snapChaseCamera = (rFrame) => {
    const wPos = witch.root.position;
    camPos.copy(wPos).addScaledVector(rFrame.tangent, -5.4).add(new THREE.Vector3(0, 1.35, 0));
    routeWorld.resolveCameraPosition(wPos, camPos);
    camLookAt.copy(wPos).addScaledVector(rFrame.tangent, 22.0).add(new THREE.Vector3(0, 0.55, 0));
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLookAt);
  };
  snapChaseCamera(startFrame);

  field.update(0, camera);
  sky.update(0, camera);

  await setProgress(0.92, '正在调配水粉颜料与光影');
  await frame.compile(scene, camera);
  frame.render(scene, camera);
  await gpuDone();

  if (startBtn) {
    startBtn.disabled = false;
    if (startLabel) startLabel.textContent = '乘 风 启 程';
    else startBtn.textContent = '乘 风 启 程';
  }

  // ---- Game State & Environment Transitions ----
  let gameState = 'title';
  let distance = 0;
  let score = 0;
  let bestDistance = Number(localStorage.getItem('pv_witch_best_dist') || 0);
  let elapsed = 0;

  let curBiome = 'meadow';
  let curSeason = 'summer';
  let curTime = 'noon';
  let curWeather = 'clear';
  let autoCycle = true;
  let autoTimer = 0;
  let stageIdx = 0;

  const targetSeasonVec = new THREE.Vector4(0, 0, 0, 0);

  const JOURNEY_STAGES = [
    { season: 'summer', time: 'noon',    weather: 'clear' },
    { season: 'spring', time: 'noon',    weather: 'clear' },
    { season: 'spring', time: 'morning', weather: 'rain' },
    { season: 'autumn', time: 'dusk',    weather: 'clear' },
    { season: 'summer', time: 'night',   weather: 'thunderstorm' },
    { season: 'autumn', time: 'morning', weather: 'sandstorm' },
    { season: 'winter', time: 'noon',    weather: 'tornado' },
    { season: 'winter', time: 'night',   weather: 'clear' },
  ];

  // 取消所有屏幕中央提示弹窗，保持纯净电影画面
  const showToast = () => {};

  let chapterTimeout = null;
  const showChapterCard = (biomeId) => {
    const bm = BIOMES_META[biomeId];
    const card = $('chapter-card');
    if (!bm || !card) return;
    $('chapter-title').textContent = spaceCharacters(bm.label);
    card.classList.add('visible');
    clearTimeout(chapterTimeout);
    chapterTimeout = setTimeout(() => card.classList.remove('visible'), 2800);
  };

  const syncBiomeUI = (biomeId, announce = false) => {
    curBiome = biomeId;
    const bm = BIOMES_META[biomeId] || BIOMES_META.meadow;
    $('env-biome-text').textContent = bm.label;
    document.querySelectorAll('[data-biome]').forEach((el) => el.classList.toggle('active', el.dataset.biome === biomeId));
    if (announce) showChapterCard(biomeId);
  };

  const applyEnvironment = (s, t, w, instant = false) => {
    curSeason = s;
    curTime = t;
    curWeather = w;

    const sm = SEASONS_META[s];
    const tm = TIMES_META[t];
    const wm = WEATHERS_META[w];

    targetSeasonVec.set(sm.vec[0], sm.vec[1], sm.vec[2], tm.night);
    valleyWind.speed = wm.wind;
    field.setWind(valleyWind.angle, valleyWind.speed);
    sky.apply(tm.hour, w, instant);
    if (instant) routeWorld.castAllShadows(sky.sunDir);

    $('env-season-text').textContent = sm.label;
    $('env-time-text').textContent = tm.label;
    $('env-weather-text').textContent = wm.label;

    document.querySelectorAll('[data-season]').forEach((el) => el.classList.toggle('active', el.dataset.season === s));
    document.querySelectorAll('[data-time]').forEach((el) => el.classList.toggle('active', el.dataset.time === t));
    document.querySelectorAll('[data-weather]').forEach((el) => el.classList.toggle('active', el.dataset.weather === w));

    const overlay = $('atmosphere-overlay');
    overlay.classList.toggle('sandstorm', w === 'sandstorm');
    overlay.classList.toggle('winter-frost', s === 'winter');
  };
  syncBiomeUI('meadow', false);
  applyEnvironment('summer', 'noon', 'clear', true);

  // ---- Input & UI Controls ----
  const keys = {};
  let mouseAssist = false;
  let mouseNormX = 0, mouseNormY = 0;
  let pointerActive = false, pointerSteerX = 0, pointerSteerY = 0;
  let steerPointerId = null;
  let startPX = 0, startPY = 0;
  let atelierFolded = isMobileDevice;
  let controlsFolded = false;

  if (atelierFolded) {
    $('director-panel')?.classList.add('folded');
    const fb = $('btn-fold-atelier');
    if (fb) fb.textContent = '展开';
  }

  const pulseHaptic = (ms = 22) => {
    try { navigator.vibrate?.(ms); } catch {}
  };

  const triggerPlayerBoost = () => {
    if (gameState !== 'playing') return;
    audio.init();
    if (witch.triggerBoost()) {
      audio.playBoostChime();
      pulseHaptic(26);
    }
  };

  const toggleAtelier = () => {
    atelierFolded = !atelierFolded;
    $('director-panel')?.classList.toggle('folded', atelierFolded);
    const btn = $('btn-fold-atelier');
    if (btn) btn.textContent = atelierFolded ? '展开' : '收起';
  };
  $('btn-fold-atelier')?.addEventListener('click', toggleAtelier);

  const toggleControlsBar = () => {
    controlsFolded = !controlsFolded;
    $('controls-panel')?.classList.toggle('folded', controlsFolded);
    const btn = $('btn-fold-controls');
    if (btn) btn.textContent = controlsFolded ? '操作 · 展开' : '收起';
  };
  $('btn-fold-controls')?.addEventListener('click', toggleControlsBar);

  const mobileBoostBtn = $('btn-mobile-boost');
  mobileBoostBtn?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    triggerPlayerBoost();
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space' && gameState === 'playing') {
      e.preventDefault();
      triggerPlayerBoost();
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      toggleAtelier();
    }
    if (e.code === 'KeyP') {
      frame.paint = frame.paint ? 0 : defaultPaintRadius;
      const btn = $('btn-paint-toggle');
      if (btn) {
        btn.textContent = frame.paint ? '水粉笔触 · 开' : '水粉笔触 · 关';
        btn.classList.toggle('active', !!frame.paint);
      }
    }
    if (e.code === 'KeyM') {
      mouseAssist = !mouseAssist;
      const btn = $('btn-mouse-mode');
      if (btn) {
        btn.textContent = mouseAssist ? '鼠标领航 · 开' : '鼠标领航 · 关';
        btn.classList.toggle('active', mouseAssist);
      }
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });

  window.addEventListener('mousemove', (e) => {
    mouseNormX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseNormY = -((e.clientY / window.innerHeight) * 2 - 1);
  });

  const touchZone = $('touch-zone');
  const touchJoystick = $('touch-joystick');
  const touchDot = $('touch-dot');
  const steerRangePx = isMobileDevice ? 64 : 95;

  const endSteerPointer = (e) => {
    if (steerPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== steerPointerId) return;
    pointerActive = false;
    steerPointerId = null;
    pointerSteerX = 0;
    pointerSteerY = 0;
    touchJoystick?.classList.remove('active');
    if (touchDot) touchDot.style.transform = 'translate(0px, 0px)';
  };

  touchZone.addEventListener('pointerdown', (e) => {
    if (gameState !== 'playing' || pointerActive) return;
    pointerActive = true;
    steerPointerId = e.pointerId;
    startPX = e.clientX;
    startPY = e.clientY;
    if (isMobileDevice && touchJoystick) {
      touchJoystick.style.left = `${startPX}px`;
      touchJoystick.style.top = `${startPY}px`;
      touchJoystick.classList.add('active');
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!pointerActive || gameState !== 'playing' || e.pointerId !== steerPointerId) return;
    const rawX = e.clientX - startPX;
    const rawY = e.clientY - startPY;
    pointerSteerX = THREE.MathUtils.clamp(rawX / steerRangePx, -1.25, 1.25);
    pointerSteerY = THREE.MathUtils.clamp(-rawY / steerRangePx, -1.25, 1.25);
    if (isMobileDevice && touchDot) {
      const dist = Math.hypot(rawX, rawY);
      const maxR = 32;
      const sc = dist > maxR ? maxR / dist : 1;
      touchDot.style.transform = `translate(${(rawX * sc).toFixed(1)}px, ${(rawY * sc).toFixed(1)}px)`;
    }
  });
  window.addEventListener('pointerup', endSteerPointer);
  window.addEventListener('pointercancel', endSteerPointer);

  const updateAutoBtn = () => {
    const b = $('btn-auto-cycle');
    b.classList.toggle('active', autoCycle);
    b.textContent = autoCycle ? '流转 · 开' : '锁定';
  };

  $('btn-auto-cycle').addEventListener('click', () => {
    autoCycle = !autoCycle;
    updateAutoBtn();
  });

  document.querySelectorAll('[data-biome]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetBiome = btn.dataset.biome;
      if (!BIOMES_META[targetBiome]) return;
      if (gameState !== 'playing') {
        routeWorld.reset(targetBiome);
        const fr0 = routeWorld.getFrameAtS(0);
        const p0 = new THREE.Vector3(fr0.point.x, field.heightAt(fr0.point.x, fr0.point.z) + 2.6, fr0.point.z);
        witch.reset(p0, fr0);
        snapChaseCamera(fr0);
        syncBiomeUI(targetBiome, true);
      } else {
        routeWorld.setUpcomingBiome(targetBiome);
        document.querySelectorAll('[data-biome]').forEach((el) => el.classList.toggle('active', el.dataset.biome === targetBiome));
        showToast(`前方即将展现 · ${BIOMES_META[targetBiome].label}`);
      }
    });
  });

  document.querySelectorAll('[data-season]').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoCycle = false;
      updateAutoBtn();
      applyEnvironment(btn.dataset.season, curTime, curWeather);
      showToast(`时令流转 · ${SEASONS_META[curSeason].label}`);
    });
  });

  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoCycle = false;
      updateAutoBtn();
      applyEnvironment(curSeason, btn.dataset.time, curWeather);
      showToast(`天光变换 · ${TIMES_META[curTime].label}`);
    });
  });

  document.querySelectorAll('[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoCycle = false;
      updateAutoBtn();
      applyEnvironment(curSeason, curTime, btn.dataset.weather);
      showToast(`气象更迭 · ${WEATHERS_META[curWeather].label}`);
    });
  });

  $('btn-paint-toggle').addEventListener('click', (e) => {
    frame.paint = frame.paint ? 0 : defaultPaintRadius;
    e.currentTarget.textContent = frame.paint ? '水粉笔触 · 开' : '水粉笔触 · 关';
    e.currentTarget.classList.toggle('active', !!frame.paint);
  });

  $('btn-mouse-mode').addEventListener('click', (e) => {
    mouseAssist = !mouseAssist;
    e.currentTarget.textContent = mouseAssist ? '鼠标领航 · 开' : '鼠标领航 · 关';
    e.currentTarget.classList.toggle('active', mouseAssist);
  });

  $('btn-mute').addEventListener('click', (e) => {
    audio.init();
    const m = audio.toggleMute();
    e.currentTarget.textContent = m ? '配乐 · 静' : '配乐 · 奏';
    e.currentTarget.classList.toggle('active', !m);
  });

  const startGame = () => {
    audio.init();
    audio.playBoostChime();
    distance = 0;
    score = 0;
    field.reset();
    routeWorld.reset('meadow');
    syncBiomeUI('meadow', false);
    $('chapter-card')?.classList.remove('visible');

    const fr0 = routeWorld.getFrameAtS(0);
    const p0 = new THREE.Vector3(fr0.point.x, field.heightAt(fr0.point.x, fr0.point.z) + 2.6, fr0.point.z);
    witch.reset(p0, fr0);
    witch.baseSpeed = 20.5;
    snapChaseCamera(fr0);

    gameState = 'playing';
    document.body.classList.remove('state-title', 'state-gameover');
    document.body.classList.add('state-playing');
    $('title-screen').classList.add('hidden');
    $('gameover-screen').classList.add('hidden');
  };

  $('btn-start').addEventListener('click', startGame);
  $('btn-restart').addEventListener('click', startGame);

  const triggerGameOver = () => {
    gameState = 'gameover';
    document.body.classList.remove('state-title', 'state-playing');
    document.body.classList.add('state-gameover');
    const dInt = Math.floor(distance);
    if (dInt > bestDistance) {
      bestDistance = dInt;
      localStorage.setItem('pv_witch_best_dist', String(bestDistance));
    }
    $('final-distance').textContent = `${dInt.toLocaleString()} 米`;
    $('final-score').textContent = `${score.toLocaleString()}`;
    $('best-distance').textContent = `${bestDistance.toLocaleString()} 米`;
    $('gameover-screen').classList.remove('hidden');
  };

  const getFlightInput = () => {
    let mx = 0, my = 0;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
    if (keys['KeyW'] || keys['ArrowUp']) my += 1;
    if (keys['KeyS'] || keys['ArrowDown']) my -= 1;

    if (pointerActive) {
      mx += pointerSteerX;
      my += pointerSteerY;
    } else if (mouseAssist) {
      const tx = mouseNormX * 11.0;
      const ty = 4.5 + mouseNormY * 4.5;
      mx += THREE.MathUtils.clamp((tx - witch.localX) * 0.28, -1.0, 1.0);
      my += THREE.MathUtils.clamp((ty - witch.localY) * 0.28, -1.0, 1.0);
    }
    return {
      moveX: THREE.MathUtils.clamp(mx, -1.25, 1.25),
      moveY: THREE.MathUtils.clamp(my, -1.25, 1.25),
    };
  };

  const updateChaseCamera = (dt, rFrame) => {
    const wPos = witch.root.position;
    const isBoost = witch.boostTimer > 0 || witch.overloadTimer > 0;

    const targetFov = isBoost ? 60 : 52 + THREE.MathUtils.clamp((witch.currentSpeed - 20.5) * 0.25, 0, 5);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 5.0 * dt);
      camera.updateProjectionMatrix();
    }

    const wantPos = _camWantPos.copy(wPos)
      .addScaledVector(rFrame.tangent, isBoost ? -4.7 : -5.3)
      .addScaledVector(rFrame.right, -witch.vx * 0.04);
    wantPos.y += 1.32 - witch.pitch * 0.65;

    const camGround = routeWorld.surfaceHeightAt(wantPos.x, wantPos.z) + 0.65;
    if (wantPos.y < camGround) wantPos.y = camGround;
    routeWorld.resolveCameraPosition(wPos, wantPos);

    const wantLook = _camWantLook.copy(wPos)
      .addScaledVector(rFrame.tangent, 22.0)
      .addScaledVector(rFrame.right, witch.vx * 0.08);
    wantLook.y += 0.52 + witch.pitch * 2.4;

    const k = 1.0 - Math.exp(-9.0 * dt);
    camPos.lerp(wantPos, k);
    routeWorld.resolveCameraPosition(wPos, camPos);
    camLookAt.lerp(wantLook, k);

    camera.position.copy(camPos);
    if (camShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * camShake;
      camera.position.y += (Math.random() - 0.5) * camShake;
      camShake *= Math.exp(-7.0 * dt);
    }

    const bankUp = _camBankUp.set(0, 1, 0).applyAxisAngle(rFrame.tangent, witch.roll * 0.22);
    camera.up.lerp(bankUp, k);
    camera.lookAt(camLookAt);
  };

  // 缓存 HUD 节点与上一次渲染数值，仅在数值变化时触发 DOM 更新以消除每帧重排开销
  const hudEls = {
    distance: $('hud-distance'),
    score: $('hud-score'),
    magicFill: $('magic-fill'),
    shields: [$('shield-0'), $('shield-1'), $('shield-2')],
    speedLines: $('speed-lines'),
    windArrow: $('wind-arrow'),
    speed: $('hud-speed'),
    alt: $('hud-alt'),
  };
  const hudCache = {
    dist: -1, score: -1, magic: -1, boostReady: null, shields: -1, speedLines: '', windDeg: -999, speed: -1, alt: -1,
  };

  // 手机锁屏或切到后台时自动挂起音频与暂停渲染循环，省电且不串音
  let appBackgroundPaused = false;
  let lastNow = performance.now();
  document.addEventListener('visibilitychange', () => {
    appBackgroundPaused = document.hidden;
    audio.setBackgroundPaused(appBackgroundPaused);
    if (!appBackgroundPaused) {
      lastNow = performance.now();
      endSteerPointer();
    }
  });

  // ---- Main Render & Endless Straight-Flight Loop ----
  renderer.setAnimationLoop((now) => {
    if (appBackgroundPaused) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    elapsed += dt;

    field.uniforms.uSeason.value.lerp(targetSeasonVec, Math.min(1, dt * 2.2));
    field.uniforms.uRainbow.value = THREE.MathUtils.lerp(
      field.uniforms.uRainbow.value,
      curWeather === 'rain' && curTime !== 'night' ? 1.0 : 0.0,
      Math.min(1, dt * 1.8)
    );

    if (gameState === 'playing') {
      if (autoCycle) {
        autoTimer += dt;
        if (autoTimer >= 26.0) {
          autoTimer = 0;
          stageIdx = (stageIdx + 1) % JOURNEY_STAGES.length;
          const st = JOURNEY_STAGES[stageIdx];
          applyEnvironment(st.season, st.time, st.weather);
          showToast(`${SEASONS_META[st.season].label}  ·  ${TIMES_META[st.time].label}  ·  ${WEATHERS_META[st.weather].label}`);
        }
      }

      witch.baseSpeed = Math.min(33.0, 20.5 + distance * 0.003);
      const input = getFlightInput();
      const prevRouteS = routeWorld.routeS;

      const rwStep = routeWorld.update(dt, elapsed, witch.currentSpeed, curSeason, curTime, curWeather, witch, {
        onLightningFlash: (strikePos) => {
          const fl = $('lightning-flash');
          fl.style.opacity = '0.26';
          setTimeout(() => { fl.style.opacity = '0'; }, 85);
          sky.triggerLightningSheet(1.35);
          if (strikePos) {
            strikeFlashPos.copy(strikePos);
            strikeFlashTimer = 0.36;
          }
          camShake = 0.28;
          audio.playThunderBoom();
        },
        onStrikeHit: () => {
          if (witch.takeDamage()) {
            camShake = 0.75;
            pulseHaptic(45);
            audio.playCatMeow();
            showToast('落雷惊掠 · 黑猫守护减一');
            if (witch.shields <= 0) triggerGameOver();
          }
        },
        onLightningOverload: () => {
          witch.triggerLightningOverload();
          audio.playBoostChime();
          showToast('擦掠雷光 · 风灵超载疾行');
        },
        onTornadoCore: () => {
          camShake = 0.55;
          audio.playCatMeow();
          showToast('卷入风眼 · 气流短暂逆乱');
        },
        onTornadoSlipstream: () => {
          if (Math.random() < 0.03) showToast('乘借龙卷顺风 · 风灵充盈');
        },
        onBuildingHit: () => {
          if (witch.takeDamage()) {
            camShake = 0.65;
            pulseHaptic(40);
            audio.playCatMeow();
            if (witch.shields <= 0) triggerGameOver();
          }
        },
        onBuildingNearMiss: () => {
          witch.magic = Math.min(100, witch.magic + 15);
          score += 90;
          audio.playNearMiss();
        },
        onBuildingBoostGraze: () => {
          score += 120;
          audio.playNearMiss();
        },
      });

      // Theatrical Shinkai-style Chapter Title when entering a newly generated Ghibli biome!
      if (rwStep.biome !== curBiome) {
        syncBiomeUI(rwStep.biome, true);
      }

      rwStep.envModifiers.surfaceHeightAt = (x, z) => routeWorld.surfaceHeightAt(x, z);
      const wRes = witch.update(dt, elapsed, input, rwStep.envModifiers, rwStep.routeFrame, sky.sunDir, valleyWind);

      if (strikeFlashTimer > 0) {
        strikeFlashTimer = Math.max(0, strikeFlashTimer - dt);
        field.setLamp(strikeFlashPos.x, strikeFlashPos.y + 3.2, strikeFlashPos.z, strikeFlashTimer * 26.0);
      }

      if (rwStep.envModifiers.lanternIntensity > 0.1) {
        frame.torch.position.copy(wRes.lanternWorld);
        frame.torch.position.y -= 0.05;
        frame.torch.size = 0.28;
      } else {
        frame.torch.size = 0;
      }

      const deltaS = Math.max(0, routeWorld.routeS - prevRouteS);
      distance += deltaS * 1.15;
      score += Math.floor(deltaS * 0.45);

      const wPos = witch.root.position;
      const magnet = (witch.boostTimer > 0 || witch.overloadTimer > 0) ? 5.2 : 2.5;
      for (const col of rwStep.activeCollectibles) {
        if (col.collected) continue;
        if (wPos.distanceTo(col.worldPos) < magnet) {
          col.collected = true;
          col.mesh.visible = false;
          score += col.value;
          witch.magic = Math.min(100, witch.magic + (col.isWindRing ? 24 : 11));
          if (col.isWindRing) {
            witch.boostTimer = Math.max(witch.boostTimer, 1.25);
            audio.playBoostChime();
            showToast('穿过顺风流光环');
          } else {
            audio.playCollectStar();
          }
        }
      }

      for (const obs of rwStep.activeObstacles) {
        if (Math.abs(obs.s - routeWorld.routeS) > 2.3) continue;
        const dx = Math.abs(witch.localX - obs.localX);
        const dy = Math.abs(witch.localY - obs.localY);
        if (dx < obs.radiusX && dy < obs.radiusY) {
          if (witch.boostTimer > 0 || witch.overloadTimer > 0) {
            if (!obs.nearMissed) { obs.nearMissed = true; score += 120; }
          } else if (!obs.hit && witch.takeDamage()) {
            obs.hit = true;
            camShake = 0.65;
            audio.playCatMeow();
            showToast('擦掠障碍 · 黑猫守护抵御');
            if (witch.shields <= 0) triggerGameOver();
          }
        } else if (!obs.nearMissed && dx < obs.radiusX + 1.8 && dy < obs.radiusY + 1.6) {
          obs.nearMissed = true;
          witch.magic = Math.min(100, witch.magic + 15);
          score += 90;
          audio.playNearMiss();
          showToast('贴风掠过 · 灵力回涌 +15');
        }
      }

      updateChaseCamera(dt, rwStep.routeFrame);

      const dInt = Math.floor(distance);
      if (dInt !== hudCache.dist) { hudCache.dist = dInt; hudEls.distance.textContent = dInt.toLocaleString(); }
      if (score !== hudCache.score) { hudCache.score = score; hudEls.score.textContent = score.toLocaleString(); }
      const mPct = Math.round(witch.magic);
      if (mPct !== hudCache.magic) { hudCache.magic = mPct; hudEls.magicFill.style.width = `${mPct}%`; }
      const boostReady = witch.magic >= 30 && witch.boostTimer <= 0.1;
      if (boostReady !== hudCache.boostReady) { hudCache.boostReady = boostReady; mobileBoostBtn?.classList.toggle('ready', boostReady); }
      if (witch.shields !== hudCache.shields) {
        hudCache.shields = witch.shields;
        for (let i = 0; i < 3; i++) hudEls.shields[i]?.classList.toggle('lost', i >= witch.shields);
      }
      const spVis = (witch.boostTimer > 0 || witch.overloadTimer > 0) ? '0.75' : '0';
      if (spVis !== hudCache.speedLines) { hudCache.speedLines = spVis; hudEls.speedLines.style.opacity = spVis; }
      const windDeg = Math.round(THREE.MathUtils.clamp(rwStep.crosswind * 4.5, -75, 75));
      if (windDeg !== hudCache.windDeg) { hudCache.windDeg = windDeg; hudEls.windArrow.style.transform = `rotate(${windDeg}deg)`; }
      const spdInt = Math.round(witch.currentSpeed * 3.1);
      if (spdInt !== hudCache.speed) { hudCache.speed = spdInt; hudEls.speed.textContent = String(spdInt); }
      const altInt = Math.round(witch.localY * 2.2);
      if (altInt !== hudCache.alt) { hudCache.alt = altInt; hudEls.alt.textContent = `高度 ${altInt} 米`; }

      audio.update(dt, witch.currentSpeed * 1.4, Math.abs(witch.roll), curWeather, curTime === 'dusk' ? 'morning' : curTime);
    } else {
      const holdFrame = routeWorld.getFrameAtS(routeWorld.routeS);
      witch.update(dt, elapsed, { moveX: 0, moveY: 0 }, { shadowVisibility: 1.0 }, holdFrame, sky.sunDir, valleyWind);
      updateChaseCamera(dt, holdFrame);
    }

    field.update(dt, camera);
    frame.update(dt, camera);
    sky.update(dt, camera);
    frame.exposure = sky.exposure;
    frame.render(scene, camera);
  });

  window.__witchGame = { renderer, scene, camera, field, frame, sky, witch, routeWorld, applyEnvironment };
}

window.addEventListener('DOMContentLoaded', () => {
  bootPaintedValleyWitchGame();
});
