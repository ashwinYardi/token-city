import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { EPISODES, EPISODE_ORDER, HORIZON_ISLANDS } from '../data/episodes';
import type {
  ArenaCompletePayload,
  ArenaHudState,
  BadgeRarity,
  EpisodeId,
  WorldPinProjection,
} from '../types/game';
import { sfx } from '../utils/sound';
import { CelArtPalette } from './celMaterials';
import {
  buildArenaRunnerRig,
  buildBossCharacter,
  buildHeroAndSkiff,
  type ArenaRunnerRig,
  type BossCharacterRig,
  type HeroRiderRig,
} from './characterBuilder';
import {
  buildFestiveBunting,
  buildHarbourPierAndBoat,
  buildIslandDecorCluster,
  buildIslandPalm,
  buildMarketStall,
  buildWindfallCottage,
  buildWindWakerTree,
} from './propBuilder';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale0: number;
  gravity: number;
}

interface LandmarkRig {
  group: THREE.Group;
  accentLight: THREE.PointLight;
  beacon: THREE.Mesh;
  bossRig: BossCharacterRig;
  conduitMesh: THREE.Mesh;
  lockGate?: THREE.Group;
  unlocked: boolean;
  playable: boolean;
  // District-specific animated parts
  diceTotem?: THREE.Object3D;
  tollArm?: THREE.Object3D;
  craneBoom?: THREE.Object3D;
  craneHook?: THREE.Object3D;
  barge?: THREE.Object3D;
  fogRing?: THREE.Object3D;
  floatingIslands?: THREE.Object3D[];
  lanterns?: THREE.Object3D[];
  contextRings?: THREE.Mesh[];
}

export interface EngineCallbacks {
  onPinsUpdate: (pins: WorldPinProjection[]) => void;
  onNearEpisodeChange: (id: EpisodeId | null) => void;
  onArenaHudUpdate: (hud: ArenaHudState | null) => void;
  onArenaComplete: (result: ArenaCompletePayload) => void;
}

interface BridgeRow {
  z: number;
  index: number;
  safeLane: number;
  tiles: THREE.Mesh[];
  loopWall?: THREE.Mesh;
  coin?: THREE.Mesh;
  collected?: boolean;
  falling?: boolean;
  fallVel?: number;
}

interface FactoryCrate {
  mesh: THREE.Mesh;
  shrunk: boolean;
  laneX: number;
  z: number;
  speed: number;
}

interface SkyRow {
  rowIdx: number;
  prompt: string;
  radarHint: string;
  options: { label: string; score: string; correct: boolean; trap?: boolean }[];
  platforms: {
    mesh: THREE.Mesh;
    x: number;
    z: number;
    correct: boolean;
    trap?: boolean;
    broken: boolean;
    fallVel: number;
  }[];
  cleared: boolean;
}

export class TokenCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private gradePass!: ShaderPass;

  // Camera presentation: 'title' = slow cinematic orbit, 'play' = third-person, 'focus' = boss close-up
  private presentation: 'title' | 'play' = 'title';
  private focusId: EpisodeId | null = null;
  private camRate = 1.1;
  private tiltTarget = 7;

  // Camera occlusion: anything between the camera and the hero fades to a ghost
  private fadeEntries = new Map<
    THREE.Mesh,
    { orig: THREE.Material; faded: THREE.Material & { opacity: number }; cur: number }
  >();
  private occludedNow = new Set<THREE.Mesh>();
  private occlusionTimer = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  // Shared Wind Waker cel art palette & procedural textures
  private art = new CelArtPalette();
  private oceanUniforms!: {
    uTime: { value: number };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uFoamColor: { value: THREE.Color };
  };

  // Scene roots
  private cityGroup = new THREE.Group();
  private arenaGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private particles: Particle[] = [];

  // Environment animated refs
  private windmillBlades: THREE.Object3D | null = null;
  private lighthouseBeam: THREE.Object3D | null = null;
  private clouds: { mesh: THREE.Group; speed: number; radius: number; angle: number; y: number }[] = [];
  private gulls: {
    group: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    radius: number;
    speed: number;
    height: number;
    phase: number;
  }[] = [];
  private buoys: { mesh: THREE.Object3D; phase: number }[] = [];
  private boats: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  private trees: { mesh: THREE.Object3D; phase: number }[] = [];
  private landmarks: Record<EpisodeId, LandmarkRig> = {} as Record<EpisodeId, LandmarkRig>;

  // Sculpted Wind Waker Hero + Sea-Drifter Scooter Rig (City mode)
  private heroRig!: HeroRiderRig;
  private playerPos = new THREE.Vector3(0, 0, 24.6);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI; // Arrive from the sea, facing north through Rajan's South Gate
  private playerJumpY = 0;
  private playerJumpVy = 0;
  private playerSquashY = 1;
  private navTarget: THREE.Vector3 | null = null;
  private nearEpisode: EpisodeId | null = null;
  private dustTimer = 0;

  // Game-feel (trauma screen shake & hit-stop)
  private trauma = 0;
  private hitStop = 0;

  // Camera smoothing & orbit
  private camPos = new THREE.Vector3(38, 26, 38);
  private camLook = new THREE.Vector3(0, 2, 0);
  private camYawOffset = 0;
  private camZoom = 0.88;
  private draggingOrbit = false;
  private dragStartX = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Input & progression state
  private keys = new Set<string>();
  private inputLocked = false;
  private unlockedSet = new Set<EpisodeId>();
  private playableSet = new Set<EpisodeId>(['l0-what-is-an-llm']);
  private progressCounts: Record<EpisodeId, number> = {
    'l0-what-is-an-llm': 0,
    'l0-tokens': 0,
    'l0-embeddings': 0,
    'l0-context-window': 0,
  };
  private nextEpisodeId: EpisodeId = 'l0-what-is-an-llm';

  // Mode: 'city' | 'arena'
  private mode: 'city' | 'arena' = 'city';
  private activeArena: EpisodeId | null = null;
  private arenaTime = 0;
  private arenaMistakes = 0;
  private arenaStatus = '';
  private arenaStatusTone: 'neutral' | 'good' | 'warn' = 'neutral';
  private arenaFinished = false;
  private hudEmitTimer = 0;
  private pinEmitTimer = 0;

  // Articulated Arena Runner avatar
  private runnerRig!: ArenaRunnerRig;
  private runnerPos = new THREE.Vector3();
  private runnerPrevPos = new THREE.Vector3();
  private runnerVel = new THREE.Vector3();
  private runnerOnGround = true;
  private runnerSquashY = 1;
  private runnerStride = 0;

  // Arena 1 (Glitch Bridge) state
  private bridgeRows: BridgeRow[] = [];
  private bridgeTemp = 0.85;
  private bridgeNextRowIdx = 0;
  private bridgeCoins = 0;
  private bridgeGoalZ = -72;

  // Arena 2 (Box Factory) state
  private factoryCrates: FactoryCrate[] = [];
  private factoryShrunk = 0;
  private factoryLasers: { mesh: THREE.Mesh; z: number; speed: number; dir: number }[] = [];
  private factoryPhase: 'crates' | 'boss' = 'crates';
  private bossMechGroup: THREE.Group | null = null;
  private bossShieldBroken = false;
  private bossCores: { mesh: THREE.Mesh; hit: boolean; offsetAngle: number }[] = [];
  private laserBeams: { mesh: THREE.Mesh; life: number }[] = [];
  private factorySpawnTimer = 0;
  private factoryHitCooldown = 0;

  // Arena 3 (Skyway Through the Fog) state
  private skyRows: SkyRow[] = [];
  private skyCurrentRow = 0;
  private skySafePos = new THREE.Vector3(0, 0, 5.5);

  // Arena 4 (The Vanishing Floor) state
  private vanishTiles: {
    mesh: THREE.Mesh;
    idx: number;
    z: number;
    falling: boolean;
    fallVel: number;
    isSavePad?: boolean;
    used?: boolean;
  }[] = [];
  private vanishKeyGate: THREE.Object3D | null = null;
  private vanishHasKey = false;
  private vanishPadsHit = 0;
  private vanishDropIndex = -1;
  private vanishDropTimer = 0;
  private vanishBoostTimer = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x88d4ee, 0.0044);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.25, 290);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Post-processing: MSAA HalfFloat target -> RenderPass -> Selective UnrealBloomPass -> OutputPass
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.42, 0.86);
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uRes: { value: new THREE.Vector2(w, h) },
        uTilt: { value: 7 },
        uFocus: { value: 0.46 },
        uBand: { value: 0.16 },
        uVignette: { value: 0.22 },
        uWarm: { value: 0.55 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uRes;
        uniform float uTilt;
        uniform float uFocus;
        uniform float uBand;
        uniform float uVignette;
        uniform float uWarm;
        varying vec2 vUv;
        void main() {
          vec4 col = texture2D(tDiffuse, vUv);
          // Tilt-shift: a sharp horizontal band, soft above and below -> the island reads as a hand-made diorama
          float d = abs(vUv.y - uFocus);
          float radius = smoothstep(uBand, uBand + 0.34, d) * uTilt;
          if (radius > 0.15) {
            vec4 acc = col;
            for (int i = 0; i < 12; i++) {
              float fi = float(i);
              float a = fi * 2.39996;
              float r = sqrt(fi + 0.5) / 3.4641;
              acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * radius / uRes);
            }
            col = acc / 13.0;
          }
          // Gentle split-tone: warm sunlit highlights, cool sea-blue shadows
          float l = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
          col.rgb *= mix(vec3(1.0), vec3(1.045, 1.0, 0.93), smoothstep(0.35, 1.2, l) * uWarm);
          col.rgb *= mix(vec3(1.0), vec3(0.93, 0.99, 1.07), (1.0 - smoothstep(0.0, 0.35, l)) * uWarm);
          // Soft optical vignette
          vec2 c = vUv - 0.5;
          c.x *= uRes.x / uRes.y;
          float v = smoothstep(1.05, 0.32, length(c));
          col.rgb *= mix(1.0 - uVignette, 1.0, v);
          gl_FragColor = col;
        }
      `,
    });
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    this.buildSkyAndLighting();

    this.scene.add(this.cityGroup);
    this.scene.add(this.arenaGroup);
    this.scene.add(this.particleGroup);
    this.arenaGroup.visible = false;

    this.buildTokenCityWorld();
    this.buildPlayerScooter();
    this.buildArenaRunner();

    this.bindEvents();
    this.clock.start();
    this.animate();
  }

  // ---------- WIND WAKER CEL-SHADING DELEGATES ----------

  private toon(
    color: string | number,
    opts?: {
      map?: THREE.Texture;
      emissive?: string | number;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      depthWrite?: boolean;
      side?: THREE.Side;
    }
  ): THREE.MeshToonMaterial {
    return this.art.toon(color, opts);
  }

  private addOutline<T extends THREE.Mesh>(mesh: T, scale = 1.055): T {
    return this.art.outline(mesh, scale);
  }

  private addTrauma(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private triggerHitStop(sec = 0.045) {
    this.hitStop = Math.max(this.hitStop, sec);
  }

  // ---------- PUBLIC API ----------

  public setAccentColor(hex: string) {
    if (this.heroRig) {
      this.heroRig.jacketMat.color.set(hex);
    }
  }

  /** 'title' = slow orbit behind the title screen; 'play' = swoop down behind the hero */
  public setPresentation(mode: 'title' | 'play') {
    if (mode === this.presentation) return;
    this.presentation = mode;
    if (mode === 'play') {
      this.camRate = 0.9; // slow cinematic swoop, ramps back to snappy follow
      this.camYawOffset = 0;
    }
  }

  /** Frame a district boss on the left third of the screen while its mission sheet is open */
  public focusEpisode(id: EpisodeId | null) {
    if (id === this.focusId) return;
    this.focusId = id;
    this.camRate = 2.2;
  }

  public setInputLocked(locked: boolean) {
    this.inputLocked = locked;
    if (locked) this.keys.clear();
  }

  public syncProgress(
    unlockedIds: EpisodeId[],
    playableIds: EpisodeId[],
    stepCounts: Record<EpisodeId, number>,
    nextId: EpisodeId
  ) {
    const prevUnlocked = new Set(this.unlockedSet);
    const prevPlayable = new Set(this.playableSet);
    this.unlockedSet = new Set(unlockedIds);
    this.playableSet = new Set(playableIds);
    this.progressCounts = { ...stepCounts };
    this.nextEpisodeId = nextId;

    for (const id of EPISODE_ORDER) {
      const rig = this.landmarks[id];
      if (!rig) continue;
      const isNowUnlocked = this.unlockedSet.has(id);
      const isNowPlayable = this.playableSet.has(id);
      const justUnlocked = isNowUnlocked && !prevUnlocked.has(id);
      const justMadePlayable = isNowPlayable && !prevPlayable.has(id);

      rig.unlocked = isNowUnlocked;
      rig.playable = isNowPlayable;

      // Update visual lighting & road conduit glow
      rig.accentLight.intensity = isNowUnlocked ? 6.0 : isNowPlayable ? 2.2 : 0.4;
      const condMat = rig.conduitMesh.material as THREE.MeshToonMaterial;
      if (isNowUnlocked) {
        condMat.color.set('#f4b829');
        condMat.emissive.set('#f4b829');
        condMat.emissiveIntensity = 0.65;
      } else if (isNowPlayable) {
        condMat.color.set(EPISODES[id].accentHex);
        condMat.emissive.set(EPISODES[id].accentHex);
        condMat.emissiveIntensity = 0.25;
      } else {
        condMat.color.set('#7a8c9c');
        condMat.emissive.set('#000000');
        condMat.emissiveIntensity = 0;
      }

      const beaconMat = rig.beacon.material as THREE.MeshToonMaterial;
      if (isNowUnlocked) {
        beaconMat.color.set('#ffd24c');
        beaconMat.emissive.set('#ffae19');
        beaconMat.emissiveIntensity = 1.15;
      } else if (isNowPlayable) {
        beaconMat.color.set(EPISODES[id].accentHex);
        beaconMat.emissive.set(EPISODES[id].accentHex);
        beaconMat.emissiveIntensity = 0.85;
      } else {
        beaconMat.color.set('#64768a');
        beaconMat.emissive.set('#000000');
        beaconMat.emissiveIntensity = 0;
      }

      if (rig.fogRing) {
        rig.fogRing.visible = !isNowUnlocked;
      }

      if (justUnlocked && this.mode === 'city') {
        const [x, , z] = EPISODES[id].worldPos;
        this.spawnBurst(new THREE.Vector3(x, 4.8, z), EPISODES[id].accentHex, 28);
        this.spawnBurst(new THREE.Vector3(x, 5.8, z), '#ffd24c', 24);
        this.addTrauma(0.32);
      }

      if (justMadePlayable && this.mode === 'city') {
        const [x, , z] = EPISODES[id].worldPos;
        this.spawnBurst(new THREE.Vector3(x * 0.65, 2.2, z * 0.65), '#ffd24c', 22);
      }
    }
  }

  public celebrateDistrict(id: EpisodeId) {
    const [x, , z] = EPISODES[id].worldPos;
    this.navTarget = null;
    this.playerPos.set(x * 0.62, 0, z * 0.62);
    this.spawnBurst(new THREE.Vector3(x, 4.8, z), EPISODES[id].accentHex, 36);
    this.spawnBurst(new THREE.Vector3(x, 6.2, z), '#ffd24c', 28);
    this.addTrauma(0.36);
  }

  public travelToDistrict(id: EpisodeId) {
    if (this.mode !== 'city') return;
    const [x, , z] = EPISODES[id].worldPos;
    const dir = new THREE.Vector3(x, 0, z).normalize();
    this.navTarget = new THREE.Vector3(x - dir.x * 4.2, 0, z - dir.z * 4.2);
    sfx.click();
  }

  public setArenaTemperature(temp: number) {
    this.bridgeTemp = Math.max(0, Math.min(2, temp));
  }

  public triggerArenaAction() {
    if (this.mode !== 'arena' || this.arenaFinished) return;
    if (this.activeArena === 'l0-tokens') {
      this.fireShrinkRay();
    } else {
      this.tryRunnerJump();
    }
  }

  public startArena(episodeId: EpisodeId) {
    this.mode = 'arena';
    this.activeArena = episodeId;
    this.arenaTime = 0;
    this.arenaMistakes = 0;
    this.arenaFinished = false;
    this.keys.clear();
    this.navTarget = null;
    this.cityGroup.visible = false;
    this.arenaGroup.visible = true;
    this.clearArenaObjects();

    this.arenaGroup.add(this.runnerRig.root);
    this.runnerPos.set(0, 0, 0);
    this.runnerPrevPos.set(0, 0, 0);
    this.runnerVel.set(0, 0, 0);
    this.runnerOnGround = true;
    this.runnerSquashY = 1;
    this.runnerStride = 0;

    if (episodeId === 'l0-what-is-an-llm') this.setupBridgeArena();
    else if (episodeId === 'l0-tokens') this.setupFactoryArena();
    else if (episodeId === 'l0-embeddings') this.setupSkywayArena();
    else if (episodeId === 'l0-context-window') this.setupVanishArena();

    this.emitArenaHud();
    sfx.whoosh();
  }

  public exitArena() {
    this.mode = 'city';
    this.activeArena = null;
    this.arenaFinished = false;
    this.clearArenaObjects();
    this.arenaGroup.visible = false;
    this.cityGroup.visible = true;
    this.callbacks.onArenaHudUpdate(null);
    this.camYawOffset = 0;
    this.camPos.set(this.playerPos.x, 10.6 * this.camZoom, this.playerPos.z + 14.2 * this.camZoom);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ---------- WIND WAKER SKY & LIGHTING ----------

  private buildSkyAndLighting() {
    // Vivid Wind Waker coastal gradient sky dome + crisp cel sun disk
    const skyGeo = new THREE.SphereGeometry(210, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#196ac4') },
        midColor: { value: new THREE.Color('#4cb6eb') },
        horizonColor: { value: new THREE.Color('#e8f6e8') },
        sunDir: { value: new THREE.Vector3(0.54, 0.42, -0.72).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.82, h));
          // Below the horizon (only seen from the sky arenas): sink into a deep sea-of-clouds blue
          float below = smoothstep(0.0, -0.42, dir.y);
          col = mix(col, vec3(0.10, 0.36, 0.62), below);
          float sunDot = max(dot(dir, sunDir), 0.0);
          // Warm outer halo
          col += vec3(1.0, 0.94, 0.72) * pow(sunDot, 18.0) * 0.48;
          // Crisp Wind Waker cel sun disc
          float sunDisc = smoothstep(0.994, 0.9965, sunDot);
          col = mix(col, vec3(1.15, 1.08, 0.85), sunDisc);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Bright tropical hemisphere + crisp warm sunlight
    const hemi = new THREE.HemisphereLight('#c4ecff', '#d6b87c', 0.96);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff5db', 1.95);
    sun.position.set(36, 48, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 150;
    const d = 40;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#7cd8ff', 0.52);
    rim.position.set(-32, 22, -34);
    this.scene.add(rim);
  }

  // ---------- WIND WAKER LIVING ISLAND WORLD ----------

  private buildTokenCityWorld() {
    // 1. Custom GLSL Wind Waker Great Sea Ocean Shader with animated swirls & shore foam rings
    this.oceanUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#0f76c4') },
      uShallowColor: { value: new THREE.Color('#22b5df') },
      uFoamColor: { value: new THREE.Color('#f4fcff') },
    };

    const waterGeo = new THREE.PlaneGeometry(380, 380, 96, 96);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 pos = position;
          float w = sin(pos.x * 0.14 + uTime * 1.45) * 0.24
                  + cos(pos.z * 0.12 + uTime * 1.15) * 0.20
                  + sin((pos.x + pos.z) * 0.08 - uTime * 0.9) * 0.14;
          pos.y += w;
          vWave = w;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        varying vec3 vWorldPos;
        varying float vWave;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          float dist = length(vWorldPos.xz);
          // Shallow turquoise ring around the main island
          float shallow = 1.0 - smoothstep(26.0, 56.0, dist);
          vec3 col = mix(uDeepColor, uShallowColor, shallow);

          // Crisp cel-shaded wave bands
          float band = step(0.18, vWave);
          col = mix(col, col * 1.16, band);

          // Wind Waker stylized white cartoon sea-foam cellular lines
          vec2 uv1 = vWorldPos.xz * 0.13 + vec2(uTime * 0.22, uTime * 0.15);
          vec2 uv2 = vWorldPos.xz * 0.19 - vec2(uTime * 0.18, -uTime * 0.14);
          float n1 = noise(uv1);
          float n2 = noise(uv2);
          float swirl = abs(n1 - n2);
          float foamWeb = smoothstep(0.055, 0.02, swirl) * 0.42;

          // Pulsing shore foam rings around the main island seawall (radius ~29-33)
          float shoreDist = dist - 29.5;
          float shoreWave = sin(shoreDist * 2.4 - uTime * 2.6) * 0.5 + 0.5;
          float shoreFoam = (1.0 - smoothstep(0.0, 4.8, abs(shoreDist))) * step(0.52, shoreWave);
          float innerCrest = (1.0 - smoothstep(0.0, 1.4, abs(dist - 29.2)));

          float totalFoam = clamp(foamWeb + shoreFoam * 0.78 + innerCrest * 0.85, 0.0, 1.0);
          col = mix(col, uFoamColor, totalFoam);

          // Subtle horizon atmospheric blend
          float fogAmt = smoothstep(78.0, 178.0, dist);
          col = mix(col, vec3(0.58, 0.85, 0.95), fogAmt * 0.75);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -1.65;
    this.cityGroup.add(waterMesh);

    // 2. Stepped Warm Sandstone Island Base + Lush Grass Meadow + Cobble Avenues
    const cliffMat = this.toon('#c79f67');
    const beachMat = this.toon('#f5dda0');
    const cobbleMat = this.toon('#fff5e0', { map: this.art.cobbleTex });
    const grassMat = this.toon('#ffffff', { map: this.art.grassTex });
    const rimRedMat = this.toon('#e2542b');
    const goldMat = this.toon('#f4b829', { emissive: '#e59d14', emissiveIntensity: 0.2 });

    // Underwater sandy reef shelf
    const sandShelf = new THREE.Mesh(new THREE.CylinderGeometry(30.4, 33.2, 1.2, 32), beachMat);
    sandShelf.position.y = -1.95;
    this.cityGroup.add(sandShelf);

    // Coastal sandstone seawall
    const baseIsland = new THREE.Mesh(new THREE.CylinderGeometry(28.5, 30.2, 2.2, 36), cliffMat);
    baseIsland.position.y = -1.1;
    baseIsland.receiveShadow = true;
    this.cityGroup.add(baseIsland);

    // Vibrant coral-red harbour parapet trim
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(28.4, 0.28, 10, 56), rimRedMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.05;
    this.cityGroup.add(rimRing);

    // Top deck lush Outset meadow grass
    const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(27.9, 28.1, 0.18, 36), grassMat);
    topDeck.position.y = -0.02;
    topDeck.receiveShadow = true;
    this.cityGroup.add(topDeck);

    // Cobblestone Cross Avenues + Central Compass Roundabout
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.1, 44.5), cobbleMat);
    nsRoad.position.y = 0.05;
    nsRoad.receiveShadow = true;
    this.cityGroup.add(nsRoad);

    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(44.5, 0.1, 5.5), cobbleMat);
    ewRoad.position.y = 0.05;
    ewRoad.receiveShadow = true;
    this.cityGroup.add(ewRoad);

    const roundabout = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 0.12, 32), cobbleMat);
    roundabout.position.y = 0.06;
    roundabout.receiveShadow = true;
    this.cityGroup.add(roundabout);

    // 3. Central Windfall Lighthouse & Spinning Red-Sail Windmill Monument
    this.buildCentralLighthouse(goldMat, rimRedMat);

    // 4. Four Coastal Villages, District Boss Landmarks, Endless Horizon Archipelago & Sky Life
    this.buildCoastalVillages();
    this.buildDistrictLandmarks();
    this.buildHorizonArchipelago();
    this.buildCloudsSeagullsAndBuoys();
  }

  private buildCentralLighthouse(goldMat: THREE.MeshToonMaterial, redMat: THREE.MeshToonMaterial) {
    const hub = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.1, 0.55, 16), this.toon('#f7ebd0'));
    plinth.position.y = 0.32;
    plinth.receiveShadow = true;
    this.addOutline(plinth, 1.03);
    hub.add(plinth);

    const compassRing = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.12, 8, 40), goldMat);
    compassRing.rotation.x = Math.PI / 2;
    compassRing.position.y = 0.62;
    hub.add(compassRing);

    // Tapered Windfall-style striped stone lighthouse tower
    const towerLower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 2.05, 3.6, 12),
      this.toon('#fbf2dc', { map: this.art.plasterTex })
    );
    towerLower.position.y = 2.35;
    towerLower.castShadow = true;
    this.addOutline(towerLower, 1.045);
    hub.add(towerLower);

    const redStripe = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.6, 1.35, 12), redMat);
    redStripe.position.y = 4.75;
    redStripe.castShadow = true;
    this.addOutline(redStripe, 1.05);
    hub.add(redStripe);

    const towerUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.42, 1.55, 12),
      this.toon('#fbf2dc')
    );
    towerUpper.position.y = 6.15;
    towerUpper.castShadow = true;
    this.addOutline(towerUpper, 1.05);
    hub.add(towerUpper);

    // Glowing golden lantern room
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 1.15, 10),
      this.toon('#fff2a6', { emissive: '#ffbf2e', emissiveIntensity: 1.35 })
    );
    lantern.position.y = 7.45;
    hub.add(lantern);

    // Conical terracotta lighthouse cap
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.85, 12), redMat);
    cap.position.y = 8.95;
    cap.castShadow = true;
    this.addOutline(cap, 1.055);
    hub.add(cap);

    const spireOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), goldMat);
    spireOrb.position.y = 10.15;
    hub.add(spireOrb);

    // Spinning Windmill Sails mounted on the south face!
    const sailHub = new THREE.Group();
    sailHub.position.set(0, 5.2, 1.62);
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.35, 10), goldMat);
    hubCap.rotation.x = Math.PI / 2;
    sailHub.add(hubCap);

    const sailWoodMat = this.toon('#7d4f2a');
    const sailClothMat = this.toon('#fff5dc');
    const sailTrimMat = this.toon('#e2542b');

    for (let i = 0; i < 4; i++) {
      const armGrp = new THREE.Group();
      armGrp.rotation.z = (i * Math.PI) / 2;

      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.3, 0.1), sailWoodMat);
      spar.position.y = 1.65;
      armGrp.add(spar);

      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.35, 0.05), i % 2 === 0 ? sailClothMat : sailTrimMat);
      cloth.position.set(0.48, 1.9, 0.04);
      cloth.castShadow = true;
      armGrp.add(cloth);

      sailHub.add(armGrp);
    }
    hub.add(sailHub);
    this.windmillBlades = sailHub;

    // Rotating golden sunbeam cone inside lantern
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 7.45;
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 11, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffe585',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.x = 6.2;
    beamPivot.add(beam);
    hub.add(beamPivot);
    this.lighthouseBeam = beamPivot;

    this.cityGroup.add(hub);
  }

  private buildCoastalVillages() {
    const roofColors = ['#d9532f', '#199a62', '#1274b8', '#e59d14'];

    const clusters = [
      { cx: -11.5, cz: 11.5 },
      { cx: 11.5, cz: 11.5 },
      { cx: -11.5, cz: -11.5 },
      { cx: 11.5, cz: -11.5 },
    ];

    clusters.forEach((c, idx) => {
      // Sunlit raised garden mound
      const mound = new THREE.Mesh(
        new THREE.CylinderGeometry(6.3, 6.9, 0.42, 14),
        this.toon('#ffffff', { map: this.art.grassTex })
      );
      mound.position.set(c.cx, 0.16, c.cz);
      mound.receiveShadow = true;
      this.cityGroup.add(mound);

      // 2 Handcrafted Windfall-style Mediterranean cottages per quadrant
      for (let b = 0; b < 2; b++) {
        const bw = b === 0 ? 3.5 : 2.65;
        const bd = b === 0 ? 3.2 : 2.55;
        const bh = b === 0 ? 3.0 + (idx % 2) * 0.65 : 2.3;
        const bx = c.cx + (b === 0 ? -1.4 : 2.0) * (c.cx < 0 ? 1 : -1);
        const bz = c.cz + (b === 0 ? -1.2 : 1.9) * (c.cz < 0 ? 1 : -1);

        const roofColor = roofColors[(idx + b) % roofColors.length];
        const house = buildWindfallCottage(this.art, bw, bh, bd, roofColor, (idx + b) % 2 === 0);
        house.position.set(bx, 0.32, bz);
        // Face cottages cheerfully inward toward the avenues & plaza
        house.rotation.y = Math.atan2(-bx, -bz) + (b === 0 ? 0.18 : -0.22);
        this.cityGroup.add(house);
      }

      // Sculpted island boulders, berry bushes & BPE crates tucked beside the village
      const decor = buildIslandDecorCluster(this.art);
      decor.position.set(c.cx + (c.cx < 0 ? 3.2 : -3.2), 0.34, c.cz + (c.cz < 0 ? -2.9 : 2.9));
      decor.rotation.y = idx * 1.1;
      this.cityGroup.add(decor);

      // Stylized Wind Waker swirl trees & coconut island palms
      const treeOffsets = [
        [3.6, -3.3],
        [-3.5, 3.5],
        [3.6, 3.2],
      ];
      treeOffsets.forEach(([ox, oz], ti) => {
        const tree = ti === 0 ? buildIslandPalm(this.art) : buildWindWakerTree(this.art);
        tree.position.set(c.cx + ox, 0.34, c.cz + oz);
        tree.scale.setScalar(0.88 + ((idx + ti) % 3) * 0.14);
        this.cityGroup.add(tree);
        this.trees.push({ mesh: tree, phase: idx * 1.4 + ti * 1.1 });
      });
    });

    // Two colorful striped coastal Market Stalls flanking the sunlit South Avenue plaza!
    const stallL = buildMarketStall(this.art, true);
    stallL.position.set(-5.3, 0.08, 7.6);
    stallL.rotation.y = Math.PI * 0.44;
    this.cityGroup.add(stallL);

    const stallR = buildMarketStall(this.art, false);
    stallR.position.set(5.3, 0.08, 7.6);
    stallR.rotation.y = -Math.PI * 0.44;
    this.cityGroup.add(stallR);

    // Two wooden Harbour Piers with moored red-sailed Wind Waker boats jutting into the sea!
    const pierSpecs: [number, number][] = [
      [19.0, 19.0],
      [-19.0, 19.0],
    ];
    pierSpecs.forEach(([px, pz], idx) => {
      const { pier, boat } = buildHarbourPierAndBoat(this.art, px, pz, Math.atan2(px, pz));
      this.cityGroup.add(pier);
      this.boats.push({ mesh: boat, baseY: boat.position.y, phase: idx * 1.7 });
    });

    // Warm coastal harbour lanterns along the main avenues + festive overhead bunting!
    const lampSpots: [number, number][] = [
      [-3.5, 9.6], [3.5, 9.6], [-3.5, -9.6], [3.5, -9.6],
      [-9.6, 3.5], [9.6, 3.5], [-9.6, -3.5], [9.6, -3.5],
    ];
    const poleMat = this.toon('#283b4f');
    const bulbMat = this.toon('#fff6c7', { emissive: '#ffbe30', emissiveIntensity: 1.35 });
    lampSpots.forEach(([lx, lz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.3, 8), poleMat);
      pole.position.set(lx, 1.65, lz);
      pole.castShadow = true;
      this.cityGroup.add(pole);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.32, 6), this.toon('#e2542b'));
      cap.position.set(lx, 3.52, lz);
      this.cityGroup.add(cap);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
      globe.position.set(lx, 3.22, lz);
      this.cityGroup.add(globe);
    });

    // Festive Windfall bunting strung overhead across all 4 avenues!
    const buntingPairs: [[number, number], [number, number]][] = [
      [[-3.5, 9.6], [3.5, 9.6]],
      [[-3.5, -9.6], [3.5, -9.6]],
      [[-9.6, 3.5], [-9.6, -3.5]],
      [[9.6, 3.5], [9.6, -3.5]],
    ];
    buntingPairs.forEach(([[x1, z1], [x2, z2]]) => {
      const b = buildFestiveBunting(
        this.art,
        new THREE.Vector3(x1, 3.28, z1),
        new THREE.Vector3(x2, 3.28, z2)
      );
      this.cityGroup.add(b);
    });
  }

  /** Physical Wind Waker Red-Gold Seal Gate that stands in front of locked episodes (E2, E3, E4) */
  private createLockedSeaGate(): THREE.Group {
    const gate = new THREE.Group();
    const postMat = this.toon('#24384f');
    const barMat = this.toon('#e2542b', { emissive: '#e2542b', emissiveIntensity: 0.7 });
    const crystalMat = this.toon('#ff6442', { emissive: '#ff4824', emissiveIntensity: 1.15 });

    [-2.5, 2.5].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.6, 8), postMat);
      post.position.set(px, 1.3, 0);
      post.castShadow = true;
      this.addOutline(post, 1.07);
      gate.add(post);
    });

    const beam1 = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.28, 0.24), barMat);
    beam1.position.set(0, 1.75, 0);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 0.22), barMat);
    beam2.position.set(0, 0.95, 0);
    gate.add(beam1, beam2);

    const lockGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), crystalMat);
    lockGem.position.set(0, 2.5, 0);
    lockGem.name = 'lockGem';
    this.addOutline(lockGem, 1.08);
    gate.add(lockGem);

    return gate;
  }

  private buildDistrictLandmarks() {
    EPISODE_ORDER.forEach((id, epIdx) => {
      const ep = EPISODES[id];
      const [wx, , wz] = ep.worldPos;
      const group = new THREE.Group();
      group.position.set(wx, 0, wz);

      // Sunlit sandstone boss plaza stage
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(4.5, 4.9, 0.3, 28),
        this.toon('#fbf0d6', { map: this.art.cobbleTex })
      );
      pad.position.y = 0.14;
      pad.receiveShadow = true;
      group.add(pad);

      const padRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.48, 0.14, 8, 44),
        this.toon(ep.accentHex)
      );
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = 0.3;
      group.add(padRing);

      // Energy conduit strip running from Lighthouse Hub to this district
      const distLen = Math.hypot(wx, wz) - 8.2;
      const conduitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.14, distLen),
        this.toon('#7a8c9c')
      );
      conduitMesh.position.set(wx * 0.5, 0.08, wz * 0.5);
      conduitMesh.lookAt(wx, 0.08, wz);
      this.cityGroup.add(conduitMesh);

      const accentLight = new THREE.PointLight(ep.accentHex, 2.0, 20);
      accentLight.position.set(0, 5.4, 0);
      group.add(accentLight);

      // Floating glowing diamond mission crystal
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        this.toon(ep.accentHex, { emissive: ep.accentHex, emissiveIntensity: 0.85 })
      );
      beacon.position.set(0, 4.8, 0);
      this.addOutline(beacon, 1.09);
      group.add(beacon);

      // Physical Lock Gate positioned at the road entrance for Episodes 2, 3, and 4
      let lockGate: THREE.Group | undefined;
      if (epIdx > 0) {
        lockGate = this.createLockedSeaGate();
        const dirToHub = new THREE.Vector3(-wx, 0, -wz).normalize();
        lockGate.position.set(dirToHub.x * 5.2, 0, dirToHub.z * 5.2);
        lockGate.lookAt(0, 0, 0);
        group.add(lockGate);
      }

      const bossKind =
        id === 'l0-what-is-an-llm'
          ? 'rajan'
          : id === 'l0-tokens'
            ? 'maya'
            : id === 'l0-embeddings'
              ? 'kabir'
              : 'meera';
      const bossRig = buildBossCharacter(this.art, bossKind, ep.accentHex);
      bossRig.group.scale.setScalar(1.12);

      const rig: LandmarkRig = {
        group,
        accentLight,
        beacon,
        bossRig,
        conduitMesh,
        lockGate,
        unlocked: false,
        playable: epIdx === 0,
      };

      if (id === 'l0-what-is-an-llm') {
        // SOUTH GATE: Rajan's Coral Toll Bridge & Giant Probability Dice Totem
        const pylonMat = this.toon('#e2542b');
        [-3.2, 3.2].forEach((px) => {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.88, 7.4, 0.88), pylonMat);
          pylon.position.set(px, 3.7, 3.4);
          pylon.castShadow = true;
          this.addOutline(pylon, 1.05);
          group.add(pylon);
        });
        const arch = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.85, 0.95), pylonMat);
        arch.position.set(0, 7.0, 3.4);
        arch.castShadow = true;
        this.addOutline(arch, 1.05);
        group.add(arch);

        const booth = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 2.35, 1.9),
          this.toon('#fff5dc', { map: this.art.plasterTex })
        );
        booth.position.set(-3.1, 1.3, 0.6);
        booth.castShadow = true;
        this.addOutline(booth, 1.05);
        group.add(booth);

        const armPivot = new THREE.Group();
        armPivot.position.set(-2.1, 1.4, 1.3);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 0.18), this.toon('#f4b829'));
        arm.position.x = 2.1;
        armPivot.add(arm);
        group.add(armPivot);
        rig.tollArm = armPivot;

        const totem = new THREE.Group();
        totem.position.set(0, 9.2, 3.4);
        const giantDie = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 1.68, 1.68),
          this.toon('#ffffff', { map: this.art.dieTex, emissive: '#e2542b', emissiveIntensity: 0.16 })
        );
        giantDie.castShadow = true;
        this.addOutline(giantDie, 1.055);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.88, 0.11, 10, 36),
          this.toon('#f4b829', { emissive: '#f4b829', emissiveIntensity: 0.48 })
        );
        totem.add(giantDie, ring);
        group.add(totem);
        rig.diceTotem = totem;

        rig.bossRig.group.position.set(-1.3, 0.28, -0.5);
        rig.bossRig.group.rotation.y = Math.PI; // Facing north toward incoming hero!
        group.add(rig.bossRig.group);
      } else if (id === 'l0-tokens') {
        // WEST DOCKS: Maya's Emerald Harbour Crane + BPE Crates + Sail Cargo Boat
        const craneMat = this.toon('#199a62');
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.8, 0.95), craneMat);
        mast.position.set(-3.4, 3.9, -2.2);
        mast.castShadow = true;
        this.addOutline(mast, 1.05);
        group.add(mast);

        const boomPivot = new THREE.Group();
        boomPivot.position.set(-3.4, 7.6, -2.2);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.6, 0.6), craneMat);
        boom.position.x = 2.7;
        boom.castShadow = true;
        this.addOutline(boom, 1.05);
        boomPivot.add(boom);

        const hookGroup = new THREE.Group();
        hookGroup.position.set(5.3, -1.6, 0);
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), this.toon('#182a3d'));
        cable.position.y = 0.8;
        const hangingCrate = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.05, 1.35), this.toon('#ff8f6b', { map: this.art.crateTex }));
        hangingCrate.position.y = -0.6;
        hangingCrate.castShadow = true;
        this.addOutline(hangingCrate, 1.06);
        hookGroup.add(cable, hangingCrate);
        boomPivot.add(hookGroup);
        group.add(boomPivot);
        rig.craneBoom = boomPivot;
        rig.craneHook = hookGroup;

        const crateColors = ['#7be0a8', '#ffe182', '#82d0ff', '#ff9878'];
        [
          [-3.2, 0.78, 2.2],
          [-3.2, 0.78, 0.6],
          [-3.2, 1.98, 1.4],
          [-1.5, 0.68, 2.9],
        ].forEach(([cx, cy, cz], i) => {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 1.15, 1.35),
            this.toon(crateColors[i % 4], { map: this.art.crateTex })
          );
          box.position.set(cx, cy, cz);
          box.castShadow = true;
          this.addOutline(box, 1.06);
          group.add(box);
        });

        // Wind Waker Red-Sailed Cargo Boat bobbing off West Docks
        const barge = new THREE.Group();
        barge.position.set(-12.5, -1.25, 0);
        const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 7.8), this.toon('#8c4f28'));
        this.addOutline(hull, 1.04);
        const boatMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), this.toon('#6e3b1b'));
        boatMast.position.set(0, 3.2, 0);
        const boatSail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.4, 0.14), this.toon('#fff5dc'));
        boatSail.position.set(0, 3.7, 0.2);
        const sailStripe = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.7, 0.18), this.toon('#e2542b'));
        sailStripe.position.set(0, 3.7, 0.22);
        barge.add(hull, boatMast, boatSail, sailStripe);
        group.add(barge);
        rig.barge = barge;

        rig.bossRig.group.position.set(1.2, 0.28, -0.5);
        rig.bossRig.group.rotation.y = Math.PI * 0.5;
        group.add(rig.bossRig.group);
      } else if (id === 'l0-embeddings') {
        // EAST PIER: Kabir's Chai Pavilion + Swaying Lanterns + Floating Vector Islands
        const kiosk = new THREE.Mesh(
          new THREE.BoxGeometry(2.9, 2.3, 2.7),
          this.toon('#fbf0d6', { map: this.art.plasterTex })
        );
        kiosk.position.set(3.2, 1.35, 1.6);
        kiosk.castShadow = true;
        this.addOutline(kiosk, 1.05);
        group.add(kiosk);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.3, 4), this.toon('#1274b8'));
        roof.position.set(3.2, 3.1, 1.6);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        this.addOutline(roof, 1.05);
        group.add(roof);

        rig.lanterns = [];
        const lanternMat = this.toon('#ffea9c', { emissive: '#ffaa1d', emissiveIntensity: 1.35 });
        [
          [1.6, 3.1, 2.8],
          [1.6, 3.1, 0.4],
          [4.6, 3.1, 2.8],
        ].forEach(([lx, ly, lz]) => {
          const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), lanternMat);
          l.position.set(lx, ly, lz);
          group.add(l);
          rig.lanterns!.push(l);
        });

        rig.floatingIslands = [];
        const islandCols = ['#1274b8', '#199a62', '#f4b829', '#7b47c7'];
        for (let i = 0; i < 4; i++) {
          const isl = new THREE.Group();
          const rock = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.6, 6), this.toon('#c9a46c'));
          rock.rotation.x = Math.PI;
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(1.12, 1.05, 0.34, 6),
            this.toon(islandCols[i], { emissive: islandCols[i], emissiveIntensity: 0.35 })
          );
          cap.position.y = 0.88;
          this.addOutline(cap, 1.06);
          isl.add(rock, cap);
          const ang = (i / 4) * Math.PI * 2;
          isl.position.set(3.6 + Math.cos(ang) * 3.2, 5.9 + (i % 2) * 0.9, -1.6 + Math.sin(ang) * 3.2);
          group.add(isl);
          rig.floatingIslands.push(isl);
        }

        const fogRing = new THREE.Mesh(
          new THREE.TorusGeometry(4.5, 0.72, 10, 32),
          this.toon('#edf8ff', { transparent: true, opacity: 0.36 })
        );
        fogRing.rotation.x = Math.PI / 2;
        fogRing.position.y = 1.15;
        group.add(fogRing);
        rig.fogRing = fogRing;

        rig.bossRig.group.position.set(-1.1, 0.28, -0.5);
        rig.bossRig.group.rotation.y = -Math.PI * 0.5;
        group.add(rig.bossRig.group);
      } else if (id === 'l0-context-window') {
        // NORTH PLAZA: Meera's Violet Obsidian Citadel Spire + 8 Spinning Context Rings
        const spireBase = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.5, 5.0), this.toon('#223247'));
        spireBase.position.set(0, 0.85, -3.8);
        spireBase.castShadow = true;
        this.addOutline(spireBase, 1.04);
        group.add(spireBase);

        const monolith = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 12.6, 8), this.toon('#1b293d'));
        monolith.position.set(0, 7.4, -3.8);
        monolith.castShadow = true;
        this.addOutline(monolith, 1.045);
        group.add(monolith);

        rig.contextRings = [];
        for (let r = 0; r < 8; r++) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(2.55, 0.14, 8, 24),
            this.toon('#a36eff', { emissive: '#7b47c7', emissiveIntensity: 0.95 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(0, 2.4 + r * 1.34, -3.8);
          group.add(ring);
          rig.contextRings.push(ring);
        }

        rig.bossRig.group.position.set(1.3, 0.28, 1.0);
        group.add(rig.bossRig.group);
      }

      this.cityGroup.add(group);
      this.landmarks[id] = rig;
    });
  }

  private buildHorizonArchipelago() {
    HORIZON_ISLANDS.forEach((isl, idx) => {
      const g = new THREE.Group();
      g.position.set(isl.pos[0], -1.2, isl.pos[2]);

      const rock = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.8, 3.0, 10), this.toon('#c7a068'));
      rock.position.y = 0.8;
      g.add(rock);

      const grassCap = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.9, 0.5, 10), this.toon('#4eb553'));
      grassCap.position.y = 2.4;
      g.add(grassCap);

      const towerH = 6.8 + idx * 2.0;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.5, towerH, 8), this.toon('#fbf0d6'));
      tower.position.y = 2.5 + towerH / 2;
      this.addOutline(tower, 1.045);
      g.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.2, 8), this.toon(isl.accent));
      cap.position.y = 2.5 + towerH + 1.1;
      g.add(cap);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.0, 0),
        this.toon(isl.accent, { emissive: isl.accent, emissiveIntensity: 1.05 })
      );
      beacon.position.y = 2.5 + towerH + 3.2;
      beacon.name = `horizonBeacon_${idx}`;
      g.add(beacon);

      this.cityGroup.add(g);
    });
  }

  private buildCloudsSeagullsAndBuoys() {
    // 1. Puffy Wind Waker stylized cel clouds drifting high over the Great Sea
    const cloudMat = this.toon('#ffffff');
    for (let i = 0; i < 10; i++) {
      const cloud = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.4],
        [2.0, -0.3, 0.2, 1.7],
        [-2.0, -0.4, -0.2, 1.8],
        [0.8, 0.8, -0.3, 1.6],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
        m.position.set(px, py, pz);
        m.scale.y = 0.62;
        cloud.add(m);
      });
      const ang = (i / 10) * Math.PI * 2;
      const rad = 44 + (i % 3) * 18;
      const y = 26 + (i % 4) * 4.5;
      cloud.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      this.cityGroup.add(cloud);
      this.clouds.push({ mesh: cloud, speed: 0.025 + (i % 3) * 0.01, radius: rad, angle: ang, y });
    }

    // 2. Flapping white coastal seagulls circling the lighthouse & harbour
    const gullMat = this.toon('#fffdf5');
    const beakMat = this.toon('#f4b829');
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 6), gullMat);
      body.rotation.x = Math.PI / 2;
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.z = 0.42;

      const wingGeo = new THREE.BoxGeometry(0.95, 0.06, 0.32);
      wingGeo.translate(0.45, 0, 0);
      const wingL = new THREE.Mesh(wingGeo, gullMat);
      const wingRGeo = new THREE.BoxGeometry(0.95, 0.06, 0.32);
      wingRGeo.translate(-0.45, 0, 0);
      const wingR = new THREE.Mesh(wingRGeo, gullMat);

      grp.add(body, beak, wingL, wingR);
      this.cityGroup.add(grp);
      this.gulls.push({
        group: grp,
        wingL,
        wingR,
        radius: 13 + i * 3.4,
        speed: 0.36 + (i % 3) * 0.09,
        height: 11.5 + (i % 3) * 2.4,
        phase: i * 1.15,
      });
    }

    // 3. Maritime red-and-cream buoys bobbing around the seawall
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.38;
      const r = 34.5;
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.6, 0.92, 10),
        this.toon(i % 2 === 0 ? '#e2542b' : '#fff5dc')
      );
      this.addOutline(base, 1.07);
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        this.toon('#ffe98a', { emissive: '#ffb81c', emissiveIntensity: 1.3 })
      );
      light.position.y = 0.7;
      buoy.add(base, light);
      buoy.position.set(Math.cos(ang) * r, -1.3, Math.sin(ang) * r);
      this.cityGroup.add(buoy);
      this.buoys.push({ mesh: buoy, phase: i * 0.95 });
    }
  }

  // ---------- SCULPTED WIND WAKER HERO, SEA-DRIFTER SCOOTER & ARENA RUNNER ----------

  private buildPlayerScooter() {
    this.heroRig = buildHeroAndSkiff(this.art, '#e2542b');
    this.heroRig.root.position.copy(this.playerPos);
    this.heroRig.root.rotation.y = this.playerYaw;
    this.cityGroup.add(this.heroRig.root);
  }

  private buildArenaRunner() {
    this.runnerRig = buildArenaRunnerRig(this.art, this.heroRig.jacketMat);
  }

  // ---------- ARENA SETUP & GAMEPLAY ----------

  private clearArenaObjects() {
    while (this.arenaGroup.children.length > 0) {
      this.arenaGroup.remove(this.arenaGroup.children[0]);
    }
    this.bridgeRows = [];
    this.factoryCrates = [];
    this.factoryLasers = [];
    this.bossCores = [];
    this.bossMechGroup = null;
    this.laserBeams = [];
    this.skyRows = [];
    this.vanishTiles = [];
    this.vanishKeyGate = null;
  }

  private tryRunnerJump() {
    if (this.runnerOnGround) {
      this.runnerVel.y = 9.5;
      this.runnerOnGround = false;
      this.runnerSquashY = 1.26; // Stretch on takeoff!
      sfx.jump();
    }
  }

  // ---- ARENA 1: ESCAPE THE GLITCH BRIDGE ----
  private setupBridgeArena() {
    this.bridgeTemp = 0.85;
    this.bridgeNextRowIdx = 0;
    this.bridgeCoins = 0;
    this.bridgeGoalZ = -72;
    this.arenaStatus = 'Cross 18 tiles! Keep Temperature near 0.7–1.0 to avoid Loop Walls & Chaos Gaps.';
    this.arenaStatusTone = 'neutral';

    const startPad = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.65, 5.5),
      this.toon('#fbf0d6', { map: this.art.cobbleTex })
    );
    startPad.position.set(0, -0.32, 1.5);
    startPad.receiveShadow = true;
    this.addOutline(startPad, 1.02);
    this.arenaGroup.add(startPad);

    const goalPad = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.65, 7), this.toon('#199a62'));
    goalPad.position.set(0, -0.32, -76);
    goalPad.receiveShadow = true;
    this.addOutline(goalPad, 1.02);
    this.arenaGroup.add(goalPad);

    const archMat = this.toon('#f4b829', { emissive: '#e59d14', emissiveIntensity: 0.6 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.6, 0.65), archMat);
    postL.position.set(-3.4, 2.8, -75);
    this.addOutline(postL, 1.05);
    const postR = postL.clone();
    postR.position.x = 3.4;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.8, 0.75), archMat);
    topBar.position.set(0, 5.6, -75);
    this.addOutline(topBar, 1.04);
    this.arenaGroup.add(postL, postR, topBar);

    for (let i = 0; i < 6; i++) this.spawnBridgeRow();

    this.runnerPos.set(0, 0, 1.5);
    this.camPos.set(0, 7.5, 11.5);
    this.camLook.set(0, 1.2, -6);
  }

  private spawnBridgeRow() {
    if (this.bridgeNextRowIdx >= 18) return;
    const idx = this.bridgeNextRowIdx++;
    const z = -3.8 - idx * 3.9;
    const t = this.bridgeTemp;
    const tiles: THREE.Mesh[] = [];
    let safeLane = 0;
    let loopWall: THREE.Mesh | undefined;
    let coin: THREE.Mesh | undefined;

    if (t < 0.32) {
      safeLane = 0;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.52, 3.2), this.toon('#cbe5f7'));
      tile.position.set(0, -0.26, z);
      tile.receiveShadow = true;
      this.addOutline(tile, 1.03);
      this.arenaGroup.add(tile);
      tiles.push(tile);

      const sideX = idx % 2 === 0 ? -2.7 : 2.7;
      const side = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.52, 2.7), this.toon('#b0d3ea'));
      side.position.set(sideX, -0.26, z);
      this.addOutline(side, 1.03);
      this.arenaGroup.add(side);
      tiles.push(side);

      loopWall = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.55, 0.55),
        this.toon('#e2542b', { emissive: '#c93214', emissiveIntensity: 0.45 })
      );
      loopWall.position.set(0, 1.28, z);
      loopWall.castShadow = true;
      this.addOutline(loopWall, 1.04);
      this.arenaGroup.add(loopWall);
    } else if (t > 1.42) {
      safeLane = ((idx * 7 + 1) % 3) - 1;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 2.4), this.toon('#ffaa75'));
      tile.position.set(safeLane * 3.1, -0.24, z);
      tile.receiveShadow = true;
      this.addOutline(tile, 1.04);
      this.arenaGroup.add(tile);
      tiles.push(tile);
    } else {
      safeLane = Math.round(Math.sin(idx * 0.72));
      const secondary = safeLane === 0 ? (idx % 2 === 0 ? 1 : -1) : 0;
      [safeLane, secondary].forEach((ln, li) => {
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.52, 3.35),
          this.toon(li === 0 ? '#fbf0d6' : '#e6d8b5')
        );
        tile.position.set(ln * 2.75, -0.26, z);
        tile.receiveShadow = true;
        this.addOutline(tile, 1.03);
        this.arenaGroup.add(tile);
        tiles.push(tile);
      });

      coin = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        this.toon('#ffd24c', { emissive: '#ffaa14', emissiveIntensity: 1.05 })
      );
      coin.position.set(safeLane * 2.75, 1.08, z);
      this.addOutline(coin, 1.08);
      this.arenaGroup.add(coin);
    }

    this.bridgeRows.push({ z, index: idx, safeLane, tiles, loopWall, coin });
  }

  private updateBridgeArena(dt: number) {
    if (this.keys.has('KeyQ')) this.bridgeTemp = Math.max(0, this.bridgeTemp - dt * 0.9);
    if (this.keys.has('KeyE')) this.bridgeTemp = Math.min(2, this.bridgeTemp + dt * 0.9);

    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    this.runnerPos.x = THREE.MathUtils.clamp(this.runnerPos.x + mx * 7.6 * dt, -4.6, 4.6);
    this.runnerPos.z += mz * 8.4 * dt;

    const wasInAir = !this.runnerOnGround;
    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    let supported = false;
    if (this.runnerPos.z > -1.4 && this.runnerPos.z < 4.5 && Math.abs(this.runnerPos.x) < 4.4) {
      supported = true;
    } else if (this.runnerPos.z < -72.2 && Math.abs(this.runnerPos.x) < 4.7) {
      supported = true;
    } else {
      for (const row of this.bridgeRows) {
        if (row.falling) continue;
        for (const tile of row.tiles) {
          const halfW = (tile.geometry as THREE.BoxGeometry).parameters.width / 2 + 0.35;
          const halfD = (tile.geometry as THREE.BoxGeometry).parameters.depth / 2 + 0.35;
          if (
            Math.abs(this.runnerPos.x - tile.position.x) <= halfW &&
            Math.abs(this.runnerPos.z - tile.position.z) <= halfD
          ) {
            supported = true;
            break;
          }
        }
        if (
          row.loopWall &&
          Math.abs(this.runnerPos.z - row.z) < 0.75 &&
          Math.abs(this.runnerPos.x) < 1.3 &&
          this.runnerPos.y < 2.2
        ) {
          this.runnerPos.z = row.z + 0.85;
          this.addTrauma(0.18);
          this.arenaStatus = 'LOOP WALL! Temp is too low — press E or raise the dial above 0.4!';
          this.arenaStatusTone = 'warn';
        }
        if (row.coin && !row.collected && this.runnerPos.distanceTo(row.coin.position) < 1.38) {
          row.collected = true;
          row.coin.visible = false;
          this.bridgeCoins++;
          this.spawnBurst(row.coin.position, '#ffd24c', 12);
          sfx.good();
        }
      }
    }

    if (supported && this.runnerPos.y <= 0 && this.runnerVel.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
      if (wasInAir) {
        this.runnerSquashY = 0.74;
        sfx.land();
      }
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    while (this.bridgeNextRowIdx < 18 && -3.8 - this.bridgeNextRowIdx * 3.9 > this.runnerPos.z - 22) {
      this.spawnBridgeRow();
    }

    for (const row of this.bridgeRows) {
      if (row.coin && !row.collected) row.coin.rotation.y += dt * 3.2;
      if (!row.falling && row.z > this.runnerPos.z + 9.5) {
        row.falling = true;
        row.fallVel = 0;
      }
      if (row.falling) {
        row.fallVel = (row.fallVel || 0) + 18 * dt;
        row.tiles.forEach((t) => {
          t.position.y -= row.fallVel! * dt;
          t.rotation.x += dt * 0.7;
        });
      }
    }

    if (this.bridgeTemp < 0.32) {
      this.arenaStatus = 'Temp too COLD (greedy) — Loop Walls spawning! Raise dial (E).';
      this.arenaStatusTone = 'warn';
    } else if (this.bridgeTemp > 1.42) {
      this.arenaStatus = 'Temp too HOT (hallucinating) — Chaotic gaps! Lower dial (Q).';
      this.arenaStatusTone = 'warn';
    } else {
      this.arenaStatus = 'Sweet Spot Temperature! Jump across and grab probability tokens.';
      this.arenaStatusTone = 'good';
    }

    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      this.addTrauma(0.35);
      sfx.warn();
      const safeRow =
        this.bridgeRows.find((r) => !r.falling && r.z >= this.runnerPos.z - 2) || this.bridgeRows[0];
      if (safeRow && safeRow.tiles[0]) {
        this.runnerPos.set(safeRow.tiles[0].position.x, 1.5, safeRow.z);
      } else {
        this.runnerPos.set(0, 1.5, 1.5);
      }
      this.runnerVel.set(0, 0, 0);
      this.arenaStatus = 'Slipped off the bridge! Adjust Temperature and keep going!';
      this.arenaStatusTone = 'warn';
    }

    if (this.runnerPos.z <= this.bridgeGoalZ) {
      this.finishArena(this.bridgeCoins * 120);
    }

    this.applyRunnerTransform(dt);
    this.camPos.lerp(
      new THREE.Vector3(this.runnerPos.x * 0.45, 7.2, this.runnerPos.z + 10.5),
      1 - Math.exp(-7 * dt)
    );
    this.camLook.lerp(
      new THREE.Vector3(this.runnerPos.x * 0.3, 1.0, this.runnerPos.z - 7),
      1 - Math.exp(-8 * dt)
    );
  }

  // ---- ARENA 2: RAID AT THE BOX FACTORY ----
  private setupFactoryArena() {
    this.factoryCrates = [];
    this.factoryShrunk = 0;
    this.factoryPhase = 'crates';
    this.bossShieldBroken = false;
    this.bossCores = [];
    this.factorySpawnTimer = 0.2;
    this.factoryHitCooldown = 0;
    this.arenaStatus = 'Phase 1: Blast 5 giant 42B crates with your BPE Shrink Ray [F or Click]! Jump lasers [Space].';
    this.arenaStatusTone = 'neutral';

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.55, 22),
      this.toon('#fbf0d6', { map: this.art.cobbleTex })
    );
    floor.position.set(0, -0.28, -2);
    floor.receiveShadow = true;
    this.addOutline(floor, 1.015);
    this.arenaGroup.add(floor);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 20), this.toon('#283c4f'));
    belt.position.set(0, 0.05, -2);
    belt.receiveShadow = true;
    this.arenaGroup.add(belt);

    const laserMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 14.5, 10),
      this.toon('#ff4c2e', { emissive: '#ff3614', emissiveIntensity: 1.4 })
    );
    laserMesh.rotation.z = Math.PI / 2;
    laserMesh.position.set(0, 0.55, -8);
    this.arenaGroup.add(laserMesh);
    this.factoryLasers.push({ mesh: laserMesh, z: -8, speed: 5.4, dir: 1 });

    this.runnerPos.set(0, 0, 6.2);
    this.camPos.set(0, 10.5, 16);
    this.camLook.set(0, 1.2, -2);
  }

  private spawnFactoryCrate() {
    const laneX = (Math.floor(Math.random() * 3) - 1) * 3.0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.0, 2.15),
      this.toon('#ff9c78', { map: this.art.crateTex })
    );
    mesh.position.set(laneX, 1.05, -11.2);
    mesh.castShadow = true;
    this.addOutline(mesh, 1.05);
    this.arenaGroup.add(mesh);
    this.factoryCrates.push({ mesh, shrunk: false, laneX, z: -11.2, speed: 4.1 });
  }

  private spawnStrawberryBoss() {
    this.factoryPhase = 'boss';
    this.bossShieldBroken = false;
    this.arenaStatus = 'BOSS WAVE! Blast the [berry] armor box with [F / Click], then pop all 3 hidden “r” cores!';
    this.arenaStatusTone = 'warn';

    const g = new THREE.Group();
    g.position.set(0, 0, -6.5);

    const strBox = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.15, 1.85), this.toon('#2f485e'));
    strBox.position.set(-2.35, 1.2, 0);
    this.addOutline(strBox, 1.05);
    const awBox = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.15, 1.85), this.toon('#2f485e'));
    awBox.position.set(2.35, 1.2, 0);
    this.addOutline(awBox, 1.05);

    const berryBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.55, 2.25),
      this.toon('#ffffff', { map: this.art.strawberryTex, emissive: '#a61433', emissiveIntensity: 0.42 })
    );
    berryBox.position.set(0, 1.4, 0.25);
    berryBox.name = 'berryShield';
    berryBox.castShadow = true;
    this.addOutline(berryBox, 1.05);

    // Sculpted leafy green strawberry crown on top of the [berry] armor box!
    const leafMat = this.toon('#28ad52');
    for (let lf = 0; lf < 5; lf++) {
      const ang = (lf / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 4), leafMat);
      leaf.position.set(Math.cos(ang) * 0.62, 1.38, Math.sin(ang) * 0.62);
      leaf.rotation.z = -Math.PI * 0.38;
      leaf.rotation.y = -ang;
      berryBox.add(leaf);
    }
    g.add(strBox, awBox, berryBox);

    this.bossCores = [];
    for (let i = 0; i < 3; i++) {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        this.toon('#ffd24c', { emissive: '#ffa600', emissiveIntensity: 1.2 })
      );
      core.visible = false;
      core.position.set((i - 1) * 2.15, 1.65, 0.5);
      this.addOutline(core, 1.08);
      g.add(core);
      this.bossCores.push({ mesh: core, hit: false, offsetAngle: (i / 3) * Math.PI * 2 });
    }

    this.bossMechGroup = g;
    this.arenaGroup.add(g);
    this.spawnBurst(new THREE.Vector3(0, 2, -6.5), '#d93052', 26);
    this.addTrauma(0.35);
    sfx.warn();
  }

  private fireShrinkRay() {
    sfx.laser();
    const beamStart = this.runnerPos.clone().add(new THREE.Vector3(0, 1.1, -0.5));
    const beamLen = 14;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, beamLen, 8),
      this.toon('#2ef08e', { emissive: '#14cf70', emissiveIntensity: 1.4 })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.set(beamStart.x, beamStart.y, beamStart.z - beamLen / 2);
    this.arenaGroup.add(beam);
    this.laserBeams.push({ mesh: beam, life: 0.14 });

    if (this.factoryPhase === 'crates') {
      let hit: FactoryCrate | null = null;
      let bestZ = -999;
      for (const c of this.factoryCrates) {
        if (
          !c.shrunk &&
          Math.abs(c.mesh.position.x - this.runnerPos.x) < 1.9 &&
          c.mesh.position.z < this.runnerPos.z
        ) {
          if (c.mesh.position.z > bestZ) {
            bestZ = c.mesh.position.z;
            hit = c;
          }
        }
      }
      if (hit) {
        hit.shrunk = true;
        hit.mesh.scale.set(0.46, 0.46, 0.46);
        hit.mesh.position.y = 0.52;
        (hit.mesh.material as THREE.MeshToonMaterial).color.set('#199a62');
        this.factoryShrunk++;
        this.spawnBurst(hit.mesh.position, '#2ef08e', 16);
        this.addTrauma(0.18);
        this.triggerHitStop(0.032);
        sfx.good();
        this.arenaStatus = `BPE Merged 42B → 14T! (${this.factoryShrunk} / 5 crates compressed)`;
        this.arenaStatusTone = 'good';
        if (this.factoryShrunk >= 5) {
          this.factoryCrates.forEach((c) => this.arenaGroup.remove(c.mesh));
          this.factoryCrates = [];
          this.spawnStrawberryBoss();
        }
      }
    } else if (this.bossMechGroup) {
      const bossX = this.bossMechGroup.position.x;
      if (!this.bossShieldBroken) {
        if (Math.abs(this.runnerPos.x - bossX) < 2.25) {
          this.bossShieldBroken = true;
          const shield = this.bossMechGroup.getObjectByName('berryShield');
          if (shield) shield.visible = false;
          this.bossCores.forEach((c) => (c.mesh.visible = true));
          this.spawnBurst(new THREE.Vector3(bossX, 1.5, -6.2), '#d93052', 32);
          this.addTrauma(0.42);
          this.triggerHitStop(0.055);
          sfx.good();
          this.arenaStatus = 'CRACKED [berry #15717]! Now shoot all 3 hidden “r” cores!';
          this.arenaStatusTone = 'good';
        }
      } else {
        for (const core of this.bossCores) {
          if (core.hit) continue;
          const worldCore = new THREE.Vector3();
          core.mesh.getWorldPosition(worldCore);
          if (Math.abs(worldCore.x - this.runnerPos.x) < 1.6) {
            core.hit = true;
            core.mesh.visible = false;
            this.spawnBurst(worldCore, '#ffd24c', 22);
            this.addTrauma(0.28);
            this.triggerHitStop(0.042);
            sfx.good();
            const remaining = this.bossCores.filter((c) => !c.hit).length;
            this.arenaStatus =
              remaining > 0
                ? `Hit an “r” core! ${remaining} left inside “strawberry”!`
                : 'ALL 3 “r” CORES FOUND!';
            this.arenaStatusTone = 'good';
            if (remaining === 0) this.finishArena(500);
            break;
          }
        }
      }
    }
  }

  private updateFactoryArena(dt: number) {
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    this.runnerPos.x = THREE.MathUtils.clamp(this.runnerPos.x + mx * 8.4 * dt, -6.2, 6.2);
    this.runnerPos.z = THREE.MathUtils.clamp(this.runnerPos.z + mz * 7.6 * dt, -1.5, 7.8);

    const wasInAir = !this.runnerOnGround;
    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;
    if (this.runnerPos.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
      if (wasInAir) {
        this.runnerSquashY = 0.74;
        sfx.land();
      }
    }

    if (this.factoryHitCooldown > 0) this.factoryHitCooldown -= dt;

    for (const l of this.factoryLasers) {
      l.z += l.dir * l.speed * dt;
      if (l.z > 7.5) l.dir = -1;
      if (l.z < -9.0) l.dir = 1;
      l.mesh.position.z = l.z;
      if (
        this.factoryHitCooldown <= 0 &&
        Math.abs(l.z - this.runnerPos.z) < 0.45 &&
        this.runnerPos.y < 0.75
      ) {
        this.arenaMistakes++;
        this.factoryHitCooldown = 1.1;
        this.addTrauma(0.35);
        sfx.warn();
        this.arenaStatus = 'Zapped by customs scanner! Press Space to jump over red beams.';
        this.arenaStatusTone = 'warn';
      }
    }

    for (let i = this.laserBeams.length - 1; i >= 0; i--) {
      this.laserBeams[i].life -= dt;
      if (this.laserBeams[i].life <= 0) {
        this.arenaGroup.remove(this.laserBeams[i].mesh);
        this.laserBeams.splice(i, 1);
      }
    }

    if (this.factoryPhase === 'crates') {
      this.factorySpawnTimer -= dt;
      if (this.factorySpawnTimer <= 0 && this.factoryCrates.length < 4) {
        this.spawnFactoryCrate();
        this.factorySpawnTimer = 1.65;
      }
      for (let i = this.factoryCrates.length - 1; i >= 0; i--) {
        const c = this.factoryCrates[i];
        c.z += c.speed * dt;
        c.mesh.position.z = c.z;
        if (c.z > 8.8) {
          if (!c.shrunk) {
            this.arenaMistakes++;
            this.addTrauma(0.25);
            sfx.warn();
            this.arenaStatus = 'A bloated 42B crate slipped past! Align with it and press F!';
            this.arenaStatusTone = 'warn';
          }
          this.arenaGroup.remove(c.mesh);
          this.factoryCrates.splice(i, 1);
        }
      }
    } else if (this.bossMechGroup) {
      this.bossMechGroup.position.x = Math.sin(this.arenaTime * 1.45) * 3.4;
      this.bossCores.forEach((c) => {
        if (!c.hit && c.mesh.visible) {
          c.mesh.rotation.y += dt * 3.2;
          c.mesh.position.y = 1.6 + Math.sin(this.arenaTime * 4 + c.offsetAngle) * 0.35;
        }
      });
    }

    this.applyRunnerTransform(dt);
    this.camPos.lerp(new THREE.Vector3(this.runnerPos.x * 0.25, 10.2, 15.6), 1 - Math.exp(-6 * dt));
    this.camLook.lerp(new THREE.Vector3(0, 1.2, -2.5), 1 - Math.exp(-6 * dt));
  }

  // ---- ARENA 3: SKYWAY THROUGH THE FOG ----
  private setupSkywayArena() {
    this.skyRows = [];
    this.skyCurrentRow = 0;
    this.skySafePos.set(0, 0, 5.5);
    this.arenaStatus = 'Leap onto the true Meaning Island! Watch Kabir’s Radar above.';
    this.arenaStatusTone = 'neutral';

    const startIsl = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 2.4, 1.2, 8),
      this.toon('#fbf0d6', { map: this.art.cobbleTex })
    );
    startIsl.position.set(0, -0.6, 5.5);
    startIsl.receiveShadow = true;
    this.addOutline(startIsl, 1.03);
    this.arenaGroup.add(startIsl);

    const rounds = [
      {
        prompt: 'Anchor: “masala_chai” — Jump to its closest neighbor!',
        radarHint: 'LEFT: postgres_db (0.04)  ·  CENTER: filter_coffee (0.9858)  ·  RIGHT: kubernetes (0.03)',
        options: [
          { label: 'postgres_db', score: '0.04', correct: false },
          { label: 'filter_coffee', score: '0.9858', correct: true },
          { label: 'kubernetes', score: '0.03', correct: false },
        ],
      },
      {
        prompt: 'ANTONYM TRAP! Customer wants HOT drink — avoid the cosine trap!',
        radarHint: 'LEFT: iced_chai (0.82 TRAP!)  ·  CENTER: hot_espresso (Reranked ✓)  ·  RIGHT: cold_soda (0.51)',
        options: [
          { label: 'iced_chai', score: '0.82 TRAP', correct: false, trap: true },
          { label: 'hot_espresso', score: 'Reranked ✓', correct: true },
          { label: 'cold_soda', score: '0.51', correct: false },
        ],
      },
      {
        prompt: 'Vector Math: king − man + woman = ?',
        radarHint: 'LEFT: queen (1.0000)  ·  CENTER: prince (0.84)  ·  RIGHT: samosa (0.08)',
        options: [
          { label: 'queen', score: '1.0000', correct: true },
          { label: 'prince', score: '0.84', correct: false },
          { label: 'samosa', score: '0.08', correct: false },
        ],
      },
      {
        prompt: 'Why do production vector DBs use fast Dot Product?',
        radarHint: 'LEFT: Random IDs  ·  CENTER: Text Zip  ·  RIGHT: L2-Normalized (Dot == Cosine)',
        options: [
          { label: 'Random IDs', score: 'False', correct: false },
          { label: 'Text Zip', score: 'False', correct: false },
          { label: 'L2-Normalized', score: '0.985850 ✓', correct: true },
        ],
      },
      {
        prompt: 'Final Leap! Anchor: “samosa” — Jump to the matching food cluster!',
        radarHint: 'LEFT: mango_lassi (0.79)  ·  CENTER: masala_chai (0.8216)  ·  RIGHT: docker_pod (0.04)',
        options: [
          { label: 'mango_lassi', score: '0.79', correct: false },
          { label: 'masala_chai', score: '0.8216 ✓', correct: true },
          { label: 'docker_pod', score: '0.04', correct: false },
        ],
      },
    ];

    rounds.forEach((r, idx) => {
      const z = -1.2 - idx * 6.5;
      const platforms = r.options.map((opt, oi) => {
        const x = (oi - 1) * 4.4;
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8, 1.3, 1.05, 7),
          this.toon(opt.trap ? '#f7c5b2' : '#d8f2fc')
        );
        mesh.position.set(x, -0.52, z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.addOutline(mesh, 1.04);
        this.arenaGroup.add(mesh);
        return { mesh, x, z, correct: opt.correct, trap: opt.trap, broken: false, fallVel: 0 };
      });
      this.skyRows.push({
        rowIdx: idx,
        prompt: r.prompt,
        radarHint: r.radarHint,
        options: r.options,
        platforms,
        cleared: false,
      });
    });

    const finishIsl = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 2.6, 1.25, 8), this.toon('#199a62'));
    finishIsl.position.set(0, -0.62, -34.5);
    this.addOutline(finishIsl, 1.03);
    this.arenaGroup.add(finishIsl);

    this.runnerPos.set(0, 0, 5.5);
    this.camPos.set(0, 8.5, 15.5);
    this.camLook.set(0, 0.5, -2);
  }

  private updateSkywayArena(dt: number) {
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    this.runnerPos.x = THREE.MathUtils.clamp(this.runnerPos.x + mx * 7.8 * dt, -7, 7);
    this.runnerPos.z += mz * 8.2 * dt;

    const wasInAir = !this.runnerOnGround;
    this.runnerVel.y -= 22 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    let supported = false;
    if (Math.hypot(this.runnerPos.x, this.runnerPos.z - 5.5) < 3.25) supported = true;
    if (Math.hypot(this.runnerPos.x, this.runnerPos.z + 34.5) < 3.55) {
      supported = true;
      if (this.skyCurrentRow >= 5 && this.runnerPos.y <= 0.3) {
        this.finishArena(450);
      }
    }

    for (const row of this.skyRows) {
      for (const p of row.platforms) {
        if (p.broken) {
          p.fallVel += 20 * dt;
          p.mesh.position.y -= p.fallVel * dt;
          p.mesh.rotation.z += dt * 1.4;
          continue;
        }
        p.mesh.position.y = -0.52 + Math.sin(this.arenaTime * 2.2 + p.x) * 0.08;

        const d = Math.hypot(this.runnerPos.x - p.x, this.runnerPos.z - p.z);
        if (d < 1.98 && this.runnerPos.y <= 0.25 && this.runnerPos.y >= -0.8) {
          if (p.correct) {
            supported = true;
            if (!row.cleared) {
              row.cleared = true;
              this.skyCurrentRow = Math.max(this.skyCurrentRow, row.rowIdx + 1);
              this.skySafePos.set(p.x, 0.2, p.z);
              (p.mesh.material as THREE.MeshToonMaterial).color.set('#199a62');
              this.spawnBurst(new THREE.Vector3(p.x, 0.6, p.z), '#ffd24c', 18);
              this.addTrauma(0.14);
              sfx.good();
              this.arenaStatus =
                this.skyCurrentRow < 5
                  ? `Lock-on! Cosine verified (${this.skyCurrentRow} / 5). Jump to the next island!`
                  : 'All 5 Meaning Matches verified! Leap onto the Emerald Sanctuary!';
              this.arenaStatusTone = 'good';
            }
          } else {
            p.broken = true;
            this.arenaMistakes++;
            this.spawnBurst(new THREE.Vector3(p.x, 0.2, p.z), '#e2542b', 18);
            this.addTrauma(0.35);
            sfx.warn();
            this.arenaStatus = p.trap
              ? 'ANTONYM TRAP! High cosine score tricked you — read the Reranked choice!'
              : 'Wrong island! That meaning vector was far away — try again!';
            this.arenaStatusTone = 'warn';
          }
        }
      }
    }

    if (supported && this.runnerPos.y <= 0 && this.runnerVel.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
      if (wasInAir) {
        this.runnerSquashY = 0.74;
        sfx.land();
      }
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      this.addTrauma(0.32);
      sfx.warn();
      this.runnerPos.copy(this.skySafePos).add(new THREE.Vector3(0, 1.2, 0));
      this.runnerVel.set(0, 0, 0);
    }

    this.applyRunnerTransform(dt);
    this.camPos.lerp(
      new THREE.Vector3(this.runnerPos.x * 0.4, 8.2, this.runnerPos.z + 10.2),
      1 - Math.exp(-6 * dt)
    );
    this.camLook.lerp(
      new THREE.Vector3(this.runnerPos.x * 0.3, 0.5, this.runnerPos.z - 6),
      1 - Math.exp(-7 * dt)
    );
  }

  // ---- ARENA 4: THE VANISHING FLOOR ----
  private setupVanishArena() {
    this.vanishTiles = [];
    this.vanishHasKey = false;
    this.vanishPadsHit = 0;
    this.vanishDropIndex = -1;
    this.vanishDropTimer = 0;
    this.vanishBoostTimer = 0;
    this.arenaStatus = 'Run through Key Gate 7492, stomp blue KV-Cache Save Pads, and beat the vanishing floor!';
    this.arenaStatusTone = 'neutral';

    const gate = new THREE.Group();
    const gateMat = this.toon('#ffd24c', { emissive: '#ffaa14', emissiveIntensity: 1.25 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.18, 10, 28), gateMat);
    ring.position.set(0, 1.8, -3);
    gate.add(ring);
    this.vanishKeyGate = gate;
    this.arenaGroup.add(gate);

    const savePadIndices = new Set([7, 15, 22]);
    const middleHazeStart = 10;
    const middleHazeEnd = 17;

    for (let i = 0; i < 28; i++) {
      const z = 1.5 - i * 3.1;
      const isSavePad = savePadIndices.has(i);
      const inMiddle = i >= middleHazeStart && i <= middleHazeEnd;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.56, 2.85),
        this.toon(isSavePad ? '#1a8cd8' : inMiddle ? '#d8caf7' : '#fbf0d6', {
          emissive: isSavePad ? '#1274b8' : '#000000',
          emissiveIntensity: isSavePad ? 0.65 : 0,
        })
      );
      mesh.position.set(0, -0.28, z);
      mesh.receiveShadow = true;
      this.addOutline(mesh, 1.02);
      this.arenaGroup.add(mesh);
      this.vanishTiles.push({ mesh, idx: i, z, falling: false, fallVel: 0, isSavePad, used: false });
    }

    const haze = new THREE.Mesh(
      new THREE.BoxGeometry(7.4, 4.4, 20),
      this.toon('#a787e8', { transparent: true, opacity: 0.24, depthWrite: false })
    );
    haze.position.set(0, 2.1, 1.5 - 13.5 * 3.1);
    this.arenaGroup.add(haze);

    const elevator = new THREE.Mesh(new THREE.BoxGeometry(7.0, 7.8, 4.6), this.toon('#1b2a3d'));
    elevator.position.set(0, 3.6, 1.5 - 28.5 * 3.1);
    this.addOutline(elevator, 1.03);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.3, 0.24),
      this.toon('#2ef08e', { emissive: '#14cf70', emissiveIntensity: 1.05 })
    );
    door.position.set(0, 2.15, 1.5 - 27.5 * 3.1);
    this.arenaGroup.add(elevator, door);

    this.runnerPos.set(0, 0, 1.5);
    this.camPos.set(0, 7.2, 11.2);
    this.camLook.set(0, 1.2, -8);
  }

  private updateVanishArena(dt: number) {
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    if (this.vanishBoostTimer > 0) this.vanishBoostTimer -= dt;
    const speedMult = this.vanishBoostTimer > 0 ? 1.38 : 1.0;

    this.runnerPos.x = THREE.MathUtils.clamp(this.runnerPos.x + mx * 7.2 * dt, -2.5, 2.5);
    this.runnerPos.z += mz * 9.8 * speedMult * dt;

    const wasInAir = !this.runnerOnGround;
    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    if (!this.vanishHasKey && this.runnerPos.z < -2.3) {
      this.vanishHasKey = true;
      if (this.vanishKeyGate) this.vanishKeyGate.visible = false;
      this.spawnBurst(new THREE.Vector3(0, 1.6, -3), '#ffd24c', 26);
      this.addTrauma(0.22);
      sfx.good();
      this.arenaStatus = 'LOCKED CODE 7492! Sprint — the 24-step floor is dropping behind you!';
      this.arenaStatusTone = 'good';
    }

    this.vanishDropTimer += dt;
    if (this.vanishDropTimer >= 0.42 && this.vanishDropIndex < 25) {
      this.vanishDropTimer = 0;
      this.vanishDropIndex++;
      const t = this.vanishTiles[this.vanishDropIndex];
      if (t) t.falling = true;
    }

    let supported = false;
    for (const t of this.vanishTiles) {
      if (t.falling) {
        t.fallVel += 22 * dt;
        t.mesh.position.y -= t.fallVel * dt;
        t.mesh.rotation.x += dt * 0.9;
        continue;
      }
      if (Math.abs(this.runnerPos.z - t.z) < 1.55 && Math.abs(this.runnerPos.x) < 3.0) {
        supported = true;
        if (t.isSavePad && !t.used && this.runnerPos.y <= 0.3) {
          t.used = true;
          this.vanishPadsHit++;
          this.vanishBoostTimer = 2.0;
          (t.mesh.material as THREE.MeshToonMaterial).color.set('#199a62');
          this.spawnBurst(new THREE.Vector3(0, 0.6, t.z), '#4ad3ff', 22);
          this.addTrauma(0.18);
          sfx.good();
          this.arenaStatus = `KV-CACHE PAD HIT (${this.vanishPadsHit}/3)! Prefix cached — 81% cheaper + Speed Boost!`;
          this.arenaStatusTone = 'good';
        }
      }
    }

    if (supported && this.runnerPos.y <= 0 && this.runnerVel.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
      if (wasInAir) {
        this.runnerSquashY = 0.74;
        sfx.land();
      }
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      this.addTrauma(0.35);
      sfx.warn();
      const safeTile = this.vanishTiles.find((t) => !t.falling);
      if (safeTile) this.runnerPos.set(0, 1.2, safeTile.z - 2.5);
      this.runnerVel.set(0, 0, 0);
      this.arenaStatus = 'Evicted off the context tray! Sprint forward fast!';
      this.arenaStatusTone = 'warn';
    }

    if (this.runnerPos.z <= 1.5 - 26.8 * 3.1) {
      this.finishArena(this.vanishPadsHit * 180 + (this.vanishHasKey ? 200 : 0));
    }

    this.applyRunnerTransform(dt);
    this.camPos.lerp(
      new THREE.Vector3(this.runnerPos.x * 0.3, 6.8, this.runnerPos.z + 10.2),
      1 - Math.exp(-7 * dt)
    );
    this.camLook.lerp(
      new THREE.Vector3(0, 1.2, this.runnerPos.z - 8),
      1 - Math.exp(-8 * dt)
    );
  }

  private applyRunnerTransform(dt: number) {
    this.runnerSquashY = THREE.MathUtils.lerp(this.runnerSquashY, 1, 1 - Math.exp(-14 * dt));
    const xz = 1 / Math.sqrt(Math.max(0.5, this.runnerSquashY));
    this.runnerRig.root.position.copy(this.runnerPos);
    this.runnerRig.body.scale.set(xz, this.runnerSquashY, xz);

    const dx = this.runnerPos.x - this.runnerPrevPos.x;
    const dz = this.runnerPos.z - this.runnerPrevPos.z;
    const horizSpeed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    this.runnerPrevPos.copy(this.runnerPos);

    if (!this.runnerOnGround) {
      // Playful mid-air jump pose
      this.runnerRig.armL.rotation.x = THREE.MathUtils.lerp(this.runnerRig.armL.rotation.x, -1.05, 1 - Math.exp(-12 * dt));
      this.runnerRig.armR.rotation.x = THREE.MathUtils.lerp(this.runnerRig.armR.rotation.x, -1.05, 1 - Math.exp(-12 * dt));
      this.runnerRig.legL.rotation.x = THREE.MathUtils.lerp(this.runnerRig.legL.rotation.x, 0.55, 1 - Math.exp(-12 * dt));
      this.runnerRig.legR.rotation.x = THREE.MathUtils.lerp(this.runnerRig.legR.rotation.x, -0.4, 1 - Math.exp(-12 * dt));
    } else if (horizSpeed > 0.6) {
      this.runnerStride += horizSpeed * dt * 1.95;
      const swing = Math.sin(this.runnerStride) * 0.78;
      this.runnerRig.legL.rotation.x = swing;
      this.runnerRig.legR.rotation.x = -swing;
      this.runnerRig.armL.rotation.x = -swing * 0.85;
      this.runnerRig.armR.rotation.x = swing * 0.85;
      this.runnerRig.body.position.y = Math.abs(Math.sin(this.runnerStride)) * 0.09;
    } else {
      const k = 1 - Math.exp(-10 * dt);
      this.runnerRig.legL.rotation.x = THREE.MathUtils.lerp(this.runnerRig.legL.rotation.x, 0, k);
      this.runnerRig.legR.rotation.x = THREE.MathUtils.lerp(this.runnerRig.legR.rotation.x, 0, k);
      this.runnerRig.armL.rotation.x = THREE.MathUtils.lerp(this.runnerRig.armL.rotation.x, 0, k);
      this.runnerRig.armR.rotation.x = THREE.MathUtils.lerp(this.runnerRig.armR.rotation.x, 0, k);
      this.runnerRig.body.position.y = THREE.MathUtils.lerp(this.runnerRig.body.position.y, 0, k);
    }

    this.runnerRig.scarfTail.rotation.y = Math.sin(this.arenaTime * (8 + horizSpeed * 0.8)) * 0.34;
    this.runnerRig.scarfTail.rotation.x = -0.12 - Math.min(0.45, horizSpeed * 0.04);
  }

  private finishArena(bonusScore: number) {
    if (this.arenaFinished || !this.activeArena) return;
    this.arenaFinished = true;
    this.addTrauma(0.45);
    this.triggerHitStop(0.06);
    sfx.badgeFanfare();
    this.spawnBurst(this.runnerPos.clone().add(new THREE.Vector3(0, 1.5, 0)), '#ffd24c', 40);

    const t = this.arenaTime;
    const m = this.arenaMistakes;
    let rarity: BadgeRarity = 'Bronze';
    if (m === 0 && t < 32) rarity = 'Prismatic';
    else if (m === 0) rarity = 'Gold';
    else if (m <= 2) rarity = 'Silver';

    const score = Math.max(100, Math.round(1000 + bonusScore - m * 140 - t * 6));
    const payload: ArenaCompletePayload = {
      episodeId: this.activeArena,
      timeSec: Number(t.toFixed(1)),
      mistakes: m,
      score,
      rarity,
    };

    window.setTimeout(() => {
      if (!this.disposed) this.callbacks.onArenaComplete(payload);
    }, 700);
  }

  private emitArenaHud() {
    if (!this.activeArena) return;
    const ep = EPISODES[this.activeArena];
    let hud: ArenaHudState;

    if (this.activeArena === 'l0-what-is-an-llm') {
      const done = Math.min(18, Math.max(0, Math.round((-this.runnerPos.z - 2) / 3.9)));
      hud = {
        episodeId: this.activeArena,
        title: ep.testTitle,
        subtitle: ep.testControls,
        progressCurrent: done,
        progressTotal: 18,
        progressLabel: 'Bridge Tiles',
        timeSec: this.arenaTime,
        mistakes: this.arenaMistakes,
        statusBanner: this.arenaStatus,
        statusTone: this.arenaStatusTone,
        temperature: this.bridgeTemp,
      };
    } else if (this.activeArena === 'l0-tokens') {
      const coresHit = this.bossCores.filter((c) => c.hit).length;
      hud = {
        episodeId: this.activeArena,
        title: ep.testTitle,
        subtitle: ep.testControls,
        progressCurrent: this.factoryPhase === 'crates' ? this.factoryShrunk : 5 + coresHit,
        progressTotal: 8,
        progressLabel: this.factoryPhase === 'crates' ? 'Crates Merged (42B→14T)' : 'Strawberry “r” Cores',
        timeSec: this.arenaTime,
        mistakes: this.arenaMistakes,
        statusBanner: this.arenaStatus,
        statusTone: this.arenaStatusTone,
        bossHp: this.factoryPhase === 'boss' ? 3 - coresHit : undefined,
        bossMaxHp: 3,
      };
    } else if (this.activeArena === 'l0-embeddings') {
      const curRow = this.skyRows[Math.min(this.skyCurrentRow, this.skyRows.length - 1)];
      hud = {
        episodeId: this.activeArena,
        title: ep.testTitle,
        subtitle: ep.testControls,
        progressCurrent: this.skyCurrentRow,
        progressTotal: 5,
        progressLabel: 'Meaning Leaps',
        timeSec: this.arenaTime,
        mistakes: this.arenaMistakes,
        statusBanner: this.arenaStatus,
        statusTone: this.arenaStatusTone,
        promptText: this.skyCurrentRow < 5 ? curRow.prompt : 'All 5 cleared! Jump to the Emerald Sanctuary!',
        radarHint: this.skyCurrentRow < 5 ? curRow.radarHint : 'Cosine constellation synced ✓',
      };
    } else {
      const curTile = Math.min(28, Math.max(0, Math.round((1.5 - this.runnerPos.z) / 3.1)));
      const remainingWindow = Math.max(0, 24 - Math.max(0, this.vanishDropIndex));
      hud = {
        episodeId: this.activeArena,
        title: ep.testTitle,
        subtitle: ep.testControls,
        progressCurrent: curTile,
        progressTotal: 28,
        progressLabel: 'Tower Corridor',
        timeSec: this.arenaTime,
        mistakes: this.arenaMistakes,
        statusBanner: this.arenaStatus,
        statusTone: this.arenaStatusTone,
        contextBudget: remainingWindow,
        hasKeyCode: this.vanishHasKey,
        cacheSavedPct: this.vanishPadsHit * 27,
      };
    }

    this.callbacks.onArenaHudUpdate(hud);
  }

  // ---------- WIND WAKER CARTOON PARTICLES ----------

  private spawnBurst(origin: THREE.Vector3, colorHex: string, count = 18) {
    const geo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < count; i++) {
      const mat = this.toon(colorHex, { emissive: colorHex, emissiveIntensity: 0.75 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.0;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 3.2 + Math.random() * 4.5, Math.sin(ang) * spd);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0.72 + Math.random() * 0.42,
        maxLife: 1.0,
        scale0: 0.85 + Math.random() * 0.75,
        gravity: 9.8,
      });
    }
  }

  private spawnCartoonPuff(origin: THREE.Vector3) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), this.toon('#fff9ec'));
    mesh.position
      .copy(origin)
      .add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.24, (Math.random() - 0.5) * 0.35));
    this.particleGroup.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.35, (Math.random() - 0.5) * 0.8),
      life: 0.42,
      maxLife: 0.42,
      scale0: 1.0,
      gravity: 1.2,
    });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += dt * 4;
      const s = Math.max(0.01, (p.life / p.maxLife) * p.scale0);
      p.mesh.scale.setScalar(s);
    }
  }

  // ---------- MAIN LOOP ----------

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Brief hit-stop freeze frames for punchy combat / unlock impacts
    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
      this.composer.render();
      return;
    }

    const dt = rawDt;
    this.updateParticles(dt);

    if (this.mode === 'city') {
      this.updateCityWorld(dt, t);
      this.updateCityPlayer(dt, t);
      this.pinEmitTimer += dt;
      if (this.pinEmitTimer >= 0.032) {
        this.pinEmitTimer = 0;
        this.emitWorldPins();
      }
    } else if (this.mode === 'arena' && !this.arenaFinished) {
      this.arenaTime += dt;
      if (this.activeArena === 'l0-what-is-an-llm') this.updateBridgeArena(dt);
      else if (this.activeArena === 'l0-tokens') this.updateFactoryArena(dt);
      else if (this.activeArena === 'l0-embeddings') this.updateSkywayArena(dt);
      else if (this.activeArena === 'l0-context-window') this.updateVanishArena(dt);

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.07) {
        this.hudEmitTimer = 0;
        this.emitArenaHud();
      }
    }

    // Apply decaying trauma camera shake
    this.trauma = Math.max(0, this.trauma - dt * 1.85);
    const shake = this.trauma * this.trauma;
    const ox = (Math.random() * 2 - 1) * 0.45 * shake;
    const oy = (Math.random() * 2 - 1) * 0.45 * shake;

    this.camera.position.set(this.camPos.x + ox, this.camPos.y + oy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    this.updateOcclusion(dt);
    const tilt = this.gradePass.uniforms.uTilt;
    tilt.value = THREE.MathUtils.lerp(tilt.value, this.mode === 'arena' ? 1.6 : this.tiltTarget, 1 - Math.exp(-3 * dt));
    this.composer.render();
  };

  private updateCityWorld(dt: number, t: number) {
    // Advance Wind Waker GLSL Great Sea ocean waves & foam
    this.oceanUniforms.uTime.value = t;

    // Spin central Windfall windmill sails & lighthouse sunbeam
    if (this.windmillBlades) {
      this.windmillBlades.rotation.z -= dt * 0.95;
    }
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y += dt * 0.45;
    }

    // Drifting sky clouds
    for (const c of this.clouds) {
      c.angle += dt * c.speed;
      c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
      c.mesh.rotation.y = -c.angle;
    }

    // Flapping white seagulls
    for (const g of this.gulls) {
      const ang = t * g.speed + g.phase;
      g.group.position.set(
        Math.cos(ang) * g.radius,
        g.height + Math.sin(t * 2.2 + g.phase) * 0.55,
        Math.sin(ang) * g.radius
      );
      g.group.rotation.y = -ang;
      const flap = Math.sin(t * 7.5 + g.phase) * 0.48;
      g.wingL.rotation.z = flap;
      g.wingR.rotation.z = -flap;
    }

    // Swaying coastal trees & palms
    for (const tr of this.trees) {
      tr.mesh.rotation.z = Math.sin(t * 1.65 + tr.phase) * 0.032;
    }

    // Bobbing harbour buoys
    for (const b of this.buoys) {
      b.mesh.position.y = -1.3 + Math.sin(t * 2.0 + b.phase) * 0.16;
      b.mesh.rotation.z = Math.cos(t * 1.6 + b.phase) * 0.1;
    }

    // Bobbing moored Wind Waker sailboats beside the wooden piers
    for (const boat of this.boats) {
      boat.mesh.position.y = boat.baseY + Math.sin(t * 1.55 + boat.phase) * 0.18;
      boat.mesh.rotation.z = Math.cos(t * 1.25 + boat.phase) * 0.055;
      boat.mesh.rotation.x = Math.sin(t * 1.05 + boat.phase) * 0.035;
    }

    // District landmarks, bosses & sequential Lock Gates
    for (const id of EPISODE_ORDER) {
      const rig = this.landmarks[id];
      if (!rig) continue;

      rig.beacon.rotation.y = t * 1.8;
      rig.beacon.position.y = 4.8 + Math.sin(t * 2.5) * 0.28;

      // Animate physical locked gate: lowers cleanly into the ground once playable!
      if (rig.lockGate) {
        const targetY = rig.playable ? -3.4 : 0;
        rig.lockGate.position.y = THREE.MathUtils.lerp(
          rig.lockGate.position.y,
          targetY,
          1 - Math.exp(-5 * dt)
        );
        rig.lockGate.visible = rig.lockGate.position.y > -3.15;
        const gem = rig.lockGate.getObjectByName('lockGem');
        if (gem) {
          gem.rotation.y = t * 2.4;
          gem.position.y = 2.5 + Math.sin(t * 3.2) * 0.18;
        }
      }

      // Expressive Boss breathing, head-turn toward player, gestures & signature animated props!
      const bRig = rig.bossRig;
      const phase = EPISODES[id].number * 1.3;
      bRig.group.position.y = 0.28 + Math.sin(t * 2.6 + phase) * 0.05;
      bRig.head.rotation.z = Math.sin(t * 1.6 + phase) * 0.045;

      const bossWorld = new THREE.Vector3();
      bRig.group.getWorldPosition(bossWorld);
      if (bossWorld.distanceTo(this.playerPos) < 11.5) {
        const dx = this.playerPos.x - bossWorld.x;
        const dz = this.playerPos.z - bossWorld.z;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - bRig.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bRig.group.rotation.y += diff * (1 - Math.exp(-5 * dt));
      }

      if (id === 'l0-what-is-an-llm') {
        bRig.armL.rotation.z = 0.14 + Math.sin(t * 2.1) * 0.08;
        bRig.armR.rotation.x = -0.85 + Math.sin(t * 3.1) * 0.14;
        if (bRig.floatingProp) {
          bRig.floatingProp.rotation.y = t * 1.85;
          bRig.floatingProp.rotation.x = Math.sin(t * 2.4) * 0.35;
          bRig.floatingProp.position.y = 1.88 + Math.sin(t * 3.2) * 0.12;
        }
      } else if (id === 'l0-tokens') {
        bRig.armR.rotation.x = -0.7 + Math.sin(t * 2.5) * 0.12;
        bRig.armL.rotation.z = 0.16 + Math.cos(t * 2.0) * 0.08;
      } else if (id === 'l0-embeddings') {
        bRig.armL.rotation.x = -0.82 + Math.sin(t * 1.8) * 0.06;
        if (bRig.floatingProp) {
          // Rising warm chai steam puff
          const cycle = (t * 0.9) % 1;
          bRig.floatingProp.position.y = -0.34 + cycle * 0.42;
          bRig.floatingProp.scale.setScalar(0.65 + Math.sin(cycle * Math.PI) * 0.55);
        }
        if (bRig.scarfTail) {
          bRig.scarfTail.rotation.y = Math.sin(t * 4.2) * 0.3;
          bRig.scarfTail.rotation.x = 0.12 + Math.cos(t * 3.4) * 0.1;
        }
      } else if (id === 'l0-context-window') {
        bRig.armL.rotation.x = -0.78 + Math.sin(t * 2.2) * 0.08;
        if (bRig.floatingProp) {
          bRig.floatingProp.rotation.y = -t * 1.6;
          bRig.floatingProp.position.y = 1.74 + Math.sin(t * 2.8) * 0.08;
        }
      }

      if (rig.diceTotem) {
        if (rig.unlocked) {
          rig.diceTotem.rotation.y += dt * 1.2;
          rig.diceTotem.rotation.x = Math.sin(t * 0.9) * 0.25;
          rig.diceTotem.position.y = 9.4 + Math.sin(t * 2.1) * 0.28;
        } else {
          rig.diceTotem.rotation.y = Math.floor(t * 4) * 0.35;
        }
      }
      if (rig.tollArm) {
        const targetZ = rig.unlocked ? Math.PI * 0.44 : 0;
        rig.tollArm.rotation.z = THREE.MathUtils.lerp(rig.tollArm.rotation.z, targetZ, 1 - Math.exp(-4 * dt));
      }
      if (rig.craneBoom && rig.craneHook) {
        rig.craneBoom.rotation.y = Math.sin(t * (rig.unlocked ? 0.58 : 0.18)) * 0.45;
        rig.craneHook.position.y = -1.6 + Math.sin(t * 1.35) * 0.65;
      }
      if (rig.barge) {
        rig.barge.position.y = -1.25 + Math.sin(t * 1.45) * 0.2;
        rig.barge.rotation.z = Math.cos(t * 1.15) * 0.04;
      }
      if (rig.floatingIslands) {
        rig.floatingIslands.forEach((isl, idx) => {
          isl.position.y = (rig.unlocked ? 6.5 : 5.5) + Math.sin(t * 1.7 + idx * 1.5) * 0.36;
          isl.rotation.y += dt * (rig.unlocked ? 0.5 : 0.15);
        });
      }
      if (rig.contextRings) {
        rig.contextRings.forEach((ring, idx) => {
          ring.rotation.z = t * (rig.unlocked ? 0.95 : 0.3) * (idx % 2 === 0 ? 1 : -1);
          const scale = rig.unlocked ? 1 + Math.sin(t * 2.3 - idx * 0.5) * 0.06 : 1;
          ring.scale.setScalar(scale);
        });
      }
    }
  }

  private updateCityPlayer(dt: number, t: number) {
    let inputX = 0;
    let inputZ = 0;
    if (!this.inputLocked) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;
    }

    const moveDir = new THREE.Vector3();
    if (inputX !== 0 || inputZ !== 0) {
      this.navTarget = null;
      const raw = new THREE.Vector3(inputX, 0, inputZ).normalize();
      raw.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.camYawOffset);
      moveDir.copy(raw);
    } else if (this.navTarget) {
      const toTarget = this.navTarget.clone().sub(this.playerPos);
      toTarget.y = 0;
      if (toTarget.length() < 0.7) {
        this.navTarget = null;
      } else {
        moveDir.copy(toTarget.normalize());
      }
    }

    const maxSpeed = 11.4;
    const targetVel = moveDir.multiplyScalar(maxSpeed);
    this.playerVel.lerp(targetVel, 1 - Math.exp(-9 * dt));
    this.playerPos.addScaledVector(this.playerVel, dt);

    // Keep smoothly inside the seawall
    const rad = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (rad > 25.5) {
      const scale = 25.5 / rad;
      this.playerPos.x *= scale;
      this.playerPos.z *= scale;
    }

    const speed = this.playerVel.length();
    if (speed > 0.35) {
      const targetYaw = Math.atan2(this.playerVel.x, this.playerVel.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 10);

      this.heroRig.body.rotation.z = THREE.MathUtils.lerp(
        this.heroRig.body.rotation.z,
        THREE.MathUtils.clamp(-diff * 0.45, -0.3, 0.3),
        1 - Math.exp(-10 * dt)
      );

      this.heroRig.frontWheel.rotation.x += speed * dt * 2.6;
      this.heroRig.rearWheel.rotation.x += speed * dt * 2.6;

      this.dustTimer += dt;
      if (this.dustTimer > 0.12 && this.playerJumpY < 0.1) {
        this.dustTimer = 0;
        const exhaustLocal = Math.random() > 0.5 ? this.heroRig.exhaustL : this.heroRig.exhaustR;
        const exhaustWorld = exhaustLocal.clone().applyMatrix4(this.heroRig.root.matrixWorld);
        this.spawnCartoonPuff(exhaustWorld);
      }
    } else {
      this.heroRig.body.rotation.z = THREE.MathUtils.lerp(this.heroRig.body.rotation.z, 0, 1 - Math.exp(-8 * dt));
    }

    // Fluttering bamboo sail-pennant & dual golden-coral hero scarf tails
    this.heroRig.pennant.rotation.y = Math.sin(t * (7 + speed * 0.85)) * 0.32;
    this.heroRig.scarfTailL.rotation.y = Math.sin(t * (6.2 + speed * 0.9)) * (0.2 + speed * 0.025);
    this.heroRig.scarfTailL.rotation.x = 0.08 + speed * 0.024 + Math.cos(t * 7.0) * 0.06;
    this.heroRig.scarfTailR.rotation.y = Math.cos(t * (6.8 + speed * 0.9) + 0.8) * (0.22 + speed * 0.025);
    this.heroRig.scarfTailR.rotation.x = 0.06 + speed * 0.022 + Math.sin(t * 7.5) * 0.06;

    // Playful Wind-Skiff hop with squash & stretch
    if (this.playerJumpY > 0 || this.playerJumpVy > 0) {
      this.playerJumpVy -= 22 * dt;
      this.playerJumpY += this.playerJumpVy * dt;
      if (this.playerJumpY <= 0) {
        this.playerJumpY = 0;
        this.playerJumpVy = 0;
        this.playerSquashY = 0.76;
        sfx.land();
      }
    }

    this.playerSquashY = THREE.MathUtils.lerp(this.playerSquashY, 1, 1 - Math.exp(-13 * dt));
    const xz = 1 / Math.sqrt(Math.max(0.5, this.playerSquashY));
    this.heroRig.body.scale.set(xz, this.playerSquashY, xz);

    this.heroRig.root.position.set(this.playerPos.x, this.playerJumpY, this.playerPos.z);
    this.heroRig.root.rotation.y = this.playerYaw;

    // Proximity detection to the 4 district bosses
    let nearest: EpisodeId | null = null;
    let bestDist = 7.6;
    for (const id of EPISODE_ORDER) {
      const [wx, , wz] = EPISODES[id].worldPos;
      const d = Math.hypot(this.playerPos.x - wx, this.playerPos.z - wz);
      if (d < bestDist) {
        bestDist = d;
        nearest = id;
      }
    }
    if (nearest !== this.nearEpisode) {
      this.nearEpisode = nearest;
      this.callbacks.onNearEpisodeChange(nearest);
    }

    this.updateCityCamera(dt, t);
  }

  private updateCityCamera(dt: number, t: number) {
    this.camRate = THREE.MathUtils.lerp(this.camRate, 5.5, 1 - Math.exp(-0.55 * dt));
    const desiredCam = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.presentation === 'title') {
      // Slow drone orbit around the whole island
      const a = t * 0.055 + 0.75;
      desiredCam.set(Math.sin(a) * 50, 24 + Math.sin(t * 0.2) * 2, Math.cos(a) * 50);
      desiredLook.set(0, 3, 0);
      this.tiltTarget = 8;
    } else if (this.focusId) {
      // Boss close-up: boss sits in the left third, the mission sheet owns the right side
      const [bx, , bz] = EPISODES[this.focusId].worldPos;
      const boss = new THREE.Vector3(bx, 0, bz);
      // Shoot from the island's heart outward, so the open sea is the backdrop behind the boss
      const fwd = boss.clone().setY(0);
      if (fwd.lengthSq() < 4) fwd.copy(boss).sub(this.playerPos).setY(0);
      if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1);
      fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      desiredCam.copy(boss).addScaledVector(fwd, -11.5).addScaledVector(right, -2.2).setY(5.4);
      desiredLook.copy(boss).addScaledVector(right, 3.4).setY(2.1);
      this.tiltTarget = 4.5;
    } else {
      const camDist = 14.2 * this.camZoom;
      const camHeight = 10.6 * this.camZoom;
      desiredCam.set(
        this.playerPos.x + Math.sin(this.camYawOffset) * camDist,
        camHeight,
        this.playerPos.z + Math.cos(this.camYawOffset) * camDist
      );
      // Look a little ahead of where the hero is heading
      desiredLook.set(
        this.playerPos.x + this.playerVel.x * 0.16,
        1.5,
        this.playerPos.z + this.playerVel.z * 0.16 - Math.cos(this.camYawOffset) * 1.4
      );
      this.tiltTarget = 2.6;
    }

    this.camPos.lerp(desiredCam, 1 - Math.exp(-this.camRate * dt));
    this.camLook.lerp(desiredLook, 1 - Math.exp(-(this.camRate + 1) * dt));
  }

  /** Fade any prop that sits between the camera and the hero (or the focused boss) */
  private updateOcclusion(dt: number) {
    this.occlusionTimer += dt;
    if (this.occlusionTimer > 0.06) {
      this.occlusionTimer = 0;
      this.occludedNow.clear();
      if (this.mode === 'city' && this.presentation === 'play') {
        const target = this.focusId
          ? new THREE.Vector3(EPISODES[this.focusId].worldPos[0], 2.2, EPISODES[this.focusId].worldPos[2])
          : new THREE.Vector3(this.playerPos.x, 1.4 + this.playerJumpY, this.playerPos.z);
        const from = this.camera.position;
        const dir = target.clone().sub(from);
        const dist = dir.length();
        this.raycaster.set(from, dir.normalize());
        this.raycaster.far = Math.max(0.1, dist - 0.9);
        const hits = this.raycaster.intersectObject(this.cityGroup, true);
        this.raycaster.far = Infinity;
        for (const h of hits) {
          let m = h.object as THREE.Mesh;
          if (!(m as THREE.Mesh).isMesh) continue;
          if (m.material === this.art.outlineMat && m.parent && (m.parent as THREE.Mesh).isMesh) {
            m = m.parent as THREE.Mesh;
          }
          if (Array.isArray(m.material) || m.material === this.art.outlineMat) continue;
          // Never ghost the hero, the ground or giant flat surfaces
          let anc: THREE.Object3D | null = m;
          let isHero = false;
          while (anc) {
            if (anc === this.heroRig.root) { isHero = true; break; }
            anc = anc.parent;
          }
          if (isHero) continue;
          m.geometry.computeBoundingBox();
          const bb = m.geometry.boundingBox!;
          if (bb.max.x - bb.min.x > 30 || bb.max.z - bb.min.z > 30) continue;
          this.occludedNow.add(m);
        }
      }
    }

    for (const m of this.occludedNow) {
      if (this.fadeEntries.has(m)) continue;
      const orig = m.material as THREE.Material;
      const faded = orig.clone() as THREE.Material & { opacity: number };
      faded.transparent = true;
      faded.depthWrite = false;
      this.fadeEntries.set(m, { orig, faded, cur: 1 });
      m.material = faded;
      m.children.forEach((c) => {
        if ((c as THREE.Mesh).material === this.art.outlineMat) c.visible = false;
      });
    }
    for (const [m, e] of this.fadeEntries) {
      const target = this.occludedNow.has(m) ? 0.2 : 1;
      e.cur = THREE.MathUtils.lerp(e.cur, target, 1 - Math.exp(-10 * dt));
      e.faded.opacity = e.cur * ((e.orig as THREE.Material & { opacity: number }).opacity ?? 1);
      if (target === 1 && e.cur > 0.985) {
        m.material = e.orig;
        e.faded.dispose();
        m.children.forEach((c) => {
          if ((c as THREE.Mesh).material === this.art.outlineMat) c.visible = true;
        });
        this.fadeEntries.delete(m);
      }
    }
  }

  private emitWorldPins() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pins: WorldPinProjection[] = [];

    const projectPoint = (v: THREE.Vector3) => {
      const p = v.clone().project(this.camera);
      const behind = p.z > 1;
      const visible = !behind && p.x > -1.02 && p.x < 1.02 && p.y > -1.02 && p.y < 1.02;
      return {
        x: (p.x * 0.5 + 0.5) * w,
        y: (-p.y * 0.5 + 0.5) * h,
        visible,
        behind,
      };
    };

    for (const id of EPISODE_ORDER) {
      const ep = EPISODES[id];
      const [wx, , wz] = ep.worldPos;
      const pt = projectPoint(new THREE.Vector3(wx, 6.0, wz));
      const cleared = this.unlockedSet.has(id);
      const playable = this.playableSet.has(id);
      pins.push({
        id,
        label: ep.bossName,
        sublabel: ep.districtName,
        x: pt.x,
        y: pt.y,
        visible: pt.visible,
        unlocked: cleared,
        playable,
        isNext: this.nextEpisodeId === id && !cleared,
        isNear: this.nearEpisode === id,
        behind: pt.behind,
        distance: Math.round(Math.hypot(this.playerPos.x - wx, this.playerPos.z - wz)),
        kind: 'episode',
        stepsDone: this.progressCounts[id] || 0,
      });
    }

    HORIZON_ISLANDS.forEach((isl) => {
      const pt = projectPoint(new THREE.Vector3(isl.pos[0], isl.pos[1] + 7.5, isl.pos[2]));
      pins.push({
        id: isl.id,
        label: isl.name,
        sublabel: isl.sublabel,
        x: pt.x,
        y: pt.y,
        visible: pt.visible,
        unlocked: false,
        playable: false,
        isNext: false,
        isNear: false,
        kind: 'horizon',
      });
    });

    this.callbacks.onPinsUpdate(pins);
  }

  // ---------- EVENTS ----------

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.gradePass.uniforms.uRes.value.set(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.inputLocked) return;
    sfx.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag !== 'input' && activeTag !== 'textarea') {
        e.preventDefault();
      }
    }
    this.keys.add(e.code);

    if (e.code === 'Space') {
      if (this.mode === 'city' && this.playerJumpY <= 0.01) {
        this.playerJumpVy = 8.2;
        this.playerSquashY = 1.24;
        sfx.jump();
      } else if (this.mode === 'arena') {
        this.tryRunnerJump();
      }
    }
    if (e.code === 'KeyF' && this.mode === 'arena' && this.activeArena === 'l0-tokens') {
      this.fireShrinkRay();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.inputLocked) return;
    sfx.unlock();
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.mode === 'arena' && this.activeArena === 'l0-tokens') {
      this.fireShrinkRay();
      return;
    }
    if (this.mode === 'city') {
      this.draggingOrbit = true;
      this.dragStartX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.draggingOrbit || this.mode !== 'city') return;
    const dx = e.clientX - this.dragStartX;
    this.dragStartX = e.clientX;
    this.camYawOffset -= dx * 0.0065;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.draggingOrbit) return;
    this.draggingOrbit = false;
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved < 6 && this.mode === 'city' && !this.inputLocked) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        const r = Math.hypot(hit.x, hit.z);
        if (r <= 26.5) {
          this.navTarget = hit;
          this.spawnCartoonPuff(hit);
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.inputLocked || this.mode !== 'city') return;
    this.camZoom = THREE.MathUtils.clamp(this.camZoom + e.deltaY * 0.0008, 0.52, 1.55);
  };
}
