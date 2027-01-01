import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import type { Assets } from "./assets";
import type { MapId } from "./config";

interface Theme {
  sun: [number, number, number]; sunColor: number; sunPower: number;
  horizon: number[]; zenith: number[]; cloud: number[]; stars: number;
  fog: number; fogNear: number; hemiSky: number; hemiGround: number; hemi: number; env: number;
  sites: [number, number, number, number];
}
const THEMES: Record<MapId, Theme> = {
  port: { sun: [0.55, 0.62, 0.38], sunColor: 0xffdfae, sunPower: 2.7, horizon: [0.93, 0.78, 0.6], zenith: [0.18, 0.45, 0.82], cloud: [1, 0.95, 0.9], stars: 0, fog: 0xe3c9a5, fogNear: 45, hemiSky: 0xbfdcff, hemiGround: 0xa07c55, hemi: 1.15, env: 0.28, sites: [24, -8, -24, -6] },
  snow: { sun: [-0.5, 0.5, 0.45], sunColor: 0xfff0dc, sunPower: 1.9, horizon: [0.72, 0.82, 0.92], zenith: [0.2, 0.36, 0.62], cloud: [0.85, 0.9, 0.96], stars: 0, fog: 0xb9cde0, fogNear: 30, hemiSky: 0xcfe2ff, hemiGround: 0x8fa3bd, hemi: 1.0, env: 0.2, sites: [24, -12, -24, -12] },
  medina: { sun: [0.72, 0.42, -0.35], sunColor: 0xffa35c, sunPower: 3.1, horizon: [1.0, 0.52, 0.25], zenith: [0.25, 0.2, 0.48], cloud: [1, 0.6, 0.45], stars: 0, fog: 0xe09a6c, fogNear: 45, hemiSky: 0xd9b8e8, hemiGround: 0xa5603c, hemi: 1.3, env: 0.25, sites: [25, -7, -22, -16] },
  neon: { sun: [-0.4, 0.75, 0.3], sunColor: 0x9db4ff, sunPower: 1.5, horizon: [0.32, 0.08, 0.36], zenith: [0.01, 0.015, 0.07], cloud: [0.12, 0.06, 0.2], stars: 1, fog: 0x241034, fogNear: 40, hemiSky: 0x8fa0ff, hemiGround: 0x8a3f86, hemi: 1.7, env: 0.12, sites: [24, -8, -24, -8] },
  desert: { sun: [0.4, 0.75, 0.3], sunColor: 0xfff0c8, sunPower: 3, horizon: [0.92, 0.82, 0.62], zenith: [0.2, 0.5, 0.86], cloud: [1, 0.97, 0.92], stars: 0, fog: 0xe6cc9c, fogNear: 45, hemiSky: 0xcfe4ff, hemiGround: 0xb08a58, hemi: 1.15, env: 0.28, sites: [23, -10, -23, -8] },
  factory: { sun: [-0.45, 0.6, 0.4], sunColor: 0xe8eef5, sunPower: 2, horizon: [0.6, 0.64, 0.7], zenith: [0.25, 0.3, 0.42], cloud: [0.7, 0.72, 0.76], stars: 0, fog: 0x9aa1ab, fogNear: 35, hemiSky: 0xd0dcec, hemiGround: 0x6a6660, hemi: 1.3, env: 0.22, sites: [24, -8, -24, -8] },
};

export interface Box {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  barrel?: Barrel;
  door?: boolean;
}

/** a doorway of the zombie house that can be bought, broken and repaired */
export interface Door {
  mesh: THREE.Group;
  box: Box;
  x: number;
  z: number;
  hp: number;
}

/** half size of the zombie house */
export const HOUSE = 8;

export interface Barrel {
  mesh: THREE.Object3D;
  box: Box;
  hp: number;
  x: number;
  z: number;
}

export interface Hit {
  dist: number;
  normal: THREE.Vector3;
  box: Box | null;
}

export const HALF = 36;
export const SITES = [
  { id: "A", x: 24, z: -8, r: 5 },
  { id: "B", x: -24, z: -6, r: 5 },
];

type P2 = [number, number];
export const SPAWNS: { south: P2[]; north: P2[]; any: P2[] } = {
  south: [[0, 31], [-4, 31], [4, 31], [-8, 30], [8, 30], [-2, 33], [2, 33]],
  north: [[0, -31], [-4, -31], [4, -31], [-8, -30], [8, -30], [-2, -33], [2, -33]],
  any: [[0, 31], [0, -31], [-30, 28], [30, 28], [-30, -28], [30, -28], [-24, 4], [24, 4], [0, 10], [0, -25], [-18, -18], [18, 16]],
};

const NIGHT: Theme = { sun: [-0.35, 0.6, -0.5], sunColor: 0x9fb8ff, sunPower: 1.1, horizon: [0.07, 0.1, 0.17], zenith: [0.005, 0.01, 0.035], cloud: [0.05, 0.07, 0.11], stars: 1, fog: 0x0b1220, fogNear: 14, hemiSky: 0x6f86c0, hemiGround: 0x2a2a22, hemi: 0.95, env: 0.08, sites: [24, -8, -24, -8] };

export class World {
  group = new THREE.Group();
  solids: Box[] = [];
  barrels: Barrel[] = [];
  doors: Door[] = [];
  sun!: THREE.DirectionalLight;
  private grid = new Uint8Array(HALF * 2 * HALF * 2);
  private readonly N = HALF * 2;
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private matCache = new Map<THREE.Material, THREE.Material>();
  private disposables: { dispose(): void }[] = [];

  private theme: Theme;

  constructor(private assets: Assets, private low: boolean, private map: MapId = "port", private zombie = false) {
    this.theme = zombie ? NIGHT : THEMES[map];
    // the rest of the game reads the bomb sites from this shared list
    [SITES[0].x, SITES[0].z, SITES[1].x, SITES[1].z] = this.theme.sites;
  }

  private mat(params: THREE.MeshStandardMaterialParameters) {
    const m = this.low
      ? new THREE.MeshLambertMaterial({ color: params.color, map: params.map, side: params.side })
      : new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...params });
    this.disposables.push(m);
    return m;
  }

  private push(mat: THREE.Material, geo: THREE.BufferGeometry) {
    let list = this.buckets.get(mat);
    if (!list) this.buckets.set(mat, (list = []));
    list.push(geo);
  }

  /** textured box with world-scaled UVs */
  private block(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, solid = true, tile = 3) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: P2[] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        uv.setXY(k, (uv.getX(k) * dims[f][0]) / tile, (uv.getY(k) * dims[f][1]) / tile);
      }
    g.translate(x, y + h / 2, z);
    this.push(mat, g);
    if (solid) this.solids.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
  }

  private convert(src: THREE.Material): THREE.Material {
    let m = this.matCache.get(src);
    if (!m) {
      const s = src as THREE.MeshStandardMaterial;
      m = this.mat({ color: s.color.clone(), map: s.map, side: s.side, roughness: 0.75, metalness: 0.05 });
      if (s.alphaTest || s.transparent) (m as THREE.MeshStandardMaterial).alphaTest = 0.4;
      this.matCache.set(src, m);
    }
    return m;
  }

  /** place a kit prop; rot is in quarter turns. collider: null = none, number = square half-size */
  private prop(name: string, x: number, z: number, rot = 0, y = 0, scale = 1, collider?: number | null) {
    const src = this.assets.env.get(name);
    if (!src) return;
    const obj = src.clone(true);
    obj.position.set(x, y, z);
    obj.rotation.set(0, (rot * Math.PI) / 2, 0);
    obj.scale.multiplyScalar(scale);
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = new THREE.BufferGeometry();
      for (const key of ["position", "normal", "uv"]) {
        const a = mesh.geometry.getAttribute(key);
        const size = key === "uv" ? 2 : 3;
        const arr = new Float32Array(mesh.geometry.getAttribute("position").count * size);
        if (a)
          for (let i = 0; i < a.count; i++)
            for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(i, c);
        g.setAttribute(key, new THREE.BufferAttribute(arr, size));
      }
      const idx = mesh.geometry.index;
      g.setIndex(idx ? Array.from(idx.array) : [...Array(g.attributes.position.count).keys()]);
      g.applyMatrix4(mesh.matrixWorld);
      this.push(this.convert(mesh.material as THREE.Material), g);
    });
    if (collider === null) return;
    if (collider !== undefined) {
      this.solids.push({ x0: x - collider, x1: x + collider, y0: y, y1: y + 4, z0: z - collider, z1: z + collider });
    } else {
      const b = new THREE.Box3().setFromObject(obj);
      this.solids.push({ x0: b.min.x, x1: b.max.x, y0: Math.max(0, b.min.y), y1: b.max.y, z0: b.min.z, z1: b.max.z });
    }
  }

  private barrel(x: number, z: number) {
    const src = this.assets.env.get("ExplodingBarrel");
    if (!src) return;
    const mesh = src.clone(true);
    mesh.position.set(x, 0, z);
    this.group.add(mesh);
    const box: Box = { x0: x - 0.38, x1: x + 0.38, y0: 0, y1: 1.02, z0: z - 0.38, z1: z + 0.38 };
    const b: Barrel = { mesh, box, hp: 60, x, z };
    box.barrel = b;
    this.barrels.push(b);
    this.solids.push(box);
  }

  build(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shadowSize: number) {
    const ground = this.zombie ? this.buildZombie() : this.map === "desert" || this.map === "factory" ? this.buildExtra(this.map === "factory") : this.map === "snow" ? this.buildSnow() : this.map === "medina" ? this.buildMedina() : this.map === "neon" ? this.buildNeon() : this.buildPort();
    this.carveWords();
    this.finish(scene, renderer, shadowSize, ground);
  }

  /** words chiselled into the bricks of the outer walls, each with its own lettering, size and place */
  private carveWords() {
    type Style = "deep" | "outline" | "worn" | "framed";
    // wall: n/s run along x, e/w run along z; at = wanted position along that wall
    const words: { text: string; wall: "n" | "s" | "e" | "w"; at: number; y: number; w: number; h: number; tilt: number; font: string; style: Style }[] = [
      { text: "أسامة", wall: "s", at: 14, y: 2.5, w: 7, h: 3, tilt: 0, font: "900 250px 'Segoe UI', Tahoma, sans-serif", style: "deep" },
      { text: "باكو", wall: "w", at: 14, y: 2.1, w: 5, h: 2.6, tilt: 0.07, font: "700 270px 'Arabic Typesetting', 'Sakkal Majalla', 'Times New Roman', serif", style: "worn" },
      { text: "مطوّر", wall: "e", at: -20, y: 2.7, w: 5, h: 2.4, tilt: -0.05, font: "700 220px 'Traditional Arabic', 'Times New Roman', serif", style: "outline" },
      { text: "اللعبة", wall: "s", at: -12, y: 1.8, w: 4.4, h: 2.1, tilt: -0.04, font: "700 220px Tahoma, Arial, sans-serif", style: "worn" },
      { text: "أسامة باكو", wall: "n", at: -14, y: 2.5, w: 9, h: 2.6, tilt: 0, font: "700 210px 'Times New Roman', 'Traditional Arabic', serif", style: "framed" },
    ];
    for (const word of words) {
      const tex = this.carving(word.text, word.font, word.style, word.w / word.h);
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false });
      const geo = new THREE.PlaneGeometry(word.w, word.h);
      const mesh = new THREE.Mesh(geo, mat);
      const alongX = word.wall === "n" || word.wall === "s";
      const side = word.wall === "s" || word.wall === "e" ? 1 : -1;
      const at = this.clearWall(alongX, side, word.at, word.w / 2);
      const edge = side * (HALF - 0.015);
      mesh.position.set(alongX ? at : edge, word.y, alongX ? edge : at);
      mesh.rotation.y = alongX ? (side > 0 ? Math.PI : 0) : (-side * Math.PI) / 2;
      mesh.rotateZ(word.tilt);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.disposables.push(tex, mat, geo);
    }
  }

  /** nearest stretch of wall that no tree, crate or container hides */
  private clearWall(alongX: boolean, side: number, want: number, half: number) {
    const blocked = (c: number) =>
      this.solids.some((b) => {
        const [a0, a1, d0, d1] = alongX ? [b.x0, b.x1, b.z0, b.z1] : [b.z0, b.z1, b.x0, b.x1];
        const near = side > 0 ? d1 > HALF - 5 && d0 < HALF - 0.1 : d0 < -HALF + 5 && d1 > -HALF + 0.1;
        return near && b.y1 > 1 && a1 > c - half - 0.8 && a0 < c + half + 0.8;
      });
    for (let k = 0; k < 60; k++)
      for (const c of [want + k * 0.5, want - k * 0.5]) if (Math.abs(c) < HALF - half - 1 && !blocked(c)) return c;
    return want;
  }

  /** transparent texture of a cut in the stone: dark recess, shadowed upper lip, lit lower lip */
  private carving(text: string, font: string, style: "deep" | "outline" | "worn" | "framed", aspect: number) {
    const W = 1024;
    const H = Math.round(W / aspect);
    const layer = () => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      return c;
    };
    // 1. the shape that gets cut away
    const mask = layer();
    const m = mask.getContext("2d")!;
    m.direction = "rtl";
    m.textAlign = "center";
    m.textBaseline = "alphabetic";
    m.lineJoin = "round";
    m.font = font;
    const box = m.measureText(text);
    const tw = box.actualBoundingBoxLeft + box.actualBoundingBoxRight;
    const th = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
    const room = style === "framed" ? 0.74 : 0.86;
    const k = Math.min((W * room) / tw, (H * room) / th);
    m.save();
    m.translate(W / 2, H / 2);
    m.scale(k, k);
    m.translate((box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    if (style === "outline") {
      m.lineWidth = 20 / k;
      m.strokeText(text, 0, 0);
      m.globalCompositeOperation = "destination-out";
      m.lineWidth = 3 / k;
      m.fillText(text, 0, 0);
    } else {
      m.fillText(text, 0, 0);
      m.lineWidth = 5 / k;
      m.strokeText(text, 0, 0);
    }
    m.restore();
    if (style === "framed") {
      m.lineWidth = 12;
      m.strokeRect(24, 24, W - 48, H - 48);
    }
    // 2. chipped edges and, on old carvings, spots the weather has filled again
    m.globalCompositeOperation = "destination-out";
    for (let i = 0; i < (style === "worn" ? 1500 : 500); i++) {
      m.beginPath();
      m.arc(Math.random() * W, Math.random() * H, 1 + Math.random() * (style === "worn" ? 5 : 2.5), 0, 7);
      m.fill();
    }
    // 3. light it: `part` keeps the mask minus (or outside) a shifted copy of itself
    const part = (dx: number, dy: number, color: string, inside: boolean) => {
      const c = layer();
      const g = c.getContext("2d")!;
      g.drawImage(mask, inside ? 0 : dx, inside ? 0 : dy);
      g.globalCompositeOperation = "destination-out";
      g.drawImage(mask, inside ? dx : 0, inside ? dy : 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
      return c;
    };
    const out = layer();
    const o = out.getContext("2d")!;
    const depth = style === "deep" ? 11 : style === "worn" ? 6 : 8;
    const fill = part(W, H, style === "worn" ? "rgba(26,17,9,0.5)" : "rgba(22,14,7,0.62)", true);
    o.drawImage(fill, 0, 0);
    for (let i = depth; i > 0; i -= 2) o.drawImage(part(i * 0.6, i, "rgba(8,5,2,0.3)", true), 0, 0);
    o.drawImage(part(-3, -4, "rgba(255,226,178,0.4)", true), 0, 0);
    o.drawImage(part(2, 4, "rgba(255,232,190,0.55)", false), 0, 0);
    const tex = new THREE.CanvasTexture(out);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  private buildPort() {
    const { sand, plaster, brick } = this.assets;
    const ground = this.mat({ map: sand, color: 0xe9d6b8 });
    const wall = this.mat({ map: brick, color: 0xffffff });
    const stucco = this.mat({ map: plaster, color: 0xfff1dc });
    const trim = this.mat({ map: plaster, color: 0x9a7b5c });
    const teal = this.mat({ map: plaster, color: 0x4fa7a0 });
    const coral = this.mat({ map: plaster, color: 0xd9795a });
    const dark = this.mat({ color: 0x26333f, roughness: 0.3, metalness: 0.4 });
    const paint = this.mat({ color: 0xf2b035 });

    const gg = new THREE.PlaneGeometry(HALF * 2 + 60, HALF * 2 + 60);
    gg.rotateX(-Math.PI / 2);
    const uv = gg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 30);
    this.push(ground, gg);

    // perimeter
    const H = HALF;
    for (const s of [-1, 1]) {
      this.block(wall, 0, 0, s * (H + 0.5), H * 2 + 2, 5, 1);
      this.block(wall, s * (H + 0.5), 0, 0, 1, 5, H * 2);
      this.block(trim, 0, 5, s * (H + 0.5), H * 2 + 2.3, 0.35, 1.3, false);
      this.block(trim, s * (H + 0.5), 5, 0, 1.3, 0.35, H * 2, false);
    }

    // lane dividers
    const vwall = (x: number, a: number, b: number, h = 4.2) => {
      this.block(stucco, x, 0, (a + b) / 2, 1, h, b - a);
      this.block(trim, x, h, (a + b) / 2, 1.25, 0.25, b - a + 0.25, false);
    };
    vwall(-12, -22, -12); vwall(-12, -6, 8); vwall(-12, 14, 22);
    vwall(12, -22, -10); vwall(12, -4, 6); vwall(12, 12, 22);
    // mid gates
    const hwall = (z: number, a: number, b: number, mat = stucco, h = 4.2) => {
      this.block(mat, (a + b) / 2, 0, z, b - a, h, 1);
      this.block(trim, (a + b) / 2, h, z, b - a + 0.25, 0.25, 1.25, false);
    };
    hwall(18, -11.5, -3, teal); hwall(18, 3, 11.5, teal);
    hwall(-18, -11.5, -3, coral); hwall(-18, 3, 11.5, coral);
    // archway lintels
    this.block(trim, 0, 3.6, 18, 6.2, 0.7, 1.1);
    this.block(trim, 0, 3.6, -18, 6.2, 0.7, 1.1);
    // flank walls near spawns
    hwall(24, -28, -18, stucco, 3.2); hwall(24, 18, 28, stucco, 3.2);
    hwall(-22, -30, -21, stucco, 3.2); hwall(-22, 21, 30, stucco, 3.2);
    // low cover walls
    this.block(trim, 0, 0, 0, 5, 1.15, 0.8);
    this.block(trim, -24, 0, 11, 6, 1.15, 0.8);
    this.block(trim, 25, 0, 10, 5, 1.15, 0.8);

    // site markers
    for (const s of SITES) {
      for (const k of [-1, 1]) {
        this.block(paint, s.x, 0.01, s.z + k * s.r, s.r * 2, 0.02, 0.25, false);
        this.block(paint, s.x + k * s.r, 0.01, s.z, 0.25, 0.02, s.r * 2, false);
      }
      this.sign(s.id, s.x > 0 ? H - 0.02 : -H + 0.02, 3.2, s.z, s.x > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    this.sign("A", 11.45, 2.8, 2, -Math.PI / 2);
    this.sign("B", -11.45, 2.8, 2, Math.PI / 2);

    // props: mid
    this.prop("Container_Long", -6.5, -10, 1);
    this.prop("Container_Small", 7, 9);
    this.prop("Crate", 5.5, 9);
    this.prop("Crate", -3, 0.2); this.prop("Crate", 3.1, -0.2, 1);
    this.prop("SackTrench", 2, -12); this.prop("Barrier_Single", -3, 9);
    this.prop("Debris_Tires", 9, -14);
    this.prop("CardboardBoxes_3", -10.5, 2);
    this.barrel(8, -2); this.barrel(-8.5, 12);
    // A site (east)
    this.prop("Container_Long", 27, -13);
    this.prop("Container_Small", 19.5, -4);
    this.prop("Crate", 18, -4); this.prop("Crate", 23, -7); this.prop("Crate", 23.8, -7); this.prop("Crate", 23.4, -7, 0, 0.79);
    this.prop("SackTrench", 28, -2, 1); this.prop("Barrier_Single", 21, -12);
    this.barrel(31, -8); this.barrel(16, -14);
    // B site (west)
    this.prop("Container_Long", -27, -10, 1);
    this.prop("Container_Long", -20, 0);
    this.prop("Crate", -17.4, 0); this.prop("Crate", -23, -6); this.prop("Crate", -23, -6, 0, 0.79); this.prop("Crate", -22.2, -6);
    this.prop("SackTrench_Small", -20, -13); this.prop("Barrier_Single", -30, -3, 1);
    this.prop("GasTank", -34, -14); this.prop("GasTank", -34, -12.8);
    this.barrel(-16, -9);
    // long lanes
    this.prop("Debris_BrokenCar", -28, 17);
    this.prop("Debris_BrokenCar", 20, 16, 1);
    this.prop("WaterTank_Floor", 32, 16);
    this.prop("TrashContainer", -34.8, 7, 1);
    this.prop("Container_Small", 31, 3);
    this.prop("Container_Long", -20, 29, 1);
    this.prop("Container_Long", 22, -29);
    this.prop("Container_Small", -18, -28);
    this.prop("Pipes", 14, 28, 1);
    this.prop("Barrier_Single", -15, 17); this.prop("Barrier_Single", 16, -18);
    this.prop("SackTrench_Small", 6, 25); this.prop("SackTrench_Small", -6, -25, 2);
    this.prop("Crate", -31, -31); this.prop("Crate", 31, 31); this.prop("CardboardBoxes_1", 30, 31);
    this.prop("Tank", -33, 33); this.prop("GasCan", 33, -34);
    // decoration
    for (const [x, z] of [[-34, 22], [34, 24], [-33, -32], [34, -24], [14, 34], [-14, -34]] as P2[])
      this.prop("Tree_" + (1 + (Math.abs(x + z) % 3)), x, z, Math.abs(x) % 4, 0, 1, 0.3);
    for (const [x, z, r] of [[-11, 27, 1], [11, -27, 3], [-35, -1, 1], [35, -18, 3]] as number[][])
      this.prop("StreetLight", x, z, r, 0, 1, 0.2);
    for (let i = 0; i < 26; i++) {
      const x = Math.sin(i * 91.7) * 33;
      const z = Math.cos(i * 47.3) * 33;
      this.prop(i % 3 ? "Debris_Pile" : "WoodPlanks", x, z, i % 4, i % 3 ? -0.08 : -0.06, 0.8, null);
    }

    // skyline buildings outside the arena
    const cols = [stucco, teal, coral, trim, stucco];
    let k = 0;
    for (let side = 0; side < 4; side++) {
      for (let p = -32; p <= 32; p += 13) {
        k++;
        const h = 7 + ((k * 37) % 9);
        const off = H + 7 + ((k * 13) % 5);
        const x = side < 2 ? p : side === 2 ? off : -off;
        const z = side < 2 ? (side === 0 ? off : -off) : p;
        const w = 10;
        this.block(cols[k % cols.length], x, 0, z, w, h, w, false);
        this.block(trim, x, h, z, w + 0.6, 0.5, w + 0.6, false);
        for (let fl = 6; fl < h - 1; fl += 2.6)
          for (let c = -3; c <= 3; c += 3) {
            if (side < 2) this.block(dark, x + c, fl, z - Math.sign(z) * (w / 2), 1.4, 1.5, 0.12, false);
            else this.block(dark, x - Math.sign(x) * (w / 2), fl, z + c, 0.12, 1.5, 1.4, false);
          }
      }
    }

    return ground;
  }

  // ---------- shared pieces for the themed maps ----------
  private floor(color: number) {
    const mat = this.mat({ map: this.assets.sand, color });
    const g = new THREE.PlaneGeometry(HALF * 2 + 120, HALF * 2 + 120);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 44, uv.getY(i) * 44);
    this.push(mat, g);
    return mat;
  }

  private glow(color: number) {
    const m = new THREE.MeshBasicMaterial({ color });
    this.disposables.push(m);
    return m;
  }

  private cone(mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 7, top = 0, sx = 1, sz = 1) {
    const g = new THREE.CylinderGeometry(top, r, h, seg);
    if (seg === 4) g.rotateY(Math.PI / 4);
    g.scale(sx, 1, sz);
    g.translate(x, y + h / 2, z);
    this.push(mat, g);
  }

  private border(mat: THREE.Material, cap: THREE.Material, h = 5) {
    const H = HALF;
    for (const s of [-1, 1]) {
      this.block(mat, 0, 0, s * (H + 0.5), H * 2 + 2, h, 1);
      this.block(mat, s * (H + 0.5), 0, 0, 1, h, H * 2);
      this.block(cap, 0, h, s * (H + 0.5), H * 2 + 2.3, 0.35, 1.3, false);
      this.block(cap, s * (H + 0.5), h, 0, 1.3, 0.35, H * 2, false);
    }
  }

  private markSites(mat: THREE.Material) {
    for (const s of SITES) {
      for (const k of [-1, 1]) {
        this.block(mat, s.x, 0.01, s.z + k * s.r, s.r * 2, 0.03, 0.25, false);
        this.block(mat, s.x + k * s.r, 0.01, s.z, 0.25, 0.03, s.r * 2, false);
      }
      const e = s.x > 0 ? 1 : -1;
      this.sign(s.id, e * (HALF - 0.02), 3.2, s.z, (-e * Math.PI) / 2);
    }
  }

  // ---------- zombie night: a house with four doorways in a graveyard ----------
  private buildZombie() {
    const { plaster, brick } = this.assets;
    const ground = this.floor(0x4c5240);
    const wall = this.mat({ map: brick, color: 0x8a7a72 });
    const trim = this.mat({ map: plaster, color: 0x3a302a });
    const stone = this.mat({ map: plaster, color: 0x767c86 });
    const wood = this.mat({ map: plaster, color: 0x7a4e2a });
    const lamp = this.glow(0xffb347);
    this.border(this.mat({ map: brick, color: 0x4a4a52 }), trim, 4);
    const H = HOUSE;
    for (const s of [-1, 1])
      for (const alongX of [true, false]) {
        const put = (mat: THREE.Material, at: number, y: number, len: number, h: number, solid = true) =>
          alongX ? this.block(mat, at, y, s * H, len, h, 0.5, solid) : this.block(mat, s * H, y, at, 0.5, h, len, solid);
        for (const k of [-1, 1]) {
          put(wall, k * 7.15, 0, 2.2, 3.4); // corner
          put(wall, k * 4.75, 0, 2.6, 1.1); // window sill: shoot through, no walking through
          put(trim, k * 4.75, 2.4, 2.6, 1); // window top
          put(wall, k * 2.45, 0, 2, 3.4); // door frame
        }
        put(trim, 0, 2.8, 2.9, 0.6); // above the door
      }
    for (const x of [-4, 4]) for (const z of [-4, 4]) {
      this.block(lamp, x, 3.1, z, 0.35, 0.25, 0.35, false);
      const light = new THREE.PointLight(0xffa94d, 14, 13);
      light.position.set(x, 2.9, z);
      this.group.add(light);
    }
    this.prop("Crate", -6.8, -6.8); this.prop("Crate", 6.8, 6.8); this.prop("CardboardBoxes_1", 6.6, -6.8);
    // graves
    for (let i = 0; i < 46; i++) {
      const x = Math.sin(i * 91.7) * 31;
      const z = Math.cos(i * 47.3) * 31;
      if (Math.abs(x) < 13 && Math.abs(z) < 13) continue;
      if (Math.abs(x) < 2.5 || Math.abs(z) < 2.5) continue;
      this.block(stone, x, 0, z, 0.9, 1.1, 0.3);
      this.block(stone, x, 1.1, z, 0.55, 0.25, 0.3, false);
    }
    for (const s of [-1, 1]) {
      this.prop("Debris_BrokenCar", s * 18, s * 15);
      this.prop("Container_Small", s * 24, -s * 20);
      this.barrel(s * 12, s * 4); this.barrel(-s * 4, s * 13);
      for (const t of [-1, 1]) this.prop("Tree_1", s * 27, t * 27, 0, 0, 1, 0.3);
    }
    // doorways: the barricade exists only once it is bought
    for (const [x, z] of [[0, H], [0, -H], [H, 0], [-H, 0]]) {
      const alongX = x === 0;
      const mesh = new THREE.Group();
      for (const [px, py, pw, ph] of [[0, 0.2, 2.9, 0.3], [0, 0.6, 2.9, 0.3], [0, 1.0, 2.9, 0.3], [-1.2, 0, 0.25, 1.35], [1.2, 0, 0.25, 1.35]]) {
        const geo = new THREE.BoxGeometry(pw, ph, 0.3);
        const plank = new THREE.Mesh(geo, wood);
        plank.position.set(px, py + ph / 2, 0);
        mesh.add(plank);
        this.disposables.push(geo);
      }
      mesh.position.set(x, 0, z);
      if (!alongX) mesh.rotation.y = Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      const hx = alongX ? 1.45 : 0.25, hz = alongX ? 0.25 : 1.45;
      this.doors.push({ mesh, x, z, hp: 0, box: { x0: x - hx, x1: x + hx, y0: 0, y1: 1.35, z0: z - hz, z1: z + hz, door: true } });
    }
    return ground;
  }

  setDoor(d: Door, hp: number) {
    d.hp = Math.max(0, hp);
    const i = this.solids.indexOf(d.box);
    d.mesh.visible = d.hp > 0;
    if (d.hp > 0 && i < 0) this.solids.push(d.box);
    if (d.hp <= 0 && i >= 0) this.solids.splice(i, 1);
  }

  // ---------- snow village ----------
  private buildSnow() {
    const { plaster, brick } = this.assets;
    const ground = this.floor(0xf4f8ff);
    const snow = this.mat({ map: plaster, color: 0xffffff });
    const wood = this.mat({ map: plaster, color: 0x7a4e30 });
    const wood2 = this.mat({ map: plaster, color: 0x96603a });
    const beam = this.mat({ map: plaster, color: 0x3d2617 });
    const stone = this.mat({ map: brick, color: 0x9aa9bb });
    const pine = this.mat({ color: 0x24513f });
    const ice = this.mat({ color: 0x8fd0ee, roughness: 0.12, metalness: 0.1 });
    const lamp = this.glow(0xffc766);
    this.border(stone, snow, 4.5);
    this.markSites(this.mat({ color: 0xe0483a }));

    const cabins = [
      [-14, 15, 8, 7], [14, 15, 8, 7], [0, 20, 9, 5], [-12, -4, 6, 9], [12, -4, 6, 9],
      [0, -20, 9, 5], [-29, 4, 8, 7], [29, 4, 8, 7], [-13, -23, 7, 6], [13, -23, 7, 6],
    ];
    cabins.forEach(([x, z, w, d], i) => {
      const h = 3.4 + (i % 3) * 0.3;
      this.block(i % 2 ? wood : wood2, x, 0, z, w, h, d);
      for (let y = 0.5; y < h; y += 0.6) this.block(beam, x, y, z, w + 0.08, 0.07, d + 0.08, false);
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.block(beam, x + (a * w) / 2, 0, z + (b * d) / 2, 0.35, h, 0.35, false);
      this.cone(beam, x, h, z, 1, 2.2, 4, 0, w * 0.86, d * 0.86);
      this.cone(snow, x, h + 0.16, z, 1, 2.3, 4, 0, w * 0.84, d * 0.84);
      this.block(stone, x + w * 0.25, h, z + d * 0.2, 0.8, 2.4, 0.8, false);
      this.block(snow, x + w * 0.25, h + 2.4, z + d * 0.2, 0.95, 0.2, 0.95, false);
      for (const b of [-1, 1]) {
        this.block(lamp, x - w * 0.25, 1.4, z + b * (d / 2 + 0.02), 1.1, 1, 0.1, false);
        this.block(beam, x + w * 0.2, 0, z + b * (d / 2 + 0.03), 1.2, 2.3, 0.12, false);
      }
    });
    // frozen pond and snow banks around it
    this.cone(ice, 0, 0, 0, 6, 0.03, 28, 6);
    for (const s of [-1, 1]) {
      this.block(snow, 0, 0, s * 8, 6, 1.15, 1.1);
      this.block(snow, s * 20, 0, 7, 1.1, 1.15, 5);
      this.block(snow, s * 24, 0, -4.5, 5, 1.15, 1);
      this.block(wood, s * 6.5, 0, -12, 3.5, 1, 0.9);
      this.prop("Crate", s * 22, -13); this.prop("Crate", s * 22.9, -13); this.prop("Crate", s * 22.4, -13, 0, 0.79);
      this.prop("Container_Small", s * 27.5, -15);
      this.prop("SackTrench", s * 20, -19); this.prop("SackTrench_Small", s * 7, 26);
      this.prop("Crate", s * 24, 22); this.prop("Crate", s * 24, 23);
      this.barrel(s * 30, -9); this.barrel(s * 8, 5);
    }
    this.prop("Debris_BrokenCar", -25, 15); this.prop("Debris_BrokenCar", 24, 14, 1);
    const tree = (x: number, z: number, k: number, solid: boolean) => {
      this.cone(beam, x, 0, z, 0.25 * k, 1.4 * k, 6, 0.2 * k);
      for (let i = 0; i < 3; i++) {
        this.cone(pine, x, (1 + i * 1.1) * k, z, (1.6 - i * 0.4) * k, 1.8 * k);
        this.cone(snow, x, (1.75 + i * 1.1) * k, z, (0.95 - i * 0.24) * k, 1.1 * k);
      }
      if (solid) this.solids.push({ x0: x - 0.3, x1: x + 0.3, y0: 0, y1: 4, z0: z - 0.3, z1: z + 0.3 });
    };
    for (const [x, z] of [[-33, 24], [33, 23], [-33, -22], [33, -23], [-20, 27], [20, 27], [-22, -29], [22, -29], [-6, 13], [6, 13], [-18, 3], [18, 3], [-33, -3], [33, -3]] as P2[]) tree(x, z, 1.1, true);
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      const r = 56 + (i % 4) * 4;
      tree(Math.cos(a) * r, Math.sin(a) * r, 2 + (i % 3) * 0.6, false);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      const h = 34 + ((i * 17) % 23);
      this.cone(stone, Math.cos(a) * 125, -2, Math.sin(a) * 125, 34, h, 6);
      this.cone(snow, Math.cos(a) * 125, -2 + h * 0.5, Math.sin(a) * 125, 17.6, h * 0.52, 6);
    }
    this.snowfall();
    return ground;
  }

  private snowfall() {
    const n = this.low ? 900 : 2600;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 84;
      pos[i * 3 + 1] = Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 84;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 } },
      vertexShader: `uniform float t; void main(){ vec3 p=position; p.y=mod(p.y-t*2.2,22.0);
        p.x+=sin(t*0.8+position.y*3.0)*0.6; p.z+=cos(t*0.6+position.x)*0.5;
        vec4 m=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*m; gl_PointSize=clamp(46.0/-m.z,1.5,9.0); }`,
      fragmentShader: "void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(1.0,1.0,1.0,0.8*(1.0-d*1.6)); }",
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.onBeforeRender = () => (mat.uniforms.t.value = performance.now() / 1000);
    this.group.add(pts);
    this.disposables.push(geo, mat);
  }

  private buildExtra(factory: boolean) {
    const { plaster, brick } = this.assets;
    const ground = this.floor(factory ? 0x8d9096 : 0xe4bd7c);
    const cap = this.mat({ map: plaster, color: factory ? 0x3a3f46 : 0xf0d9ab });
    const a = this.mat({ map: plaster, color: factory ? 0x3f6f8f : 0x7d8450 });
    const b = this.mat({ map: plaster, color: factory ? 0xb5622f : 0xb58a54 });
    this.border(this.mat({ map: brick, color: factory ? 0x7b6a62 : 0xd2a86e }), cap, 5.5);
    this.markSites(this.mat({ color: 0xe0483a }));
    const blocks = factory
      ? [[-14,16,10,3],[14,16,10,3],[-15,0,3,14],[15,0,3,14],[0,-2,8,4],[-8,-18,12,3],[8,-22,3,8],[-28,12,8,3],[28,12,8,3],[0,14,4,4]]
      : [[-18,18,8,6],[18,18,8,6],[0,14,10,2],[-10,0,4,10],[10,-4,4,10],[0,-18,12,5],[-28,8,6,8],[28,6,6,8],[-14,-22,5,5],[15,-22,5,5]];
    blocks.forEach(([x, z, w, d], i) => {
      const h = factory ? 3.2 : 3 + (i % 3) * 0.7;
      this.block(i % 2 ? a : b, x, 0, z, w, h, d);
      this.block(cap, x, h, z, w + 0.3, 0.25, d + 0.3, false);
    });
    for (const s of [-1, 1]) {
      this.prop("Crate", s * 6, 7); this.prop("Crate", s * 6.9, 7); this.prop("Crate", s * 6.4, 7, 0, 0.79);
      this.prop("Container_Small", s * 29, -18);
      this.prop("SackTrench", s * 21, -1); this.prop("SackTrench_Small", s * 8, 25);
      this.barrel(s * 22, 10); this.barrel(s * 5, -11);
    }
    this.prop("Debris_BrokenCar", -22, -15); this.prop("Debris_BrokenCar", 21, 27, 1);
    return ground;
  }

  // ---------- old medina ----------
  private buildMedina() {
    const { plaster, brick } = this.assets;
    const ground = this.floor(0xd9a679);
    const walls = [0xc9694a, 0xe0a070, 0xb95540, 0xe8c39a].map((color) => this.mat({ map: plaster, color }));
    const cream = this.mat({ map: plaster, color: 0xf6e3c4 });
    const old = this.mat({ map: brick, color: 0xd98c66 });
    const zellij = this.mat({ map: brick, color: 0x2aa79b });
    const wood = this.mat({ map: plaster, color: 0x5a3520 });
    const water = this.mat({ color: 0x3fb8d8, roughness: 0.1 });
    const cloth = [0xd8433b, 0xf0b429, 0x2a7fb8, 0x3c9a5f].map((color) => this.mat({ color, side: THREE.DoubleSide }));
    const lamp = this.glow(0xffb347);
    this.border(old, cream, 6);
    this.markSites(this.mat({ color: 0xf2b035 }));

    const house = (x: number, z: number, w: number, d: number, h: number, i: number, solid = true) => {
      this.block(walls[i % 4], x, 0, z, w, h, d, solid);
      if (solid) this.block(zellij, x, 0, z, w + 0.06, 1.1, d + 0.06, false, 1.2);
      this.block(cream, x, h, z, w + 0.3, 0.3, d + 0.3, false);
      // crenellations
      for (let a = -w / 2 + 0.4; a <= w / 2 - 0.3; a += 1.3) for (const s of [-1, 1]) this.block(walls[i % 4], x + a, h + 0.3, z + s * (d / 2 - 0.15), 0.6, 0.55, 0.3, false);
      for (const s of [-1, 1]) {
        this.block(cream, x, 0, z + s * (d / 2 + 0.05), 1.9, 2.9, 0.1, false);
        this.block(wood, x, 0, z + s * (d / 2 + 0.1), 1.3, 2.4, 0.1, false);
        this.block(lamp, x + 1.4, 2.5, z + s * (d / 2 + 0.2), 0.25, 0.4, 0.25, false);
        for (const a of [-1, 1]) this.block(wood, x + a * w * 0.32, 3, z + s * (d / 2 + 0.05), 0.9, 1.2, 0.12, false);
        this.block(wood, x + s * (w / 2 + 0.05), 3, z, 0.12, 1.2, 0.9, false);
      }
    };
    [
      [-27, 21, 11, 8, 5.2], [-11, 21, 9, 10, 6], [11, 21, 9, 10, 5], [27, 21, 11, 8, 6.2],
      [-27, 4, 9, 11, 6], [-12, 3, 6, 13, 5], [13, 6, 8, 10, 6.4], [27, 7, 8, 8, 5],
      [-8, -19, 7, 9, 5.4], [9, -16, 9, 8, 6], [25, -21, 10, 7, 5.2],
    ].forEach(([x, z, w, d, h], i) => house(x, z, w, d, h, i));
    // gates across the main street
    const gate = (x: number, z: number, w: number) => {
      const s = (w - 3.6) / 2;
      for (const k of [-1, 1]) this.block(old, x + k * (1.8 + s / 2), 0, z, s, 5, 1.2);
      this.block(old, x, 3.4, z, 3.6, 1.6, 1.2);
      this.block(zellij, x, 3.3, z, 4, 0.35, 1.3, false, 1.2);
      this.block(cream, x, 5, z, w + 0.2, 0.3, 1.5, false);
    };
    gate(0, 20, 13); gate(-18.2, 8, 6.4);
    // fountain square
    this.cone(zellij, 0, 0, -3, 2.3, 0.95, 8, 2.3);
    this.cone(water, 0, 0.95, -3, 2, 0.03, 8, 2);
    this.cone(cream, 0, 0.9, -3, 0.35, 1.4, 8, 0.25);
    this.cone(zellij, 0, 2.2, -3, 0.4, 0.3, 8, 1);
    this.solids.push({ x0: -2.1, x1: 2.1, y0: 0, y1: 1, z0: -5.1, z1: -0.9 });
    // market stalls
    const stall = (x: number, z: number, i: number) => {
      this.block(wood, x, 0, z, 3, 1.05, 1.2);
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.block(wood, x + a * 1.5, 0, z + b * 0.9, 0.12, 2.6, 0.12, false);
      this.block(cloth[i % 4], x, 2.6, z, 3.5, 0.1, 2.4, false);
      for (let k = -1; k <= 1; k++) this.cone(cloth[(i + k + 5) % 4], x + k * 0.9, 1.05, z, 0.4, 0.45, 8);
    };
    [[-5.5, 11], [5.5, 5], [-5, -9], [19.5, -1], [-17, -8.5], [20, 14], [-31, -8], [5, 13], [16, -27], [-18, -27]].forEach(([x, z], i) => stall(x, z, i));
    // cloth hung above the alleys
    for (const [x, z, w] of [[0, 15, 12], [0, 8, 16], [-18.5, 0, 7], [20, 7, 6]]) this.block(cloth[Math.abs(x + z) % 4], x, 4.7, z, w, 0.06, 2.2, false);
    this.prop("Crate", 24, -5); this.prop("Crate", 24.9, -5); this.prop("Crate", 24.4, -5, 0, 0.79);
    this.prop("Crate", 28, -10); this.prop("SackTrench", 20, -11, 1);
    this.prop("Crate", -23, -15); this.prop("Crate", -23, -15, 0, 0.79); this.prop("Crate", -20, -19); this.prop("SackTrench_Small", -26, -12);
    this.prop("CardboardBoxes_3", -6, 2); this.prop("CardboardBoxes_1", 31, -14);
    this.barrel(30, -3); this.barrel(-29, -20); this.barrel(7.5, -4); this.barrel(-17, 16);
    for (const [x, z] of [[-34, 13], [34, 14], [-33, -30], [34, -28], [3.5, -25]] as P2[]) this.prop("Tree_1", x, z, 0, 0, 1, 0.3);
    // roofs and minaret beyond the walls
    for (let i = 0; i < 28; i++) {
      const s = i % 4, p = -39 + Math.floor(i / 4) * 13, o = 44 + ((i * 7) % 5);
      house(s < 2 ? p : s === 2 ? o : -o, s < 2 ? (s ? o : -o) : p, 11, 11, 7 + ((i * 5) % 6), i, false);
    }
    this.block(walls[1], -20, 0, -58, 7, 26, 7, false);
    this.block(zellij, -20, 21, -58, 7.2, 3, 7.2, false, 1.2);
    this.block(cream, -20, 26, -58, 8, 0.6, 8, false);
    this.block(walls[1], -20, 26.6, -58, 3.4, 5, 3.4, false);
    this.cone(zellij, -20, 31.6, -58, 2.2, 3, 8);
    return ground;
  }

  // ---------- neon city ----------
  private buildNeon() {
    const { plaster } = this.assets;
    const ground = this.floor(0x4a4d66);
    const wall = this.mat({ map: plaster, color: 0x4b4f72, roughness: 0.6 });
    const metal = this.mat({ map: plaster, color: 0x6a6f92, roughness: 0.4, metalness: 0.3 });
    const tower = this.mat({ color: 0x15162a });
    const neon = [0xff2f9e, 0x20e6ff, 0xa24bff, 0xffc12e].map((c) => this.glow(c));
    this.border(wall, neon[2], 5);
    this.markSites(neon[3]);
    for (let p = -30; p <= 30; p += 10) {
      this.block(neon[2], p, 0.005, 0, 0.06, 0.01, HALF * 2, false);
      this.block(neon[2], 0, 0.005, p, HALF * 2, 0.01, 0.06, false);
    }
    // glowing trim follows every edge of the block
    const lit = (x: number, z: number, w: number, d: number, h: number, c: number) => {
      this.block(c % 2 ? wall : metal, x, 0, z, w, h, d);
      for (const y of [0.15, h - 0.2]) this.block(neon[c % 4], x, y, z, w + 0.08, 0.12, d + 0.08, false);
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.block(neon[c % 4], x + (a * w) / 2, 0, z + (b * d) / 2, 0.12, h, 0.12, false);
    };
    for (const s of [-1, 1]) {
      const c = s > 0 ? 0 : 1;
      lit(s * 13, 12, 5, 11, 4.6, c); lit(s * 13, -13, 5, 10, 4.6, c);
      lit(s * 27, 12, 10, 4, 4, c + 2); lit(s * 27, -22, 10, 3, 4, c + 2);
      lit(s * 5.5, 18, 5, 2, 3.6, c); lit(s * 5.5, -18, 5, 2, 3.6, c);
      lit(s * 22, 22, 3, 3, 5, c); lit(s * 30, 2, 3, 3, 5, c);
      // chest-high cover
      lit(s * 8, 5, 1, 4, 1.15, c); lit(s * 8, -5, 1, 4, 1.15, c);
      lit(s * 19, 2, 4, 1, 1.15, c); lit(s * 25, -7, 4, 1, 1.15, 3); lit(s * 21, -12, 1, 3, 1.15, 3);
      this.prop("Container_Small", s * 29, -13); this.prop("Crate", s * 20, -5); this.prop("Crate", s * 20, -5, 0, 0.79);
      this.prop("Barrier_Single", s * 4, 25); this.prop("Barrier_Single", s * 4, -25);
      this.prop("Debris_BrokenCar", s * 19, 28.5);
      this.barrel(s * 31, -5); this.barrel(s * 17.5, 8); this.barrel(s * 10, -21);
    }
    // stepped stage in the middle, open to climb from both ends
    for (let i = 0; i < 3; i++) {
      this.block(metal, 0, 0, 0, 5, 0.4 * (i + 1), 8 - i * 1.6);
      this.block(neon[i], 0, 0.4 * (i + 1) - 0.08, 0, 5.06, 0.06, 8.06 - i * 1.6, false);
    }
    // holographic pillar rings above the stage
    for (let i = 0; i < 3; i++) this.cone(neon[i], 0, 5 + i * 0.8, 0, 2.6 - i * 0.6, 0.12, 24, 2.6 - i * 0.6);
    // skyline
    for (let i = 0; i < 48; i++) {
      const s = i % 4, p = -55 + Math.floor(i / 4) * 10, o = 46 + ((i * 7) % 4) * 6;
      const h = 14 + ((i * 29) % 30);
      const x = s < 2 ? p : s === 2 ? o : -o;
      const z = s < 2 ? (s ? o : -o) : p;
      this.block(tower, x, 0, z, 8, h, 8, false);
      this.block(neon[i % 4], x, h, z, 8.2, 0.3, 8.2, false);
      for (let y = 6; y < h - 1; y += 2.4) if ((i + Math.floor(y)) % 3) this.block(neon[(i + Math.floor(y)) % 4], x, y, z, 8.1, 0.22, 3 + (i % 3), false), this.block(neon[(i + 1) % 4], x, y + 1, z, 3 + (i % 3), 0.22, 8.1, false);
    }
    return ground;
  }

  private finish(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shadowSize: number, ground: THREE.Material) {
    // merge static geometry: one draw call per material
    for (const [mat, list] of this.buckets) {
      const geo = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mat !== ground && !(mat instanceof THREE.MeshBasicMaterial);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.disposables.push(geo);
    }
    this.buckets.clear();
    this.barrels.forEach((b) => b.mesh.traverse((o) => (o.castShadow = true)));
    scene.add(this.group);
    this.lights(scene, renderer, shadowSize);
    this.buildNav();
  }

  private sign(letter: string, x: number, y: number, z: number, ry: number) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f2b035";
    g.beginPath();
    g.arc(64, 64, 60, 0, 7);
    g.fill();
    g.fillStyle = "#1b2430";
    g.font = "bold 92px Arial";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(letter, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true });
    const geo = new THREE.PlaneGeometry(1.8, 1.8);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    this.group.add(mesh);
    this.disposables.push(t, m, geo);
  }

  private lights(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shadowSize: number) {
    const sunDir = new THREE.Vector3(...this.theme.sun).normalize();
    const th = this.theme;
    const sky = new Sky();
    sky.scale.setScalar(400);
    const u = sky.material.uniforms;
    u.turbidity.value = 5;
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(sunDir);

    if (!this.low) {
      const pm = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.add(sky);
      const rt = pm.fromScene(envScene, 0, 1, 1000);
      scene.environment = rt.texture;
      scene.environmentIntensity = th.env;
      pm.dispose();
      this.disposables.push(rt);
    }
    scene.background = new THREE.Color(0x8fc4ee);
    // gradient sky dome: cheap and colourful on every device
    const skyGeo = new THREE.SphereGeometry(300, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        sunDir: { value: sunDir }, stars: { value: th.stars },
        horizon: { value: new THREE.Vector3(...th.horizon) }, zenith: { value: new THREE.Vector3(...th.zenith) }, cloud: { value: new THREE.Vector3(...th.cloud) },
      },
      vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `
        varying vec3 vP; uniform vec3 sunDir, horizon, zenith, cloud; uniform float stars;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec3 d=normalize(vP);
          vec3 c=mix(horizon, zenith, pow(max(d.y,0.0),0.55));
          float s=max(dot(d,sunDir),0.0);
          c+=mix(vec3(1.0,0.8,0.5), vec3(0.6,0.7,1.0), stars)*(pow(s,900.0)*6.0+pow(s,12.0)*0.25*(1.0-stars*0.7));
          if(stars>0.5 && d.y>0.05) c+=vec3(step(0.9975, h(floor(d.xz/(d.y+0.3)*140.0))))*0.8;
          if(d.y>0.02){ vec2 p=d.xz/(d.y+0.12)*1.6;
            float k=n(p)*0.55+n(p*2.7)*0.3+n(p*7.0)*0.15;
            c=mix(c, cloud, smoothstep(0.52,0.8,k)*smoothstep(0.02,0.25,d.y)*0.85); }
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(dome);
    sky.geometry.dispose();
    this.disposables.push(skyGeo, skyMat, sky.material);

    scene.fog = new THREE.Fog(th.fog, th.fogNear, this.low ? 120 : 170);
    this.group.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemi * (this.low ? 1.48 : 1)));
    const sun = new THREE.DirectionalLight(th.sunColor, th.sunPower * (this.low ? 0.74 : 1));
    sun.position.copy(sunDir).multiplyScalar(70);
    if (shadowSize) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      const cam = sun.shadow.camera;
      cam.left = cam.bottom = -52;
      cam.right = cam.top = 52;
      cam.near = 10;
      cam.far = 160;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.04;
    }
    this.sun = sun;
    this.group.add(sun);
  }

  // ---------- collision ----------
  collides(x: number, y: number, z: number, r: number, h: number): Box | null {
    for (const b of this.solids)
      if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1) return b;
    return null;
  }

  /** move a body with sliding and small step-up; mutates pos */
  move(pos: THREE.Vector3, dx: number, dy: number, dz: number, r: number, h: number): { ground: boolean; ceil: boolean } {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dy)) / 0.25));
    let ground = false;
    let ceil = false;
    for (let s = 0; s < steps; s++) {
      for (const axis of ["x", "z"] as const) {
        const d = (axis === "x" ? dx : dz) / steps;
        if (!d) continue;
        pos[axis] += d;
        const b = this.collides(pos.x, pos.y, pos.z, r, h);
        if (b) {
          if (b.y1 - pos.y <= 0.45 && !this.collides(pos.x, b.y1 + 0.001, pos.z, r, h)) pos.y = b.y1 + 0.001;
          else pos[axis] -= d;
        }
      }
      pos.y += dy / steps;
      const b = this.collides(pos.x, pos.y, pos.z, r, h);
      if (b) {
        if (dy <= 0) {
          pos.y = b.y1;
          ground = true;
        } else {
          pos.y = b.y0 - h - 0.001;
          ceil = true;
        }
      }
      if (pos.y <= 0) {
        pos.y = 0;
        ground = true;
      }
    }
    return { ground, ceil };
  }

  raycast(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit {
    let best = max;
    let box: Box | null = null;
    let axis = 1;
    const ix = 1 / (d.x || 1e-9);
    const iy = 1 / (d.y || 1e-9);
    const iz = 1 / (d.z || 1e-9);
    for (const b of this.solids) {
      const ax = (b.x0 - o.x) * ix, bx = (b.x1 - o.x) * ix;
      const ay = (b.y0 - o.y) * iy, by = (b.y1 - o.y) * iy;
      const az = (b.z0 - o.z) * iz, bz = (b.z1 - o.z) * iz;
      const nx = Math.min(ax, bx), ny = Math.min(ay, by), nz = Math.min(az, bz);
      const tn = Math.max(nx, ny, nz);
      const tf = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
      if (tf >= tn && tn > 0 && tn < best) {
        best = tn;
        box = b;
        axis = tn === nx ? 0 : tn === ny ? 1 : 2;
      }
    }
    if (d.y < 0) {
      const t = -o.y / d.y;
      if (t < best) {
        best = t;
        box = null;
        axis = 1;
      }
    }
    const normal = new THREE.Vector3();
    const comp = axis === 0 ? d.x : axis === 1 ? d.y : d.z;
    normal.setComponent(axis, comp > 0 ? -1 : 1);
    return { dist: best, normal, box };
  }

  private tmpA = new THREE.Vector3();
  private tmpD = new THREE.Vector3();
  visible(a: THREE.Vector3, b: THREE.Vector3) {
    this.tmpD.subVectors(b, a);
    const len = this.tmpD.length();
    this.tmpD.divideScalar(len || 1);
    return this.raycast(this.tmpA.copy(a), this.tmpD, len).dist >= len - 0.05;
  }

  // ---------- navigation ----------
  buildNav() {
    const N = this.N;
    const all = this.solids;
    this.solids = all.filter((b) => !b.door);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = i - HALF + 0.5;
        const z = j - HALF + 0.5;
        this.grid[j * N + i] = this.collides(x, 0.46, z, 0.42, 1.2) ? 1 : 0;
      }
    this.solids = all;
  }

  private cell(x: number, z: number) {
    const N = this.N;
    let i = Math.min(N - 1, Math.max(0, Math.floor(x + HALF)));
    let j = Math.min(N - 1, Math.max(0, Math.floor(z + HALF)));
    if (!this.grid[j * N + i]) return j * N + i;
    for (let r = 1; r < 14; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const a = i + di, b = j + dj;
          if (a >= 0 && b >= 0 && a < N && b < N && !this.grid[b * N + a]) {
            i = a;
            j = b;
            return j * N + i;
          }
        }
    return j * N + i;
  }

  private walkable(x0: number, z0: number, x1: number, z1: number) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(d / 0.35);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (this.collides(x0 + (x1 - x0) * t, 0.46, z0 + (z1 - z0) * t, 0.36, 1.2)) return false;
    }
    return true;
  }

  findPath(x0: number, z0: number, x1: number, z1: number): P2[] {
    const N = this.N;
    const start = this.cell(x0, z0);
    const goal = this.cell(x1, z1);
    const g = new Float32Array(N * N).fill(Infinity);
    const from = new Int32Array(N * N).fill(-1);
    const closed = new Uint8Array(N * N);
    const heap: [number, number][] = [[0, start]];
    g[start] = 0;
    const gx = goal % N, gz = (goal / N) | 0;
    const push = (f: number, c: number) => {
      let i = heap.push([f, c]) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let m = i;
          const l = i * 2 + 1, r = l + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top[1];
    };
    while (heap.length) {
      const c = pop();
      if (c === goal) break;
      if (closed[c]) continue;
      closed[c] = 1;
      const ci = c % N, cj = (c / N) | 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const a = ci + di, b = cj + dj;
          if (a < 0 || b < 0 || a >= N || b >= N) continue;
          const n = b * N + a;
          if (this.grid[n] || closed[n]) continue;
          if (di && dj && (this.grid[cj * N + a] || this.grid[b * N + ci])) continue;
          const cost = g[c] + (di && dj ? 1.414 : 1);
          if (cost < g[n]) {
            g[n] = cost;
            from[n] = c;
            push(cost + Math.hypot(a - gx, b - gz), n);
          }
        }
    }
    if (from[goal] < 0) return [[x1, z1]];
    const raw: P2[] = [];
    for (let c = goal; c !== start && c >= 0; c = from[c]) raw.push([(c % N) - HALF + 0.5, ((c / N) | 0) - HALF + 0.5]);
    raw.reverse();
    // smooth
    const out: P2[] = [];
    let ax = x0, az = z0;
    for (let i = 0; i < raw.length; i++) {
      if (i + 1 < raw.length && this.walkable(ax, az, raw[i + 1][0], raw[i + 1][1])) continue;
      out.push(raw[i]);
      [ax, az] = raw[i];
    }
    return out;
  }

  randomPoint(cx: number, cz: number, r: number): P2 {
    for (let i = 0; i < 20; i++) {
      const x = THREE.MathUtils.clamp(cx + (Math.random() - 0.5) * r * 2, -HALF + 1, HALF - 1);
      const z = THREE.MathUtils.clamp(cz + (Math.random() - 0.5) * r * 2, -HALF + 1, HALF - 1);
      if (!this.collides(x, 0.46, z, 0.45, 1.2)) return [x, z];
    }
    // centre is inside a building: use the nearest free cell
    const c = this.cell(cx, cz);
    return [(c % this.N) - HALF + 0.5, ((c / this.N) | 0) - HALF + 0.5];
  }

  removeSolid(b: Box) {
    const i = this.solids.indexOf(b);
    if (i >= 0) this.solids.splice(i, 1);
    this.buildNav();
  }

  resetBarrels() {
    for (const b of this.barrels) {
      b.hp = 60;
      b.mesh.visible = true;
      if (!this.solids.includes(b.box)) this.solids.push(b.box);
    }
    this.buildNav();
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.sun?.shadow.map?.dispose();
  }
}
