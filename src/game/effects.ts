import * as THREE from "three";

function radial(inner: string, outer: string, spikes = 0) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  if (spikes) {
    g.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 ? 20 : 48 + Math.random() * 16;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.fill();
  } else g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Puff {
  s: THREE.Sprite;
  life: number;
  max: number;
  grow: number;
  vy: number;
  op: number;
}

export class Effects {
  flashTex = radial("rgba(255,250,220,1)", "rgba(255,130,20,0)", 7);
  private glowTex = radial("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  private max: number;
  private points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private cursor = 0;
  private tracers: { m: THREE.Mesh; life: number; dir: THREE.Vector3; dist: number }[] = [];
  private tracerIdx = 0;
  private decals: THREE.Mesh[] = [];
  private decalIdx = 0;
  private puffs: Puff[] = [];
  private puffIdx = 0;
  private dust: THREE.Points | null = null;
  private boomLight = new THREE.PointLight(0xffa040, 0, 18, 2);
  private group = new THREE.Group();
  private disposables: { dispose(): void }[] = [this.flashTex, this.glowTex];

  constructor(scene: THREE.Scene, low: boolean) {
    this.max = low ? 250 : 900;
    this.pos = new Float32Array(this.max * 3).fill(-100);
    this.col = new Float32Array(this.max * 3);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    pg.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const pm = new THREE.PointsMaterial({ size: 0.09, vertexColors: true });
    this.points = new THREE.Points(pg, pm);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    const tg = new THREE.BoxGeometry(0.018, 0.018, 1);
    const tm = new THREE.MeshBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(tg, tm);
      m.visible = false;
      this.group.add(m);
      this.tracers.push({ m, life: 0, dir: new THREE.Vector3(), dist: 0 });
    }

    const dg = new THREE.PlaneGeometry(0.14, 0.14);
    const dtex = radial("rgba(10,8,6,0.95)", "rgba(40,30,20,0)");
    const dm = new THREE.MeshBasicMaterial({ map: dtex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < (low ? 30 : 80); i++) {
      const m = new THREE.Mesh(dg, dm);
      m.visible = false;
      this.group.add(m);
      this.decals.push(m);
    }

    for (let i = 0; i < (low ? 16 : 48); i++) {
      const mat = new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      this.group.add(s);
      this.puffs.push({ s, life: 0, max: 1, grow: 0, vy: 0, op: 1 });
      this.disposables.push(mat);
    }

    if (!low) {
      const n = 350;
      const dp = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) dp.set([(Math.random() - 0.5) * 70, Math.random() * 7, (Math.random() - 0.5) * 70], i * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(dp, 3));
      const m = new THREE.PointsMaterial({ color: 0xffedcb, size: 0.04, transparent: true, opacity: 0.55, depthWrite: false });
      this.dust = new THREE.Points(g, m);
      this.group.add(this.dust);
      this.disposables.push(g, m);
    }
    this.group.add(this.boomLight);
    this.disposables.push(pg, pm, tg, tm, dg, dtex, dm);
    scene.add(this.group);
  }

  spray(p: THREE.Vector3, n: THREE.Vector3, color: number, count: number, speed: number) {
    const c = new THREE.Color(color);
    for (let k = 0; k < count; k++) {
      const i = this.cursor++ % this.max;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set(
        [n.x * speed * 0.6 + (Math.random() - 0.5) * speed, n.y * speed * 0.6 + Math.random() * speed * 0.7, n.z * speed * 0.6 + (Math.random() - 0.5) * speed],
        i * 3,
      );
      this.col.set([c.r, c.g, c.b], i * 3);
      this.life[i] = 0.3 + Math.random() * 0.4;
    }
  }

  puff(p: THREE.Vector3, color: number, size: number, life: number, grow = 1, vy = 0.3, additive = false, op = 0.6) {
    const f = this.puffs[this.puffIdx++ % this.puffs.length];
    const m = f.s.material;
    m.color.setHex(color);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    f.s.position.copy(p);
    f.s.scale.setScalar(size);
    f.s.visible = true;
    f.life = f.max = life;
    f.grow = grow;
    f.vy = vy;
    f.op = op;
    m.opacity = op;
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3) {
    const t = this.tracers[this.tracerIdx++ % this.tracers.length];
    t.dir.subVectors(to, from);
    t.dist = t.dir.length();
    if (t.dist < 3) return;
    t.dir.normalize();
    t.m.position.copy(from).addScaledVector(t.dir, 1.5);
    t.m.lookAt(to);
    t.m.scale.z = 1.6;
    t.m.visible = true;
    t.life = t.dist / 140;
  }

  impact(p: THREE.Vector3, n: THREE.Vector3) {
    this.spray(p, n, 0xd9b98c, 6, 2.5);
    this.spray(p, n, 0xffc860, 3, 5);
    this.puff(p.clone().addScaledVector(n, 0.1), 0xc9ad86, 0.25, 0.5, 1.4);
    const d = this.decals[this.decalIdx++ % this.decals.length];
    d.position.copy(p).addScaledVector(n, 0.01);
    d.lookAt(p.clone().add(n));
    d.visible = true;
  }

  blood(p: THREE.Vector3, dir: THREE.Vector3) {
    this.spray(p, dir, 0xc21f2a, 10, 2.2);
    this.puff(p, 0xb0202a, 0.3, 0.3, 2, 0, false, 0.75);
  }

  explosion(p: THREE.Vector3, scale = 1) {
    const q = p.clone();
    q.y += 0.6;
    const up = new THREE.Vector3(0, 1, 0);
    this.spray(q, up, 0xffa033, 60, 11 * scale);
    this.spray(q, up, 0x403428, 30, 7 * scale);
    this.puff(q, 0xfff0b0, 3 * scale, 0.18, 6, 0, true, 1);
    for (let i = 0; i < 6; i++) {
      const o = q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2).multiplyScalar(scale));
      this.puff(o, 0xff7a1c, 1.4 * scale, 0.45, 2.5, 1, true, 0.9);
      this.puff(o, 0x4b443d, 1.5 * scale, 1.8 + Math.random(), 1.1, 0.8, false, 0.65);
    }
    this.boomLight.position.copy(q);
    this.boomLight.intensity = 120 * scale;
  }

  clearDecals() {
    this.decals.forEach((d) => (d.visible = false));
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= 9 * dt;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] = Math.max(0.02, this.pos[k + 1] + this.vel[k + 1] * dt);
      this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.life[i] <= 0) this.pos[k + 1] = -100;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    for (const t of this.tracers) {
      if (!t.m.visible) continue;
      t.life -= dt;
      t.m.position.addScaledVector(t.dir, 140 * dt);
      if (t.life <= 0) t.m.visible = false;
    }
    for (const f of this.puffs) {
      if (!f.s.visible) continue;
      f.life -= dt;
      f.s.scale.addScalar(f.grow * dt);
      f.s.position.y += f.vy * dt;
      f.s.material.opacity = f.op * Math.max(0, f.life / f.max);
      if (f.life <= 0) f.s.visible = false;
    }
    this.boomLight.intensity *= Math.exp(-9 * dt);
    if (this.dust) {
      this.dust.rotation.y += dt * 0.008;
      this.dust.position.y = Math.sin(performance.now() / 3000) * 0.3;
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
