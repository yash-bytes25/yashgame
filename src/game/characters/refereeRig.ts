import * as THREE from 'three';

export interface RefereeRig {
  root: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    f1Pos: THREE.Vector3,
    f2Pos: THREE.Vector3,
    isCounting: boolean,
    knockdownPos?: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

export function buildRefereeRig(): RefereeRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b485c, roughness: 0.72 }));
  const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.8 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc89b79, roughness: 0.65 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b4a48, roughness: 0.85 }));
  const bowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.5 }));

  const body = new THREE.Group();
  body.position.y = 0.9;
  root.add(body);

  // Legs
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.68, 6, 10));
  for (const sx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(sx, -0.44, 0);
    leg.castShadow = true;
    body.add(leg);
  }

  // Torso (button-down referee shirt)
  const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.15, 0.5, 16)), shirtMat);
  torso.position.y = 0.24;
  torso.scale.set(1.05, 1, 0.72);
  torso.castShadow = true;
  body.add(torso);

  // Bowtie
  const bowtie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.028, 0.024)), bowMat);
  bowtie.position.set(0, 0.47, 0.11);
  body.add(bowtie);

  // Head
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.105, 16, 14)), skinMat);
  head.position.y = 0.62;
  head.scale.set(0.92, 1.12, 1.0);
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    hairMat,
  );
  hair.position.set(0, 0.63, -0.01);
  body.add(hair);

  // Arms (right arm raises during knockdown count!)
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.044, 0.46, 6, 10));
  const leftArm = new THREE.Group();
  leftArm.position.set(0.22, 0.42, 0);
  const lMesh = new THREE.Mesh(armGeo, shirtMat);
  lMesh.position.y = -0.24;
  leftArm.add(lMesh);
  const lHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 8)), skinMat);
  lHand.position.y = -0.5;
  leftArm.add(lHand);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(-0.22, 0.42, 0);
  const rMesh = new THREE.Mesh(armGeo, shirtMat);
  rMesh.position.y = -0.24;
  rightArm.add(rMesh);
  const rHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 8)), skinMat);
  rHand.position.y = -0.5;
  rightArm.add(rHand);
  body.add(rightArm);

  const _mid = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _targetPos = new THREE.Vector3();

  const update = (
    dt: number,
    elapsed: number,
    f1Pos: THREE.Vector3,
    f2Pos: THREE.Vector3,
    isCounting: boolean,
    knockdownPos?: THREE.Vector3,
  ) => {
    _mid.addVectors(f1Pos, f2Pos).multiplyScalar(0.5);

    if (isCounting && knockdownPos) {
      // Step near the downed fighter and pump counting arm
      _targetPos.set(knockdownPos.x + 0.9, f1Pos.y, knockdownPos.z - 0.85);
      _targetPos.x = THREE.MathUtils.clamp(_targetPos.x, -2.35, 2.35);
      _targetPos.z = THREE.MathUtils.clamp(_targetPos.z, -2.35, 2.35);
      root.position.x = THREE.MathUtils.damp(root.position.x, _targetPos.x, 4.5, dt);
      root.position.z = THREE.MathUtils.damp(root.position.z, _targetPos.z, 4.5, dt);
      root.position.y = f1Pos.y;
      const yaw = Math.atan2(knockdownPos.x - root.position.x, knockdownPos.z - root.position.z);
      root.rotation.y = yaw;
      rightArm.rotation.x = -1.65 + Math.sin(elapsed * 6.283) * 0.85;
      leftArm.rotation.x = -0.3;
    } else {
      // Circle opposite the broadcast camera so referee stays visible without blocking fighters
      _dir.subVectors(f2Pos, f1Pos);
      if (_dir.lengthSq() < 0.001) _dir.set(1, 0, 0);
      _dir.normalize();
      // Perpendicular away from camera (+Z preferred behind fighters)
      const perpX = -_dir.z;
      const perpZ = _dir.x;
      const sign = perpZ < 0 ? 1 : -1;
      _targetPos.set(
        THREE.MathUtils.clamp(_mid.x + perpX * sign * 1.95, -2.3, 2.3),
        f1Pos.y,
        THREE.MathUtils.clamp(_mid.z + perpZ * sign * 1.95 - 0.55, -2.35, 2.0),
      );
      root.position.x = THREE.MathUtils.damp(root.position.x, _targetPos.x, 2.5, dt);
      root.position.z = THREE.MathUtils.damp(root.position.z, _targetPos.z, 2.5, dt);
      root.position.y = f1Pos.y;
      const yaw = Math.atan2(_mid.x - root.position.x, _mid.z - root.position.z);
      root.rotation.y = yaw;
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -0.2 + Math.sin(elapsed * 2) * 0.05, 5, dt);
      leftArm.rotation.x = -0.22 - Math.sin(elapsed * 2) * 0.05;
    }
  };

  return {
    root,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
