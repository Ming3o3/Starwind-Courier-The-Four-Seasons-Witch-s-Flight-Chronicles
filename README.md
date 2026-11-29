# 星风信使 · 四季魔女飞行录

> 乘上柳木扫帚，载着黑猫，向无尽远方的云海与晴空一直飞去。  
> 花海风车、红顶古镇、澄镜群湖与参天森谷随风徐徐铺展，在春樱夏云与秋暮冬雪间投递星光信笺。

![WebGL 2](https://img.shields.io/badge/WebGL-2.0-4a8fd9?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-0.169-2b5f9e?style=flat-square)
![ES Modules](https://img.shields.io/badge/Build-Zero--Bundler%20ESM-5aa882?style=flat-square)
![Android APK](https://img.shields.io/badge/Android-APK%208.0%2B-3ddc84?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-e0a84b?style=flat-square)

![剧场版开场海报页](./docs/screenshots/title-poster.png)

---

## 游戏简介

**《星风信使 · 四季魔女飞行录》** 是一款基于原生 HTML5、WebGL 2（GLSL ES 3.0）与 Three.js 打造的第三人称手绘水粉动画风格无尽飞行网页游戏。

项目以宫崎骏吉卜力动画与新海诚剧场版天空光影为美学蓝本，构建了完整的 **Kuwahara 各向异性水粉笔触后处理管线**、**部件级独立 Alpha 赛璐璐手绘描边**、**体积光线步进积雨云** 以及 **Verlet 物理布料斗篷模拟**。全界面采用清透无框羽化薄雾与纯中文明朝/宋体排版，右上角「天象手账」与右下角「操作栏」均支持一键收起，让玩家与黑猫一同在无尽延展的手绘山谷间沉浸翱翔。

---

## 实机画面一览

### 一、五境风貌与四季流转

![牧风花海谷 · 春樱朝雾](./docs/screenshots/meadow-spring-dawn.png)

| 森罗古木幽谷 · 春樱晴昼穿环 | 科里科红顶镇 · 夏暮紫霞街道 |
| :---: | :---: |
| ![森罗古木幽谷春樱](./docs/screenshots/forest-spring-sakura.png) | ![科里科红顶古镇黄昏](./docs/screenshots/town-summer-dusk.png) |
| **牧风花海谷 · 冬日晴雪峰银装** | **暮金巨石峡谷 · 冬夜星河提灯** |
| ![牧风花海谷冬雪](./docs/screenshots/winter-snow-valley.png) | ![暮金巨石峡谷星夜](./docs/screenshots/canyon-winter-starlight.png) |

### 二、昼夜天光与特殊气象

| 澄镜花畔群湖 · 细雨掠水与双霓虹 | 牧风花海谷 · 白昼雷云与分叉落雷 |
| :---: | :---: |
| ![澄镜群湖细雨双虹](./docs/screenshots/lakes-rain-rainbow.png) | ![牧风花海谷分叉落雷](./docs/screenshots/meadow-thunderstorm.png) |
| **秋枫层林 · 黄昏漫天黄砂薄雾** | **秋夜星空 · S 形接天龙卷与提灯暖光** |
| ![秋枫黄昏黄砂](./docs/screenshots/autumn-dusk-sandstorm.png) | ![星夜秋枫巨型龙卷](./docs/screenshots/night-autumn-tornado.png) |

### 三、安卓手机端实机画面（传感器横屏沉浸全屏与双拇指触控）

| 安卓横屏开场海报页 · 实时 3D 水粉草海背景 | 牧风花海谷 · 夏日苍翠晴风与右侧冲刺触控键 |
| :---: | :---: |
| ![安卓端开场海报页](./docs/androidscreenshots/android-title-poster.jpg) | ![安卓端夏日牧风花海谷](./docs/androidscreenshots/android-summer-meadow.jpg) |
| **森罗古木幽谷 · 春樱黄昏分叉落雷** | **森罗古木幽谷 · 秋枫朝雾漫天黄砂** |
| ![安卓端春樱黄昏分叉落雷](./docs/androidscreenshots/android-spring-thunderstorm.jpg) | ![安卓端秋枫朝雾黄砂](./docs/androidscreenshots/android-autumn-sandstorm.jpg) |
| **牧风花海谷 · 冬日晴雪与天际细雨虹** | **澄镜花畔群湖 · 秋夜星河龙卷与防风提灯** |
| ![安卓端冬日晴雪细雨虹](./docs/androidscreenshots/android-winter-snow-rain.jpg) | ![安卓端星夜镜湖龙卷风](./docs/androidscreenshots/android-night-lake-tornado.jpg) |

---

## 快速开始：如何运行与游玩

### 1. 环境要求
- **Node.js** `>= 18`（仅用于安装 `three` 依赖及运行内置静态服务脚本，零打包构建步骤）
- 支持 **WebGL 2** 的现代桌面或移动浏览器（推荐最新版 Chrome、Edge、Safari 或 Firefox）

### 2. 安装与启动

克隆仓库并进入项目目录：

```bash
git clone <你的仓库地址>
cd 魔女扫帚游戏
```

安装依赖：

```bash
npm install
```

启动本地静态服务器（任选以下一种方式即可）：

- **方式一：使用内置 Node 脚本一键启动（推荐，跨平台免额外工具）**
  ```bash
  npm start
  ```
- **方式二：使用 Python 3 内置 HTTP 服务**
  ```bash
  python3 -m http.server 8765 --bind 127.0.0.1
  ```
- **方式三：使用 VS Code `Live Server` 插件**
  在 VS Code 中右键点击 `index.html`，选择 `Open with Live Server`。

> **提示**：由于项目采用原生 ES Modules（`<script type="module">` 与 `importmap`），请务必通过 `http://localhost:8765` 等本地 HTTP 服务访问，请勿直接双击以 `file://` 协议打开 `index.html`。

### 3. 开始游玩
1. 打开浏览器访问 **[http://localhost:8765](http://localhost:8765)**。
2. 等待约 1～2 秒完成水粉地面与积雨云着色器预热，点击开场页左下方的 **「乘 风 启 程」** 即可起飞。

### 4. 安卓手机安装与 APK 打包指南
项目根目录已生成签名完毕、可直接离线游玩的安卓安装包 **`星风信使-四季魔女飞行录.apk`**：
- **直接安装游玩**：将 `星风信使-四季魔女飞行录.apk` 发送至任意 Android 8.0+ 手机点击安装即可。应用内置原生**传感器横屏沉浸全屏**（自动隐藏状态栏与手势条、适配挖孔屏安全区、飞行过程防自动息屏）、**左拇指任意位置浮动星盘摇杆 + 右拇指流光冲刺按键**（支持多点同时触控与马达震动反馈），并针对移动端 GPU 自动启用高帧率画质优化档。
- **修改代码后重新打包 APK**：
  ```bash
  npm run build:apk
  ```
  该命令会自动抽取纯净前端资源至 `dist/`、同步至 `android/` 工程、调用 Gradle 编译并进行 V1/V2 签名校验，重新输出 `星风信使-四季魔女飞行录.apk`。

---

## 操控说明与核心玩法

### 飞行操控与界面快捷键

| 按键 / 操作 | 功能说明 |
| :--- | :--- |
| `W` / `↑` | 拉升飞行高度（飞越古镇连廊、风车叶轮、巨石与树冠） |
| `S` / `↓` | 俯冲掠草 / 掠水（俯冲可微幅提速，低空尾流会真实拨开并压弯 3D 草叶） |
| `A` / `←` | 向左压弯平滑横移 |
| `D` / `→` | 向右压弯平滑横移 |
| `空格` | 消耗 **30 点风灵力** 触发「流光加速」，短暂无敌并扩大星笺吸附半径 |
| `鼠标拖拽` / `触屏滑动` | 按住画面任意位置滑动即可自由控制升降与左右横移 |
| `M` 或右下角 `鼠标领航` | 开启/关闭鼠标跟随领航模式（扫帚随光标位置平滑牵引） |
| `P` 或右下角 `水粉笔触` | 实时切换开启/关闭 Kuwahara 手绘水粉画笔滤镜 |
| 右上角 / 右下角 `收起` | 独立收起或展开右上「天象手账」与右下「操作栏」（`Tab` 键也可快速折叠天象手账） |

### 玩法与天象互动机制
- **火漆星笺与顺风流光环**：沿途收集飘浮的星光信笺累积积分并恢复风灵力；穿过半透明白色顺风流光环可立即获得加速与风灵力补给。
- **房屋三维防穿模与屋顶暖流越脊**：古镇与村落建筑均具备精确的三维有向包围盒（OBB）与斜面屋顶体积——**向两侧擦墙横移**时顺着白墙气垫平滑滑开；**接近屋檐高度飞向红瓦屋顶**时，屋脊上升暖流会自然将扫帚顺着屋面斜率向上托举越过屋顶；而**低于屋檐高度正面迎头撞墙**则会消耗 1 枚黑猫守护并顺滑斜向滑回街心（追尾相机亦同步贴瓦抬升或钻过连廊，杜绝穿入室内）。
- **贴身擦掠回涌**：贴近房屋白墙、低掠红瓦屋脊，或与风车叶轮、古镇跨街连廊、峡谷巨石近距离擦身掠过时，可额外获得 **15 点风灵力回涌**与加分。
- **黑猫守护与结算纪录**：左上角拥有 **3 枚黑猫守护**，正面撞击建筑/障碍或被落雷劈中会消耗 1 枚守护并进入短暂保护；守护耗尽后进入「风息小憩」结算页并自动记录历史最远航程。
- **特殊气象博弈与灯光细节**：
  - **星夜 / 雷云 / 黄砂**：光线昏暗时扫帚前端会自动点亮暖金色防风提灯，实时照亮下方掠过的野花与草浪。
  - **雷云落雷**：落雷劈下前地面会浮现青白色静电光环预警；避开中心并在外圈近距离擦掠雷光，可触发高速 **「风灵超载疾行」**。
  - **巨型龙卷风**：避开最中心的乱流风眼（卷入会短暂令操控方向逆乱），贴近外围螺旋顺风带飞行可借风疾行并快速回满风灵力。

---

## 无尽五境与四季天象系统

航线采用笔直向前的无尽动态生成机制，五大风貌区域依次轮转，并在相邻区域交界处通过 **`160 米` 平滑跨区过渡带** 自然融合地形高度、草木花色与建筑景物密度：

- **牧风花海谷**：起伏的翠绿草坡、漫山野花群落、乡间蜿蜒小径与旋转的白墙风车。
- **科里科红顶镇**：白墙红瓦的童话建筑群、高耸钟楼与跨街连廊，星夜下透出温暖窗光。
- **澄镜花畔群湖**：多瓣自然岸线的澄澈镜面大湖，实时倒映积雨云与晚霞，掠水飞行时自动贴合湖面高度。
- **森罗古木幽谷**：参天古树与灌木交织的林间走廊，树冠阴影随太阳角度实时投射于草坡。
- **暮金巨石峡谷**：两侧层叠隆起的峡谷山壁与高耸巨石阵，谷间伴随柔和起伏的气流。

右上角 **「天象手账」** 默认开启自动流转，也可随时锁定并自由组合 **100 种风貌与天象意境**：
- **四季**：`春樱`（樱吹雪粉紫树冠） · `夏翠`（盛夏苍翠原野） · `秋枫`（金红层林尽染） · `冬雪`（覆雪林野与漫天飞雪）
- **昼夜**：`朝雾` · `白昼` · `黄昏` · `星夜`
- **气象**：`晴风` · `细雨虹`（雨幕双彩虹） · `雷云`（云层内电与分叉落雷） · `黄砂`（琥珀沙雾与阵风） · `龙卷`（115 米 S 形动态风柱与漫天飞叶）

---

## 技术架构与目录结构

- **手绘水粉与赛璐璐描边管线（`src/pv/lib/frame.js`）**：多采样 `RGBA16F` HDR 渲染目标 + 各向异性 Kuwahara 水粉滤波 + 角色独立 Alpha ID 边缘描边；无火焰帧自动直通跳过合成 Pass，并对非草地像素提前裁剪滤波循环。
- **`1024 × 1024` 环形流式无尽地形（`src/pv/lib/index.js` & `src/infiniteWorld.js`）**：基于世界坐标环形寻址（Toroidal Wrapping）流式更新高度图、地表植被图与树影图，外围平滑衔接至 `6.5 公里` 远景田野与林海；自动剔除追尾镜头后方区块并实时回收显存。
- **预乘体积积雨云与实时天光插值（`src/pv/valley/clouds.js` & `src/pv/valley/sky.js`）**：启动时一次性完成体积积雨云光线步进烘焙，运行期在片元着色器中以 60 FPS 无缝插值昼夜、阴晴、云底散射与闪电辉光。
- **伽利略不变性 Verlet 物理斗篷（`src/pv/valley/cloak.js` & `src/pvWitch.js`）**：`19 × 14` 质点弹簧布料网格，抵消高速平动惯性并实时计算衣褶法线暗部，在任意航速下均保持自然飘逸的动画斗篷动态。
- **建筑三维 OBB 碰撞解算与镜头防穿墙（`src/infiniteWorld.js` & `src/main.js`）**：覆盖单栋、L 型副楼、教堂钟楼、风车石塔及跨街连廊的多部件有向包围盒与屋脊高度场，统一解算顺墙滑行、屋顶热气流托举、正面碰撞滑出与追尾相机避障。
- **纯 Web Audio API 程序化音律（`src/audioEngine.js`）**：零外部音频文件依赖，实时合成竖琴/木管/八音盒和弦旋律，以及随风速和气象动态演变的风声、细雨、雷鸣与黑猫音效。

```text
魔女扫帚游戏/
├── index.html                               # 页面入口、矢量纹章与纯中文薄雾 HUD 结构
├── package.json                             # 项目配置、依赖管理与一键启动 / APK 打包脚本
├── capacitor.config.json                    # Capacitor 6 安卓混合应用配置
├── 星风信使-四季魔女飞行录.apk              # 已签名可直接安装的 Android 实机安装包
├── LICENSE                                  # MIT 开源许可证
├── android/                                 # Capacitor Android 原生工程（沉浸全屏与挖孔适配）
├── scripts/                                 # Web 降级打包（Chrome 75+）与 APK 自动签名脚本
├── docs/
│   ├── screenshots/                         # 10 张桌面端高清实机画面截图
│   │   ├── title-poster.png                 # 剧场版开场海报页
│   │   ├── meadow-spring-dawn.png           # 牧风花海谷 · 春樱朝雾
│   │   ├── forest-spring-sakura.png         # 森罗古木幽谷 · 春樱晴昼
│   │   ├── town-summer-dusk.png             # 科里科红顶镇 · 夏暮晴风
│   │   ├── lakes-rain-rainbow.png           # 澄镜花畔群湖 · 细雨双虹
│   │   ├── meadow-thunderstorm.png          # 牧风花海谷 · 分叉落雷
│   │   ├── autumn-dusk-sandstorm.png        # 森罗古木幽谷 · 秋暮黄砂
│   │   ├── night-autumn-tornado.png         # 牧风花海谷 · 星夜龙卷
│   │   ├── winter-snow-valley.png           # 牧风花海谷 · 冬日晴雪
│   │   └── canyon-winter-starlight.png      # 暮金巨石峡谷 · 冬夜星河
│   └── androidscreenshots/                  # 6 张安卓手机端超宽横屏实机画面截图
│       ├── android-title-poster.jpg         # 安卓端 · 横屏沉浸开场海报页
│       ├── android-summer-meadow.jpg        # 安卓端 · 牧风花海谷夏日晴风与触控 HUD
│       ├── android-spring-thunderstorm.jpg  # 安卓端 · 森罗古木幽谷春樱分叉落雷
│       ├── android-autumn-sandstorm.jpg     # 安卓端 · 森罗古木幽谷秋枫朝雾黄砂
│       ├── android-winter-snow-rain.jpg     # 安卓端 · 牧风花海谷冬日晴雪细雨虹
│       └── android-night-lake-tornado.jpg   # 安卓端 · 澄镜花畔群湖星夜龙卷与提灯
└── src/
    ├── main.js                              # 主循环、追尾相机防穿墙、天象手账、折叠与触控摇杆交互
    ├── pvWitch.js                           # 赛璐璐手绘魔女、扫帚、黑猫、提灯与物理斗篷
    ├── infiniteWorld.js                     # 无尽航线、五境渐变、房屋 3D 碰撞/越脊、镜湖、落雷与龙卷风
    ├── audioEngine.js                       # Web Audio API 动态配乐与环境音效引擎
    ├── style.css                            # 清透薄雾无框 UI、安全区内边距与明朝/宋体排版样式
    └── pv/
        ├── lib/                             # 手绘草海核心渲染库（草叶视锥剔除、野花、水粉后处理）
        └── valley/                          # 积雨云烘焙、远山画布、天光雾气、无闪烁树木与村落生成
```

---

## 致谢与开源协议

- 手绘草海与水粉着色基础管线致敬并改编自开源项目 **Painted Valley**（MIT License）。
- 本项目采用 **[MIT License](./LICENSE)** 开源协议发布，欢迎自由运行、学习、修改与分享。
