import * as THREE from 'three';
import type { CelArtPalette } from './celMaterials';

export interface CoastalVillageRefs {
  trees: { mesh: THREE.Object3D; phase: number }[];
  boats: { mesh: THREE.Object3D; baseY: number; phase: number }[];
  bunting: THREE.Object3D[];
}

/** Handcrafted Windfall-style Mediterranean cottage with chimney, timber beams, shutters, flower boxes & striped awning */
export function buildWindfallCottage(
  art: CelArtPalette,
  bw: number,
  bh: number,
  bd: number,
  roofColor: string,
  useTerracottaRoof: boolean
): THREE.Group {
  const house = new THREE.Group();
  const trimMat = art.toon('#6e4425', { map: art.woodPlankTex });
  const plasterMat = art.toon('#fff6df', { map: art.plasterTex });
  const windowMat = art.toon('#ffec99', { emissive: '#ffbe30', emissiveIntensity: 0.75 });
  const shutterMat = art.toon(roofColor === '#d9532f' ? '#1274b8' : '#e2542b');

  // Stone foundation plinth
  const plinth = art.outline(new THREE.Mesh(new THREE.BoxGeometry(bw + 0.22, 0.48, bd + 0.22), art.toon('#c4ab82')), 1.03);
  plinth.position.y = 0.24;
  plinth.receiveShadow = true;
  house.add(plinth);

  // Warm plaster walls
  const body = art.outline(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), plasterMat), 1.035);
  body.position.y = 0.42 + bh / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  house.add(body);

  // Corner timber beams for authentic Windfall Island half-timber detail!
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, bh + 0.08, 0.2), trimMat);
      post.position.set(sx * (bw / 2 - 0.04), 0.42 + bh / 2, sz * (bd / 2 - 0.04));
      house.add(post);
    });
  });

  // Pitched hipped terracotta / emerald roof with eaves overhang
  const roof = art.outline(
    new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(bw, bd) * 0.88, 1.95, 4),
      art.toon(roofColor, { map: useTerracottaRoof ? art.roofTex : undefined })
    ),
    1.045
  );
  roof.position.y = 0.42 + bh + 0.94;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);

  // Little stone chimney sticking through the roof
  const chimney = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.4, 0.55), art.toon('#d8c4a0')), 1.06);
  chimney.position.set(bw * 0.24, 0.42 + bh + 1.15, -bd * 0.16);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.68), art.toon('#6e4425'));
  chimCap.position.set(bw * 0.24, 0.42 + bh + 1.88, -bd * 0.16);
  house.add(chimney, chimCap);

  // Arched wooden front door + brass doorknob + striped shop awning!
  const door = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.4, 0.14), trimMat), 1.05);
  door.position.set(0, 1.12, bd / 2 + 0.04);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), art.toon('#f4b829'));
  knob.position.set(0.26, 1.1, bd / 2 + 0.14);
  house.add(door, knob);

  const awning = art.outline(
    new THREE.Mesh(
      new THREE.BoxGeometry(bw * 0.86, 0.12, 0.86),
      art.toon('#ffffff', { map: useTerracottaRoof ? art.awningCoralTex : art.awningBlueTex })
    ),
    1.04
  );
  awning.position.set(0, 1.98, bd / 2 + 0.36);
  awning.rotation.x = 0.34;
  awning.castShadow = true;
  house.add(awning);

  // Warm windows with open wooden shutters + bright flower window boxes
  [-bw * 0.29, bw * 0.29].forEach((wx) => {
    const wy = 0.42 + bh * 0.68;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.12), windowMat);
    win.position.set(wx, wy, bd / 2 + 0.03);

    const shutL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.08), shutterMat);
    shutL.position.set(wx - 0.42, wy, bd / 2 + 0.04);
    const shutR = shutL.clone();
    shutR.position.x = wx + 0.42;

    const planter = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.26), trimMat);
    planter.position.set(wx, wy - 0.4, bd / 2 + 0.12);

    // Colorful blooms in planter box
    const bloomCols = ['#ff5940', '#ffd24c', '#ff85b3'];
    for (let f = -1; f <= 1; f++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), art.toon(bloomCols[f + 1]));
      fl.position.set(wx + f * 0.22, wy - 0.26, bd / 2 + 0.14);
      house.add(fl);
    }
    house.add(win, shutL, shutR, planter);
  });

  return house;
}

/** Market stall with striped cloth canopy, crates, barrels & colorful produce/token spheres */
export function buildMarketStall(art: CelArtPalette, coralTheme: boolean): THREE.Group {
  const g = new THREE.Group();
  const wood = art.toon('#8c5328', { map: art.woodPlankTex });

  // Counter & corner posts
  const counter = art.outline(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.92, 1.25), wood), 1.04);
  counter.position.y = 0.46;
  counter.castShadow = true;
  g.add(counter);

  [
    [-1.12, -0.52],
    [1.12, -0.52],
    [-1.12, 0.52],
    [1.12, 0.52],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.25, 6), wood);
    post.position.set(px, 1.12, pz);
    g.add(post);
  });

  // Striped market canopy roof
  const canopy = art.outline(
    new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 0.14, 1.68),
      art.toon('#ffffff', { map: coralTheme ? art.awningCoralTex : art.awningBlueTex })
    ),
    1.04
  );
  canopy.position.set(0, 2.28, 0.05);
  canopy.rotation.x = 0.2;
  canopy.castShadow = true;
  g.add(canopy);

  // Goods displayed on the wooden counter (barrels, glowing token gems, clay jars!)
  const fruitCols = coralTheme ? ['#ff6442', '#ffd24c', '#36c76b'] : ['#4ac5ff', '#f4b829', '#a97bff'];
  for (let i = 0; i < 6; i++) {
    const item = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), art.toon(fruitCols[i % 3]));
    item.position.set(-0.75 + i * 0.3, 1.04, (i % 2) * 0.22 - 0.1);
    g.add(item);
  }

  // Barrel & crate beside the stall
  const barrel = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.78, 10), wood), 1.06);
  barrel.position.set(1.62, 0.39, 0.12);
  barrel.castShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 14), art.toon('#24384f'));
  band.rotation.x = Math.PI / 2;
  band.position.set(1.62, 0.56, 0.12);
  g.add(barrel, band);

  return g;
}

/** Wooden harbour dock jutting out over the turquoise sea + moored red-sailed Wind Waker boat */
export function buildHarbourPierAndBoat(
  art: CelArtPalette,
  x: number,
  z: number,
  rotY: number
): { pier: THREE.Group; boat: THREE.Group } {
  const pier = new THREE.Group();
  pier.position.set(x, -0.1, z);
  pier.rotation.y = rotY;

  const wood = art.toon('#9c6233', { map: art.woodPlankTex });
  const deck = art.outline(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 8.6), wood), 1.03);
  deck.position.set(0, 0, 3.8);
  deck.receiveShadow = true;
  pier.add(deck);

  // Wooden pilings dipping down into the waves
  [-1.4, 1.4].forEach((px) => {
    [1.2, 4.4, 7.6].forEach((pz) => {
      const piling = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 8), art.toon('#6b3f1e')), 1.06);
      piling.position.set(px, -0.75, pz);
      pier.add(piling);
    });
  });

  // Glowing pier lantern post at the tip
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 7), art.toon('#24384f'));
  post.position.set(1.3, 1.4, 7.7);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    art.toon('#fff6be', { emissive: '#ffbe2b', emissiveIntensity: 1.4 })
  );
  bulb.position.set(1.3, 2.8, 7.7);
  pier.add(post, bulb);

  // Stylized Wind Waker sailboat moored right beside the pier
  const boat = new THREE.Group();
  boat.position.set(-3.2, -1.25, 5.2);

  const hull = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.72, 4.4, 8), art.toon('#e2542b')), 1.045);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.0, 1.0, 0.65);
  hull.castShadow = true;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 6, 16), art.toon('#f4b829'));
  trim.rotation.x = Math.PI / 2;
  trim.scale.set(0.95, 1.9, 1);
  trim.position.y = 0.34;

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.8, 7), wood);
  mast.position.y = 2.4;
  const sail = art.outline(
    new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.75, 0.1), art.toon('#fff5dc')),
    1.03
  );
  sail.position.set(0, 2.75, 0.14);
  const sailStripe = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.56, 0.13), art.toon('#1274b8'));
  sailStripe.position.set(0, 2.75, 0.15);

  boat.add(hull, trim, mast, sail, sailStripe);
  pier.add(boat);

  return { pier, boat };
}

/** Stylized coastal swirl tree with mossy rocks & berry bushes */
export function buildWindWakerTree(art: CelArtPalette): THREE.Group {
  const g = new THREE.Group();
  const trunk = art.outline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 1.8, 8), art.toon('#7d502d')), 1.07);
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  g.add(trunk);

  const leafColors = ['#29a350', '#41bf5c', '#6ad96c'];
  const puffs = [
    { x: 0, y: 2.2, z: 0, r: 1.2 },
    { x: 0.68, y: 2.55, z: 0.28, r: 0.78 },
    { x: -0.64, y: 2.6, z: -0.26, r: 0.74 },
    { x: 0.1, y: 3.12, z: -0.06, r: 0.7 },
  ];
  puffs.forEach((p, i) => {
    const crown = art.outline(new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 1), art.toon(leafColors[i % 3])), 1.055);
    crown.position.set(p.x, p.y, p.z);
    crown.castShadow = true;
    g.add(crown);
  });
  return g;
}

/** Curved tropical Outset Island palm with coconuts */
export function buildIslandPalm(art: CelArtPalette): THREE.Group {
  const g = new THREE.Group();
  const segMat = art.toon('#8f5d32');
  for (let i = 0; i < 5; i++) {
    const seg = art.outline(
      new THREE.Mesh(new THREE.CylinderGeometry(0.15 - i * 0.015, 0.21 - i * 0.015, 0.82, 7), segMat),
      1.07
    );
    seg.position.set(i * 0.16, 0.4 + i * 0.72, 0);
    seg.rotation.z = -0.14 - i * 0.045;
    seg.castShadow = true;
    g.add(seg);
  }
  // Coconuts tucked under fronds
  const cocoMat = art.toon('#5e3819');
  for (let c = 0; c < 3; c++) {
    const ang = (c / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), cocoMat);
    coco.position.set(0.68 + Math.cos(ang) * 0.2, 3.45, Math.sin(ang) * 0.2);
    g.add(coco);
  }
  const frondMat = art.toon('#34b85e');
  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const frond = art.outline(new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.05, 5), frondMat), 1.05);
    frond.position.set(0.68 + Math.cos(ang) * 0.85, 3.68, Math.sin(ang) * 0.85);
    frond.rotation.z = -Math.PI * 0.44;
    frond.rotation.y = -ang;
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}

/** Festive coastal triangular bunting string stretched between two points */
export function buildFestiveBunting(
  art: CelArtPalette,
  p1: THREE.Vector3,
  p2: THREE.Vector3
): THREE.Group {
  const g = new THREE.Group();
  const cols = ['#e2542b', '#f4b829', '#1274b8', '#199a62', '#fff5dc'];
  const count = 9;
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const pos = new THREE.Vector3().lerpVectors(p1, p2, t);
    // Natural gravity sag curve
    pos.y -= Math.sin(t * Math.PI) * 0.72;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 3), art.toon(cols[i % cols.length]));
    flag.position.copy(pos);
    flag.rotation.x = Math.PI;
    g.add(flag);
  }
  return g;
}

/** Decorative island boulders + berry bushes + crates cluster */
export function buildIslandDecorCluster(art: CelArtPalette): THREE.Group {
  const g = new THREE.Group();
  const rockMat = art.toon('#c2ab86');
  const rock1 = art.outline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), rockMat), 1.06);
  rock1.scale.set(1.2, 0.75, 1.0);
  rock1.position.set(0, 0.3, 0);
  const rock2 = art.outline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), rockMat), 1.06);
  rock2.position.set(0.55, 0.22, 0.25);

  const bush = art.outline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), art.toon('#34b55c')), 1.06);
  bush.position.set(-0.55, 0.42, 0.35);

  const crate = art.outline(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), art.toon('#ffffff', { map: art.crateTex })), 1.06);
  crate.position.set(0.22, 0.34, -0.62);
  crate.rotation.y = 0.35;

  g.add(rock1, rock2, bush, crate);
  return g;
}
