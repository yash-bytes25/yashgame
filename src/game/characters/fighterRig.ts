import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createFighterTextures } from '../textures/proceduralTextures';
import { FighterAppearance, FighterProfile, HairStyle, FacialHair } from '../types';

export interface FighterBones {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftUpperArm: THREE.Group;
  leftForearm: THREE.Group;
  leftGlove: THREE.Group;
  rightShoulder: THREE.Group;
  rightUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  rightGlove: THREE.Group;
  leftHip: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightHip: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
}

export interface FighterRig {
  profile: FighterProfile;
  bones: FighterBones;
  gloveLeftHitMarker: THREE.Object3D;
  gloveRightHitMarker: THREE.Object3D;
  headHitMarker: THREE.Object3D;
  chestHitMarker: THREE.Object3D;
  bodyHitMarker: THREE.Object3D;
  skinMaterials: THREE.MeshPhysicalMaterial[];
  contactShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer;
  setSweatLevel: (level: number) => void; // 0..1
  setHitFlash: (amount: number) => void; // 0..1 subtle impact flush
  dispose: () => void;
}

// Helper to create smooth anatomical lathe profiles (rotated so front faces +Z with seam at back -Z)
function makeLatheSegment(
  points: Array<[number, number]>,
  radialSegments = 20,
  scaleX = 1,
  scaleZ = 1,
): THREE.LatheGeometry {
  const pts = points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  // Shift seam to -Z so U=0.5 sits directly on the front (+Z) chest/abs!
  geo.rotateY(Math.PI);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildGloveAssembly(
  side: 'left' | 'right',
  gloveMat: THREE.MeshPhysicalMaterial,
  cuffMat: THREE.MeshStandardMaterial,
  wrapMat: THREE.MeshStandardMaterial,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): { group: THREE.Group; hitMarker: THREE.Object3D } {
  const g = new THREE.Group();
  const sx = side === 'left' ? 1 : -1;

  // Wrist wrap collar at base
  const wrap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.042, 0.075, 16)),
    wrapMat,
  );
  wrap.position.y = -0.02;
  g.add(wrap);

  // Padded stitched leather glove cuff
  const cuff = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.048, 0.088, 18)),
    cuffMat,
  );
  cuff.position.y = -0.078;
  cuff.castShadow = true;
  g.add(cuff);

  // Main rounded knuckle fist dome (sculpted athletic 10oz glove silhouette)
  const fistGeo = trackGeo(new THREE.SphereGeometry(0.074, 20, 16));
  fistGeo.scale(0.95, 1.18, 0.92);
  const fist = new THREE.Mesh(fistGeo, gloveMat);
  fist.position.set(0, -0.155, 0.01);
  fist.castShadow = true;
  g.add(fist);

  // Outer curved striking pad (flattened front knuckle surface)
  const padGeo = trackGeo(new THREE.SphereGeometry(0.062, 16, 12));
  padGeo.scale(0.94, 0.85, 0.65);
  const pad = new THREE.Mesh(padGeo, gloveMat);
  pad.position.set(0, -0.192, 0.028);
  g.add(pad);

  // Attached padded thumb tucked on inside edge
  const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.024, 0.055, 6, 10));
  const thumb = new THREE.Mesh(thumbGeo, gloveMat);
  thumb.position.set(-sx * 0.058, -0.145, 0.036);
  thumb.rotation.set(0.35, 0, sx * 0.42);
  g.add(thumb);

  // Center of striking knuckles for swept physics collision detection
  const hitMarker = new THREE.Object3D();
  hitMarker.position.set(0, -0.21, 0.025);
  g.add(hitMarker);

  return { group: g, hitMarker };
}

/**
 * Generates a cleanly rotated, cropped, softly feathered oval face texture
 * from a fighter's real portrait photo so it wraps accurately around the 3D head.
 */
function buildPhotoFaceLayer(
  profile: FighterProfile,
  maxAnisotropy: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  disposables: Array<{ dispose: () => void }>,
): THREE.Mesh | null {
  if (!profile.portraitUrl) return null;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  disposables.push(tex);

  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 0.56,
      metalness: 0.02,
      clearcoat: 0.08,
      clearcoatRoughness: 0.45,
      opacity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  // Curved front-facing cap centered at +Z (phi = PI/2) matching cranium & jaw curvature
  const phiLen = Math.PI * 0.58;
  const thetaLen = Math.PI * 0.62;
  const faceGeo = trackGeo(
    new THREE.SphereGeometry(
      0.106,
      28,
      24,
      Math.PI * 0.5 - phiLen * 0.5,
      phiLen,
      Math.PI * 0.2,
      thetaLen,
    ),
  );
  faceGeo.scale(0.95, 1.18, 1.07);

  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0, 0.125, 0.014);
  faceMesh.renderOrder = 2;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const rotDeg = profile.portraitRotate ?? 0;
    const rotRad = (rotDeg * Math.PI) / 180;

    // Step 1: Draw upright rotated copy into intermediate canvas
    const isSwapped = Math.abs(rotDeg) === 90 || Math.abs(rotDeg) === 270;
    const uprightW = isSwapped ? img.naturalHeight : img.naturalWidth;
    const uprightH = isSwapped ? img.naturalWidth : img.naturalHeight;

    const upright = document.createElement('canvas');
    upright.width = uprightW;
    upright.height = uprightH;
    const uCtx = upright.getContext('2d');
    if (!uCtx) return;

    uCtx.translate(uprightW * 0.5, uprightH * 0.5);
    uCtx.rotate(rotRad);
    uCtx.drawImage(img, -img.naturalWidth * 0.5, -img.naturalHeight * 0.5);

    // Step 2: Crop tightly around the fighter's real face
    const crop = profile.faceCrop ?? {
      cx: 0.5,
      cy: 0.52,
      cropW: 0.62,
      cropH: 0.62,
    };
    const sw = Math.max(8, uprightW * crop.cropW);
    const sh = Math.max(8, uprightH * crop.cropH);
    const sx = Math.max(0, Math.min(uprightW - sw, uprightW * crop.cx - sw * 0.5));
    const sy = Math.max(0, Math.min(uprightH - sh, uprightH * crop.cy - sh * 0.5));

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    // Subtle skin-tone base behind soft edges
    ctx.fillStyle = profile.appearance.skinBase;
    ctx.fillRect(0, 0, size, size);
    const bright = crop.brightness ?? 1.04;
    const cont = crop.contrast ?? 1.04;
    ctx.filter = `brightness(${bright}) contrast(${cont})`;
    if (crop.flipX) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(upright, sx, sy, sw, sh, 0, 0, size, size);
    ctx.restore();

    // Step 3: Soft elliptical alpha mask to blend face edges naturally into the 3D head
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.28,
      size * 0.5,
      size * 0.5,
      size * 0.49,
    );
    grad.addColorStop(0.0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    tex.needsUpdate = true;
    faceMat.opacity = 1;
    faceMat.needsUpdate = true;
  };
  img.src = profile.portraitUrl;

  return faceMesh;
}

function buildHeadAssembly(
  profile: FighterProfile,
  app: FighterAppearance,
  skinMat: THREE.MeshPhysicalMaterial,
  hairMat: THREE.MeshStandardMaterial,
  maxAnisotropy: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const head = new THREE.Group();
  const hasPhotoFace = Boolean(profile.portraitUrl);

  // Sculpted anatomical cranium & jaw lathe profile
  const headGeo = trackGeo(
    makeLatheSegment(
      [
        [0.018, -0.02], // chin bottom
        [0.056 * app.jawWidth, 0.01], // chin tip
        [0.088 * app.jawWidth, 0.052], // jaw angle
        [0.098, 0.115], // cheekbone
        [0.102, 0.175], // temples
        [0.098, 0.228], // upper forehead
        [0.072, 0.264], // crown
        [0.005, 0.278], // top
      ],
      24,
      0.96,
      1.08,
    ),
  );
  const cranium = new THREE.Mesh(headGeo, skinMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  head.add(cranium);

  // Distinct sculpted chin & lower jaw protrusion
  const jawGeo = trackGeo(new THREE.SphereGeometry(0.056 * app.jawWidth, 16, 12));
  jawGeo.scale(0.95, 0.62, 0.96);
  const jaw = new THREE.Mesh(jawGeo, skinMat);
  jaw.position.set(0, 0.026, 0.052);
  head.add(jaw);

  // Ears (always sculpted in 3D on all fighters)
  for (const sx of [-1, 1]) {
    const earGeo = trackGeo(new THREE.SphereGeometry(0.022, 10, 8));
    earGeo.scale(0.45, 1.35, 0.85);
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(sx * 0.098, 0.125, -0.008);
    ear.rotation.z = sx * -0.12;
    head.add(ear);
  }

  if (hasPhotoFace) {
    // Map the fighter's actual face photo seamlessly across the front cranium/jaw
    const photoFace = buildPhotoFaceLayer(profile, maxAnisotropy, trackGeo, trackMat, disposables);
    if (photoFace) head.add(photoFace);
  } else {
    // Procedural facial features for fighters without an attached photo
    const browGeo = trackGeo(new THREE.BoxGeometry(0.118, 0.02, 0.032));
    const brow = new THREE.Mesh(browGeo, skinMat);
    brow.position.set(0, 0.162 + app.browHeight, 0.094);
    head.add(brow);

    const scleraMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xeae6df,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
    );
    const irisMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: app.eyeColor,
        roughness: 0.18,
      }),
    );
    const pupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x050507 }));
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.014, 12, 10));
    const irisGeo = trackGeo(new THREE.CircleGeometry(0.0072, 12));
    const pupilGeo = trackGeo(new THREE.CircleGeometry(0.0036, 10));

    for (const sx of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sx * 0.034, 0.14 + app.browHeight * 0.5, 0.094);
      eyeGroup.rotation.y = sx * 0.12;
      eyeGroup.add(new THREE.Mesh(eyeGeo, scleraMat));

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.z = 0.0138;
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.z = 0.0142;
      eyeGroup.add(pupil);

      head.add(eyeGroup);

      const eb = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.034, 0.009, 0.014)),
        hairMat,
      );
      eb.position.set(sx * 0.034, 0.158 + app.browHeight, 0.104);
      eb.rotation.z = sx * -0.1;
      head.add(eb);
    }

    const noseBridgeGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.018 * app.noseScale, 0.056, 10));
    const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
    noseBridge.position.set(0, 0.115, 0.108);
    noseBridge.rotation.x = -0.26;
    head.add(noseBridge);

    const noseTip = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.017 * app.noseScale, 12, 10)),
      skinMat,
    );
    noseTip.position.set(0, 0.092, 0.12);
    noseTip.scale.set(1.12, 0.78, 0.92);
    head.add(noseTip);

    const lipColor = new THREE.Color(app.skinBase).lerp(new THREE.Color('#7a3e38'), 0.42);
    const lipMat = trackMat(new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.45 }));
    const upperLip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.009, 0.016)), lipMat);
    upperLip.position.set(0, 0.058, 0.108);
    head.add(upperLip);
    const lowerLip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.011, 0.018)), lipMat);
    lowerLip.position.set(0, 0.048, 0.106);
    head.add(lowerLip);

    addFacialHair(head, app.facialHair, app.jawWidth, hairMat, trackGeo);
  }

  // Hairstyle geometry sits cleanly around the crown and back of the skull
  addHairStyle(head, app.hairStyle, hairMat, trackGeo);

  return head;
}

function addHairStyle(
  head: THREE.Group,
  style: HairStyle,
  hairMat: THREE.MeshStandardMaterial,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
) {
  if (style === 'shaved') return;

  if (style === 'buzz') {
    const cap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.102, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      hairMat,
    );
    cap.position.set(0, 0.172, -0.008);
    cap.scale.set(0.97, 1.06, 1.07);
    head.add(cap);
    return;
  }

  if (style === 'fade') {
    // Tight side taper + structured boxy flat-top crop
    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.088, 0.098, 0.046, 20)),
      hairMat,
    );
    crown.position.set(0, 0.252, -0.006);
    crown.scale.set(0.95, 1.0, 1.1);
    head.add(crown);
    const back = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.098, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      hairMat,
    );
    back.position.set(0, 0.185, -0.016);
    back.scale.set(0.95, 0.92, 1.02);
    head.add(back);
    return;
  }

  if (style === 'cornrows') {
    // Sculpted parallel braids hugging the scalp from forehead to nape
    for (let i = -3; i <= 3; i++) {
      const braid = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.012, 0.16, 4, 8)),
        hairMat,
      );
      braid.position.set(i * 0.024, 0.228 - Math.abs(i) * 0.008, -0.014);
      braid.rotation.x = Math.PI * 0.46;
      braid.rotation.z = i * 0.06;
      head.add(braid);
    }
    return;
  }

  if (style === 'dreads') {
    // Crown base + draped dreadlock strands along sides and back
    const base = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.104, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      hairMat,
    );
    base.position.set(0, 0.18, -0.012);
    base.scale.set(0.98, 1.02, 1.08);
    head.add(base);

    const strandGeo = trackGeo(new THREE.CapsuleGeometry(0.013, 0.145, 4, 8));
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 1.4 + Math.PI * 0.8; // wrap sides & back
      const r = 0.092;
      const sx = Math.sin(angle) * r;
      const sz = Math.cos(angle) * r - 0.01;
      const strand = new THREE.Mesh(strandGeo, hairMat);
      strand.position.set(sx, 0.135, sz);
      strand.rotation.z = -sx * 2.2;
      strand.rotation.x = sz * 1.4;
      head.add(strand);
    }
    return;
  }

  if (style === 'slickback') {
    const sweep = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.104, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      hairMat,
    );
    sweep.position.set(0, 0.175, -0.012);
    sweep.scale.set(0.98, 1.08, 1.12);
    head.add(sweep);

    // Swept front volume wave
    const ridge = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.036, 0.088, 6, 10)),
      hairMat,
    );
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 0.256, 0.025);
    ridge.scale.set(1, 0.8, 0.9);
    head.add(ridge);
    return;
  }

  if (style === 'mohawk') {
    // Bold raised center strip
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const tuft = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.044, 0.055 + (1 - Math.abs(t - 0.45)) * 0.025, 0.042)),
        hairMat,
      );
      tuft.position.set(0, 0.275 - Math.pow(t - 0.45, 2) * 0.11, 0.068 - t * 0.16);
      tuft.rotation.x = (t - 0.5) * 0.65;
      head.add(tuft);
    }
    return;
  }

  // curly athletic textured crop
  const baseCurly = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.102, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    hairMat,
  );
  baseCurly.position.set(0, 0.18, -0.01);
  baseCurly.scale.set(1.0, 1.08, 1.1);
  head.add(baseCurly);
  const puffGeo = trackGeo(new THREE.SphereGeometry(0.028, 8, 8));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 0.062 : 0.032;
    const p = new THREE.Mesh(puffGeo, hairMat);
    p.position.set(Math.cos(a) * rad, 0.258 + (i % 3) * 0.008, Math.sin(a) * rad - 0.006);
    head.add(p);
  }
}

function addFacialHair(
  head: THREE.Group,
  facialHair: FacialHair,
  jawWidth: number,
  hairMat: THREE.MeshStandardMaterial,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
) {
  if (facialHair === 'none') return;

  if (facialHair === 'stubble') {
    const sMat = hairMat.clone();
    sMat.transparent = true;
    sMat.opacity = 0.34;
    const stubble = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.068 * jawWidth, 16, 12)),
      sMat,
    );
    stubble.scale.set(1.05, 0.68, 0.92);
    stubble.position.set(0, 0.034, 0.044);
    head.add(stubble);
    return;
  }

  if (facialHair === 'mustache') {
    const stache = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.014, 0.022)),
      hairMat,
    );
    stache.position.set(0, 0.072, 0.11);
    head.add(stache);
    return;
  }

  if (facialHair === 'goatee') {
    const chin = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.034, 12, 10)),
      hairMat,
    );
    chin.scale.set(0.95, 1.15, 0.8);
    chin.position.set(0, 0.022, 0.088);
    head.add(chin);
    const stache = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, 0.012, 0.02)),
      hairMat,
    );
    stache.position.set(0, 0.072, 0.109);
    head.add(stache);
    return;
  }

  // fullbeard
  const beard = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.074 * jawWidth, 18, 12)),
    hairMat,
  );
  beard.scale.set(1.08, 0.9, 0.96);
  beard.position.set(0, 0.028, 0.046);
  head.add(beard);
}

export function buildFighterRig(
  profile: FighterProfile,
  maxAnisotropy: number,
  cornerTint: 'red' | 'blue' | 'none' = 'none',
): FighterRig {
  const app = profile.appearance;
  const textures = createFighterTextures(app, maxAnisotropy);
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.skinColor,
      bumpMap: textures.skinBump,
      bumpScale: 0.004,
      roughness: 0.62,
      metalness: 0.02,
      clearcoat: 0.06,
      clearcoatRoughness: 0.48,
      sheen: 0.25,
      sheenColor: new THREE.Color(app.skinHighlight),
      sheenRoughness: 0.72,
    }),
  );

  const torsoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.torsoColor,
      bumpMap: textures.skinBump,
      bumpScale: 0.005,
      roughness: 0.58,
      metalness: 0.02,
      clearcoat: 0.08,
      clearcoatRoughness: 0.44,
      sheen: 0.28,
      sheenColor: new THREE.Color(app.skinHighlight),
      sheenRoughness: 0.68,
    }),
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.hairColor,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );

  const shortsMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.shortsColor,
      bumpMap: textures.shortsBump,
      bumpScale: 0.008,
      roughness: 0.36,
      metalness: 0.08,
      sheen: 0.65,
      sheenColor: new THREE.Color(app.shortsSecondary),
      sheenRoughness: 0.38,
    }),
  );

  const shortsTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.shortsTrim,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );

  const glovePrimaryColor =
    cornerTint === 'red'
      ? new THREE.Color(app.glovePrimary).lerp(new THREE.Color('#c02820'), 0.22)
      : cornerTint === 'blue'
      ? new THREE.Color(app.glovePrimary).lerp(new THREE.Color('#1f52a3'), 0.22)
      : new THREE.Color(app.glovePrimary);

  const gloveMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.gloveColor,
      color: glovePrimaryColor,
      bumpMap: textures.gloveBump,
      bumpScale: 0.007,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
    }),
  );

  const cuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.gloveSecondary,
      roughness: 0.34,
      metalness: 0.1,
    }),
  );

  const wrapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.wrapColor,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.bootColor,
      roughness: 0.48,
      metalness: 0.08,
    }),
  );

  const bootAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: app.bootAccent,
      roughness: 0.38,
      metalness: 0.18,
    }),
  );

  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16181d,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  // Proportional height scaling relative to 1.85m baseline
  const hScale = app.heightMeters / 1.85;
  const sw = app.shoulderWidth;
  const cd = app.chestDepth;
  const ww = app.waistWidth;
  const mb = app.muscleBulk;
  const rs = app.reachScale;

  // Root & Skeleton hierarchy
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group(); // Used for knockdown fall rotation & stagger
  root.add(bodyTilt);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.95 * hScale, 0);
  bodyTilt.add(pelvis);

  // Soft contact shadow disc directly on ground plane (always grounds fighter cleanly)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  sg.addColorStop(0, 'rgba(0,0,0,0.52)');
  sg.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  disposables.push(shadowTex);
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.18 * sw, 1.05)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  // Boxing Shorts Pelvis Core
  const shortsPelvisGeo = trackGeo(
    makeLatheSegment(
      [
        [0.145 * ww, -0.095],
        [0.168 * ww, -0.02],
        [0.166 * ww, 0.075],
        [0.155 * ww, 0.145], // thick waistband top
        [0.132 * ww, 0.148],
      ],
      24,
      1.06,
      0.78,
    ),
  );
  const shortsPelvis = new THREE.Mesh(shortsPelvisGeo, shortsMat);
  shortsPelvis.castShadow = true;
  shortsPelvis.receiveShadow = true;
  pelvis.add(shortsPelvis);

  // Spine & Athletic Lower Torso
  const spine = new THREE.Group();
  spine.position.set(0, 0.13, 0);
  pelvis.add(spine);

  const torsoGeo = trackGeo(
    makeLatheSegment(
      [
        [0.142 * ww, -0.02], // tucked into waistband
        [0.146 * ww, 0.06], // lower abs / iliac
        [0.162 * ww, 0.16], // mid abs / obliques
        [0.194 * sw, 0.28], // lower pecs / lats V-taper
        [0.214 * sw, 0.39], // broad chest
        [0.188 * sw, 0.455], // trapezius shoulder slope
        [0.078, 0.485], // neck base
      ],
      28,
      1.04,
      0.72 * cd,
    ),
  );

  const chest = new THREE.Group();
  chest.position.set(0, 0.0, 0);
  spine.add(chest);

  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  chest.add(torsoMesh);

  // Subtle sculpted trapezius collar slope connecting neck & shoulders
  for (const sx of [-1, 1]) {
    const trap = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.056 * mb, 0.095, 6, 10)),
      skinMat,
    );
    trap.position.set(sx * 0.115 * sw, 0.43, -0.01);
    trap.rotation.z = sx * 1.15;
    chest.add(trap);
  }

  // Body & Chest hitzone markers
  const chestHitMarker = new THREE.Object3D();
  chestHitMarker.position.set(0, 0.31, 0.12);
  chest.add(chestHitMarker);

  const bodyHitMarker = new THREE.Object3D();
  bodyHitMarker.position.set(0, 0.12, 0.11);
  spine.add(bodyHitMarker);

  // Neck & Head
  const neck = new THREE.Group();
  neck.position.set(0, 0.46, 0.008);
  chest.add(neck);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.058 * mb, 0.074 * mb, 0.115, 16));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.y = 0.05;
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = buildHeadAssembly(
    profile,
    app,
    skinMat,
    hairMat,
    maxAnisotropy,
    trackGeo,
    trackMat,
    disposables,
  );
  head.position.set(0, 0.085, 0.006);
  neck.add(head);

  const headHitMarker = new THREE.Object3D();
  headHitMarker.position.set(0, 0.13, 0.04);
  head.add(headHitMarker);

  // Arms (Deltoid -> Bicep/Tricep -> Elbow -> Forearm -> Wrist Wrap -> Boxing Glove)
  const deltoidGeo = trackGeo(new THREE.SphereGeometry(0.076 * mb, 16, 14));
  deltoidGeo.scale(1.06, 1.12, 0.98);

  const upperArmGeo = trackGeo(
    makeLatheSegment(
      [
        [0.045 * mb, -0.29 * rs], // elbow
        [0.056 * mb, -0.18 * rs], // lower bicep
        [0.064 * mb, -0.09 * rs], // bicep peak
        [0.058 * mb, -0.01], // shoulder seam
      ],
      16,
      1.0,
      1.08,
    ),
  );

  const forearmGeo = trackGeo(
    makeLatheSegment(
      [
        [0.036 * mb, -0.26 * rs], // wrist
        [0.044 * mb, -0.15 * rs], // mid forearm
        [0.052 * mb, -0.04 * rs], // brachioradialis peak
        [0.046 * mb, 0.01], // elbow
      ],
      16,
      1.0,
      1.04,
    ),
  );

  const makeArm = (side: 'left' | 'right') => {
    const sx = side === 'left' ? 1 : -1;
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.228 * sw, 0.39, 0);
    chest.add(shoulder);

    const upperArm = new THREE.Group();
    shoulder.add(upperArm);

    const delt = new THREE.Mesh(deltoidGeo, skinMat);
    delt.position.set(sx * 0.01, -0.01, 0);
    delt.castShadow = true;
    upperArm.add(delt);

    const upperMesh = new THREE.Mesh(upperArmGeo, skinMat);
    upperMesh.castShadow = true;
    upperArm.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.285 * rs, 0);
    upperArm.add(forearm);

    const elbowCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.042 * mb, 12, 10)),
      skinMat,
    );
    forearm.add(elbowCap);

    const foreMesh = new THREE.Mesh(forearmGeo, skinMat);
    foreMesh.castShadow = true;
    forearm.add(foreMesh);

    const glove = buildGloveAssembly(side, gloveMat, cuffMat, wrapMat, trackGeo);
    glove.group.position.set(0, -0.255 * rs, 0);
    forearm.add(glove.group);

    return {
      shoulder,
      upperArm,
      forearm,
      glove: glove.group,
      hitMarker: glove.hitMarker,
    };
  };

  const leftArm = makeArm('left');
  const rightArm = makeArm('right');

  // Legs (Shorts Leg Cuff -> Quad Thigh -> Knee -> Calf Shin -> Laced Boxing Boot)
  const shortsLegGeo = trackGeo(
    makeLatheSegment(
      [
        [0.106 * mb, -0.29 * hScale], // loose hem
        [0.114 * mb, -0.15 * hScale],
        [0.11 * mb, 0.0],
      ],
      18,
      1.02,
      1.05,
    ),
  );
  const thighGeo = trackGeo(
    makeLatheSegment(
      [
        [0.062 * mb, -0.44 * hScale], // knee
        [0.078 * mb, -0.28 * hScale], // lower quad
        [0.092 * mb, -0.12 * hScale], // upper quad
        [0.088 * mb, 0.0],
      ],
      18,
      1.0,
      1.08,
    ),
  );
  const shinGeo = trackGeo(
    makeLatheSegment(
      [
        [0.042 * mb, -0.41 * hScale], // ankle
        [0.056 * mb, -0.24 * hScale], // lower calf
        [0.068 * mb, -0.12 * hScale], // gastrocnemius calf peak
        [0.058 * mb, 0.0], // knee
      ],
      16,
      0.96,
      1.08,
    ),
  );

  const makeLeg = (side: 'left' | 'right') => {
    const sx = side === 'left' ? 1 : -1;
    const hip = new THREE.Group();
    hip.position.set(sx * 0.108 * ww, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Group();
    hip.add(thigh);

    const shortLeg = new THREE.Mesh(shortsLegGeo, shortsMat);
    shortLeg.castShadow = true;
    shortLeg.receiveShadow = true;
    thigh.add(shortLeg);

    // Hem accent band
    const hem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.108 * mb, 0.109 * mb, 0.022, 18, 1, true)),
      shortsTrimMat,
    );
    hem.position.y = -0.282 * hScale;
    thigh.add(hem);

    const thighMesh = new THREE.Mesh(thighGeo, skinMat);
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.44 * hScale, 0);
    thigh.add(shin);

    const knee = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.058 * mb, 12, 10)),
      skinMat,
    );
    shin.add(knee);

    const shinMesh = new THREE.Mesh(shinGeo, skinMat);
    shinMesh.castShadow = true;
    shin.add(shinMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -0.41 * hScale, 0);
    shin.add(foot);

    // High-top laced boxing boot
    const bootCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052 * mb, 0.048 * mb, 0.16, 16)),
      bootMat,
    );
    bootCollar.position.y = 0.055;
    bootCollar.castShadow = true;
    foot.add(bootCollar);

    const collarTrim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.054 * mb, 0.054 * mb, 0.022, 16)),
      bootAccentMat,
    );
    collarTrim.position.y = 0.125;
    foot.add(collarTrim);

    // Boot forefoot shoe body
    const shoeGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.068, 0.245));
    const shoe = new THREE.Mesh(shoeGeo, bootMat);
    shoe.position.set(0, -0.024, 0.064);
    shoe.castShadow = true;
    foot.add(shoe);

    // Rubber ring sole flush with ground
    const sole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.098, 0.022, 0.254)),
      soleMat,
    );
    sole.position.set(0, -0.06, 0.066);
    foot.add(sole);

    // Boot front lace strip accent
    const lace = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.14, 0.012)),
      bootAccentMat,
    );
    lace.position.set(0, 0.052, 0.054);
    foot.add(lace);

    return { hip, thigh, shin, foot };
  };

  const leftLeg = makeLeg('left');
  const rightLeg = makeLeg('right');

  // Subtle corner tape band on rear waistband edge for instant visual readability
  if (cornerTint !== 'none') {
    const tapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cornerTint === 'red' ? 0xd93829 : 0x2563eb,
        roughness: 0.4,
      }),
    );
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.158 * ww, 0.16 * ww, 0.018, 22, 1, true)),
      tapeMat,
    );
    band.scale.set(1.06, 1, 0.78);
    band.position.y = 0.14;
    pelvis.add(band);
  }

  const bones: FighterBones = {
    root,
    bodyTilt,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftUpperArm: leftArm.upperArm,
    leftForearm: leftArm.forearm,
    leftGlove: leftArm.glove,
    rightShoulder: rightArm.shoulder,
    rightUpperArm: rightArm.upperArm,
    rightForearm: rightArm.forearm,
    rightGlove: rightArm.glove,
    leftHip: leftLeg.hip,
    leftThigh: leftLeg.thigh,
    leftShin: leftLeg.shin,
    leftFoot: leftLeg.foot,
    rightHip: rightLeg.hip,
    rightThigh: rightLeg.thigh,
    rightShin: rightLeg.shin,
    rightFoot: rightLeg.foot,
  };

  const skinMaterials = [skinMat, torsoMat];
  const baseSkinColor = new THREE.Color('#ffffff');
  const hitFlushColor = new THREE.Color('#ff8e7a');

  const setSweatLevel = (level: number) => {
    const t = THREE.MathUtils.clamp(level, 0, 1);
    for (const m of skinMaterials) {
      m.clearcoat = 0.06 + t * 0.62;
      m.clearcoatRoughness = 0.48 - t * 0.34;
      m.roughness = 0.62 - t * 0.24;
    }
  };

  const setHitFlash = (amount: number) => {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    for (const m of skinMaterials) {
      m.color.copy(baseSkinColor).lerp(hitFlushColor, t * 0.42);
    }
  };

  const mixer = new THREE.AnimationMixer(root);

  return {
    profile,
    bones,
    gloveLeftHitMarker: leftArm.hitMarker,
    gloveRightHitMarker: rightArm.hitMarker,
    headHitMarker,
    chestHitMarker,
    bodyHitMarker,
    skinMaterials,
    contactShadow,
    mixer,
    setSweatLevel,
    setHitFlash,
    dispose: () => {
      mixer.stopAllAction();
      textures.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Pipeline hook for dropping in external rigged Blender/Mixamo human GLB models.
 * Returns null gracefully when no external URL is provided or loading fails.
 */
export async function tryLoadExternalFighterGLB(
  url?: string,
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> {
  if (!url) return null;
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    return { scene: gltf.scene, animations: gltf.animations };
  } catch {
    return null;
  }
}
