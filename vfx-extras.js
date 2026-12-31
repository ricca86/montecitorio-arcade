import * as THREE from "./vendor/three/three.module.min.js";

const clamp = THREE.MathUtils.clamp;

const _flashColor = new THREE.Color("#fff3c4");
const _swooshGeometry = new THREE.RingGeometry(0.42, 0.84, 16, 1, -Math.PI * 0.42, Math.PI * 0.84);
const _dustGeometry = new THREE.IcosahedronGeometry(0.11, 0);
const _dustMaterialCache = new Map();
const _dustMeshPool = [];
const MAX_DUST_POOL = 72;

const activeSwooshes = [];
const activeDust = [];
const activeGuardCancels = [];

function getDustMaterial(color) {
  let mat = _dustMaterialCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.46,
      depthWrite: false
    });
    _dustMaterialCache.set(color, mat);
  }
  return mat;
}

function collectExcluded(combatant) {
  const excludedObjects = new Set();
  const excludedMaterials = new Set();
  for (const part of [combatant?.leftHand, combatant?.rightHand, combatant?.prop]) {
    if (!part) continue;
    excludedObjects.add(part);
    if (typeof part.traverse === "function") {
      part.traverse((obj) => {
        excludedObjects.add(obj);
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) excludedMaterials.add(m);
        }
      });
    }
  }
  return { excludedObjects, excludedMaterials };
}

function collectFlashMaterials(combatant) {
  const { excludedObjects, excludedMaterials } = collectExcluded(combatant);
  const visited = new Set();
  const materials = [];
  const roots = [];
  if (combatant?.joints?.torso) roots.push(combatant.joints.torso);
  if (combatant?.joints?.head) roots.push(combatant.joints.head);
  if (!roots.length && combatant?.root) roots.push(combatant.root);

  const walk = (node) => {
    if (!node || excludedObjects.has(node)) return;
    if (node.isMesh && node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat || !mat.emissive || excludedMaterials.has(mat) || visited.has(mat)) continue;
        visited.add(mat);
        materials.push(mat);
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };

  for (const r of roots) walk(r);
  return materials;
}

function restoreHitFlash(combatant) {
  const state = combatant?._hitFlash;
  if (!state) return;
  for (const entry of state.entries) {
    entry.material.emissive.setHex(entry.origHex);
    entry.material.emissiveIntensity = entry.origIntensity;
  }
  combatant._hitFlash = null;
}

/**
 * Trigger a brief bright white/gold emissive hit-flash on a combatant's torso & head
 * without overwriting leftHand, rightHand, or prop Super Ready glow.
 */
export function triggerHitFlash(combatant, duration = 0.09) {
  if (!combatant || !Number.isFinite(duration) || duration <= 0) return;

  if (!combatant._hitFlash) {
    const materials = collectFlashMaterials(combatant);
    if (!materials.length) return;
    combatant._hitFlash = {
      timer: duration,
      duration,
      entries: materials.map((material) => ({
        material,
        origHex: material.emissive.getHex(),
        origIntensity: typeof material.emissiveIntensity === "number" ? material.emissiveIntensity : 0
      }))
    };
  } else {
    combatant._hitFlash.timer = Math.max(combatant._hitFlash.timer, duration);
    combatant._hitFlash.duration = Math.max(combatant._hitFlash.duration, duration);
  }

  for (const entry of combatant._hitFlash.entries) {
    entry.material.emissive.copy(_flashColor);
    entry.material.emissiveIntensity = 0.88;
  }
}

export function updateHitFlash(combatant, dt) {
  const state = combatant?._hitFlash;
  if (!state || !Number.isFinite(dt) || dt <= 0) return;
  state.timer -= dt;
  if (state.timer <= 0) {
    restoreHitFlash(combatant);
    return;
  }
  const ratio = clamp(state.timer / Math.max(state.duration, 0.001), 0, 1);
  for (const entry of state.entries) {
    entry.material.emissive.copy(_flashColor);
    entry.material.emissiveIntensity = THREE.MathUtils.lerp(entry.origIntensity, 0.88, ratio);
  }
}

/**
 * Spawn a brief additive glowing crescent arc along a punch/kick/special swing path.
 */
export function spawnSwooshTrail(scene, combatant, attack) {
  if (!scene || !combatant || !attack) return null;

  const facing = combatant.facing || 1;
  const isSpecial = Boolean(attack.special);
  const isLauncher = Boolean(attack.launch || attack.kind === "launcher");
  const isKick = attack.limb === "leftKick" || attack.limb === "rightKick" ||
    attack.kind === "kick" || attack.kind === "spin" || attack.kind === "eco-spin";
  const isLow = Boolean(attack.low || attack.height === "low");

  const color = combatant.definition?.accent || combatant.definition?.color || "#ffd447";
  const duration = isSpecial ? 0.22 : 0.18;
  const baseOpacity = isSpecial ? 0.78 : 0.62;

  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: baseOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });

  const mesh = new THREE.Mesh(_swooshGeometry, material);
  mesh.name = "swoosh-trail";

  const heightOffset = isLow ? 0.66 : isLauncher ? 1.48 : isKick ? 1.24 : 1.38;
  const forwardOffset = isSpecial ? 0.72 : isKick ? 0.68 : 0.56;
  mesh.position.set(
    (combatant.x || 0) + facing * forwardOffset,
    (combatant.y || 0) + heightOffset,
    (combatant.z || 0) + 0.12
  );

  // Orient the crescent arc along the swing plane
  mesh.rotation.y = facing < 0 ? Math.PI : 0;
  mesh.rotation.x = isKick && !isLauncher ? 0.52 : isLauncher ? -0.22 : 0.18;
  mesh.rotation.z = isLauncher ? 0.65 : isKick ? -0.28 : 0.08;

  const startScale = isSpecial ? 1.15 : isLauncher ? 0.96 : 0.82;
  const endScale = isSpecial ? 1.95 : isLauncher ? 1.55 : 1.36;
  mesh.scale.setScalar(startScale);

  scene.add(mesh);

  const entry = {
    scene,
    mesh,
    material,
    age: 0,
    duration,
    baseOpacity,
    startScale,
    endScale,
    spinRate: (isLauncher ? 4.4 : isKick ? -4.8 : 3.2) * (facing < 0 ? -1 : 1),
    driftX: facing * (isSpecial ? 1.4 : 0.9),
    driftY: isLauncher ? 1.1 : isLow ? -0.18 : 0.1
  };
  activeSwooshes.push(entry);
  return entry;
}

export function updateSwooshTrails(scene, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (let i = activeSwooshes.length - 1; i >= 0; i -= 1) {
    const entry = activeSwooshes[i];
    if (scene && entry.scene !== scene) continue;
    entry.age += dt;
    const t = clamp(entry.age / Math.max(entry.duration, 0.001), 0, 1);
    const fade = (1 - t) * (1 - t);
    entry.material.opacity = entry.baseOpacity * fade;
    entry.mesh.scale.setScalar(THREE.MathUtils.lerp(entry.startScale, entry.endScale, 1 - (1 - t) * (1 - t)));
    entry.mesh.rotation.z += entry.spinRate * dt;
    entry.mesh.position.x += entry.driftX * dt;
    entry.mesh.position.y += entry.driftY * dt;

    if (entry.age >= entry.duration) {
      entry.scene.remove(entry.mesh);
      entry.material.dispose();
      activeSwooshes.splice(i, 1);
    }
  }
  updateGuardCancelBursts(scene, dt);
}

export function clearSwooshTrails(scene) {
  for (let i = activeSwooshes.length - 1; i >= 0; i -= 1) {
    const entry = activeSwooshes[i];
    if (scene && entry.scene !== scene) continue;
    entry.scene.remove(entry.mesh);
    entry.material.dispose();
    activeSwooshes.splice(i, 1);
  }
  clearGuardCancelBursts(scene);
}

/**
 * Create tailored 3D projectile meshes for distinct signature specials:
 * - "dossier" (Calenda): crisp white/gold dossier folder page with red ribbon stripe
 * - "palette" (Schlein): glowing multi-band Armocromia color-swatch prism arc (wider Z silhouette)
 * - "decree" (Conte): glowing midnight-indigo & gold wax-sealed decree scroll skimming low
 */
export function createSpecialProjectileVisual(kind, color = "#f4ecd8", scale = 1) {
  const group = new THREE.Group();
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;

  if (kind === "dossier") {
    group.name = "projectile-dossier";
    const coverMat = new THREE.MeshBasicMaterial({ color: "#faf5e6", side: THREE.DoubleSide });
    const folder = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.045), coverMat);
    group.add(folder);

    const goldTrimMat = new THREE.MeshBasicMaterial({ color: "#e8be4a", side: THREE.DoubleSide });
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.05), goldTrimMat);
    tab.position.set(-0.08, 0.175, 0);
    group.add(tab);

    const ribbonMat = new THREE.MeshBasicMaterial({ color: "#d62839", side: THREE.DoubleSide, toneMapped: false });
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.058, 0.055), ribbonMat);
    ribbon.position.set(0, -0.02, 0);
    group.add(ribbon);

    const innerPageMat = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide });
    const innerPage = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.052), innerPageMat);
    innerPage.position.set(0.02, 0.01, 0);
    group.add(innerPage);
  } else if (kind === "palette") {
    group.name = "projectile-palette";
    const swatches = ["#ff4fa3", "#ff9f1c", "#ffe66d", "#2ec4b6", "#8338ec"];
    for (let i = 0; i < swatches.length; i += 1) {
      const frac = i / (swatches.length - 1) - 0.5;
      const swatchMat = new THREE.MeshBasicMaterial({
        color: swatches[i],
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const prism = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.22), swatchMat);
      prism.position.set(Math.cos(frac * Math.PI * 0.7) * 0.16, Math.sin(frac * 1.4) * 0.06, frac * 1.12);
      prism.rotation.y = -frac * 0.45;
      group.add(prism);
    }
    const arcMat = new THREE.MeshBasicMaterial({
      color: color || "#ff5ea8",
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.68, 18, 1, -Math.PI * 0.45, Math.PI * 0.9), arcMat);
    arc.rotation.x = Math.PI / 2;
    group.add(arc);
  } else if (kind === "decree") {
    group.name = "projectile-decree";
    const scrollMat = new THREE.MeshBasicMaterial({ color: "#1c2758", side: THREE.DoubleSide });
    const parchment = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.42), scrollMat);
    group.add(parchment);

    const goldMat = new THREE.MeshBasicMaterial({ color: "#f0c44d", toneMapped: false });
    const leftRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 8), goldMat);
    leftRoller.rotation.x = Math.PI / 2;
    leftRoller.position.set(-0.28, 0, 0);
    group.add(leftRoller);

    const rightRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 8), goldMat);
    rightRoller.rotation.x = Math.PI / 2;
    rightRoller.position.set(0.28, 0, 0);
    group.add(rightRoller);

    const sealMat = new THREE.MeshBasicMaterial({ color: "#d62839", toneMapped: false });
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 10), sealMat);
    seal.position.set(0, 0.075, 0);
    group.add(seal);

    const auraMat = new THREE.MeshBasicMaterial({
      color: "#6a7dff",
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.48, 16), auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = -0.06;
    group.add(aura);
  } else {
    group.name = `projectile-${kind || "default"}`;
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const fallback = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), mat);
    group.add(fallback);
  }

  group.scale.setScalar(safeScale);
  return group;
}

/**
 * Spawn an expanding golden shockwave ring + radial burst at a fighter's center
 * for 50%-meter Guard Cancel ("Questione di Fiducia").
 */
export function spawnGuardCancelBurst(scene, combatant) {
  if (!scene || !combatant) return null;

  const group = new THREE.Group();
  group.name = "guard-cancel-burst";
  group.position.set(combatant.x || 0, (combatant.y || 0) + 1.15, combatant.z || 0);

  const ringGeo = new THREE.RingGeometry(0.32, 0.56, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: "#ffd84d",
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const outerRing = new THREE.Mesh(ringGeo, ringMat);
  outerRing.name = "guard-cancel-ring";
  group.add(outerRing);

  const innerRingGeo = new THREE.RingGeometry(0.14, 0.28, 20);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: "#fff6c2",
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = Math.PI / 2;
  group.add(innerRing);

  const shardGeo = new THREE.IcosahedronGeometry(0.085, 0);
  const shardMat = new THREE.MeshBasicMaterial({
    color: "#ffe169",
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  const shards = [];
  const shardCount = 8;
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (i / shardCount) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    const vx = Math.cos(angle) * 3.8;
    const vy = Math.sin(angle) * 2.8;
    const vz = Math.sin(angle * 2) * 1.4;
    group.add(shard);
    shards.push({ mesh: shard, vx, vy, vz });
  }

  scene.add(group);
  const entry = {
    scene,
    group,
    outerRing,
    innerRing,
    shards,
    geometries: [ringGeo, innerRingGeo, shardGeo],
    materials: [ringMat, innerRingMat, shardMat],
    age: 0,
    duration: 0.34
  };
  activeGuardCancels.push(entry);
  return entry;
}

export function updateGuardCancelBursts(scene, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (let i = activeGuardCancels.length - 1; i >= 0; i -= 1) {
    const entry = activeGuardCancels[i];
    if (scene && entry.scene !== scene) continue;
    entry.age += dt;
    const t = clamp(entry.age / Math.max(entry.duration, 0.001), 0, 1);
    const easeOut = 1 - (1 - t) * (1 - t);
    const fade = 1 - t;

    entry.outerRing.scale.setScalar(0.55 + easeOut * 2.85);
    entry.innerRing.scale.setScalar(0.65 + easeOut * 3.15);
    entry.materials[0].opacity = 0.92 * fade;
    entry.materials[1].opacity = 0.88 * fade;
    entry.materials[2].opacity = 0.90 * fade;

    for (const s of entry.shards) {
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(Math.max(0.05, 1 - t * 0.8));
    }

    if (entry.age >= entry.duration) {
      entry.scene.remove(entry.group);
      entry.geometries.forEach((g) => g.dispose());
      entry.materials.forEach((m) => m.dispose());
      activeGuardCancels.splice(i, 1);
    }
  }
}

export function clearGuardCancelBursts(scene) {
  for (let i = activeGuardCancels.length - 1; i >= 0; i -= 1) {
    const entry = activeGuardCancels[i];
    if (scene && entry.scene !== scene) continue;
    entry.scene.remove(entry.group);
    entry.geometries.forEach((g) => g.dispose());
    entry.materials.forEach((m) => m.dispose());
    activeGuardCancels.splice(i, 1);
  }
}

/**
 * Spawn pooled low-poly floor dust puffs on sidesteps & knockdown landings
 * using shared geometry and cached materials.
 */
export function spawnFloorDust(scene, x, z, count = 5, color = "#e4d8c0") {
  if (!scene || !Number.isFinite(count) || count <= 0) return 0;
  const mat = getDustMaterial(color);
  let spawned = 0;

  for (let i = 0; i < count; i += 1) {
    const mesh = _dustMeshPool.length > 0
      ? _dustMeshPool.pop()
      : new THREE.Mesh(_dustGeometry, mat);
    mesh.material = mat;
    mesh.name = "floor-dust-puff";

    const angle = (i / Math.max(count, 1)) * Math.PI * 2 + (Math.random() - 0.5) * 0.65;
    const radialOffset = 0.08 + Math.random() * 0.18;
    const speed = 0.85 + Math.random() * 1.15;
    const baseScale = 0.55 + Math.random() * 0.55;
    const duration = 0.28 + Math.random() * 0.18;

    mesh.position.set(
      (x || 0) + Math.cos(angle) * radialOffset,
      0.16 + Math.random() * 0.08,
      (z || 0) + Math.sin(angle) * radialOffset
    );
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    mesh.scale.setScalar(baseScale * 0.6);

    scene.add(mesh);
    activeDust.push({
      scene,
      mesh,
      vx: Math.cos(angle) * speed,
      vy: 0.45 + Math.random() * 0.55,
      vz: Math.sin(angle) * speed,
      baseScale,
      age: 0,
      duration
    });
    spawned += 1;
  }
  return spawned;
}

export function updateFloorDust(scene, dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (let i = activeDust.length - 1; i >= 0; i -= 1) {
    const puff = activeDust[i];
    if (scene && puff.scene !== scene) continue;
    puff.age += dt;
    const t = clamp(puff.age / Math.max(puff.duration, 0.001), 0, 1);
    const drag = Math.exp(-5.2 * dt);
    puff.vx *= drag;
    puff.vz *= drag;
    puff.mesh.position.x += puff.vx * dt;
    puff.mesh.position.y += puff.vy * (1 - t * 0.65) * dt;
    puff.mesh.position.z += puff.vz * dt;
    puff.mesh.rotation.y += 2.2 * dt;

    // Pop outward quickly, then shrink cleanly to zero
    const envelope = t < 0.25
      ? THREE.MathUtils.lerp(0.6, 1.35, t / 0.25)
      : THREE.MathUtils.lerp(1.35, 0.01, (t - 0.25) / 0.75);
    puff.mesh.scale.setScalar(Math.max(0.01, puff.baseScale * envelope));

    if (puff.age >= puff.duration) {
      puff.scene.remove(puff.mesh);
      if (_dustMeshPool.length < MAX_DUST_POOL) {
        _dustMeshPool.push(puff.mesh);
      }
      activeDust.splice(i, 1);
    }
  }
}

export function clearFloorDust(scene) {
  for (let i = activeDust.length - 1; i >= 0; i -= 1) {
    const puff = activeDust[i];
    if (scene && puff.scene !== scene) continue;
    puff.scene.remove(puff.mesh);
    if (_dustMeshPool.length < MAX_DUST_POOL) {
      _dustMeshPool.push(puff.mesh);
    }
    activeDust.splice(i, 1);
  }
}

/**
 * Controller for dramatic Signature Move lighting dip:
 * dips ambient & bounce fill intensity while keeping the overhead spotlight focused.
 */
export function createSuperFreezeController() {
  let remaining = 0;
  let totalDuration = 0.26;
  let intensity = 0;
  let lastAtmosphere = null;
  let baseline = null;

  function resolveBaseline(atmosphere) {
    const preset = typeof atmosphere?.getPreset === "function" ? atmosphere.getPreset() : null;
    if (preset) {
      return {
        hemi: preset.hemiIntensity,
        bounce: preset.bounceIntensity,
        key: preset.keyIntensity,
        rim: preset.rimIntensity,
        rimAccent: preset.rimAccentIntensity
      };
    }
    if (!baseline && atmosphere?.rig) {
      const rig = atmosphere.rig;
      baseline = {
        hemi: rig.hemiLight?.intensity ?? 0.88,
        bounce: rig.leftBounce?.intensity ?? 19,
        key: rig.keyLight?.intensity ?? 215,
        rim: rig.rimLight?.intensity ?? 1.5,
        rimAccent: rig.rimAccent?.intensity ?? 0.8
      };
    }
    return baseline;
  }

  function applyToAtmosphere(atmosphere, amount) {
    const rig = atmosphere?.rig;
    if (!rig) return;
    const base = resolveBaseline(atmosphere);
    if (!base) return;
    if (rig.hemiLight) rig.hemiLight.intensity = base.hemi * (1 - 0.72 * amount);
    if (rig.leftBounce) rig.leftBounce.intensity = base.bounce * (1 - 0.78 * amount);
    if (rig.rightBounce) rig.rightBounce.intensity = base.bounce * (1 - 0.78 * amount);
    if (rig.keyLight) rig.keyLight.intensity = base.key * (1 + 0.18 * amount);
    if (rig.rimLight) rig.rimLight.intensity = base.rim * (1 + 0.25 * amount);
    if (rig.rimAccent) rig.rimAccent.intensity = base.rimAccent * (1 + 0.25 * amount);
  }

  function trigger(duration = 0.26) {
    const dur = Math.max(0.05, Number.isFinite(duration) ? duration : 0.26);
    totalDuration = dur;
    remaining = dur;
    intensity = 1;
  }

  function update(dt, atmosphere = null) {
    if (atmosphere) lastAtmosphere = atmosphere;
    const targetAtmo = atmosphere || lastAtmosphere;
    if (remaining <= 0 && intensity <= 0) return;

    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    remaining = Math.max(0, remaining - step);

    if (remaining > 0) {
      const fadeWindow = Math.min(totalDuration * 0.45, 0.12);
      intensity = remaining >= fadeWindow ? 1 : clamp(remaining / Math.max(fadeWindow, 0.001), 0, 1);
    } else {
      intensity = 0;
    }

    if (targetAtmo) {
      applyToAtmosphere(targetAtmo, intensity);
    }
    if (intensity <= 0) {
      baseline = null;
    }
  }

  function reset() {
    remaining = 0;
    intensity = 0;
    if (lastAtmosphere) {
      applyToAtmosphere(lastAtmosphere, 0);
    }
    baseline = null;
  }

  return {
    trigger,
    update,
    isActive: () => remaining > 0 || intensity > 0,
    getIntensity: () => intensity,
    reset
  };
}
