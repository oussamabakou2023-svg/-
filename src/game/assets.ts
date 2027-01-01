import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import soldierUrl from "../assets/models/soldier.glb?url&inline";
import enemyUrl from "../assets/models/enemy.glb?url&inline";
import hazmatUrl from "../assets/models/hazmat.glb?url&inline";
import gunsUrl from "../assets/models/guns.glb?url&inline";
import envUrl from "../assets/models/env.glb?url&inline";
import sandUrl from "../assets/tex/sand.webp?inline";
import plasterUrl from "../assets/tex/plaster.webp?inline";
import brickUrl from "../assets/tex/brick.webp?inline";

export interface Assets {
  soldier: GLTF;
  enemy: GLTF;
  hazmat: GLTF;
  guns: Map<string, THREE.Object3D>;
  env: Map<string, THREE.Object3D>;
  sand: THREE.Texture;
  plaster: THREE.Texture;
  brick: THREE.Texture;
}

let cache: Promise<Assets> | null = null;

function dataToBuffer(url: string): ArrayBuffer {
  const bin = atob(url.slice(url.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export function loadAssets(onProgress: (p: number) => void): Promise<Assets> {
  if (cache) return cache;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();
  let done = 0;
  const total = 8;
  const tick = <T,>(v: T) => {
    onProgress(++done / total);
    return v;
  };
  const model = (url: string) =>
    url.startsWith("data:") ? loader.parseAsync(dataToBuffer(url), "").then(tick) : loader.loadAsync(url).then(tick);
  const texture = (url: string) =>
    texLoader.loadAsync(url).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return tick(t);
    });

  const collect = (g: GLTF) => {
    const map = new Map<string, THREE.Object3D>();
    g.scene.traverse((o) => {
      if (o.name.startsWith("PK_")) map.set(o.name.slice(3), o);
    });
    return map;
  };

  cache = Promise.all([
    model(soldierUrl),
    model(enemyUrl),
    model(hazmatUrl),
    model(gunsUrl),
    model(envUrl),
    texture(sandUrl),
    texture(plasterUrl),
    texture(brickUrl),
  ]).then(([soldier, enemy, hazmat, guns, env, sand, plaster, brick]) => {
    // team colours
    const tint = (g: GLTF, name: string, color: number) =>
      g.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m && m.name === name) m.color.setHex(color);
      });
    tint(soldier, "Character_Main", 0x1f8a8a);
    tint(soldier, "Pants", 0x2d4152);
    tint(enemy, "Enemy_Red", 0xb8322a);
    return { soldier, enemy, hazmat, guns: collect(guns), env: collect(env), sand, plaster, brick };
  });
  cache.catch(() => (cache = null));
  return cache;
}
