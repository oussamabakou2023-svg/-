import * as THREE from "three";
import type { Assets } from "./assets";
import { WEAPONS, type WeaponId, type WeaponLook } from "./config";

/** the gun shrinks while aiming so it does not hide the target */
const ADS_SCALE = 0.55;

/** first person weapon + hands, rendered on top of the world */
export class ViewModel {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
  private holder = new THREE.Group();
  private models = new Map<WeaponId | "grenade", THREE.Group>();
  private muzzles = new Map<WeaponId | "grenade", number>();
  private flash: THREE.Sprite;
  private flashLight = new THREE.PointLight(0xffb45a, 0, 4);
  private current: WeaponId | "grenade" = "pistol";
  /** height that puts each weapon's sight line on the screen centre */
  private sights = new Map<WeaponId | "grenade", number>();
  private aim = 0;
  private kick = 0;
  private swingT = 0;
  private draw = 1;
  private swayX = 0;
  private swayY = 0;
  private bob = 0;
  private flashT = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(assets: Assets, flashTex: THREE.Texture) {
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a6a4a, 1.8));
    const sun = new THREE.DirectionalLight(0xffdfae, 2);
    sun.position.set(1, 2, 0.5);
    this.scene.add(sun, this.holder, this.flashLight);

    const sleeve = new THREE.MeshStandardMaterial({ color: 0x1f7a7c, roughness: 0.85 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.7 });
    this.disposables.push(sleeve, glove);
    const arm = (from: THREE.Vector3, to: THREE.Vector3) => {
      const g = new THREE.Group();
      const dir = to.clone().sub(from);
      const len = dir.length();
      const geo = new THREE.CylinderGeometry(0.035, 0.055, len, 10);
      const fore = new THREE.Mesh(geo, sleeve);
      fore.position.copy(from).addScaledVector(dir, 0.5);
      fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      const hg = new THREE.CapsuleGeometry(0.036, 0.04, 4, 10);
      const hand = new THREE.Mesh(hg, glove);
      hand.position.copy(to);
      hand.quaternion.copy(fore.quaternion);
      g.add(fore, hand);
      this.disposables.push(geo, hg);
      return g;
    };

    const ids: (WeaponId | "grenade")[] = [...(Object.keys(WEAPONS) as WeaponId[]), "grenade"];
    for (const id of ids) {
      const name = id === "grenade" ? "Grenade" : WEAPONS[id].model;
      const scale = id === "grenade" ? 0.25 : WEAPONS[id].scale;
      const cls = id === "grenade" ? "grenade" : WEAPONS[id].cls;
      const look: WeaponLook = id === "grenade" ? {} : WEAPONS[id].look;
      const src = assets.guns.get(name);
      const group = new THREE.Group();
      let muzzle = -0.3;
      if (src) {
        const gun = src.clone(true);
        const pivot = new THREE.Group();
        pivot.add(gun);
        pivot.scale.set(scale * (look.len ?? 1), scale, scale);
        this.tint(gun, look);
        if (id === "knife") pivot.rotation.set(-Math.PI / 2 + 0.35, 0, -0.3);
        else if (id !== "grenade") pivot.rotation.y = -Math.PI / 2;
        group.add(pivot);
        group.updateMatrixWorld(true);
        muzzle = new THREE.Box3().setFromObject(pivot).min.z;
        if (cls !== "knife" && cls !== "grenade") this.sights.set(id, this.sightHeight(pivot));
        muzzle = this.attach(group, pivot, look, muzzle, id);
      }
      group.add(arm(new THREE.Vector3(0.17, -0.3, 0.3), new THREE.Vector3(0.01, -0.035, 0.02)));
      const twoHand = cls === "rifle" || cls === "smg" || cls === "shotgun" || cls === "sniper";
      if (twoHand) group.add(arm(new THREE.Vector3(-0.3, -0.32, 0.06), new THREE.Vector3(-0.015, 0.0, cls === "smg" ? -0.2 : -0.28)));
      if (cls === "pistol") group.add(arm(new THREE.Vector3(-0.22, -0.28, 0.25), new THREE.Vector3(-0.025, -0.055, 0.025)));
      group.visible = false;
      this.holder.add(group);
      this.models.set(id, group);
      this.muzzles.set(id, muzzle);
    }

    const fm = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flash = new THREE.Sprite(fm);
    this.flash.visible = false;
    this.holder.add(this.flash);
    this.disposables.push(fm);
  }

  /** recolour a cloned gun without touching the shared base materials */
  private tint(gun: THREE.Object3D, look: WeaponLook) {
    if (look.body === undefined && look.wood === undefined) return;
    gun.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      const color = m.name === "Grey" ? look.body : m.name.includes("Wood") ? look.wood : undefined;
      if (color === undefined) return;
      const c = m.clone();
      c.color.setHex(color);
      mesh.material = c;
      this.disposables.push(c);
    });
  }

  /** highest point of the gun along its centre line (side posts are ignored so the target shows between them) */
  private sightHeight(pivot: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(pivot);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    let top = -Infinity;
    for (let i = 0; i <= 60; i++) {
      for (const x of [-0.004, 0.0005, 0.004]) {
        ray.set(new THREE.Vector3(x, box.max.y + 0.1, box.min.z + ((box.max.z - box.min.z) * i) / 60), down);
        const hit = ray.intersectObject(pivot, true)[0];
        if (hit) top = Math.max(top, hit.point.y);
      }
    }
    return (Number.isFinite(top) ? top : box.max.y) + 0.008;
  }

  /** add silencer / scope / magazine parts; returns the new muzzle position */
  private attach(group: THREE.Group, pivot: THREE.Object3D, look: WeaponLook, muzzle: number, id: WeaponId | "grenade") {
    if (!look.silencer && !look.scope && !look.sight && !look.drum && !look.mag) return muzzle;
    const pts: THREE.Vector3[] = [];
    pivot.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    });
    const back = Math.max(...pts.map((p) => p.z));
    const len = back - muzzle;
    const slice = (a: number, b: number) => {
      const ys = pts.filter((p) => p.z >= muzzle + len * a && p.z <= muzzle + len * b).map((p) => p.y);
      return ys.length ? { lo: Math.min(...ys), hi: Math.max(...ys) } : { lo: 0, hi: 0.05 };
    };
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.55 });
    this.disposables.push(dark);
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, mat: THREE.Material = dark) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      group.add(m);
      this.disposables.push(geo);
    };
    const tube = (r: number, l: number) => new THREE.CylinderGeometry(r, r, l, 14).rotateX(Math.PI / 2);
    if (look.scope || look.sight) {
      const top = slice(0.45, 0.65).hi;
      const z = muzzle + len * 0.55;
      if (look.scope) {
        add(tube(0.016, 0.17), 0, top + 0.026, z);
        add(tube(0.023, 0.04), 0, top + 0.026, z - 0.09);
        add(new THREE.BoxGeometry(0.012, 0.02, 0.05), 0, top + 0.006, z);
      } else {
        add(new THREE.BoxGeometry(0.03, 0.01, 0.055), 0, top + 0.004, z);
        add(new THREE.TorusGeometry(0.017, 0.0025, 8, 24), 0, top + 0.026, z);
        this.sights.set(id, Math.max(this.sights.get(id) ?? 0, top + 0.026));
      }
    }
    if (look.drum) add(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20).rotateZ(Math.PI / 2), 0, slice(0.36, 0.44).lo - 0.03, muzzle + len * 0.4);
    if (look.mag) add(new THREE.BoxGeometry(0.022, 0.07, 0.035), 0, Math.min(...pts.map((p) => p.y)) - 0.02, back - len * 0.2);
    if (look.silencer) {
      const s = slice(0, 0.04);
      add(tube(0.018, 0.14), 0, (s.lo + s.hi) / 2, muzzle - 0.06);
      muzzle -= 0.13;
    }
    return muzzle;
  }

  equip(id: WeaponId | "grenade") {
    this.models.forEach((m, k) => (m.visible = k === id));
    this.current = id;
    this.draw = 1;
    this.flash.visible = false;
  }

  fire() {
    if (this.current === "knife" || this.current === "grenade") {
      this.swingT = 1;
      return;
    }
    const cls = WEAPONS[this.current].cls;
    this.kick = Math.min(1.4, this.kick + 1);
    this.flashT = 0.045;
    this.flash.visible = true;
    this.flash.position.set(0, 0.05, this.muzzles.get(this.current)! - 0.04);
    this.flash.scale.setScalar(cls === "shotgun" || cls === "sniper" ? 0.32 : WEAPONS[this.current].look.silencer ? 0.08 : 0.2);
    // keep the target readable while aiming
    this.flash.scale.multiplyScalar(1 - this.aim * 0.6);
    this.flash.position.y -= this.aim * 0.03;
    this.flash.material.rotation = Math.random() * 6;
  }

  update(dt: number, moveSpeed: number, grounded: boolean, lookX: number, lookY: number, aim: number, reload: number) {
    this.aim = aim;
    this.kick *= Math.exp(-14 * dt);
    this.draw = Math.max(0, this.draw - dt * 3.5);
    this.swingT = Math.max(0, this.swingT - dt * 3.2);
    this.flashT -= dt;
    if (this.flashT <= 0) this.flash.visible = false;
    this.flashLight.intensity = this.flash.visible ? 6 : 0;
    this.flashLight.position.set(0.15, -0.1, -0.8);
    this.swayX += (THREE.MathUtils.clamp(-lookX * 1.2, -0.05, 0.05) - this.swayX) * Math.min(1, dt * 9);
    this.swayY += (THREE.MathUtils.clamp(lookY * 1.2, -0.05, 0.05) - this.swayY) * Math.min(1, dt * 9);
    if (grounded) this.bob += dt * moveSpeed * 2.1;
    const amp = Math.min(1, moveSpeed / 4.5) * (1 - aim * 0.85);
    const hip = new THREE.Vector3(0.2, -0.2, -0.6);
    const ads = new THREE.Vector3(0, -(this.sights.get(this.current) ?? 0.15) * ADS_SCALE, -0.5);
    const p = hip.lerp(ads, aim);
    const r = reload > 0 ? Math.sin(Math.PI * reload) : 0;
    this.holder.scale.setScalar(1 - aim * (1 - ADS_SCALE));
    const steady = 1 - aim * 0.85;
    const sw = Math.sin(this.swingT * Math.PI);
    this.holder.position.set(
      p.x + Math.cos(this.bob) * 0.012 * amp + this.swayX * steady - sw * 0.14,
      p.y - aim * this.kick * 0.01 + Math.abs(Math.sin(this.bob)) * 0.014 * amp * (1 - aim) + this.swayY * steady - this.draw * 0.3 - r * 0.12,
      p.z + this.kick * 0.055 - sw * 0.18,
    );
    this.holder.rotation.set(this.kick * 0.09 * steady - this.draw * 0.8 - r * 0.35 - sw * 0.5, this.swayX * 1.5 * steady + sw * 0.6 + (1 - aim) * 0.11, r * 0.7);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
