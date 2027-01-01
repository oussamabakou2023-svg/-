import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { WEAPONS, type WeaponClass, type WeaponId } from "./config";

export type Team = 0 | 1; // 0 = player's team

export interface Actor {
  name: string;
  team: Team;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  armor: number;
  alive: boolean;
  isPlayer: boolean;
  eye: number;
  kills: number;
  deaths: number;
  protect: number;
}

const GUN_NODE: Record<WeaponClass, string> = { rifle: "AK", smg: "SMG", shotgun: "Shotgun", sniper: "Sniper_2", pistol: "Pistol", knife: "Pistol" };
const SCALE = 0.85;

let blobTex: THREE.Texture | null = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, "rgba(0,0,0,0.55)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return (blobTex = new THREE.CanvasTexture(c));
}
const blobGeo = new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2);
const markGeo = new THREE.ConeGeometry(0.11, 0.2, 4).rotateX(Math.PI);
const markMat = new THREE.MeshBasicMaterial({ color: 0x45f0d8, fog: false });

export class Bot implements Actor {
  name = "";
  team: Team = 1;
  pos = new THREE.Vector3();
  yaw = 0;
  hp = 100;
  maxHp = 100;
  armor = 0;
  alive = true;
  isPlayer = false;
  eye = 1.55;
  kills = 0;
  deaths = 0;
  protect = 0;
  speed = 3.6;
  weapon: WeaponId = "rifle";
  root = new THREE.Group();
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = "";
  private blob: THREE.Mesh;
  private mark: THREE.Mesh | null = null;
  private acc = 0;

  // AI memory
  target: Actor | null = null;
  seenFor = 0;
  lastSeen = new THREE.Vector3();
  memory = 0;
  think = Math.random() * 0.2;
  path: [number, number][] = [];
  repath = 0;
  goal: [number, number] | null = null;
  cooldown = 0;
  burst = 0;
  ammo = 30;
  reloading = 0;
  strafe = 0;
  strafeTime = 0;
  stepAcc = 0;
  stuck = 0;
  flinch = 0;
  respawn = 0;
  dying = 0;
  holdSpot: [number, number] | null = null;
  shooting = 0;
  heavy = false;
  zombie = false;
  private skins: THREE.Material[] = [];
  /** controlled by the other player over the network */
  remote = false;

  constructor(gltf: GLTF, team: Team) {
    this.team = team;
    this.model = clone(gltf.scene);
    this.model.scale.setScalar(SCALE);
    this.model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.frustumCulled = false;
        o.castShadow = true;
      }
    });
    this.root.add(this.model);
    this.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }));
    this.blob.position.y = 0.02;
    this.root.add(this.blob);
    if (team === 0) {
      this.mark = new THREE.Mesh(markGeo, markMat);
      this.mark.position.y = 2.2;
      this.root.add(this.mark);
    }
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of gltf.animations) this.actions.set(clip.name.split("|").pop()!, this.mixer.clipAction(clip));
    this.play("Idle");
  }

  setWeapon(w: WeaponId) {
    this.weapon = w;
    const want = GUN_NODE[WEAPONS[w].cls];
    const all = Object.values(GUN_NODE);
    this.model.traverse((o) => {
      if (all.includes(o.name)) o.visible = o.name === want;
    });
  }

  /** green skin and empty hands */
  makeZombie() {
    this.zombie = true;
    const guns = Object.values(GUN_NODE).concat("Sniper");
    this.model.traverse((o) => {
      if (guns.includes(o.name)) o.visible = false;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.color.multiply(new THREE.Color(this.heavy ? 0xc06a5a : 0x7fb56a));
      m.emissive?.set(this.heavy ? 0x2a0804 : 0x0c2206);
      mesh.material = m;
      this.skins.push(m);
    });
    if (this.heavy) this.model.scale.setScalar(SCALE * 1.2);
  }

  play(name: string) {
    if (this.current === name) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.actions.get(this.current);
    next.reset();
    if (name === "Death" || name === "HitReact") {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    next.fadeIn(0.12).play();
    prev?.fadeOut(0.12);
    this.current = name;
  }

  spawn(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.hp = this.maxHp;
    this.alive = true;
    this.target = null;
    this.memory = 0;
    this.path = [];
    this.goal = null;
    this.reloading = 0;
    this.dying = 0;
    this.ammo = 30;
    this.holdSpot = null;
    this.root.visible = true;
    this.blob.visible = true;
    if (this.mark) this.mark.visible = true;
    this.mixer.stopAllAction();
    this.current = "";
    this.play("Idle");
    this.sync();
    this.mixer.update(0.016);
  }

  die() {
    this.alive = false;
    this.hp = 0;
    this.dying = 3.5;
    this.deaths++;
    this.blob.visible = false;
    this.root.visible = true;
    if (this.mark) this.mark.visible = false;
    this.play("Death");
  }

  sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw + Math.PI;
  }

  animate(dt: number, dist: number, inView: boolean) {
    // reduce animation rate for distant or off-screen characters
    this.acc += dt;
    const interval = !inView ? 0.1 : dist > 30 ? 0.045 : 0;
    if (this.acc >= interval) {
      this.mixer.update(this.acc);
      this.acc = 0;
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    (this.blob.material as THREE.Material).dispose();
    this.skins.forEach((m) => m.dispose());
    this.root.removeFromParent();
  }
}
