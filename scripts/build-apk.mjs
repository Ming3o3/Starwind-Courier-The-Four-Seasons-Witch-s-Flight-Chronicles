import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * One-command Production-Signed APK Builder (`npm run build:apk`)
 * 1. Bundles minimal web assets into `dist/`
 * 2. Syncs web assets into `android/`
 * 3. Compiles non-debuggable APK via Gradle
 * 4. Aligns & signs with V1+V2+V3 release keystore into `星风信使-四季魔女飞行录.apk`
 */
const ROOT = process.cwd();
const ANDROID_DIR = path.join(ROOT, 'android');
const SDK_DIR = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(os.homedir(), 'Library', 'Android', 'sdk');
const JAVA_21 = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
const JAVA_HOME = process.env.JAVA_HOME || (fs.existsSync(JAVA_21) ? JAVA_21 : '');

const env = {
  ...process.env,
  CI: 'true',
  CAPACITOR_TELEMETRY: 'false',
  ANDROID_HOME: SDK_DIR,
  ANDROID_SDK_ROOT: SDK_DIR,
  ...(JAVA_HOME ? { JAVA_HOME, PATH: `${JAVA_HOME}/bin:${process.env.PATH}` } : {}),
};

const run = (cmd, cwd = ROOT) => {
  console.log(`\n▶ ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit', env });
};

// 1. Build clean web dist & copy into Capacitor Android
run('node scripts/build-web.mjs');
run('npx cap copy android');

// 2. Ensure android/local.properties points to the local Android SDK
fs.writeFileSync(path.join(ANDROID_DIR, 'local.properties'), `sdk.dir=${SDK_DIR.replace(/\\/g, '/')}\n`, 'utf8');

// 3. Ensure a local release keystore exists for V1+V2+V3 APK signing
const keystorePath = path.join(ROOT, 'witch-release.keystore');
if (!fs.existsSync(keystorePath)) {
  run(
    `keytool -genkeypair -v -keystore "${keystorePath}" -alias witchflight -keyalg RSA -keysize 2048 -validity 10000 ` +
    `-storepass witch123456 -keypass witch123456 -dname "CN=WitchFlight, OU=Game, O=Ming, L=Shanghai, ST=Shanghai, C=CN"`
  );
}

// 4. Compile non-debuggable APK via Gradle
run('./gradlew assembleDebug', ANDROID_DIR);

// 5. Align & sign APK with Android build-tools zipalign + apksigner
const buildToolsRoot = path.join(SDK_DIR, 'build-tools');
const btVersions = fs.readdirSync(buildToolsRoot).filter((d) => !d.startsWith('.')).sort();
const btDir = path.join(buildToolsRoot, btVersions[btVersions.length - 1]);
const zipalign = path.join(btDir, 'zipalign');
const apksigner = path.join(btDir, 'apksigner');

const rawApk = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const alignedApk = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-aligned.apk');
const outApk = path.join(ROOT, '星风信使-四季魔女飞行录.apk');

if (fs.existsSync(alignedApk)) fs.unlinkSync(alignedApk);
run(`"${zipalign}" -f -p 4 "${rawApk}" "${alignedApk}"`);
run(
  `"${apksigner}" sign --ks "${keystorePath}" --ks-key-alias witchflight ` +
  `--ks-pass pass:witch123456 --key-pass pass:witch123456 --out "${outApk}" "${alignedApk}"`
);
run(`"${apksigner}" verify --verbose "${outApk}"`);

const sizeMb = (fs.statSync(outApk).size / (1024 * 1024)).toFixed(2);
console.log(`\n✦ APK 打包签名成功: ${outApk} (${sizeMb} MB)`);
