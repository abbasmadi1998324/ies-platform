import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FurnitureKind, Item } from "@/lib/plan3d/furnish";
import type { Pt } from "@/lib/quantities/model";

/**
 * أشكال الأثاث التوضيحي (مجسمات بسيطة بحواف مدوّرة) — كل قطعة تُبنى بإحداثياتها المحلية:
 * x على عرضها، z نحو داخل الغرفة (الظهر عند z = −d/2 ملاصق للجدار)، y للأعلى.
 */

const M = {
  // لوحة «صور العرض»: خشب جوزي دافئ، أقمشة رمادية فاتحة، مفارش بيضاء، حجر فاتح
  wood: new THREE.MeshStandardMaterial({ color: "#8E5F3B", roughness: 0.5 }),
  woodDark: new THREE.MeshStandardMaterial({ color: "#4E3626", roughness: 0.45 }),
  oak: new THREE.MeshStandardMaterial({ color: "#A8764C", roughness: 0.5 }),
  white: new THREE.MeshStandardMaterial({ color: "#F4F3F0", roughness: 0.5 }),
  porcelain: new THREE.MeshStandardMaterial({ color: "#FBFBFA", roughness: 0.15 }),
  linen: new THREE.MeshStandardMaterial({ color: "#F3F2EF", roughness: 0.9 }),
  throw: new THREE.MeshStandardMaterial({ color: "#6F767D", roughness: 0.95 }),
  fabric: new THREE.MeshStandardMaterial({ color: "#9FA09D", roughness: 0.95 }),
  fabricLight: new THREE.MeshStandardMaterial({ color: "#C2C1BC", roughness: 0.95 }),
  cushion: new THREE.MeshStandardMaterial({ color: "#A9AEB3", roughness: 0.95 }),
  rug: new THREE.MeshStandardMaterial({ color: "#C9C1B2", roughness: 1 }),
  rugBorder: new THREE.MeshStandardMaterial({ color: "#B9B1A3", roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: "#E7E5E0", roughness: 0.3 }),
  hob: new THREE.MeshStandardMaterial({ color: "#1B1C1E", roughness: 0.15 }),
  steel: new THREE.MeshStandardMaterial({ color: "#C9CDD1", roughness: 0.3, metalness: 0.6 }),
  black: new THREE.MeshStandardMaterial({ color: "#1E2023", roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: "#B8D4E3", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }),
  mirror: new THREE.MeshStandardMaterial({ color: "#DCE6EC", roughness: 0.02, metalness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: "#5E8A4A", roughness: 0.9, flatShading: true }),
  pot: new THREE.MeshStandardMaterial({ color: "#B86B4B", roughness: 0.8 }),
  lamp: new THREE.MeshStandardMaterial({ color: "#F3E6C9", roughness: 0.9, emissive: "#F3D9A0", emissiveIntensity: 0.25 }),
};

/** صندوق مدوّر الحواف: أبعاده (w, h, d) وقاعدته عند y0 */
function rb(g: THREE.Group, w: number, h: number, d: number, x: number, y0: number, z: number, mat: THREE.Material, r = 0.03) {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(0.002, rr)), mat);
  m.position.set(x, y0 + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function cyl(g: THREE.Group, r0: number, r1: number, h: number, x: number, y0: number, z: number, mat: THREE.Material, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
  m.position.set(x, y0 + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function legs(g: THREE.Group, w: number, d: number, h: number, mat: THREE.Material, inset = 0.05) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.02, 0.018, h, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), mat, 10);
}

const BUILD: Record<FurnitureKind, (g: THREE.Group, w: number, d: number) => void> = {
  bed(g, w, d) {
    rb(g, w + 0.04, 0.26, d, 0, 0.04, 0, M.woodDark, 0.02);
    rb(g, w - 0.04, 0.22, d - 0.1, 0, 0.3, 0.03, M.linen, 0.07);
    rb(g, w + 0.1, 1.0, 0.07, 0, 0, -d / 2 + 0.035, M.woodDark, 0.02);
    const pw = (w - 0.2) / 2;
    for (const k of [-1, 1]) rb(g, pw, 0.13, 0.36, k * (pw / 2 + 0.03), 0.52, -d / 2 + 0.3, M.white, 0.06);
    for (const k of [-1, 1]) rb(g, pw * 0.75, 0.12, 0.12, k * (pw / 2 + 0.03), 0.58, -d / 2 + 0.52, M.cushion, 0.05);
    // بطانية مطوية عند القدمين متدلية قليلاً على الجانبين
    rb(g, w + 0.02, 0.06, d * 0.4, 0, 0.5, d / 2 - d * 0.2 - 0.03, M.throw, 0.025);
  },
  nightstand(g, w, d) {
    rb(g, w, 0.48, d, 0, 0, 0, M.oak, 0.02);
    cyl(g, 0.05, 0.07, 0.08, 0, 0.48, 0, M.woodDark);
    cyl(g, 0.1, 0.14, 0.18, 0, 0.56, 0, M.lamp, 24);
  },
  wardrobe(g, w, d) {
    rb(g, w, 2.2, d, 0, 0, 0, M.white, 0.015);
    const n = Math.max(2, Math.round(w / 0.6));
    for (let k = 1; k < n; k++) rb(g, 0.008, 2.1, 0.01, -w / 2 + (w * k) / n, 0.05, d / 2 + 0.003, M.woodDark, 0.002);
    // المقابض عند الحافة المشتركة لكل زوج من الأبواب
    const dw = w / n;
    for (let k = 0; k < n; k++) rb(g, 0.02, 0.25, 0.02, -w / 2 + dw * (k + 0.5) + (k % 2 ? -1 : 1) * (dw / 2 - 0.06), 1.0, d / 2 + 0.015, M.steel, 0.008);
  },
  sofa(g, w, d) {
    rb(g, w, 0.4, d, 0, 0.06, 0, M.fabric, 0.05);
    rb(g, w, 0.45, 0.22, 0, 0.42, -d / 2 + 0.11, M.fabric, 0.07);
    for (const k of [-1, 1]) rb(g, 0.2, 0.62, d, k * (w / 2 - 0.1), 0.06, 0, M.fabric, 0.06);
    const seats = Math.max(1, Math.round((w - 0.4) / 0.7));
    const sw = (w - 0.4) / seats;
    for (let i = 0; i < seats; i++) {
      const x = -w / 2 + 0.2 + sw * (i + 0.5);
      rb(g, sw - 0.02, 0.12, d - 0.28, x, 0.46, 0.08, M.fabricLight, 0.05);
      rb(g, sw - 0.08, 0.38, 0.14, x, 0.56, -d / 2 + 0.29, M.fabricLight, 0.06);
    }
    rb(g, 0.38, 0.34, 0.12, -w / 2 + 0.42, 0.58, -d / 2 + 0.38, M.cushion, 0.05);
    rb(g, 0.38, 0.34, 0.12, w / 2 - 0.42, 0.58, -d / 2 + 0.38, M.cushion, 0.05);
  },
  armchair(g, w, d) {
    BUILD.sofa(g, w, d);
  },
  coffeeTable(g, w, d) {
    rb(g, w, 0.05, d, 0, 0.36, 0, M.stone, 0.02);
    rb(g, w - 0.1, 0.03, d - 0.1, 0, 0.12, 0, M.oak, 0.01);
    legs(g, w, d, 0.36, M.woodDark);
    cyl(g, 0.06, 0.05, 0.1, w * 0.2, 0.41, 0, M.white);
    const sprig = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), M.leaf);
    sprig.position.set(w * 0.2, 0.56, 0);
    sprig.castShadow = true;
    g.add(sprig);
  },
  rug(g, w, d) {
    rb(g, w, 0.012, d, 0, 0.005, 0, M.rugBorder, 0.004);
    rb(g, w - 0.16, 0.014, d - 0.16, 0, 0.006, 0, M.rug, 0.004);
  },
  tvUnit(g, w, d) {
    rb(g, w, 0.45, d, 0, 0.08, 0, M.woodDark, 0.015);
    const tw = Math.min(1.45, w - 0.2);
    rb(g, tw, tw * 0.58, 0.04, 0, 1.05, -d / 2 + 0.04, M.black, 0.01);
  },
  counter(g, w, d) {
    rb(g, w, 0.84, d - 0.02, 0, 0.02, -0.01, M.wood, 0.01);
    rb(g, w + 0.02, 0.04, d + 0.02, 0, 0.86, 0, M.stone, 0.008);
    const n = Math.max(1, Math.round(w / 0.6));
    for (let k = 1; k < n; k++) rb(g, 0.006, 0.78, 0.01, -w / 2 + (w * k) / n, 0.05, d / 2 - 0.005, M.steel, 0.002);
    // مغسلة وطبّاخ
    if (w >= 1.6) {
      // مغسلة ستيل بحوض غائر وحنفية
      rb(g, 0.6, 0.012, 0.42, -w / 4, 0.9, 0.02, M.steel, 0.01);
      rb(g, 0.5, 0.012, 0.34, -w / 4, 0.905, 0.02, M.black, 0.01);
      cyl(g, 0.012, 0.012, 0.25, -w / 4, 0.9, -0.2, M.steel, 8);
      // طبّاخ زجاجي أسود بأربع عيون
      rb(g, 0.6, 0.012, 0.5, w / 4, 0.9, 0.02, M.hob, 0.01);
      for (const dx of [-0.14, 0.14]) for (const dz of [-0.11, 0.13]) cyl(g, 0.07, 0.07, 0.004, w / 4 + dx, 0.912, 0.02 + dz, M.steel, 24);
    }
    // لا دواليب علوية: العرض من الأعلى (بيت الدمية) يحتاج رؤية سطح الكاونتر
  },
  fridge(g, w, d) {
    rb(g, w, 1.85, d, 0, 0, 0, M.steel, 0.03);
    rb(g, 0.02, 0.6, 0.03, w / 2 - 0.08, 1.0, d / 2 + 0.01, M.black, 0.01);
    rb(g, w - 0.02, 0.006, 0.01, 0, 1.25, d / 2 + 0.002, M.black, 0.002);
  },
  dining(g, w, d) {
    rb(g, w, 0.04, d, 0, 0.72, 0, M.oak, 0.015);
    legs(g, w, d, 0.72, M.woodDark, 0.08);
    const per = Math.max(1, Math.floor(w / 0.6));
    for (const sz of [-1, 1])
      for (let i = 0; i < per; i++) {
        const x = -w / 2 + (w / per) * (i + 0.5);
        const c = new THREE.Group();
        rb(c, 0.42, 0.04, 0.42, 0, 0.44, 0, M.fabricLight, 0.015);
        legs(c, 0.42, 0.42, 0.44, M.woodDark, 0.03);
        rb(c, 0.42, 0.45, 0.03, 0, 0.48, -0.2, M.woodDark, 0.01);
        c.position.set(x, 0, sz * (d / 2 + 0.22));
        c.rotation.y = sz > 0 ? Math.PI : 0;
        g.add(c);
      }
  },
  vanity(g, w, d) {
    rb(g, w, 0.8, d, 0, 0.05, 0, M.wood, 0.015);
    rb(g, w + 0.02, 0.04, d + 0.02, 0, 0.85, 0, M.porcelain, 0.01);
    cyl(g, 0.17, 0.15, 0.03, 0, 0.88, 0.02, M.white, 28);
    rb(g, Math.max(0.4, w - 0.1), 0.75, 0.02, 0, 1.2, -d / 2 + 0.01, M.mirror, 0.005);
  },
  toilet(g, w, d) {
    rb(g, w * 0.85, 0.38, d * 0.62, 0, 0, d * 0.12, M.porcelain, 0.1);
    rb(g, w, 0.06, d * 0.66, 0, 0.38, d * 0.1, M.porcelain, 0.05);
    rb(g, w, 0.36, 0.18, 0, 0.4, -d / 2 + 0.09, M.porcelain, 0.04);
  },
  shower(g, w, d) {
    rb(g, w, 0.06, d, 0, 0, 0, M.porcelain, 0.02);
    rb(g, w, 1.95, 0.01, 0, 0.06, d / 2 - 0.005, M.glass, 0.002);
    rb(g, 0.01, 1.95, d, -w / 2 + 0.005, 0.06, 0, M.glass, 0.002);
    rb(g, w, 0.02, 0.02, 0, 2.0, d / 2 - 0.005, M.steel, 0.005);
    cyl(g, 0.012, 0.012, 1.95, w / 2 - 0.1, 0.06, -d / 2 + 0.05, M.steel, 8);
    cyl(g, 0.1, 0.1, 0.02, w / 2 - 0.1, 2.0, -d / 2 + 0.16, M.steel, 20);
  },
  washer(g, w, d) {
    rb(g, w, 0.85, d, 0, 0, 0, M.porcelain, 0.04);
    const door = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 32), M.glass);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 0.42, d / 2 + 0.01);
    g.add(door);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 12, 32), M.steel);
    ring.position.set(0, 0.42, d / 2 + 0.015);
    g.add(ring);
  },
  plant(g) {
    cyl(g, 0.14, 0.11, 0.32, 0, 0, 0, M.pot, 20);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), M.leaf);
    ball.position.set(0, 0.68, 0);
    ball.scale.set(1, 1.25, 1);
    ball.castShadow = true;
    g.add(ball);
  },
};

/** يبني قطع الأثاث في إحداثيات المشهد (c: مركز المسقط المعتمد في العارض) */
export function buildFurniture(items: Item[], c: Pt) {
  const root = new THREE.Group();
  for (const it of items) {
    const g = new THREE.Group();
    BUILD[it.kind](g, it.w, it.d);
    g.position.set(it.c.x - c.x, 0.006, it.c.y - c.y);
    // المحور العرضي للقطعة باتجاه ang في المسقط ⇐ rotation.y = −ang (انظر V3 في العارض)
    g.rotation.y = -it.ang;
    root.add(g);
  }
  return root;
}

/** أشجار منخفضة التفاصيل حول المبنى (للإحساس بالموقع) */
export function buildTrees(bounds: { x0: number; y0: number; x1: number; y1: number }, c: Pt) {
  const root = new THREE.Group();
  const trunk = new THREE.MeshStandardMaterial({ color: "#6B5242", roughness: 0.9 });
  const leaves = [
    new THREE.MeshStandardMaterial({ color: "#5F8A4B", roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: "#6E9A52", roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: "#4F7A43", roughness: 0.9, flatShading: true }),
  ];
  let seed = 17;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const W = bounds.x1 - bounds.x0;
  const D = bounds.y1 - bounds.y0;
  const margin = 4.5;
  const n = Math.round((W + D) / 4);
  for (let i = 0; i < n; i++) {
    // على حلقة حول الممر المبلط
    const side = i % 4;
    const t = r();
    const off = margin + r() * 3;
    const x = side === 0 ? bounds.x0 + t * W : side === 1 ? bounds.x1 + off : side === 2 ? bounds.x0 + t * W : bounds.x0 - off;
    const y = side === 0 ? bounds.y0 - off : side === 1 ? bounds.y0 + t * D : side === 2 ? bounds.y1 + off : bounds.y0 + t * D;
    const g = new THREE.Group();
    const h = 2 + r() * 1.5;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, h, 8), trunk);
    tr.position.y = h / 2;
    tr.castShadow = true;
    g.add(tr);
    for (let k = 0; k < 3; k++) {
      const s = 0.75 + r() * 0.6;
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), leaves[(i + k) % 3]);
      b.position.set((r() - 0.5) * 0.8, h + (r() - 0.2) * 0.8, (r() - 0.5) * 0.8);
      b.castShadow = true;
      g.add(b);
    }
    g.position.set(x - c.x, -0.15, y - c.y);
    root.add(g);
  }
  return root;
}
