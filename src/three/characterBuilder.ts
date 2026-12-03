import * as THREE from 'three';
import type { CelArtPalette, FaceVariant } from './celMaterials';

export interface HeroRiderRig {
  root: THREE.Group;
  body: THREE.Group;
  jacketMat: THREE.MeshToonMaterial;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  scarfTailL: THREE.Object3D;
  scarfTailR: THREE.Object3D;
  pennant: THREE.Object3D;
  exhaustL: THREE.Vector3;
  exhaustR: THREE.Vector3;
}

export interface ArenaRunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  scarfTail: THREE.Object3D;
}

export interface BossCharacterRig {
  group: THREE.Group;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  floatingProp?: THREE.Object3D;
  scarfTail?: THREE.Object3D;
}

function buildStylizedWheel(art: CelArtPalette, radius = 0.36): THREE.Group {
  const g = new THREE.Group();

  // Chunky tire
  const tireGeo = new THREE.TorusGeometry(radius * 0.78, radius * 0.28, 10, 20);
  tireGeo.rotateY(Math.PI / 2);
  const tire = art.outline(new THREE.Mesh(tireGeo, art.toon('#1b2b3d')), 1.06);
  tire.castShadow = true;
  g.add(tire);

  // Cream whitewall ring
  const wallGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.21, 16);
  wallGeo.rotateZ(Math.PI / 2);
  const wall = new THREE.Mesh(wallGeo, art.toon('#fff5dc'));
  g.add(wall);

  // Sun-gold hubcap + cross spokes so wheel spin is super readable!
  const hubGeo = new THREE.CylinderGeometry(radius * 0.38, radius * 0.38, 0.25, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, art.toon('#f4b829'));
  g.add(hub);

  const spokeMat = art.toon('#152538');
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, radius * 1.15, 0.055), spokeMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    g.add(spoke);
  }

  return g;
}

function buildExpressiveHead(
  art: CelArtPalette,
  variant: FaceVariant,
  hairColor: string,
  opts?: { hat?: 'heroCap' | 'helmet' | 'none'; hatMat?: THREE.Material; ponytail?: boolean; glasses?: boolean }
): THREE.Group {
  const headGrp = new THREE.Group();

  // Sculpted Wind Waker head with expressive face texture rotated so front faces +Z
  const faceMat = art.toon('#ffffff', { map: art.getFaceTexture(variant) });
  const skull = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.37, 18, 16), faceMat), 1.065);
  skull.scale.set(1.0, 1.05, 0.96);
  skull.rotation.y = -Math.PI / 2;
  skull.castShadow = true;
  headGrp.add(skull);

  // Sculpted stylized ears!
  const skinCol =
    variant === 'hero'
      ? '#f6c79c'
      : variant === 'rajan'
        ? '#df9d6c'
        : variant === 'maya'
          ? '#e8ad7e'
          : variant === 'kabir'
            ? '#d99666'
            : '#eec098';
  const earMat = art.toon(skinCol);
  [-1, 1].forEach((side) => {
    const ear = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 6), earMat), 1.08);
    ear.position.set(side * 0.37, 0.0, -0.02);
    ear.rotation.z = -side * (Math.PI * 0.46);
    ear.rotation.y = side * 0.22;
    headGrp.add(ear);
  });

  // Layered Wind Waker swept hair bangs + sideburns
  const hairMat = art.toon(hairColor);
  const bangConfigs = [
    { x: -0.22, y: 0.22, z: 0.24, rx: 0.45, rz: 0.38, s: 0.95 },
    { x: 0.0, y: 0.28, z: 0.27, rx: 0.52, rz: -0.08, s: 1.05 },
    { x: 0.22, y: 0.22, z: 0.24, rx: 0.45, rz: -0.38, s: 0.92 },
    // Side hair locks framing the cheeks
    { x: -0.32, y: 0.06, z: 0.14, rx: 0.15, rz: 0.22, s: 0.85 },
    { x: 0.32, y: 0.06, z: 0.14, rx: 0.15, rz: -0.22, s: 0.85 },
  ];
  bangConfigs.forEach((b) => {
    const tuft = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.11 * b.s, 0.32 * b.s, 6), hairMat), 1.07);
    tuft.position.set(b.x, b.y, b.z);
    tuft.rotation.set(b.rx, 0, b.rz);
    headGrp.add(tuft);
  });

  // Back hair crown
  const backHair = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.385, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat), 1.05);
  backHair.position.set(0, 0.06, -0.05);
  backHair.rotation.x = -0.35;
  headGrp.add(backHair);

  // Character-specific headwear
  if (opts?.hat === 'heroCap' && opts.hatMat) {
    // Classic Wind Waker long drooping adventure cap with golden cuff band
    const cuff = art.outline(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.075, 8, 20), art.toon('#f4b829')), 1.07);
    cuff.rotation.x = Math.PI / 2 + 0.25;
    cuff.position.set(0, 0.24, -0.02);
    headGrp.add(cuff);

    const capMain = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.88, 9), opts.hatMat), 1.06);
    capMain.position.set(0, 0.42, -0.32);
    capMain.rotation.x = -0.82;
    capMain.castShadow = true;
    headGrp.add(capMain);

    const capTip = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 7), opts.hatMat), 1.07);
    capTip.position.set(0, 0.22, -0.78);
    capTip.rotation.x = -1.68;
    headGrp.add(capTip);

    const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), art.toon('#ffd24c'));
    tassel.position.set(0, 0.16, -1.0);
    headGrp.add(tassel);
  } else if (opts?.hat === 'helmet') {
    // Maya's yellow dockyard helmet + brass welding goggles!
    const helm = art.outline(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        art.toon('#f4b829')
      ),
      1.055
    );
    helm.position.set(0, 0.08, 0);
    headGrp.add(helm);

    const brim = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.46, 0.07, 16), art.toon('#e59d14')), 1.05);
    brim.position.set(0, 0.1, 0.06);
    headGrp.add(brim);

    // Brass goggles resting on helmet brow
    [-0.14, 0.14].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.032, 8, 16), art.toon('#c97e1c'));
      rim.position.set(gx, 0.26, 0.36);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.085, 12),
        art.toon('#7ce8ff', { emissive: '#34b8eb', emissiveIntensity: 0.45 })
      );
      lens.position.set(gx, 0.26, 0.37);
      headGrp.add(rim, lens);
    });
  }

  if (opts?.ponytail) {
    const pony = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.56, 7), hairMat), 1.07);
    pony.position.set(0, -0.05, -0.46);
    pony.rotation.x = -2.25;
    headGrp.add(pony);
  }

  return headGrp;
}

/** Sculpted Wind Waker Hero + Sea-Drifter Vespa-Skiff Vehicle */
export function buildHeroAndSkiff(art: CelArtPalette, accentHex: string): HeroRiderRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const jacketMat = art.toon(accentHex);
  const hullCream = art.toon('#fff5dc');
  const hullRed = art.toon('#e2542b');
  const seaTeal = art.toon('#1274b8');
  const brassMat = art.toon('#f4b829');
  const darkMetal = art.toon('#1d3045');
  const woodMat = art.toon('#8f5427', { map: art.woodPlankTex });
  const leatherMat = art.toon('#5e3219');

  // ===== 1. SCULPTED WIND-WAKER "SEA-DRIFTER" SCOOTER VEHICLE =====
  // Curved boat-like scooter deck & rear fender (crafted multi-part silhouette)
  const lowerHull = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 1.92), woodMat), 1.05);
  lowerHull.position.set(0, 0.38, 0.04);
  lowerHull.castShadow = true;
  body.add(lowerHull);

  // Curved Italian-scooter rear cowling shell (rounded bulbous tail!)
  const rearShell = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), hullCream), 1.045);
  rearShell.scale.set(0.95, 0.72, 1.42);
  rearShell.position.set(0, 0.58, -0.42);
  rearShell.castShadow = true;
  body.add(rearShell);

  // Decorative coral-red racing stripe wrapping the rear cowling
  const rearBand = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.96), hullRed);
  rearBand.position.set(0, 0.62, -0.44);
  body.add(rearBand);

  // Twin side leather saddlebags with brass clasps!
  [-0.56, 0.56].forEach((sx) => {
    const bag = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.52), leatherMat), 1.06);
    bag.position.set(sx, 0.58, -0.46);
    bag.castShadow = true;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.09, 0.1), brassMat);
    clasp.position.set(sx, 0.64, -0.46);
    body.add(bag, clasp);
  });

  // Sculpted curved front leg-shield apron (tapered prow like King of Red Lions!)
  const frontShield = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.08, 12), hullCream), 1.05);
  frontShield.scale.set(1.1, 1.0, 0.62);
  frontShield.position.set(0, 0.88, 0.72);
  frontShield.rotation.x = -0.22;
  frontShield.castShadow = true;
  body.add(frontShield);

  // Coral-red prow trim & brass wave emblem on the nose
  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.92, 0.14), hullRed);
  noseStripe.position.set(0, 0.88, 0.94);
  noseStripe.rotation.x = -0.22;
  const prowCrest = art.outline(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), brassMat), 1.08);
  prowCrest.scale.set(0.8, 1.25, 0.6);
  prowCrest.position.set(0, 0.72, 1.06);
  body.add(noseStripe, prowCrest);

  // Curved front fender over front wheel
  const frontFender = art.outline(
    new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hullRed),
    1.055
  );
  frontFender.scale.set(0.74, 0.65, 1.28);
  frontFender.position.set(0, 0.45, 0.86);
  body.add(frontFender);

  // Classic round brass headlamp with glowing lens + tiny translucent windscreen
  const lampBezel = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 14), brassMat), 1.06);
  lampBezel.rotation.x = Math.PI / 2;
  lampBezel.position.set(0, 1.32, 0.84);
  const lampGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 12),
    art.toon('#fff7bf', { emissive: '#ffbf2b', emissiveIntensity: 1.45 })
  );
  lampGlass.scale.set(1, 1, 0.45);
  lampGlass.position.set(0, 1.32, 0.96);
  body.add(lampBezel, lampGlass);

  const windscreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.34, 0.06),
    art.toon('#9ce8ff', { transparent: true, opacity: 0.55 })
  );
  windscreen.position.set(0, 1.58, 0.76);
  windscreen.rotation.x = -0.35;
  body.add(windscreen);

  // Handlebars, rubber grips, & brass wing mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.18, 8), darkMetal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.38, 0.58);
  body.add(bar);

  [-0.56, 0.56].forEach((gx) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.24, 8), leatherMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(gx, 1.38, 0.58);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6), brassMat);
    stem.position.set(gx * 0.78, 1.52, 0.6);
    const mirror = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), brassMat), 1.08);
    mirror.scale.set(1.15, 0.9, 0.35);
    mirror.position.set(gx * 0.84, 1.66, 0.6);
    body.add(grip, stem, mirror);
  });

  // Twin brass exhaust pipes at the rear!
  [-0.36, 0.36].forEach((ex) => {
    const pipe = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.65, 8), brassMat), 1.07);
    pipe.rotation.x = Math.PI / 2 + 0.16;
    pipe.position.set(ex, 0.38, -1.1);
    body.add(pipe);
  });

  // Tail bamboo mast + fluttering Wind Waker sail-pennant
  const mast = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.65, 6), woodMat), 1.08);
  mast.position.set(-0.32, 1.42, -1.04);
  mast.rotation.x = -0.14;
  body.add(mast);

  const pennant = new THREE.Group();
  pennant.position.set(-0.32, 2.08, -1.16);
  const flagA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.65), brassMat);
  flagA.position.set(0, 0, -0.32);
  const flagB = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 4), hullRed);
  flagB.rotation.x = -Math.PI / 2;
  flagB.position.set(0, 0, -0.82);
  pennant.add(flagA, flagB);
  body.add(pennant);

  // Quilted leather scooter seat
  const seat = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.88), leatherMat), 1.05);
  seat.position.set(0, 0.88, -0.26);
  body.add(seat);

  // Chunky spoked whitewall wheels
  const frontWheel = buildStylizedWheel(art, 0.36);
  frontWheel.position.set(0, 0.36, 0.86);
  const rearWheel = buildStylizedWheel(art, 0.38);
  rearWheel.position.set(0, 0.38, -0.8);
  body.add(frontWheel, rearWheel);

  // ===== 2. EXPRESSIVE WIND WAKER CAPTAIN RIDER =====
  const rider = new THREE.Group();
  rider.position.set(0, 0.88, -0.2);
  body.add(rider);

  // Flared adventure tunic + dark trousers + cuffed boots resting on deck!
  const tunic = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.84, 12), jacketMat), 1.06);
  tunic.position.set(0, 0.44, 0.02);
  tunic.rotation.x = 0.14;
  tunic.castShadow = true;
  rider.add(tunic);

  // Adventurer leather belt + shiny brass buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.39, 0.14, 12), leatherMat);
  belt.position.set(0, 0.26, 0.02);
  belt.rotation.x = 0.14;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), brassMat);
  buckle.position.set(0, 0.26, 0.39);
  rider.add(belt, buckle);

  // Seated legs & cuffed leather boots resting cleanly on the footboards
  [-0.26, 0.26].forEach((lx) => {
    const leg = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 6, 8), seaTeal), 1.07);
    leg.position.set(lx, -0.14, 0.24);
    leg.rotation.x = -0.65;
    const boot = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.34), leatherMat), 1.07);
    boot.position.set(lx, -0.34, 0.46);
    rider.add(leg, boot);
  });

  // Expressive arms reaching forward to grip the scooter handlebars!
  [-1, 1].forEach((side) => {
    const arm = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.44, 6, 8), jacketMat), 1.07);
    arm.position.set(side * 0.38, 0.64, 0.36);
    arm.rotation.set(1.18, 0, side * 0.22);
    const glove = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), leatherMat), 1.08);
    glove.position.set(side * 0.48, 0.52, 0.72);
    rider.add(arm, glove);
  });

  // Hero Sea-Chart backpack with rolled parchment scroll sticking out!
  const pack = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.26), leatherMat), 1.06);
  pack.position.set(0, 0.54, -0.34);
  pack.rotation.x = 0.14;
  const scroll = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 10), hullCream), 1.07);
  scroll.rotation.z = Math.PI / 2 + 0.18;
  scroll.position.set(0, 0.84, -0.34);
  rider.add(pack, scroll);

  // Flowing golden-amber adventure scarf around neck with twin fluttering tails!
  const scarfCollar = art.outline(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 8, 18), brassMat), 1.06);
  scarfCollar.rotation.x = Math.PI / 2 + 0.15;
  scarfCollar.position.set(0, 0.86, 0.04);
  rider.add(scarfCollar);

  const scarfTailL = new THREE.Group();
  scarfTailL.position.set(-0.14, 0.84, -0.2);
  const tailMeshL = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.68), brassMat), 1.06);
  tailMeshL.position.set(0, 0, -0.32);
  scarfTailL.add(tailMeshL);
  rider.add(scarfTailL);

  const scarfTailR = new THREE.Group();
  scarfTailR.position.set(0.12, 0.82, -0.22);
  const tailMeshR = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.54), hullRed), 1.06);
  tailMeshR.position.set(0, 0, -0.26);
  scarfTailR.add(tailMeshR);
  rider.add(scarfTailR);

  // Expressive Hero Head with sandy-gold hair & Wind Waker pointed cap
  const head = buildExpressiveHead(art, 'hero', '#d99a36', { hat: 'heroCap', hatMat: jacketMat });
  head.position.set(0, 1.24, 0.08);
  rider.add(head);

  return {
    root,
    body,
    jacketMat,
    frontWheel,
    rearWheel,
    scarfTailL,
    scarfTailR,
    pennant,
    exhaustL: new THREE.Vector3(-0.36, 0.38, -1.45),
    exhaustR: new THREE.Vector3(0.36, 0.38, -1.45),
  };
}

/** Expressive articulated Hero Runner for the 4 playable 3D skill tests */
export function buildArenaRunnerRig(art: CelArtPalette, jacketMat: THREE.MeshToonMaterial): ArenaRunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const leatherMat = art.toon('#5e3219');
  const pantsMat = art.toon('#1274b8');
  const brassMat = art.toon('#f4b829');

  // Legs with boot cuffs (articulated at hip)
  const legL = new THREE.Group();
  legL.position.set(-0.18, 0.66, 0);
  const thighL = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 8), pantsMat), 1.07);
  thighL.position.y = -0.24;
  const bootL = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.34), leatherMat), 1.07);
  bootL.position.set(0, -0.52, -0.06);
  legL.add(thighL, bootL);

  const legR = legL.clone();
  legR.position.x = 0.18;
  body.add(legL, legR);

  // Flared hero tunic + belt + buckle
  const tunic = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 0.78, 12), jacketMat), 1.06);
  tunic.position.y = 0.98;
  tunic.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.13, 12), leatherMat);
  belt.position.y = 0.82;
  body.add(tunic, belt);

  // Articulated swinging arms
  const armL = new THREE.Group();
  armL.position.set(-0.36, 1.24, 0);
  const sleeveL = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 6, 8), jacketMat), 1.07);
  sleeveL.position.y = -0.22;
  const handL = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), leatherMat), 1.08);
  handL.position.y = -0.46;
  armL.add(sleeveL, handL);

  const armR = armL.clone();
  armR.position.x = 0.36;
  body.add(armL, armR);

  // Fluttering scarf tail (faces -Z in arena runner direction, so tail trails +Z)
  const scarfTail = new THREE.Group();
  scarfTail.position.set(0, 1.32, 0.24);
  const tailM = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.65), brassMat), 1.06);
  tailM.position.z = 0.3;
  scarfTail.add(tailM);
  body.add(scarfTail);

  // Hero head facing forward (-Z in arena courses!)
  const head = buildExpressiveHead(art, 'hero', '#d99a36', { hat: 'heroCap', hatMat: jacketMat });
  head.position.y = 1.66;
  head.rotation.y = Math.PI;
  body.add(head);

  return { root, body, armL, armR, legL, legR, scarfTail };
}

/** Build each of the 4 iconic District Bosses with unique sculpted outfits, faces & props */
export function buildBossCharacter(
  art: CelArtPalette,
  who: 'rajan' | 'maya' | 'kabir' | 'meera',
  accentHex: string
): BossCharacterRig {
  const group = new THREE.Group();
  const coatMat = art.toon(accentHex);
  const darkPants = art.toon('#1b2e42');
  const bootMat = art.toon('#472a18');
  const goldMat = art.toon('#f4b829');
  const creamMat = art.toon('#fff5dc');

  // Sturdy legs & boots
  [-0.22, 0.22].forEach((lx) => {
    const leg = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 6, 8), darkPants), 1.07);
    leg.position.set(lx, 0.48, 0);
    leg.castShadow = true;
    const boot = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.38), bootMat), 1.07);
    boot.position.set(lx, 0.14, 0.06);
    group.add(leg, boot);
  });

  // Sculpted flared coat/tunic torso
  const torso = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 1.12, 12), coatMat), 1.06);
  torso.position.y = 1.24;
  torso.castShadow = true;
  group.add(torso);

  // Belt + decorative lapel/collar per boss
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.43, 0.14, 12), art.toon('#24384f'));
  belt.position.y = 1.02;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.08), goldMat);
  buckle.position.set(0, 1.02, 0.42);
  group.add(belt, buckle);

  // Articulated arms
  const armL = new THREE.Group();
  armL.position.set(-0.44, 1.66, 0);
  const sleeveL = art.outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.48, 6, 8), coatMat), 1.07);
  sleeveL.position.y = -0.26;
  const handL = art.outline(new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), art.toon('#e8b288')), 1.08);
  handL.position.y = -0.54;
  armL.add(sleeveL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.44, 1.66, 0);
  const sleeveR = sleeveL.clone();
  const handR = handL.clone();
  armR.add(sleeveR, handR);
  group.add(armL, armR);

  let floatingProp: THREE.Object3D | undefined;
  let scarfTail: THREE.Object3D | undefined;
  let head: THREE.Group;

  if (who === 'rajan') {
    // Rajan "Two-Dice": Upturned gold-trimmed gambler collar + floating spinning dotted casino dice!
    const collar = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.24, 10, 1, true), goldMat), 1.06);
    collar.position.y = 1.82;
    group.add(collar);

    armR.rotation.x = -0.85;
    armR.rotation.z = -0.25;

    const diceOrbit = new THREE.Group();
    diceOrbit.position.set(0.68, 1.85, 0.48);
    const die1 = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), art.toon('#ffffff', { map: art.dieTex })), 1.07);
    die1.position.set(-0.18, 0.16, 0);
    const die2 = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), art.toon('#ffffff', { map: art.dieTex })), 1.07);
    die2.position.set(0.24, -0.14, 0.12);
    diceOrbit.add(die1, die2);
    group.add(diceOrbit);
    floatingProp = diceOrbit;

    head = buildExpressiveHead(art, 'rajan', '#1c2430');
  } else if (who === 'maya') {
    // Maya "The Chopper": Yellow hard-hat with goggles, ponytail, tool vest & BPE Shrink Ray!
    const vestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.72), goldMat);
    vestStripe.position.y = 1.48;
    group.add(vestStripe);

    armR.rotation.x = -0.7;
    // BPE Shrink Ray tool in her right hand
    const rayGun = new THREE.Group();
    rayGun.position.set(0, -0.52, 0.22);
    const gunBody = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.56), art.toon('#283c52')), 1.07);
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.22, 8),
      art.toon('#2ef08e', { emissive: '#14cf70', emissiveIntensity: 1.1 })
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = 0.34;
    rayGun.add(gunBody, nozzle);
    armR.add(rayGun);

    head = buildExpressiveHead(art, 'maya', '#2e1d16', { hat: 'helmet', ponytail: true });
  } else if (who === 'kabir') {
    // Kabir "The Ghost": Billowing saffron scarf, white blindfold, holding a steaming chai kulhad!
    const scarf = art.outline(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 18), art.toon('#f4b829')), 1.06);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.78;
    group.add(scarf);

    const tailGrp = new THREE.Group();
    tailGrp.position.set(-0.22, 1.72, -0.26);
    const tailM = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.85), art.toon('#f4b829')), 1.06);
    tailM.position.z = -0.4;
    tailGrp.add(tailM);
    group.add(tailGrp);
    scarfTail = tailGrp;

    armL.rotation.x = -0.82;
    const cup = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.24, 10), art.toon('#c75f32')), 1.07);
    cup.position.set(0, -0.52, 0.14);
    const steam = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      art.toon('#ffffff', { transparent: true, opacity: 0.72 })
    );
    steam.position.set(0, -0.32, 0.14);
    armL.add(cup, steam);
    floatingProp = steam;

    head = buildExpressiveHead(art, 'kabir', '#1a202c');
  } else {
    // Meera "24-Seconds": Glowing AR visor + orbiting miniature context-window ring around her forearm!
    const collar = art.outline(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.09, 8, 16), creamMat), 1.06);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.78;
    group.add(collar);

    armL.rotation.x = -0.78;
    const holoOrbit = new THREE.Group();
    holoOrbit.position.set(-0.56, 1.74, 0.45);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.045, 8, 20),
      art.toon('#b98aff', { emissive: '#8847eb', emissiveIntensity: 1.25 })
    );
    ring.rotation.x = Math.PI / 2;
    holoOrbit.add(ring);
    for (let i = 0; i < 4; i++) {
      const note = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.03),
        art.toon(i === 0 ? '#ffd24c' : '#fff5dc', { emissive: i === 0 ? '#ffaa14' : '#000000', emissiveIntensity: i === 0 ? 0.9 : 0 })
      );
      const ang = (i / 4) * Math.PI * 2;
      note.position.set(Math.cos(ang) * 0.34, 0.08, Math.sin(ang) * 0.34);
      holoOrbit.add(note);
    }
    group.add(holoOrbit);
    floatingProp = holoOrbit;

    head = buildExpressiveHead(art, 'meera', '#2b1945');
    // Glowing translucent purple AR visor wrapping her eyes
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.14, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      art.toon('#c294ff', { emissive: '#8d4df0', emissiveIntensity: 1.15, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    visor.position.set(0, 0.02, 0.02);
    head.add(visor);
  }

  head.position.y = 2.22;
  group.add(head);

  return { group, head, armL, armR, floatingProp, scarfTail };
}
