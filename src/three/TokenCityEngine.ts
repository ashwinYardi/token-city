import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EPISODES, EPISODE_ORDER, HORIZON_ISLANDS } from '../data/episodes';
import type {
  ArenaCompletePayload,
  ArenaHudState,
  BadgeRarity,
  EpisodeId,
  WorldPinProjection,
} from '../types/game';
import { sfx } from '../utils/sound';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale0: number;
}

interface LandmarkRig {
  group: THREE.Group;
  accentLight: THREE.PointLight;
  beacon: THREE.Mesh;
  bossGroup: THREE.Group;
  conduitMesh: THREE.Mesh;
  unlocked: boolean;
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

// Arena-specific helper structs
interface BridgeRow {
  z: number;
  index: number;
  safeLane: number; // -1, 0, 1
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
  platforms: { mesh: THREE.Mesh; x: number; z: number; correct: boolean; trap?: boolean; broken: boolean; fallVel: number }[];
  cleared: boolean;
}

export class TokenCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  // Scene roots
  private cityGroup = new THREE.Group();
  private arenaGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private particles: Particle[] = [];

  // Environment refs
  private waterMesh!: THREE.Mesh;
  private waterBaseY!: Float32Array;
  private drones: { mesh: THREE.Group; radius: number; speed: number; height: number; phase: number }[] = [];
  private buoys: { mesh: THREE.Object3D; phase: number }[] = [];
  private trees: { mesh: THREE.Object3D; phase: number }[] = [];
  private landmarks: Record<EpisodeId, LandmarkRig> = {} as Record<EpisodeId, LandmarkRig>;

  // Player scooter rig (City mode)
  private playerGroup = new THREE.Group();
  private playerBody = new THREE.Group();
  private playerJacketMat!: THREE.MeshStandardMaterial;
  private frontWheel!: THREE.Mesh;
  private rearWheel!: THREE.Mesh;
  private playerPos = new THREE.Vector3(0, 0, 9.5);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI;
  private playerJumpY = 0;
  private playerJumpVy = 0;
  private navTarget: THREE.Vector3 | null = null;
  private nearEpisode: EpisodeId | null = null;
  private dustTimer = 0;

  // Camera smoothing & orbit
  private camPos = new THREE.Vector3(0, 14, 24);
  private camLook = new THREE.Vector3(0, 1.5, 6);
  private camYawOffset = 0;
  private camZoom = 1.0;
  private draggingOrbit = false;
  private dragStartX = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Input state
  private keys = new Set<string>();
  private inputLocked = false;
  private unlockedSet = new Set<EpisodeId>();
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

  // Arena runner avatar
  private runnerGroup = new THREE.Group();
  private runnerPos = new THREE.Vector3();
  private runnerVel = new THREE.Vector3();
  private runnerOnGround = true;

  // Arena 1 (Glitch Bridge) state
  private bridgeRows: BridgeRow[] = [];
  private bridgeTemp = 0.85;
  private bridgeNextRowIdx = 0;
  private bridgeCoins = 0;
  private bridgeGoalZ = -72;
  private bridgeCollapseTimer = 0;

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
  private skySafePos = new THREE.Vector3(0, 0, 5);

  // Arena 4 (The Vanishing Floor) state
  private vanishTiles: { mesh: THREE.Mesh; idx: number; z: number; falling: boolean; fallVel: number; isSavePad?: boolean; used?: boolean; isTrap?: boolean }[] = [];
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
    this.scene.fog = new THREE.FogExp2(0xdce8e4, 0.0058);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.2, 260);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Procedural PMREM environment for crisp PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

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

  // ---------- PUBLIC API ----------

  public setAccentColor(hex: string) {
    if (this.playerJacketMat) {
      this.playerJacketMat.color.set(hex);
    }
  }

  public setInputLocked(locked: boolean) {
    this.inputLocked = locked;
    if (locked) this.keys.clear();
  }

  public syncProgress(
    unlockedIds: EpisodeId[],
    stepCounts: Record<EpisodeId, number>,
    nextId: EpisodeId
  ) {
    const prevUnlocked = new Set(this.unlockedSet);
    this.unlockedSet = new Set(unlockedIds);
    this.progressCounts = { ...stepCounts };
    this.nextEpisodeId = nextId;

    for (const id of EPISODE_ORDER) {
      const rig = this.landmarks[id];
      if (!rig) continue;
      const isNowUnlocked = this.unlockedSet.has(id);
      const justUnlocked = isNowUnlocked && !prevUnlocked.has(id);
      rig.unlocked = isNowUnlocked;

      // Update visual state of landmark
      rig.accentLight.intensity = isNowUnlocked ? 5.2 : 1.4;
      const condMat = rig.conduitMesh.material as THREE.MeshStandardMaterial;
      condMat.color.set(isNowUnlocked ? '#15663a' : '#9fb2a8');
      condMat.emissive.set(isNowUnlocked ? '#1f9d58' : '#000000');
      condMat.emissiveIntensity = isNowUnlocked ? 0.55 : 0;

      const beaconMat = rig.beacon.material as THREE.MeshStandardMaterial;
      beaconMat.color.set(isNowUnlocked ? '#e0a01c' : EPISODES[id].accentHex);
      beaconMat.emissive.set(isNowUnlocked ? '#c9880c' : EPISODES[id].accentHex);
      beaconMat.emissiveIntensity = isNowUnlocked ? 0.5 : 0.35;

      if (rig.fogRing) {
        rig.fogRing.visible = !isNowUnlocked;
      }

      if (justUnlocked && this.mode === 'city') {
        const [x, , z] = EPISODES[id].worldPos;
        this.spawnBurst(new THREE.Vector3(x, 4.5, z), EPISODES[id].accentHex, 28);
        this.spawnBurst(new THREE.Vector3(x, 5.2, z), '#e6a825', 20);
      }
    }
  }

  public celebrateDistrict(id: EpisodeId) {
    const [x, , z] = EPISODES[id].worldPos;
    this.navTarget = null;
    this.playerPos.set(x * 0.65, 0, z * 0.65);
    this.spawnBurst(new THREE.Vector3(x, 4.5, z), EPISODES[id].accentHex, 34);
    this.spawnBurst(new THREE.Vector3(x, 6, z), '#e6a825', 26);
  }

  public travelToDistrict(id: EpisodeId) {
    if (this.mode !== 'city') return;
    const [x, , z] = EPISODES[id].worldPos;
    // Stop cleanly right in front of the boss
    const dir = new THREE.Vector3(x, 0, z).normalize();
    this.navTarget = new THREE.Vector3(x - dir.x * 3.8, 0, z - dir.z * 3.8);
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

    this.arenaGroup.add(this.runnerGroup);
    this.runnerPos.set(0, 0, 0);
    this.runnerVel.set(0, 0, 0);
    this.runnerOnGround = true;

    if (episodeId === 'l0-what-is-an-llm') this.setupBridgeArena();
    else if (episodeId === 'l0-tokens') this.setupFactoryArena();
    else if (episodeId === 'l0-embeddings') this.setupSkywayArena();
    else if (episodeId === 'l0-context-window') this.setupVanishArena();

    this.emitArenaHud();
    sfx.good();
  }

  public exitArena() {
    this.mode = 'city';
    this.activeArena = null;
    this.arenaFinished = false;
    this.clearArenaObjects();
    this.arenaGroup.visible = false;
    this.cityGroup.visible = true;
    this.callbacks.onArenaHudUpdate(null);
    // Reset camera gently behind scooter
    this.camPos.set(this.playerPos.x, 14, this.playerPos.z + 15);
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
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ---------- SKY & LIGHTING ----------

  private buildSkyAndLighting() {
    // Custom sunlit coastal gradient sky dome
    const skyGeo = new THREE.SphereGeometry(180, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#6b9ec2') },
        midColor: { value: new THREE.Color('#b9d6e5') },
        horizonColor: { value: new THREE.Color('#e6f0ec') },
        sunDir: { value: new THREE.Vector3(0.55, 0.45, 0.65).normalize() },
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
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.24, 0.85, h));
          float sunAmt = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.92, 0.78) * pow(sunAmt, 24.0) * 0.42;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const hemi = new THREE.HemisphereLight('#eef7fc', '#b7a994', 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff5e4', 1.85);
    sun.position.set(34, 46, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#bfe0f5', 0.45);
    rim.position.set(-28, 20, -32);
    this.scene.add(rim);
  }

  // ---------- LIVING TOKEN CITY WORLD ----------

  private buildTokenCityWorld() {
    // 1. Animated Harbour Water
    const waterGeo = new THREE.PlaneGeometry(320, 320, 52, 52);
    waterGeo.rotateX(-Math.PI / 2);
    const posAttr = waterGeo.attributes.position as THREE.BufferAttribute;
    this.waterBaseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      this.waterBaseY[i] = posAttr.getY(i);
    }
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#4e8ea8',
      roughness: 0.2,
      metalness: 0.15,
      flatShading: true,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = -1.65;
    this.waterMesh.receiveShadow = true;
    this.cityGroup.add(this.waterMesh);

    // 2. Stepped Architectural Main Island
    const seawallMat = new THREE.MeshStandardMaterial({ color: '#cfd9d3', roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#b33d1e', roughness: 0.55 });
    const plazaMat = new THREE.MeshStandardMaterial({ color: '#e6eee9', roughness: 0.8 });
    const roadMat = new THREE.MeshStandardMaterial({ color: '#394a42', roughness: 0.78 });
    const laneMat = new THREE.MeshStandardMaterial({ color: '#dde8e1', roughness: 0.6 });

    const baseIsland = new THREE.Mesh(new THREE.CylinderGeometry(28.5, 31, 2.2, 40), seawallMat);
    baseIsland.position.y = -1.1;
    baseIsland.receiveShadow = true;
    this.cityGroup.add(baseIsland);

    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(28.4, 0.24, 10, 64), trimMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.02;
    this.cityGroup.add(rimRing);

    const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(27.8, 28, 0.16, 40), plazaMat);
    topDeck.position.y = -0.02;
    topDeck.receiveShadow = true;
    this.cityGroup.add(topDeck);

    // Radial Asphalt Avenues (N-S and E-W) + Central Roundabout
    const nsRoad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 44), roadMat);
    nsRoad.position.y = 0.04;
    nsRoad.receiveShadow = true;
    this.cityGroup.add(nsRoad);

    const ewRoad = new THREE.Mesh(new THREE.BoxGeometry(44, 0.08, 5.2), roadMat);
    ewRoad.position.y = 0.04;
    ewRoad.receiveShadow = true;
    this.cityGroup.add(ewRoad);

    const roundabout = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.0, 0.1, 36), roadMat);
    roundabout.position.y = 0.045;
    roundabout.receiveShadow = true;
    this.cityGroup.add(roundabout);

    // Central Compass Medallion Monument
    const medBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.26, 32), plazaMat);
    medBase.position.y = 0.14;
    medBase.receiveShadow = true;
    this.cityGroup.add(medBase);

    const medRing = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.09, 8, 48), trimMat);
    medRing.rotation.x = Math.PI / 2;
    medRing.position.y = 0.28;
    this.cityGroup.add(medRing);

    const obelisk = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: '#1b2b22', metalness: 0.65, roughness: 0.22 })
    );
    obelisk.position.y = 2.1;
    obelisk.scale.set(0.8, 1.55, 0.8);
    obelisk.castShadow = true;
    obelisk.name = 'centralObelisk';
    this.cityGroup.add(obelisk);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.45, 0.75, 8),
      new THREE.MeshStandardMaterial({ color: '#d5e0d9', roughness: 0.55 })
    );
    pedestal.position.y = 0.6;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    this.cityGroup.add(pedestal);

    // Road lane dashes
    for (let i = -18; i <= 18; i += 3) {
      if (Math.abs(i) < 7) continue;
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 1.2), laneMat);
      d1.position.set(0, 0.055, i);
      this.cityGroup.add(d1);
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.09, 0.18), laneMat);
      d2.position.set(i, 0.055, 0);
      this.cityGroup.add(d2);
    }

    // Corner Architectural City Blocks (Background Buildings + Trees + Lamps)
    this.buildBackgroundBlocks();
    this.buildDistrictLandmarks();
    this.buildHorizonArchipelago();
    this.buildAmbientDronesAndBuoys();
  }

  private buildBackgroundBlocks() {
    const wallPalette = ['#f4f7f5', '#e4ece6', '#d8e3dc', '#ebe5db'];
    const roofPalette = ['#b33d1e', '#2d5744', '#2e5d74', '#495a50'];
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#5f8ea6',
      roughness: 0.15,
      metalness: 0.55,
    });

    const clusters = [
      { cx: -11.5, cz: 11.5 },
      { cx: 11.5, cz: 11.5 },
      { cx: -11.5, cz: -11.5 },
      { cx: 11.5, cz: -11.5 },
    ];

    clusters.forEach((c, idx) => {
      // Grassy garden terrace
      const park = new THREE.Mesh(
        new THREE.BoxGeometry(10.8, 0.22, 10.8),
        new THREE.MeshStandardMaterial({ color: '#8ab499', roughness: 0.88 })
      );
      park.position.set(c.cx, 0.1, c.cz);
      park.receiveShadow = true;
      this.cityGroup.add(park);

      // 2 stepped architectural buildings per quadrant
      for (let b = 0; b < 2; b++) {
        const bw = b === 0 ? 3.8 : 2.8;
        const bd = b === 0 ? 3.6 : 2.8;
        const bh = b === 0 ? 4.8 + (idx % 2) * 1.4 : 3.2 + ((idx + 1) % 2) * 1.1;
        const bx = c.cx + (b === 0 ? -1.8 : 2.3) * (c.cx < 0 ? 1 : -1);
        const bz = c.cz + (b === 0 ? -1.4 : 2.1) * (c.cz < 0 ? 1 : -1);

        const grp = new THREE.Group();
        grp.position.set(bx, 0.2, bz);

        const body = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bd),
          new THREE.MeshStandardMaterial({
            color: wallPalette[(idx + b) % wallPalette.length],
            roughness: 0.65,
          })
        );
        body.position.y = bh / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        grp.add(body);

        // Roof cap
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(bw + 0.25, 0.28, bd + 0.25),
          new THREE.MeshStandardMaterial({
            color: roofPalette[(idx + b) % roofPalette.length],
            roughness: 0.5,
          })
        );
        roof.position.y = bh + 0.14;
        roof.castShadow = true;
        grp.add(roof);

        // Crisp recessed architectural window bands
        for (let wy = 1.2; wy < bh - 0.6; wy += 1.25) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.42, bd - 0.55), glassMat);
          band.position.y = wy;
          grp.add(band);
          const band2 = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.55, 0.42, bd + 0.06), glassMat);
          band2.position.y = wy;
          grp.add(band2);
        }

        this.cityGroup.add(grp);
      }

      // Stylized trees around the quadrant
      const treeOffsets = [
        [3.6, -3.5],
        [-3.6, 3.6],
        [3.8, 3.4],
      ];
      treeOffsets.forEach(([ox, oz], ti) => {
        const tree = this.createStylizedTree();
        tree.position.set(c.cx + ox, 0.2, c.cz + oz);
        tree.scale.setScalar(0.85 + ((idx + ti) % 3) * 0.14);
        this.cityGroup.add(tree);
        this.trees.push({ mesh: tree, phase: idx * 1.4 + ti * 0.9 });
      });
    });

    // Architectural streetlamps along main roads
    const lampSpots = [
      [-3.4, 9.5], [3.4, 9.5], [-3.4, -9.5], [3.4, -9.5],
      [-9.5, 3.4], [9.5, 3.4], [-9.5, -3.4], [9.5, -3.4],
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b3b33', metalness: 0.5, roughness: 0.4 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#f5be5b',
      emissiveIntensity: 0.8,
    });
    lampSpots.forEach(([lx, lz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8), poleMat);
      pole.position.set(lx, 1.6, lz);
      pole.castShadow = true;
      this.cityGroup.add(pole);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), bulbMat);
      globe.position.set(lx, 3.3, lz);
      this.cityGroup.add(globe);
    });
  }

  private createStylizedTree(): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 1.5, 7),
      new THREE.MeshStandardMaterial({ color: '#6e523c', roughness: 0.85 })
    );
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    g.add(trunk);

    const leafColors = ['#2d6b4a', '#3c835b', '#4e966c'];
    const tiers = [
      { y: 1.85, r: 1.05, s: 0.72 },
      { y: 2.55, r: 0.82, s: 0.75 },
      { y: 3.1, r: 0.52, s: 0.78 },
    ];
    tiers.forEach((t, i) => {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(t.r, 1),
        new THREE.MeshStandardMaterial({ color: leafColors[i], roughness: 0.78, flatShading: true })
      );
      crown.position.y = t.y;
      crown.scale.y = t.s;
      crown.castShadow = true;
      crown.receiveShadow = true;
      g.add(crown);
    });
    return g;
  }

  private createBossCharacter(accentHex: string, prop: 'dice' | 'scanner' | 'chai' | 'visor'): THREE.Group {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.65 });
    const coatMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2822', roughness: 0.55 });

    // Legs
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.45, 6, 8), darkMat);
    legL.position.set(-0.2, 0.45, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.2;
    g.add(legL, legR);

    // Torso coat
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 1.05, 10), coatMat);
    torso.position.y = 1.28;
    torso.castShadow = true;
    g.add(torso);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 14), skinMat);
    head.position.y = 2.12;
    head.castShadow = true;
    g.add(head);

    // Distinct character prop
    if (prop === 'dice') {
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: '#1b2822', metalness: 0.6, roughness: 0.2 })
      );
      visor.position.set(0, 2.2, 0.24);
      g.add(visor);
      const die = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.34, 0.34),
        new THREE.MeshStandardMaterial({ color: '#f8fbf9', roughness: 0.3 })
      );
      die.position.set(0.68, 1.55, 0.22);
      die.rotation.set(0.5, 0.6, 0.2);
      g.add(die);
    } else if (prop === 'scanner') {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({ color: '#e6a825', roughness: 0.35, metalness: 0.2 })
      );
      helmet.position.y = 2.16;
      g.add(helmet);
    } else if (prop === 'chai') {
      const blindfold = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.7 })
      );
      blindfold.position.y = 2.16;
      g.add(blindfold);
    } else if (prop === 'visor') {
      const holo = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.05, 8, 24, Math.PI),
        new THREE.MeshStandardMaterial({
          color: '#a97bf5',
          emissive: '#7b45cf',
          emissiveIntensity: 0.8,
        })
      );
      holo.position.set(0, 2.16, 0.08);
      holo.rotation.x = Math.PI / 2;
      g.add(holo);
    }

    return g;
  }

  private buildDistrictLandmarks() {
    EPISODE_ORDER.forEach((id) => {
      const ep = EPISODES[id];
      const [wx, , wz] = ep.worldPos;
      const group = new THREE.Group();
      group.position.set(wx, 0, wz);

      // Circular architectural stage pad
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 4.7, 0.24, 32),
        new THREE.MeshStandardMaterial({ color: '#eef4f0', roughness: 0.7 })
      );
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      group.add(pad);

      const padRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.35, 0.11, 8, 48),
        new THREE.MeshStandardMaterial({ color: ep.accentHex, roughness: 0.45 })
      );
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = 0.25;
      group.add(padRing);

      // Light conduit running from central hub to this district
      const distLen = Math.hypot(wx, wz) - 8.5;
      const conduitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.11, distLen),
        new THREE.MeshStandardMaterial({ color: '#9fb2a8', roughness: 0.4 })
      );
      const midX = wx * 0.5;
      const midZ = wz * 0.5;
      conduitMesh.position.set(midX, 0.07, midZ);
      conduitMesh.lookAt(wx, 0.07, wz);
      this.cityGroup.add(conduitMesh);

      const accentLight = new THREE.PointLight(ep.accentHex, 1.4, 18);
      accentLight.position.set(0, 5.2, 0);
      group.add(accentLight);

      // Floating diamond mission beacon
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({
          color: ep.accentHex,
          emissive: ep.accentHex,
          emissiveIntensity: 0.4,
          roughness: 0.25,
          metalness: 0.35,
        })
      );
      beacon.position.set(0, 4.6, 0);
      group.add(beacon);

      const rig: LandmarkRig = {
        group,
        accentLight,
        beacon,
        bossGroup: new THREE.Group(),
        conduitMesh,
        unlocked: false,
      };

      // District-specific signature 3D architecture
      if (id === 'l0-what-is-an-llm') {
        // SOUTH GATE: Rajan's Suspension Toll Bridge + Giant Dice Totem
        const pylonMat = new THREE.MeshStandardMaterial({ color: '#b33d1e', roughness: 0.45 });
        [-3.2, 3.2].forEach((px) => {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7.2, 0.8), pylonMat);
          pylon.position.set(px, 3.6, 3.4);
          pylon.castShadow = true;
          group.add(pylon);
        });
        const arch = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.75, 0.85), pylonMat);
        arch.position.set(0, 6.8, 3.4);
        arch.castShadow = true;
        group.add(arch);

        // Toll booth
        const booth = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 2.3, 1.8),
          new THREE.MeshStandardMaterial({ color: '#f3f7f4', roughness: 0.55 })
        );
        booth.position.set(-3.1, 1.25, 0.6);
        booth.castShadow = true;
        group.add(booth);

        // Lifting toll arm
        const armPivot = new THREE.Group();
        armPivot.position.set(-2.1, 1.35, 1.3);
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(4.4, 0.16, 0.16),
          new THREE.MeshStandardMaterial({ color: '#e5a324', roughness: 0.4 })
        );
        arm.position.x = 2.1;
        armPivot.add(arm);
        group.add(armPivot);
        rig.tollArm = armPivot;

        // Floating Probability Dice Totem
        const totem = new THREE.Group();
        totem.position.set(0, 8.9, 3.4);
        const ico = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({
            color: '#f7faf8',
            metalness: 0.45,
            roughness: 0.2,
            emissive: '#b33d1e',
            emissiveIntensity: 0.16,
          })
        );
        ico.castShadow = true;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.7, 0.08, 10, 36),
          new THREE.MeshStandardMaterial({ color: '#e0a01c', metalness: 0.7, roughness: 0.25 })
        );
        totem.add(ico, ring);
        group.add(totem);
        rig.diceTotem = totem;

        rig.bossGroup = this.createBossCharacter(ep.accentHex, 'dice');
        rig.bossGroup.position.set(-1.3, 0.24, -0.5);
        group.add(rig.bossGroup);
      } else if (id === 'l0-tokens') {
        // WEST DOCKS: Maya's Harbour Crane + BPE Crates + Bobbing Cargo Barge
        const craneMat = new THREE.MeshStandardMaterial({ color: '#15663a', roughness: 0.45, metalness: 0.35 });
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.6, 0.9), craneMat);
        mast.position.set(-3.4, 3.8, -2.2);
        mast.castShadow = true;
        group.add(mast);

        const boomPivot = new THREE.Group();
        boomPivot.position.set(-3.4, 7.4, -2.2);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 0.55), craneMat);
        boom.position.x = 2.6;
        boom.castShadow = true;
        boomPivot.add(boom);

        const hookGroup = new THREE.Group();
        hookGroup.position.set(5.2, -1.6, 0);
        const cable = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 2.8, 6),
          new THREE.MeshStandardMaterial({ color: '#1e2c24' })
        );
        cable.position.y = 0.8;
        const hangingCrate = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 1.0, 1.3),
          new THREE.MeshStandardMaterial({ color: '#d4552f', roughness: 0.45 })
        );
        hangingCrate.position.y = -0.6;
        hangingCrate.castShadow = true;
        hookGroup.add(cable, hangingCrate);
        boomPivot.add(hookGroup);
        group.add(boomPivot);
        rig.craneBoom = boomPivot;
        rig.craneHook = hookGroup;

        // Stacked BPE Shipping Containers
        const crateColors = ['#15663a', '#e09a24', '#266987', '#c44b2b'];
        [
          [-3.2, 0.75, 2.2],
          [-3.2, 0.75, 0.6],
          [-3.2, 1.95, 1.4],
          [-1.5, 0.65, 2.9],
        ].forEach(([cx, cy, cz], i) => {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 1.15, 1.35),
            new THREE.MeshStandardMaterial({ color: crateColors[i % crateColors.length], roughness: 0.55 })
          );
          box.position.set(cx, cy, cz);
          box.castShadow = true;
          box.receiveShadow = true;
          group.add(box);
        });

        // Bobbing harbour barge just off the West pier
        const barge = new THREE.Group();
        barge.position.set(-12.5, -1.25, 0);
        const hull = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 0.85, 7.6),
          new THREE.MeshStandardMaterial({ color: '#2b3e36', roughness: 0.6 })
        );
        const c1 = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 1.4, 2.4),
          new THREE.MeshStandardMaterial({ color: '#b33d1e', roughness: 0.5 })
        );
        c1.position.set(0, 1.1, -1.4);
        const c2 = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 1.4, 2.4),
          new THREE.MeshStandardMaterial({ color: '#15663a', roughness: 0.5 })
        );
        c2.position.set(0, 1.1, 1.5);
        barge.add(hull, c1, c2);
        group.add(barge);
        rig.barge = barge;

        rig.bossGroup = this.createBossCharacter(ep.accentHex, 'scanner');
        rig.bossGroup.position.set(1.2, 0.24, -0.5);
        group.add(rig.bossGroup);
      } else if (id === 'l0-embeddings') {
        // EAST PIER: Kabir's Chai Kiosk + Swaying Lanterns + Floating Vector Islands
        const kiosk = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 2.2, 2.6),
          new THREE.MeshStandardMaterial({ color: '#efe7dc', roughness: 0.7 })
        );
        kiosk.position.set(3.2, 1.3, 1.6);
        kiosk.castShadow = true;
        group.add(kiosk);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(2.4, 1.15, 4),
          new THREE.MeshStandardMaterial({ color: '#1f5c7a', roughness: 0.5 })
        );
        roof.position.set(3.2, 2.95, 1.6);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        group.add(roof);

        // Glowing hanging lanterns
        rig.lanterns = [];
        const lanternMat = new THREE.MeshStandardMaterial({
          color: '#ffdf9c',
          emissive: '#f09c2b',
          emissiveIntensity: 0.9,
        });
        [
          [1.6, 3.0, 2.8],
          [1.6, 3.0, 0.4],
          [4.6, 3.0, 2.8],
        ].forEach(([lx, ly, lz]) => {
          const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), lanternMat);
          l.position.set(lx, ly, lz);
          group.add(l);
          rig.lanterns!.push(l);
        });

        // Floating Semantic Vector Islands orbiting above the pier
        rig.floatingIslands = [];
        const islandCols = ['#2a82a8', '#22965e', '#d68a1c', '#7b4cc2'];
        for (let i = 0; i < 4; i++) {
          const isl = new THREE.Group();
          const rock = new THREE.Mesh(
            new THREE.ConeGeometry(1.05, 1.5, 6),
            new THREE.MeshStandardMaterial({ color: '#d7e2dc', roughness: 0.7, flatShading: true })
          );
          rock.rotation.x = Math.PI;
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(1.05, 1.0, 0.28, 6),
            new THREE.MeshStandardMaterial({
              color: islandCols[i],
              emissive: islandCols[i],
              emissiveIntensity: 0.25,
              roughness: 0.45,
            })
          );
          cap.position.y = 0.85;
          isl.add(rock, cap);
          const ang = (i / 4) * Math.PI * 2;
          isl.position.set(3.6 + Math.cos(ang) * 3.1, 5.8 + (i % 2) * 0.9, -1.6 + Math.sin(ang) * 3.1);
          group.add(isl);
          rig.floatingIslands.push(isl);
        }

        // Translucent fog halo when locked
        const fogRing = new THREE.Mesh(
          new THREE.TorusGeometry(4.4, 0.75, 10, 32),
          new THREE.MeshStandardMaterial({
            color: '#eef5f2',
            transparent: true,
            opacity: 0.42,
            roughness: 1,
          })
        );
        fogRing.rotation.x = Math.PI / 2;
        fogRing.position.y = 1.1;
        group.add(fogRing);
        rig.fogRing = fogRing;

        rig.bossGroup = this.createBossCharacter(ep.accentHex, 'chai');
        rig.bossGroup.position.set(-1.1, 0.24, -0.5);
        group.add(rig.bossGroup);
      } else if (id === 'l0-context-window') {
        // NORTH PLAZA: Meera's Black Box Spire + 24 Sliding Context Ring Segments
        const spireBase = new THREE.Mesh(
          new THREE.BoxGeometry(4.8, 1.4, 4.8),
          new THREE.MeshStandardMaterial({ color: '#1b2722', metalness: 0.4, roughness: 0.4 })
        );
        spireBase.position.set(0, 0.8, -3.8);
        spireBase.castShadow = true;
        group.add(spireBase);

        const monolith = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 12.2, 3.2),
          new THREE.MeshStandardMaterial({
            color: '#17221d',
            metalness: 0.65,
            roughness: 0.22,
          })
        );
        monolith.position.set(0, 7.2, -3.8);
        monolith.castShadow = true;
        group.add(monolith);

        // 8 stacked glowing ring bands (visualizing 24 context slots in 3s)
        rig.contextRings = [];
        for (let r = 0; r < 8; r++) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(2.45, 0.12, 8, 24),
            new THREE.MeshStandardMaterial({
              color: '#8f5cd1',
              emissive: '#6c3fa0',
              emissiveIntensity: 0.55,
              metalness: 0.5,
              roughness: 0.25,
            })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(0, 2.4 + r * 1.32, -3.8);
          group.add(ring);
          rig.contextRings.push(ring);
        }

        rig.bossGroup = this.createBossCharacter(ep.accentHex, 'visor');
        rig.bossGroup.position.set(1.3, 0.24, 1.0);
        group.add(rig.bossGroup);
      }

      this.cityGroup.add(group);
      this.landmarks[id] = rig;
    });
  }

  private buildHorizonArchipelago() {
    // Distant endless islands representing Levels 1–5 + Frontier Drops ∞
    HORIZON_ISLANDS.forEach((isl, idx) => {
      const g = new THREE.Group();
      g.position.set(isl.pos[0], -1.2, isl.pos[2]);

      const rock = new THREE.Mesh(
        new THREE.CylinderGeometry(6.5, 8.2, 2.8, 12),
        new THREE.MeshStandardMaterial({ color: '#c4d4ce', roughness: 0.85, flatShading: true })
      );
      rock.position.y = 0.8;
      g.add(rock);

      const towerH = 6.5 + idx * 1.9;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, towerH, 3.4),
        new THREE.MeshStandardMaterial({ color: '#d9e5e0', roughness: 0.6 })
      );
      tower.position.y = 2.2 + towerH / 2;
      g.add(tower);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.9, 0),
        new THREE.MeshStandardMaterial({
          color: isl.accent,
          emissive: isl.accent,
          emissiveIntensity: 0.55,
        })
      );
      beacon.position.y = 2.2 + towerH + 1.8;
      beacon.name = `horizonBeacon_${idx}`;
      g.add(beacon);

      this.cityGroup.add(g);
    });
  }

  private buildAmbientDronesAndBuoys() {
    // Autonomous delivery drones orbiting the skyline
    for (let i = 0; i < 4; i++) {
      const drone = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.28, 0.6),
        new THREE.MeshStandardMaterial({ color: '#f4f8f6', roughness: 0.35 })
      );
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.1, 0.25),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#b33d1e' : '#15663a' })
      );
      const pod = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#45d48a', emissive: '#22b86d', emissiveIntensity: 0.8 })
      );
      pod.position.y = -0.2;
      drone.add(body, stripe, pod);
      this.cityGroup.add(drone);
      this.drones.push({
        mesh: drone,
        radius: 14 + i * 3.8,
        speed: 0.22 + i * 0.05,
        height: 8.5 + i * 1.4,
        phase: i * 1.57,
      });
    }

    // Harbour maritime buoys
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.35;
      const r = 34.5;
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.55, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#b33d1e' : '#f4f8f6', roughness: 0.5 })
      );
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#ffd26b', emissive: '#f0a61f', emissiveIntensity: 0.9 })
      );
      light.position.y = 0.65;
      buoy.add(base, light);
      buoy.position.set(Math.cos(ang) * r, -1.35, Math.sin(ang) * r);
      this.cityGroup.add(buoy);
      this.buoys.push({ mesh: buoy, phase: i * 0.9 });
    }
  }

  // ---------- PLAYER SCOOTER & ARENA RUNNER ----------

  private buildPlayerScooter() {
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.add(this.playerBody);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#f7faf8',
      roughness: 0.25,
      metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#1f2e26',
      roughness: 0.5,
      metalness: 0.3,
    });
    this.playerJacketMat = new THREE.MeshStandardMaterial({
      color: '#b33d1e',
      roughness: 0.42,
    });

    // Deck & scooter body
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 1.75), chassisMat);
    deck.position.set(0, 0.42, 0);
    deck.castShadow = true;
    this.playerBody.add(deck);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.34), chassisMat);
    nose.position.set(0, 0.92, 0.72);
    nose.rotation.x = -0.18;
    nose.castShadow = true;
    this.playerBody.add(nose);

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 8), trimMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.38, 0.64);
    this.playerBody.add(handlebar);

    const headlamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#fff8db', emissive: '#ffcf6e', emissiveIntensity: 1.0 })
    );
    headlamp.position.set(0, 1.15, 0.92);
    this.playerBody.add(headlamp);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1b2621', roughness: 0.85 });
    this.frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.frontWheel.position.set(0, 0.32, 0.7);
    this.frontWheel.castShadow = true;
    this.rearWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.rearWheel.position.set(0, 0.32, -0.68);
    this.rearWheel.castShadow = true;
    this.playerBody.add(this.frontWheel, this.rearWheel);

    // Stylized Rider
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.72), trimMat);
    seat.position.set(0, 0.65, -0.25);
    this.playerBody.add(seat);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.88, 10), this.playerJacketMat);
    torso.position.set(0, 1.22, -0.22);
    torso.rotation.x = 0.14;
    torso.castShadow = true;
    this.playerBody.add(torso);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 14, 14),
      new THREE.MeshStandardMaterial({ color: '#f7faf8', roughness: 0.22, metalness: 0.15 })
    );
    helmet.position.set(0, 1.9, -0.14);
    helmet.castShadow = true;
    this.playerBody.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.18, 0.24),
      new THREE.MeshStandardMaterial({ color: '#1b2c25', metalness: 0.75, roughness: 0.15 })
    );
    visor.position.set(0, 1.92, 0.12);
    this.playerBody.add(visor);

    this.cityGroup.add(this.playerGroup);
  }

  private buildArenaRunner() {
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.34, 0.68, 8, 12),
      this.playerJacketMat
    );
    body.position.y = 0.78;
    body.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 14),
      new THREE.MeshStandardMaterial({ color: '#f7faf8', roughness: 0.25 })
    );
    head.position.y = 1.48;
    head.castShadow = true;

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.15, 0.2),
      new THREE.MeshStandardMaterial({ color: '#15241d', metalness: 0.7, roughness: 0.2 })
    );
    visor.position.set(0, 1.5, -0.18);

    this.runnerGroup.add(body, head, visor);
  }

  // ---------- ARENA SETUP & LOGIC ----------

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
      this.runnerVel.y = 9.4;
      this.runnerOnGround = false;
      sfx.jump();
    }
  }

  // ---- ARENA 1: ESCAPE THE GLITCH BRIDGE (TEMPERATURE & SAMPLING) ----
  private setupBridgeArena() {
    this.bridgeTemp = 0.85;
    this.bridgeNextRowIdx = 0;
    this.bridgeCoins = 0;
    this.bridgeCollapseTimer = 0;
    this.bridgeGoalZ = -72;
    this.arenaStatus = 'Cross 18 tiles! Keep Temperature near 0.7–1.0 to avoid Loop Walls & Chaos Gaps.';
    this.arenaStatusTone = 'neutral';

    // Starting safety deck
    const startPad = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.6, 5.5),
      new THREE.MeshStandardMaterial({ color: '#e6eee9', roughness: 0.7 })
    );
    startPad.position.set(0, -0.3, 1.5);
    startPad.receiveShadow = true;
    this.arenaGroup.add(startPad);

    // Finish gate platform at z = -76
    const goalPad = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.6, 7),
      new THREE.MeshStandardMaterial({ color: '#15663a', roughness: 0.5 })
    );
    goalPad.position.set(0, -0.3, -76);
    goalPad.receiveShadow = true;
    this.arenaGroup.add(goalPad);

    const archMat = new THREE.MeshStandardMaterial({
      color: '#e5a324',
      emissive: '#c48312',
      emissiveIntensity: 0.35,
      metalness: 0.5,
      roughness: 0.3,
    });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.5, 0.6), archMat);
    postL.position.set(-3.4, 2.75, -75);
    const postR = postL.clone();
    postR.position.x = 3.4;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.75, 0.7), archMat);
    topBar.position.set(0, 5.5, -75);
    this.arenaGroup.add(postL, postR, topBar);

    // Pre-spawn initial 6 rows
    for (let i = 0; i < 6; i++) {
      this.spawnBridgeRow();
    }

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
      // TOO COLD (Greedy Loop): repeats center lane with a red LOOP WALL blocking!
      safeLane = 0;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.5, 3.2),
        new THREE.MeshStandardMaterial({ color: '#d7e3ee', roughness: 0.6 })
      );
      tile.position.set(0, -0.25, z);
      tile.receiveShadow = true;
      this.arenaGroup.add(tile);
      tiles.push(tile);

      // Side escape ledge so player isn't impossible-locked, but center has wall
      const sideX = idx % 2 === 0 ? -2.7 : 2.7;
      const side = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.5, 2.7),
        new THREE.MeshStandardMaterial({ color: '#c4d4ce', roughness: 0.7 })
      );
      side.position.set(sideX, -0.25, z);
      this.arenaGroup.add(side);
      tiles.push(side);

      loopWall = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.5, 0.55),
        new THREE.MeshStandardMaterial({ color: '#b33d1e', emissive: '#8f250b', emissiveIntensity: 0.3 })
      );
      loopWall.position.set(0, 1.25, z);
      loopWall.castShadow = true;
      this.arenaGroup.add(loopWall);
    } else if (t > 1.42) {
      // TOO HOT (Hallucination): tiny scattered erratic platform over the abyss
      safeLane = ((idx * 7 + 1) % 3) - 1;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.45, 2.35),
        new THREE.MeshStandardMaterial({ color: '#f2b89b', roughness: 0.6 })
      );
      tile.position.set(safeLane * 3.1, -0.25, z);
      tile.receiveShadow = true;
      this.arenaGroup.add(tile);
      tiles.push(tile);
    } else {
      // SWEET SPOT (0.32–1.42): smooth stepping stone + sibling lane + gold probability token
      const lanes = [-1, 0, 1];
      safeLane = Math.round(Math.sin(idx * 0.72));
      const secondary = safeLane === 0 ? (idx % 2 === 0 ? 1 : -1) : 0;
      [safeLane, secondary].forEach((ln, li) => {
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(2.55, 0.5, 3.35),
          new THREE.MeshStandardMaterial({
            color: li === 0 ? '#eef5f0' : '#dce7e1',
            roughness: 0.65,
          })
        );
        tile.position.set(ln * 2.75, -0.25, z);
        tile.receiveShadow = true;
        this.arenaGroup.add(tile);
        tiles.push(tile);
      });

      if (lanes.includes(safeLane)) {
        coin = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.4, 0),
          new THREE.MeshStandardMaterial({
            color: '#e5a324',
            emissive: '#c9860e',
            emissiveIntensity: 0.45,
            metalness: 0.6,
            roughness: 0.25,
          })
        );
        coin.position.set(safeLane * 2.75, 1.05, z);
        this.arenaGroup.add(coin);
      }
    }

    this.bridgeRows.push({ z, index: idx, safeLane, tiles, loopWall, coin });
  }

  private updateBridgeArena(dt: number) {
    // Temperature controls Q / E
    if (this.keys.has('KeyQ')) this.bridgeTemp = Math.max(0, this.bridgeTemp - dt * 0.9);
    if (this.keys.has('KeyE')) this.bridgeTemp = Math.min(2, this.bridgeTemp + dt * 0.9);

    // Move runner
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    this.runnerPos.x = THREE.MathUtils.clamp(this.runnerPos.x + mx * 7.6 * dt, -4.6, 4.6);
    this.runnerPos.z += mz * 8.4 * dt;

    // Gravity
    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    // Check ground support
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
        // Check loop wall collision
        if (row.loopWall && Math.abs(this.runnerPos.z - row.z) < 0.75 && Math.abs(this.runnerPos.x) < 1.3 && this.runnerPos.y < 2.2) {
          this.runnerPos.z = row.z + 0.85;
          this.arenaStatus = 'LOOP WALL! Temp is too low — press E or raise the dial above 0.4!';
          this.arenaStatusTone = 'warn';
        }
        // Coin pickup
        if (row.coin && !row.collected && this.runnerPos.distanceTo(row.coin.position) < 1.35) {
          row.collected = true;
          row.coin.visible = false;
          this.bridgeCoins++;
          this.spawnBurst(row.coin.position, '#e5a324', 10);
          sfx.good();
        }
      }
    }

    if (supported && this.runnerPos.y <= 0 && this.runnerVel.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    // Dynamically generate ahead
    while (this.bridgeNextRowIdx < 18 && -3.8 - this.bridgeNextRowIdx * 3.9 > this.runnerPos.z - 22) {
      this.spawnBridgeRow();
    }

    // Collapse rows behind player slowly
    this.bridgeCollapseTimer += dt;
    for (const row of this.bridgeRows) {
      if (row.coin && !row.collected) row.coin.rotation.y += dt * 3;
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

    // Dynamic feedback banner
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

    // Fell into abyss -> respawn on nearest solid row
    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      sfx.warn();
      const safeRow = this.bridgeRows.find((r) => !r.falling && r.z >= this.runnerPos.z - 2) || this.bridgeRows[0];
      if (safeRow && safeRow.tiles[0]) {
        this.runnerPos.set(safeRow.tiles[0].position.x, 1.5, safeRow.z);
      } else {
        this.runnerPos.set(0, 1.5, 1.5);
      }
      this.runnerVel.set(0, 0, 0);
      this.arenaStatus = 'Slipped off the bridge! Adjust Temperature and keep going!';
      this.arenaStatusTone = 'warn';
    }

    // Victory check
    if (this.runnerPos.z <= this.bridgeGoalZ) {
      this.finishArena(this.bridgeCoins * 120);
    }

    this.runnerGroup.position.copy(this.runnerPos);
    this.camPos.lerp(new THREE.Vector3(this.runnerPos.x * 0.45, 7.2, this.runnerPos.z + 10.5), 1 - Math.exp(-7 * dt));
    this.camLook.lerp(new THREE.Vector3(this.runnerPos.x * 0.3, 1.0, this.runnerPos.z - 7), 1 - Math.exp(-8 * dt));
  }

  // ---- ARENA 2: RAID AT THE BOX FACTORY (TOKENS & BPE) ----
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

    // Factory floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.5, 22),
      new THREE.MeshStandardMaterial({ color: '#e3ece6', roughness: 0.72 })
    );
    floor.position.set(0, -0.25, -2);
    floor.receiveShadow = true;
    this.arenaGroup.add(floor);

    // Conveyor belt center strip
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: '#33443c', roughness: 0.78 })
    );
    belt.position.set(0, 0.04, -2);
    belt.receiveShadow = true;
    this.arenaGroup.add(belt);

    // Sweeping red customs laser
    const laserMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 14.5, 10),
      new THREE.MeshStandardMaterial({
        color: '#e03a1e',
        emissive: '#e03a1e',
        emissiveIntensity: 0.9,
      })
    );
    laserMesh.rotation.z = Math.PI / 2;
    laserMesh.position.set(0, 0.55, -8);
    this.arenaGroup.add(laserMesh);
    this.factoryLasers.push({ mesh: laserMesh, z: -8, speed: 5.5, dir: 1 });

    this.runnerPos.set(0, 0, 6.2);
    this.camPos.set(0, 10.5, 16);
    this.camLook.set(0, 1.2, -2);
  }

  private spawnFactoryCrate() {
    const laneX = (Math.floor(Math.random() * 3) - 1) * 3.0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.0, 2.15),
      new THREE.MeshStandardMaterial({ color: '#c94c29', roughness: 0.5 })
    );
    mesh.position.set(laneX, 1.05, -11.2);
    mesh.castShadow = true;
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

    // 3 armored token boxes: [str] [aw] [berry]
    const strBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 2.1, 1.8),
      new THREE.MeshStandardMaterial({ color: '#455b50', roughness: 0.55 })
    );
    strBox.position.set(-2.3, 1.2, 0);
    const awBox = strBox.clone();
    awBox.position.set(2.3, 1.2, 0);

    const berryBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 2.5, 2.2),
      new THREE.MeshStandardMaterial({
        color: '#c4314b',
        emissive: '#8f192d',
        emissiveIntensity: 0.35,
        roughness: 0.35,
      })
    );
    berryBox.position.set(0, 1.4, 0.25);
    berryBox.name = 'berryShield';
    berryBox.castShadow = true;
    g.add(strBox, awBox, berryBox);

    // 3 hidden golden 'r' cores inside [berry]
    this.bossCores = [];
    for (let i = 0; i < 3; i++) {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({
          color: '#e5a324',
          emissive: '#d18a0c',
          emissiveIntensity: 0.65,
          metalness: 0.55,
          roughness: 0.2,
        })
      );
      core.visible = false;
      core.position.set((i - 1) * 2.1, 1.6, 0.5);
      g.add(core);
      this.bossCores.push({ mesh: core, hit: false, offsetAngle: (i / 3) * Math.PI * 2 });
    }

    this.bossMechGroup = g;
    this.arenaGroup.add(g);
    this.spawnBurst(new THREE.Vector3(0, 2, -6.5), '#c4314b', 22);
    sfx.warn();
  }

  private fireShrinkRay() {
    sfx.laser();
    const beamStart = this.runnerPos.clone().add(new THREE.Vector3(0, 1.1, -0.5));
    const beamEnd = beamStart.clone().add(new THREE.Vector3(0, 0, -15));

    // Visual emerald BPE ray
    const beamLen = 14;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, beamLen, 8),
      new THREE.MeshStandardMaterial({
        color: '#22b86d',
        emissive: '#159957',
        emissiveIntensity: 1.0,
      })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.set(beamStart.x, beamStart.y, beamStart.z - beamLen / 2);
    this.arenaGroup.add(beam);
    this.laserBeams.push({ mesh: beam, life: 0.14 });

    if (this.factoryPhase === 'crates') {
      // Find closest unshrunk crate aligned horizontally
      let hit: FactoryCrate | null = null;
      let bestZ = -999;
      for (const c of this.factoryCrates) {
        if (!c.shrunk && Math.abs(c.mesh.position.x - this.runnerPos.x) < 1.85 && c.mesh.position.z < this.runnerPos.z) {
          if (c.mesh.position.z > bestZ) {
            bestZ = c.mesh.position.z;
            hit = c;
          }
        }
      }
      if (hit) {
        hit.shrunk = true;
        hit.mesh.scale.set(0.48, 0.48, 0.48);
        hit.mesh.position.y = 0.52;
        (hit.mesh.material as THREE.MeshStandardMaterial).color.set('#15663a');
        this.factoryShrunk++;
        this.spawnBurst(hit.mesh.position, '#22b86d', 14);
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
        if (Math.abs(this.runnerPos.x - bossX) < 2.2) {
          this.bossShieldBroken = true;
          const shield = this.bossMechGroup.getObjectByName('berryShield');
          if (shield) shield.visible = false;
          this.bossCores.forEach((c) => (c.mesh.visible = true));
          this.spawnBurst(new THREE.Vector3(bossX, 1.5, -6.2), '#c4314b', 28);
          sfx.good();
          this.arenaStatus = 'CRACKED [berry #15717]! Now shoot all 3 hidden “r” cores!';
          this.arenaStatusTone = 'good';
        }
      } else {
        for (const core of this.bossCores) {
          if (core.hit) continue;
          const worldCore = new THREE.Vector3();
          core.mesh.getWorldPosition(worldCore);
          if (Math.abs(worldCore.x - this.runnerPos.x) < 1.55) {
            core.hit = true;
            core.mesh.visible = false;
            this.spawnBurst(worldCore, '#e5a324', 18);
            sfx.good();
            const remaining = this.bossCores.filter((c) => !c.hit).length;
            this.arenaStatus = remaining > 0 ? `Hit an “r” core! ${remaining} left inside “strawberry”!` : 'ALL 3 “r” CORES FOUND!';
            this.arenaStatusTone = 'good';
            if (remaining === 0) {
              this.finishArena(500);
            }
            break;
          }
        }
      }
    }
    void beamEnd;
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

    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;
    if (this.runnerPos.y <= 0) {
      this.runnerPos.y = 0;
      this.runnerVel.y = 0;
      this.runnerOnGround = true;
    }

    if (this.factoryHitCooldown > 0) this.factoryHitCooldown -= dt;

    // Update sweeping laser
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
        sfx.warn();
        this.arenaStatus = 'Zapped by customs scanner! Press Space to jump over red beams.';
        this.arenaStatusTone = 'warn';
      }
    }

    // Update beams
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
          c.mesh.position.y = 1.55 + Math.sin(this.arenaTime * 4 + c.offsetAngle) * 0.35;
        }
      });
    }

    this.runnerGroup.position.copy(this.runnerPos);
    this.camPos.lerp(new THREE.Vector3(this.runnerPos.x * 0.25, 10.2, 15.6), 1 - Math.exp(-6 * dt));
    this.camLook.lerp(new THREE.Vector3(0, 1.2, -2.5), 1 - Math.exp(-6 * dt));
  }

  // ---- ARENA 3: SKYWAY THROUGH THE FOG (EMBEDDINGS & COSINE SIMILARITY) ----
  private setupSkywayArena() {
    this.skyRows = [];
    this.skyCurrentRow = 0;
    this.skySafePos.set(0, 0, 5.5);
    this.arenaStatus = 'Leap onto the true Meaning Island! Watch Kabir’s Radar above.';
    this.arenaStatusTone = 'neutral';

    // Starting island
    const startIsl = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 2.4, 1.2, 8),
      new THREE.MeshStandardMaterial({ color: '#e6eee9', roughness: 0.7 })
    );
    startIsl.position.set(0, -0.6, 5.5);
    startIsl.receiveShadow = true;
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
          new THREE.CylinderGeometry(1.75, 1.25, 1.0, 7),
          new THREE.MeshStandardMaterial({
            color: opt.trap ? '#edd4cc' : '#dcebe4',
            roughness: 0.65,
            flatShading: true,
          })
        );
        mesh.position.set(x, -0.5, z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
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

    // Finish sanctuary island
    const finishIsl = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 2.5, 1.2, 8),
      new THREE.MeshStandardMaterial({ color: '#15663a', roughness: 0.5 })
    );
    finishIsl.position.set(0, -0.6, -34.5);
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

    this.runnerVel.y -= 22 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    let supported = false;
    // Start island
    if (Math.hypot(this.runnerPos.x, this.runnerPos.z - 5.5) < 3.25) supported = true;
    // Finish island
    if (Math.hypot(this.runnerPos.x, this.runnerPos.z + 34.5) < 3.5) {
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
        // Subtle hover bob
        p.mesh.position.y = -0.5 + Math.sin(this.arenaTime * 2.2 + p.x) * 0.08;

        const d = Math.hypot(this.runnerPos.x - p.x, this.runnerPos.z - p.z);
        if (d < 1.95 && this.runnerPos.y <= 0.25 && this.runnerPos.y >= -0.8) {
          if (p.correct) {
            supported = true;
            if (!row.cleared) {
              row.cleared = true;
              this.skyCurrentRow = Math.max(this.skyCurrentRow, row.rowIdx + 1);
              this.skySafePos.set(p.x, 0.2, p.z);
              (p.mesh.material as THREE.MeshStandardMaterial).color.set('#1f8a52');
              this.spawnBurst(new THREE.Vector3(p.x, 0.6, p.z), '#e5a324', 18);
              sfx.good();
              this.arenaStatus =
                this.skyCurrentRow < 5
                  ? `Lock-on! Cosine verified (${this.skyCurrentRow} / 5). Jump to the next island!`
                  : 'All 5 Meaning Matches verified! Leap onto the Emerald Finish Island!';
              this.arenaStatusTone = 'good';
            }
          } else {
            // Shatter wrong / trap island!
            p.broken = true;
            this.arenaMistakes++;
            this.spawnBurst(new THREE.Vector3(p.x, 0.2, p.z), '#b33d1e', 16);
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
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      sfx.warn();
      this.runnerPos.copy(this.skySafePos).add(new THREE.Vector3(0, 1.2, 0));
      this.runnerVel.set(0, 0, 0);
    }

    this.runnerGroup.position.copy(this.runnerPos);
    this.camPos.lerp(new THREE.Vector3(this.runnerPos.x * 0.4, 8.2, this.runnerPos.z + 10.2), 1 - Math.exp(-6 * dt));
    this.camLook.lerp(new THREE.Vector3(this.runnerPos.x * 0.3, 0.5, this.runnerPos.z - 6), 1 - Math.exp(-7 * dt));
  }

  // ---- ARENA 4: THE VANISHING FLOOR (CONTEXT WINDOW & KV CACHE) ----
  private setupVanishArena() {
    this.vanishTiles = [];
    this.vanishHasKey = false;
    this.vanishPadsHit = 0;
    this.vanishDropIndex = -1;
    this.vanishDropTimer = 0;
    this.vanishBoostTimer = 0;
    this.arenaStatus = 'Run through Key Gate 7492, stomp blue KV-Cache Save Pads, and beat the vanishing floor!';
    this.arenaStatusTone = 'neutral';

    // Key Gate 7492 at z = -3
    const gate = new THREE.Group();
    const gateMat = new THREE.MeshStandardMaterial({
      color: '#e5a324',
      emissive: '#c9860e',
      emissiveIntensity: 0.65,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 10, 28), gateMat);
    ring.position.set(0, 1.75, -3);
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
        new THREE.BoxGeometry(5.6, 0.55, 2.85),
        new THREE.MeshStandardMaterial({
          color: isSavePad ? '#2272a8' : inMiddle ? '#d8d4e6' : '#e6eee9',
          emissive: isSavePad ? '#145887' : '#000000',
          emissiveIntensity: isSavePad ? 0.45 : 0,
          roughness: 0.65,
        })
      );
      mesh.position.set(0, -0.28, z);
      mesh.receiveShadow = true;
      this.arenaGroup.add(mesh);
      this.vanishTiles.push({ mesh, idx: i, z, falling: false, fallVel: 0, isSavePad, used: false });
    }

    // Translucent "Lost in the Middle" haze veil
    const haze = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.2, 20),
      new THREE.MeshStandardMaterial({
        color: '#b7a9cf',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    haze.position.set(0, 2.0, 1.5 - 13.5 * 3.1);
    this.arenaGroup.add(haze);

    // Black Box Tower Elevator at the finish
    const elevator = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 7.5, 4.5),
      new THREE.MeshStandardMaterial({
        color: '#17221d',
        metalness: 0.55,
        roughness: 0.25,
      })
    );
    elevator.position.set(0, 3.4, 1.5 - 28.5 * 3.1);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.2, 0.2),
      new THREE.MeshStandardMaterial({
        color: '#22b86d',
        emissive: '#158f51',
        emissiveIntensity: 0.6,
      })
    );
    door.position.set(0, 2.1, 1.5 - 27.5 * 3.1);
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

    this.runnerVel.y -= 24 * dt;
    this.runnerPos.y += this.runnerVel.y * dt;

    // Pick up Key Code 7492
    if (!this.vanishHasKey && this.runnerPos.z < -2.3) {
      this.vanishHasKey = true;
      if (this.vanishKeyGate) this.vanishKeyGate.visible = false;
      this.spawnBurst(new THREE.Vector3(0, 1.5, -3), '#e5a324', 22);
      sfx.good();
      this.arenaStatus = 'LOCKED CODE 7492! Sprint — the 24-step floor is dropping behind you!';
      this.arenaStatusTone = 'good';
    }

    // Drop floor tiles progressively from the back (simulating sliding window eviction!)
    this.vanishDropTimer += dt;
    const dropInterval = 0.42;
    if (this.vanishDropTimer >= dropInterval && this.vanishDropIndex < 25) {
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
          (t.mesh.material as THREE.MeshStandardMaterial).color.set('#1f9d58');
          this.spawnBurst(new THREE.Vector3(0, 0.6, t.z), '#3bb2f6', 18);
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
    } else if (!supported) {
      this.runnerOnGround = false;
    }

    // Fell off the vanished floor
    if (this.runnerPos.y < -6.5) {
      this.arenaMistakes++;
      sfx.warn();
      const safeTile = this.vanishTiles.find((t) => !t.falling);
      if (safeTile) {
        this.runnerPos.set(0, 1.2, safeTile.z - 2.5);
      }
      this.runnerVel.set(0, 0, 0);
      this.arenaStatus = 'Evicted off the context tray! Sprint forward fast!';
      this.arenaStatusTone = 'warn';
    }

    // Reach Tower Elevator!
    if (this.runnerPos.z <= 1.5 - 26.8 * 3.1) {
      this.finishArena(this.vanishPadsHit * 180 + (this.vanishHasKey ? 200 : 0));
    }

    this.runnerGroup.position.copy(this.runnerPos);
    this.camPos.lerp(new THREE.Vector3(this.runnerPos.x * 0.3, 6.8, this.runnerPos.z + 10.2), 1 - Math.exp(-7 * dt));
    this.camLook.lerp(new THREE.Vector3(0, 1.2, this.runnerPos.z - 8), 1 - Math.exp(-8 * dt));
  }

  private finishArena(bonusScore: number) {
    if (this.arenaFinished || !this.activeArena) return;
    this.arenaFinished = true;
    sfx.badgeFanfare();
    this.spawnBurst(this.runnerPos.clone().add(new THREE.Vector3(0, 1.5, 0)), '#e5a324', 36);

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
    }, 650);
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

  // ---------- PARTICLES ----------

  private spawnBurst(origin: THREE.Vector3, colorHex: string, count = 16) {
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.4,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.8 + Math.random() * 4.2, Math.sin(ang) * spd);
      this.particleGroup.add(mesh);
      this.particles.push({ mesh, vel, life: 0.75 + Math.random() * 0.45, maxLife: 1.0, scale0: 0.8 + Math.random() * 0.7 });
    }
  }

  private spawnDust(origin: THREE.Vector3) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 6),
      new THREE.MeshStandardMaterial({ color: '#d7e2dc', roughness: 0.9, transparent: true, opacity: 0.7 })
    );
    mesh.position.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.16, (Math.random() - 0.5) * 0.3));
    this.particleGroup.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.85, (Math.random() - 0.5) * 0.6),
      life: 0.35,
      maxLife: 0.35,
      scale0: 0.9,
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
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.01, (p.life / p.maxLife) * p.scale0);
      p.mesh.scale.setScalar(s);
    }
  }

  // ---------- MAIN LOOP ----------

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    this.updateParticles(dt);

    if (this.mode === 'city') {
      this.updateCityWorld(dt, t);
      this.updateCityPlayer(dt);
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

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
  };

  private updateCityWorld(dt: number, t: number) {
    // Undulating harbour water
    const posAttr = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const wave = Math.sin(x * 0.09 + t * 1.15) * 0.22 + Math.cos(z * 0.08 + t * 0.9) * 0.18;
      posAttr.setY(i, this.waterBaseY[i] + wave);
    }
    posAttr.needsUpdate = true;

    // Central obelisk hover
    const ob = this.cityGroup.getObjectByName('centralObelisk');
    if (ob) {
      ob.rotation.y = t * 0.6;
      ob.position.y = 2.1 + Math.sin(t * 1.8) * 0.18;
    }

    // Swaying trees
    for (const tr of this.trees) {
      tr.mesh.rotation.z = Math.sin(t * 1.4 + tr.phase) * 0.025;
    }

    // Bobbing harbour buoys
    for (const b of this.buoys) {
      b.mesh.position.y = -1.35 + Math.sin(t * 1.9 + b.phase) * 0.14;
      b.mesh.rotation.z = Math.cos(t * 1.5 + b.phase) * 0.08;
    }

    // Autonomous skyline drones
    for (const d of this.drones) {
      const ang = t * d.speed + d.phase;
      const nx = Math.cos(ang) * d.radius;
      const nz = Math.sin(ang) * d.radius;
      d.mesh.position.set(nx, d.height + Math.sin(t * 2 + d.phase) * 0.35, nz);
      d.mesh.rotation.y = -ang;
    }

    // District landmark & boss animations
    for (const id of EPISODE_ORDER) {
      const rig = this.landmarks[id];
      if (!rig) continue;

      rig.beacon.rotation.y = t * 1.6;
      rig.beacon.position.y = 4.6 + Math.sin(t * 2.4) * 0.25;

      // Boss idle breathing & gentle head turn toward player
      rig.bossGroup.position.y = 0.24 + Math.sin(t * 2.6 + EPISODES[id].number) * 0.04;
      const bossWorld = new THREE.Vector3();
      rig.bossGroup.getWorldPosition(bossWorld);
      if (bossWorld.distanceTo(this.playerPos) < 10) {
        const dx = this.playerPos.x - bossWorld.x;
        const dz = this.playerPos.z - bossWorld.z;
        const targetYaw = Math.atan2(dx, dz);
        rig.bossGroup.rotation.y = THREE.MathUtils.lerp(rig.bossGroup.rotation.y, targetYaw, 1 - Math.exp(-5 * dt));
      }

      if (rig.diceTotem) {
        if (rig.unlocked) {
          rig.diceTotem.rotation.y += dt * 1.1;
          rig.diceTotem.rotation.x = Math.sin(t * 0.9) * 0.25;
          rig.diceTotem.position.y = 9.2 + Math.sin(t * 2) * 0.28;
        } else {
          // Glitched stutter spin when locked
          rig.diceTotem.rotation.y = Math.floor(t * 4) * 0.35;
        }
      }
      if (rig.tollArm) {
        const targetZ = rig.unlocked ? Math.PI * 0.42 : 0;
        rig.tollArm.rotation.z = THREE.MathUtils.lerp(rig.tollArm.rotation.z, targetZ, 1 - Math.exp(-4 * dt));
      }
      if (rig.craneBoom && rig.craneHook) {
        rig.craneBoom.rotation.y = Math.sin(t * (rig.unlocked ? 0.55 : 0.18)) * 0.45;
        rig.craneHook.position.y = -1.6 + Math.sin(t * 1.3) * 0.65;
      }
      if (rig.barge) {
        rig.barge.position.y = -1.25 + Math.sin(t * 1.4) * 0.18;
        rig.barge.rotation.z = Math.cos(t * 1.1) * 0.035;
      }
      if (rig.floatingIslands) {
        rig.floatingIslands.forEach((isl, idx) => {
          isl.position.y = (rig.unlocked ? 6.4 : 5.4) + Math.sin(t * 1.6 + idx * 1.5) * 0.35;
          isl.rotation.y += dt * (rig.unlocked ? 0.45 : 0.15);
        });
      }
      if (rig.lanterns) {
        rig.lanterns.forEach((l, idx) => {
          l.position.x += Math.sin(t * 2 + idx) * 0.0015;
        });
      }
      if (rig.contextRings) {
        rig.contextRings.forEach((ring, idx) => {
          ring.rotation.z = t * (rig.unlocked ? 0.9 : 0.3) * (idx % 2 === 0 ? 1 : -1);
          const scale = rig.unlocked ? 1 + Math.sin(t * 2.2 - idx * 0.5) * 0.06 : 1;
          ring.scale.setScalar(scale);
        });
      }
    }
  }

  private updateCityPlayer(dt: number) {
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
      // Rotate movement relative to camera yaw offset
      const raw = new THREE.Vector3(inputX, 0, inputZ).normalize();
      raw.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.camYawOffset);
      moveDir.copy(raw);
    } else if (this.navTarget) {
      const toTarget = this.navTarget.clone().sub(this.playerPos);
      toTarget.y = 0;
      if (toTarget.length() < 0.65) {
        this.navTarget = null;
      } else {
        moveDir.copy(toTarget.normalize());
      }
    }

    const maxSpeed = 11.2;
    const targetVel = moveDir.multiplyScalar(maxSpeed);
    this.playerVel.lerp(targetVel, 1 - Math.exp(-9 * dt));
    this.playerPos.addScaledVector(this.playerVel, dt);

    // Keep smoothly on main island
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

      // Physical lean into turns
      this.playerBody.rotation.z = THREE.MathUtils.lerp(
        this.playerBody.rotation.z,
        THREE.MathUtils.clamp(-diff * 0.45, -0.28, 0.28),
        1 - Math.exp(-10 * dt)
      );

      this.frontWheel.rotation.x += speed * dt * 2.4;
      this.rearWheel.rotation.x += speed * dt * 2.4;

      this.dustTimer += dt;
      if (this.dustTimer > 0.14 && this.playerJumpY < 0.1) {
        this.dustTimer = 0;
        this.spawnDust(this.playerPos);
      }
    } else {
      this.playerBody.rotation.z = THREE.MathUtils.lerp(this.playerBody.rotation.z, 0, 1 - Math.exp(-8 * dt));
    }

    // Playful scooter hop
    if (this.playerJumpY > 0 || this.playerJumpVy > 0) {
      this.playerJumpVy -= 22 * dt;
      this.playerJumpY += this.playerJumpVy * dt;
      if (this.playerJumpY <= 0) {
        this.playerJumpY = 0;
        this.playerJumpVy = 0;
      }
    }

    this.playerGroup.position.set(this.playerPos.x, this.playerJumpY, this.playerPos.z);
    this.playerGroup.rotation.y = this.playerYaw;

    // Proximity detection to the 4 district bosses
    let nearest: EpisodeId | null = null;
    let bestDist = 7.4;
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

    // Smooth damped architectural third-person follow camera
    const camDist = 17.5 * this.camZoom;
    const camHeight = 13.5 * this.camZoom;
    const desiredCam = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.camYawOffset) * camDist,
      camHeight,
      this.playerPos.z + Math.cos(this.camYawOffset) * camDist
    );
    this.camPos.lerp(desiredCam, 1 - Math.exp(-5.5 * dt));
    const desiredLook = new THREE.Vector3(this.playerPos.x, 1.4, this.playerPos.z - 1.2);
    this.camLook.lerp(desiredLook, 1 - Math.exp(-6.5 * dt));
  }

  private emitWorldPins() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pins: WorldPinProjection[] = [];

    const projectPoint = (v: THREE.Vector3) => {
      const p = v.clone().project(this.camera);
      const visible = p.z < 1 && p.x > -1.05 && p.x < 1.05 && p.y > -1.05 && p.y < 1.05;
      return {
        x: (p.x * 0.5 + 0.5) * w,
        y: (-p.y * 0.5 + 0.5) * h,
        visible,
      };
    };

    for (const id of EPISODE_ORDER) {
      const ep = EPISODES[id];
      const [wx, , wz] = ep.worldPos;
      const pt = projectPoint(new THREE.Vector3(wx, 5.8, wz));
      pins.push({
        id,
        label: ep.bossName,
        sublabel: ep.districtName,
        x: pt.x,
        y: pt.y,
        visible: pt.visible,
        unlocked: this.unlockedSet.has(id),
        isNext: this.nextEpisodeId === id && !this.unlockedSet.has(id),
        isNear: this.nearEpisode === id,
        kind: 'episode',
        stepsDone: this.progressCounts[id] || 0,
      });
    }

    HORIZON_ISLANDS.forEach((isl) => {
      const pt = projectPoint(new THREE.Vector3(isl.pos[0], isl.pos[1] + 7.2, isl.pos[2]));
      pins.push({
        id: isl.id,
        label: isl.name,
        sublabel: isl.sublabel,
        x: pt.x,
        y: pt.y,
        visible: pt.visible,
        unlocked: false,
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
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.inputLocked) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag !== 'input' && activeTag !== 'textarea') {
        e.preventDefault();
      }
    }
    this.keys.add(e.code);

    if (e.code === 'Space') {
      if (this.mode === 'city' && this.playerJumpY <= 0.01) {
        this.playerJumpVy = 8.0;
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
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist < 6 && this.mode === 'city' && !this.inputLocked) {
      // Click-to-ride on ground plane
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        if (Math.hypot(hit.x, hit.z) < 26) {
          this.navTarget = hit;
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'city' || this.inputLocked) return;
    this.camZoom = THREE.MathUtils.clamp(this.camZoom + e.deltaY * 0.0006, 0.72, 1.55);
  };
}
