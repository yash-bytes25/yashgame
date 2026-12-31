import * as THREE from 'three';
import {
  createRingTextures,
  createScoreboardTexture,
  ScoreboardTextureController,
} from '../textures/proceduralTextures';
import { GraphicsQuality } from '../types';

export const RING_SURFACE_Y = 0.92;
export const RING_HALF_SIZE = 3.05; // 6.1m x 6.1m regulation ring
export const RING_PLAYABLE_HALF = 2.62; // fighters stay inside ropes

export interface ArenaHandles {
  group: THREE.Group;
  scoreboard: ScoreboardTextureController;
  keyLight: THREE.DirectionalLight;
  triggerRopeBounce: (side: 'north' | 'south' | 'east' | 'west', strength: number) => void;
  update: (dt: number, elapsed: number, crowdExcitement: number) => void;
  setQuality: (q: GraphicsQuality, isSoftwareGl: boolean) => void;
  dispose: () => void;
}

export function buildBoxingArena(maxAnisotropy: number, isSoftwareGl: boolean): ArenaHandles {
  const group = new THREE.Group();
  const ringTex = createRingTextures(maxAnisotropy);
  const scoreboard = createScoreboardTexture(maxAnisotropy);
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // 1. Arena Floor (dark polished concrete extending to horizon fog)
  const floorGeo = trackGeo(new THREE.CircleGeometry(42, 48));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0c0e13,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Elevated Ring Platform Deck & Apron
  const deckGeo = trackGeo(new THREE.BoxGeometry(RING_HALF_SIZE * 2 + 1.0, RING_SURFACE_Y, RING_HALF_SIZE * 2 + 1.0));
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: ringTex.apronColor,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const underDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const deckMesh = new THREE.Mesh(deckGeo, [
    apronMat,
    apronMat,
    underDeckMat,
    underDeckMat,
    apronMat,
    apronMat,
  ]);
  deckMesh.position.y = RING_SURFACE_Y / 2 - 0.02;
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  group.add(deckMesh);

  // Top padded canvas surface (offset +0.02 on Y to prevent Z-fighting)
  const canvasGeo = trackGeo(new THREE.BoxGeometry(RING_HALF_SIZE * 2 + 0.96, 0.04, RING_HALF_SIZE * 2 + 0.96));
  const canvasMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: ringTex.canvasColor,
      bumpMap: ringTex.canvasBump,
      bumpScale: 0.012,
      roughnessMap: ringTex.canvasRoughness,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const canvasTop = new THREE.Mesh(canvasGeo, canvasMat);
  canvasTop.position.y = RING_SURFACE_Y - 0.02;
  canvasTop.receiveShadow = true;
  group.add(canvasTop);

  // Dark canvas border skirt lip
  const edgeTrimGeo = trackGeo(new THREE.BoxGeometry(RING_HALF_SIZE * 2 + 1.04, 0.06, RING_HALF_SIZE * 2 + 1.04));
  const edgeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e26,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );
  const edgeTrim = new THREE.Mesh(edgeTrimGeo, edgeTrimMat);
  edgeTrim.position.y = RING_SURFACE_Y - 0.05;
  group.add(edgeTrim);

  // 3. Corner Posts, Turnbuckles & Padded Corner Cushions
  const postRadius = 0.085;
  const postHeight = 1.56;
  const postGeo = trackGeo(new THREE.CylinderGeometry(postRadius, postRadius * 1.08, postHeight, 18));
  const postFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 0.08, 18));
  const postCapGeo = trackGeo(new THREE.SphereGeometry(postRadius * 1.05, 16, 12));
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb9bfc8,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222630,
      roughness: 0.38,
      metalness: 0.78,
    }),
  );

  const cornerCoords: Array<{
    x: number;
    z: number;
    padMat: THREE.MeshStandardMaterial;
    rotY: number;
  }> = [
    {
      x: -RING_HALF_SIZE,
      z: RING_HALF_SIZE,
      padMat: trackMat(new THREE.MeshStandardMaterial({ map: ringTex.cornerRed, roughness: 0.42, metalness: 0.08 })),
      rotY: Math.PI / 4,
    },
    {
      x: RING_HALF_SIZE,
      z: -RING_HALF_SIZE,
      padMat: trackMat(new THREE.MeshStandardMaterial({ map: ringTex.cornerBlue, roughness: 0.42, metalness: 0.08 })),
      rotY: -Math.PI * 0.75,
    },
    {
      x: -RING_HALF_SIZE,
      z: -RING_HALF_SIZE,
      padMat: trackMat(new THREE.MeshStandardMaterial({ map: ringTex.cornerWhite, roughness: 0.46, metalness: 0.05 })),
      rotY: Math.PI * 0.75,
    },
    {
      x: RING_HALF_SIZE,
      z: RING_HALF_SIZE,
      padMat: trackMat(new THREE.MeshStandardMaterial({ map: ringTex.cornerWhite, roughness: 0.46, metalness: 0.05 })),
      rotY: -Math.PI / 4,
    },
  ];

  const padGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.08, 16));
  const turnbuckleGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10));
  turnbuckleGeo.rotateZ(Math.PI / 2);

  const ropeHeights = [0.34, 0.64, 0.94, 1.24];
  const ropeColors = [0x1c4da1, 0xe8e5dd, 0xe8e5dd, 0xb8241d];

  for (const c of cornerCoords) {
    const postGroup = new THREE.Group();
    postGroup.position.set(c.x, RING_SURFACE_Y, c.z);

    const post = new THREE.Mesh(postGeo, darkMetalMat);
    post.position.y = postHeight / 2;
    post.castShadow = true;
    post.receiveShadow = true;
    postGroup.add(post);

    const flange = new THREE.Mesh(postFlangeGeo, metalMat);
    flange.position.y = 0.04;
    postGroup.add(flange);

    const cap = new THREE.Mesh(postCapGeo, metalMat);
    cap.position.y = postHeight;
    postGroup.add(cap);

    // Padded corner cushion facing ring center
    const offset = 0.18;
    const dx = -Math.sign(c.x) * offset;
    const dz = -Math.sign(c.z) * offset;
    const pad = new THREE.Mesh(padGeo, c.padMat);
    pad.position.set(dx, 0.78, dz);
    pad.rotation.y = c.rotY;
    pad.castShadow = true;
    postGroup.add(pad);

    // Metallic turnbuckles
    for (const ry of ropeHeights) {
      const tb1 = new THREE.Mesh(turnbuckleGeo, metalMat);
      tb1.position.set(-Math.sign(c.x) * 0.11, ry, 0);
      postGroup.add(tb1);

      const tb2 = new THREE.Mesh(turnbuckleGeo, metalMat);
      tb2.position.set(0, ry, -Math.sign(c.z) * 0.11);
      tb2.rotation.y = Math.PI / 2;
      postGroup.add(tb2);
    }

    group.add(postGroup);
  }

  // 4. Four Taut Tensioned Ring Ropes per side (with elastic bounce state)
  const ropeSpan = RING_HALF_SIZE * 2 - 0.36;
  const ropeGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, ropeSpan, 12, 1));
  ropeGeo.rotateZ(Math.PI / 2);

  const ropeMaterials = ropeColors.map((col) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.45,
        metalness: 0.05,
      }),
    ),
  );

  const sideGroups: Record<'north' | 'south' | 'east' | 'west', THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  const ropeImpulse: Record<'north' | 'south' | 'east' | 'west', number> = {
    north: 0,
    south: 0,
    east: 0,
    west: 0,
  };

  sideGroups.north.position.set(0, RING_SURFACE_Y, -RING_HALF_SIZE);
  sideGroups.south.position.set(0, RING_SURFACE_Y, RING_HALF_SIZE);
  sideGroups.east.position.set(RING_HALF_SIZE, RING_SURFACE_Y, 0);
  sideGroups.east.rotation.y = Math.PI / 2;
  sideGroups.west.position.set(-RING_HALF_SIZE, RING_SURFACE_Y, 0);
  sideGroups.west.rotation.y = Math.PI / 2;

  const sideNames: Array<'north' | 'south' | 'east' | 'west'> = ['north', 'south', 'east', 'west'];
  for (const side of sideNames) {
    for (let i = 0; i < ropeHeights.length; i++) {
      const rope = new THREE.Mesh(ropeGeo, ropeMaterials[i]);
      rope.position.y = ropeHeights[i];
      rope.castShadow = true;
      sideGroups[side].add(rope);
    }
    group.add(sideGroups[side]);
  }

  // Rope separator straps at 1/3 and 2/3 along each side
  const strapGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.96, 0.052));
  const strapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.72, metalness: 0.02 }),
  );
  for (const side of sideNames) {
    for (const sx of [-1.25, 1.25]) {
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.position.set(sx, 0.79, 0);
      sideGroups[side].add(strap);
    }
  }

  // 5. Corner Steps & Ringside Stools / Buckets
  const stepMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2f39, roughness: 0.55, metalness: 0.45 }));
  const makeSteps = (x: number, z: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.rotation.y = rotY;
    for (let i = 0; i < 3; i++) {
      const tread = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.24, 0.32)), stepMat);
      tread.position.set(0, 0.12 + i * 0.24, 0.62 - i * 0.28);
      tread.castShadow = true;
      tread.receiveShadow = true;
      sg.add(tread);
    }
    group.add(sg);
  };
  makeSteps(-RING_HALF_SIZE - 0.55, RING_HALF_SIZE + 0.55, -Math.PI * 0.75);
  makeSteps(RING_HALF_SIZE + 0.55, -RING_HALF_SIZE - 0.55, Math.PI / 4);

  // Corner buckets outside ring corners
  const bucketGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.125, 0.34, 14));
  const redBucket = new THREE.Mesh(
    bucketGeo,
    trackMat(new THREE.MeshStandardMaterial({ color: 0xa4221a, roughness: 0.36, metalness: 0.1 })),
  );
  redBucket.position.set(-RING_HALF_SIZE - 0.72, 0.17, RING_HALF_SIZE - 0.25);
  group.add(redBucket);

  const blueBucket = new THREE.Mesh(
    bucketGeo,
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1c4587, roughness: 0.36, metalness: 0.1 })),
  );
  blueBucket.position.set(RING_HALF_SIZE + 0.72, 0.17, -RING_HALF_SIZE + 0.25);
  group.add(blueBucket);

  // Ringside judges' tables
  const tableGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.76, 0.65));
  const tableMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.78, metalness: 0.12 }));
  const tableClothPositions: Array<[number, number, number]> = [
    [0, 0.38, -RING_HALF_SIZE - 1.5],
    [RING_HALF_SIZE + 1.5, 0.38, 0],
    [-RING_HALF_SIZE - 1.5, 0.38, 0],
  ];
  tableClothPositions.forEach(([x, y, z], idx) => {
    const t = new THREE.Mesh(tableGeo, tableMat);
    t.position.set(x, y, z);
    if (idx > 0) t.rotation.y = Math.PI / 2;
    group.add(t);
  });

  // 6. Overhead Steel Lighting Truss & Championship Jumbotron Scoreboard
  const trussGroup = new THREE.Group();
  trussGroup.position.y = 6.9;

  const trussBeamGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.32, 0.32));
  const trussMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.35, metalness: 0.85 }));
  const lampBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.4, metalness: 0.7 }));
  const lampGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      emissive: 0xfff0d4,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    }),
  );

  for (const offset of [-3.4, 3.4]) {
    const b1 = new THREE.Mesh(trussBeamGeo, trussMat);
    b1.position.z = offset;
    trussGroup.add(b1);

    const b2 = new THREE.Mesh(trussBeamGeo, trussMat);
    b2.rotation.y = Math.PI / 2;
    b2.position.x = offset;
    trussGroup.add(b2);
  }

  // Overhead floodlight fixtures aimed toward ring center
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.16, 0.42));
  const lampLensGeo = trackGeo(new THREE.PlaneGeometry(0.58, 0.32));
  lampLensGeo.rotateX(Math.PI / 2);

  for (const lx of [-2.1, -0.7, 0.7, 2.1]) {
    for (const lz of [-2.6, 2.6]) {
      const fixture = new THREE.Group();
      fixture.position.set(lx, -0.22, lz);
      fixture.lookAt(0, 1.0, 0);
      fixture.add(new THREE.Mesh(lampGeo, lampBodyMat));
      const lens = new THREE.Mesh(lampLensGeo, lampGlowMat);
      lens.position.y = -0.09;
      fixture.add(lens);
      trussGroup.add(fixture);
    }
  }

  // Suspended 4-sided Championship Scoreboard above truss
  const sbGroup = new THREE.Group();
  sbGroup.position.y = 1.6;
  const sbFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 1.18, 4.4)),
    darkMetalMat,
  );
  sbGroup.add(sbFrame);
  const sbScreenGeo = trackGeo(new THREE.PlaneGeometry(4.1, 1.02));
  const sbScreenMat = trackMat(
    new THREE.MeshBasicMaterial({ map: scoreboard.texture }),
  );
  const sbFaces: Array<{ pos: [number, number, number]; rotY: number }> = [
    { pos: [0, 0, 2.21], rotY: 0 },
    { pos: [0, 0, -2.21], rotY: Math.PI },
    { pos: [2.21, 0, 0], rotY: Math.PI / 2 },
    { pos: [-2.21, 0, 0], rotY: -Math.PI / 2 },
  ];
  for (const f of sbFaces) {
    const face = new THREE.Mesh(sbScreenGeo, sbScreenMat);
    face.position.set(...f.pos);
    face.rotation.y = f.rotY;
    sbGroup.add(face);
  }
  trussGroup.add(sbGroup);

  // Subtle volumetric light cone wash from overhead rig (soft, non-blocking)
  const coneGeo = trackGeo(new THREE.CylinderGeometry(2.6, 5.1, 6.6, 28, 1, true));
  const coneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe9c8,
      transparent: true,
      opacity: 0.032,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.y = -3.35;
  trussGroup.add(cone);

  group.add(trussGroup);

  // 7. Tiered Circular Arena Seating Bowl + Instanced Cheering Spectators
  const bowlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10131a,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );

  for (let tier = 0; tier < 5; tier++) {
    const innerR = 7.4 + tier * 2.1;
    const outerR = innerR + 2.25;
    const tierH = 0.72 + tier * 0.68;
    const ringGeo = trackGeo(new THREE.CylinderGeometry(outerR, innerR, tierH, 40, 1, false));
    const stepMesh = new THREE.Mesh(ringGeo, bowlMat);
    stepMesh.position.y = tierH / 2 - 0.1;
    stepMesh.receiveShadow = true;
    group.add(stepMesh);
  }

  // Spectator silhouettes using InstancedMesh (low draw calls, high atmosphere)
  const spectatorGeo = trackGeo(new THREE.CapsuleGeometry(0.18, 0.36, 4, 8));
  const spectatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const spectatorCount = 320;
  const spectators = new THREE.InstancedMesh(spectatorGeo, spectatorMat, spectatorCount);
  spectators.frustumCulled = false;

  const specBaseData: Array<{
    x: number;
    y: number;
    z: number;
    phase: number;
    scale: number;
    rotY: number;
  }> = [];

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const shirtPalette = [
    0x1b2230, 0x2a2f3d, 0x382022, 0x1d2d3d, 0x2e2924, 0x451c1a, 0x1b304d, 0x4f4538, 0x28282c,
  ];

  for (let i = 0; i < spectatorCount; i++) {
    const tier = i % 5;
    const angle = (i / spectatorCount) * Math.PI * 2 * 5 + (tier * 0.23) + (Math.sin(i * 12.7) * 0.04);
    const radius = 8.4 + tier * 2.12 + ((i * 37) % 10) * 0.08;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = 0.72 + tier * 0.68 + 0.34;
    const scale = 0.86 + ((i * 19) % 15) * 0.02;
    const rotY = Math.atan2(-x, -z);
    specBaseData.push({ x, y, z, phase: (i * 1.73) % (Math.PI * 2), scale, rotY });

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    spectators.setMatrixAt(i, dummy.matrix);

    color.setHex(shirtPalette[i % shirtPalette.length]);
    spectators.setColorAt(i, color);
  }
  spectators.instanceMatrix.needsUpdate = true;
  if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
  spectators.computeBoundingSphere();
  group.add(spectators);

  // Outer arena backdrop drum wall so there is never an empty void
  const wallGeo = trackGeo(new THREE.CylinderGeometry(28, 28, 16, 40, 1, true));
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x07090d,
      roughness: 0.95,
      side: THREE.BackSide,
    }),
  );
  const arenaWall = new THREE.Mesh(wallGeo, wallMat);
  arenaWall.position.y = 7.5;
  group.add(arenaWall);

  // 8. Balanced 3-Point Championship Lighting Rig (<= 2 shadow casters for mobile performance)
  const hemiLight = new THREE.HemisphereLight(0x8aa8d6, 0x261d17, 0.78);
  group.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.35);
  keyLight.position.set(4.2, 9.2, 5.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = isSoftwareGl ? 512 : 2048;
  keyLight.shadow.mapSize.height = isSoftwareGl ? 512 : 2048;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -5.2;
  keyLight.shadow.camera.right = 5.2;
  keyLight.shadow.camera.top = 5.2;
  keyLight.shadow.camera.bottom = -5.2;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.target.position.set(0, RING_SURFACE_Y, 0);
  group.add(keyLight);
  group.add(keyLight.target);

  // Cool rim backlight for sharp silhouette separation against the dark arena
  const rimLight = new THREE.DirectionalLight(0x8eb8ff, 1.05);
  rimLight.position.set(-4.5, 5.8, -5.5);
  group.add(rimLight);

  // Warm opposite corner accent fill
  const cornerWarmFill = new THREE.PointLight(0xffcb94, 14, 18, 1.5);
  cornerWarmFill.position.set(-3.2, 4.4, 3.2);
  group.add(cornerWarmFill);

  const cornerCoolFill = new THREE.PointLight(0x88b4ff, 11, 18, 1.5);
  cornerCoolFill.position.set(3.2, 4.2, -3.2);
  group.add(cornerCoolFill);

  const triggerRopeBounce = (side: 'north' | 'south' | 'east' | 'west', strength: number) => {
    ropeImpulse[side] = Math.min(0.14, Math.max(ropeImpulse[side], strength));
  };

  let specAnimTimer = 0;

  const update = (dt: number, elapsed: number, crowdExcitement: number) => {
    // Rope elastic oscillation decay
    for (const side of sideNames) {
      if (ropeImpulse[side] > 0.001) {
        ropeImpulse[side] = THREE.MathUtils.damp(ropeImpulse[side], 0, 7.5, dt);
        const osc = Math.sin(elapsed * 42) * ropeImpulse[side];
        if (side === 'north') sideGroups.north.position.z = -RING_HALF_SIZE + osc;
        else if (side === 'south') sideGroups.south.position.z = RING_HALF_SIZE - osc;
        else if (side === 'east') sideGroups.east.position.x = RING_HALF_SIZE - osc;
        else sideGroups.west.position.x = -RING_HALF_SIZE + osc;
      }
    }

    // Throttled spectator cheering animation (~20Hz) for crisp performance
    specAnimTimer += dt;
    if (specAnimTimer >= 0.05) {
      specAnimTimer = 0;
      const bounceAmp = 0.015 + crowdExcitement * 0.14;
      const speed = 2.8 + crowdExcitement * 5.2;
      for (let i = 0; i < spectatorCount; i++) {
        const s = specBaseData[i];
        const hop = Math.abs(Math.sin(elapsed * speed + s.phase)) * bounceAmp;
        dummy.position.set(s.x, s.y + hop, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(s.scale, s.scale, s.scale);
        dummy.updateMatrix();
        spectators.setMatrixAt(i, dummy.matrix);
      }
      spectators.instanceMatrix.needsUpdate = true;
    }
  };

  const setQuality = (q: GraphicsQuality, softGl: boolean) => {
    if (softGl || q === 'low') {
      keyLight.castShadow = false;
      cone.visible = false;
    } else if (q === 'medium') {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      cone.visible = true;
    } else {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      cone.visible = true;
    }
    if (keyLight.shadow.map) {
      keyLight.shadow.map.dispose();
      keyLight.shadow.map = null;
    }
  };

  return {
    group,
    scoreboard,
    keyLight,
    triggerRopeBounce,
    update,
    setQuality,
    dispose: () => {
      ringTex.dispose();
      scoreboard.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
