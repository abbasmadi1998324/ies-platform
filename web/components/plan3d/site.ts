import * as THREE from "three";
import type { Frame, Scene3D } from "@/lib/plan3d/build";
import type { Pt } from "@/lib/quantities/model";

/**
 * محيط البيت بأسلوب واقعي (الطابع العراقي): قطعة أرض بسياج أبيض وبوابة، ممر سيارة مبلّط من البوابة إلى المدخل،
 * درجات ومصطبة عند الباب الرئيسي مع أصص، عتبة لكل باب خارجي، سياج نباتي على حواف الحديقة، نخيل قرب المدخل والزوايا،
 * وشارع إسفلت أمام البوابة. كل شيء بإحداثيات المشهد (c: مركز المسقط، y للأعلى، z باتجاه أسفل المسقط).
 * الأرض الطبيعية في المشهد عند y = −0.15 (أسفل قاعدة المبنى).
 */

const G = -0.15;
const V = (p: Pt, y: number, c: Pt) => new THREE.Vector3(p.x - c.x, y, p.y - c.y);

const mats = () => ({
  wall: new THREE.MeshStandardMaterial({ color: "#F4F2EE", roughness: 0.9 }),
  cap: new THREE.MeshStandardMaterial({ color: "#CDBFA6", roughness: 0.8 }),
  gate: new THREE.MeshStandardMaterial({ color: "#2F3236", roughness: 0.4, metalness: 0.6 }),
  drive: new THREE.MeshStandardMaterial({ color: "#B9B4AA", roughness: 0.95 }),
  step: new THREE.MeshStandardMaterial({ color: "#D8D2C6", roughness: 0.7 }),
  asphalt: new THREE.MeshStandardMaterial({ color: "#55585C", roughness: 1 }),
  curb: new THREE.MeshStandardMaterial({ color: "#C9C5BD", roughness: 0.9 }),
  marking: new THREE.MeshStandardMaterial({ color: "#EDEDE8", roughness: 0.9 }),
  hedge: new THREE.MeshStandardMaterial({ color: "#5D7F45", roughness: 0.95, flatShading: true }),
  pot: new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.8 }),
  leaf: new THREE.MeshStandardMaterial({ color: "#5E8A4A", roughness: 0.9, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: "#7A6048", roughness: 0.95 }),
  frond: new THREE.MeshStandardMaterial({ color: "#5B8A3C", roughness: 0.85, side: THREE.DoubleSide, flatShading: true }),
  lamp: new THREE.MeshStandardMaterial({ color: "#FFF4D6", roughness: 0.6, emissive: "#FFE7AA", emissiveIntensity: 0.6 }),
});

function box(g: THREE.Group, w: number, h: number, d: number, pos: THREE.Vector3, rotY: number, mat: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.copy(pos);
  m.rotation.y = rotY;
  m.castShadow = shadow;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

/** نخلة تمر: جذع حلقي مائل قليلاً وسعف متدلٍّ */
function palm(M: ReturnType<typeof mats>, h: number, seed: number) {
  const g = new THREE.Group();
  const rnd = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const lean = (rnd(1) - 0.5) * 0.25;
  const segs = Math.round(h / 0.35);
  for (let i = 0; i < segs; i++) {
    const r = 0.17 - (i / segs) * 0.05;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.34, 9), M.trunk);
    seg.position.set(lean * i * 0.35, i * 0.35 + 0.17, 0);
    seg.castShadow = true;
    g.add(seg);
  }
  const top = new THREE.Vector3(lean * segs * 0.35, segs * 0.35, 0);
  const n = 11;
  for (let k = 0; k < n; k++) {
    const len = 1.9 + rnd(k + 3) * 0.6;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(len * 0.5, 0.28, len, 0);
    shape.quadraticCurveTo(len * 0.5, -0.28, 0, 0);
    const fr = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), M.frond);
    fr.castShadow = true;
    const pivot = new THREE.Group();
    pivot.position.copy(top);
    pivot.rotation.y = (k / n) * Math.PI * 2 + rnd(k) * 0.3;
    fr.rotation.x = -Math.PI / 2;
    fr.rotation.y = -(0.25 + rnd(k + 9) * 0.45); // تدلّي السعفة
    pivot.add(fr);
    g.add(pivot);
  }
  return g;
}

function shrub(M: ReturnType<typeof mats>, s: number) {
  const b = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), M.hedge);
  b.scale.set(1, 0.75, 1);
  b.position.y = s * 0.6;
  b.castShadow = true;
  return b;
}

export function buildSite(sc: Scene3D, c: Pt) {
  const M = mats();
  const root = new THREE.Group();
  const b = sc.bounds;
  const main = sc.frames.find((f) => f.type === "door" && f.main && f.out) ?? sc.frames.find((f) => f.type === "door" && f.out);
  // جهة البوابة: جهة الباب الرئيسي إن عُرفت، وإلا أسفل المسقط
  const out = main?.out ?? { x: 0, y: 1 };
  const side: "n" | "s" | "e" | "w" = Math.abs(out.x) > Math.abs(out.y) ? (out.x > 0 ? "e" : "w") : out.y > 0 ? "s" : "n";
  const setback = 3.2;
  const front = 5.5; // ارتداد أكبر جهة البوابة (حديقة أمامية وممر سيارة)
  const plot = {
    x0: b.x0 - (side === "w" ? front : setback),
    x1: b.x1 + (side === "e" ? front : setback),
    y0: b.y0 - (side === "n" ? front : setback),
    y1: b.y1 + (side === "s" ? front : setback),
  };

  // ——— السياج والبوابة ———
  const wallH = 1.7;
  const wallT = 0.22;
  const mid = (main ? (main.a.x + main.b.x) / 2 : (b.x0 + b.x1) / 2);
  const midY = (main ? (main.a.y + main.b.y) / 2 : (b.y0 + b.y1) / 2);
  const gateW = 3.6;
  const gateC = side === "n" || side === "s" ? Math.min(plot.x1 - gateW, Math.max(plot.x0 + gateW, mid)) : Math.min(plot.y1 - gateW, Math.max(plot.y0 + gateW, midY));
  const edges: { a: Pt; b: Pt; s: typeof side }[] = [
    { a: { x: plot.x0, y: plot.y0 }, b: { x: plot.x1, y: plot.y0 }, s: "n" },
    { a: { x: plot.x1, y: plot.y0 }, b: { x: plot.x1, y: plot.y1 }, s: "e" },
    { a: { x: plot.x1, y: plot.y1 }, b: { x: plot.x0, y: plot.y1 }, s: "s" },
    { a: { x: plot.x0, y: plot.y1 }, b: { x: plot.x0, y: plot.y0 }, s: "w" },
  ];
  const seg = (a: Pt, bb: Pt) => {
    const L = Math.hypot(bb.x - a.x, bb.y - a.y);
    if (L < 0.1) return;
    const ang = Math.atan2(bb.y - a.y, bb.x - a.x);
    const m = { x: (a.x + bb.x) / 2, y: (a.y + bb.y) / 2 };
    box(root, L + wallT, wallH, wallT, V(m, G + wallH / 2, c), -ang, M.wall);
    box(root, L + wallT + 0.06, 0.06, wallT + 0.06, V(m, G + wallH + 0.03, c), -ang, M.cap);
  };
  for (const e of edges) {
    if (e.s !== side) {
      seg(e.a, e.b);
      continue;
    }
    // ضلع البوابة: جزءان حولها وبوابة معدنية مفتوحة جزئياً
    const horiz = e.s === "n" || e.s === "s";
    const g0 = gateC - gateW / 2;
    const g1 = gateC + gateW / 2;
    const P = (t: number): Pt => (horiz ? { x: t, y: e.a.y } : { x: e.a.x, y: t });
    const lo = horiz ? Math.min(e.a.x, e.b.x) : Math.min(e.a.y, e.b.y);
    const hi = horiz ? Math.max(e.a.x, e.b.x) : Math.max(e.a.y, e.b.y);
    seg(P(lo), P(g0));
    seg(P(g1), P(hi));
    for (const t of [g0, g1]) box(root, 0.4, wallH + 0.35, 0.4, V(P(t), G + (wallH + 0.35) / 2, c), 0, M.wall);
    for (const t of [g0, g1]) box(root, 0.18, 0.16, 0.18, V(P(t), G + wallH + 0.43, c), 0, M.lamp, false);
    // بوابة منزلقة معدنية مفتوحة إلى النصف (تنزلق خلف الجزء الأيمن من السياج)
    const ang = Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x);
    const inward = e.s === "s" ? { x: 0, y: -1 } : e.s === "n" ? { x: 0, y: 1 } : e.s === "e" ? { x: -1, y: 0 } : { x: 1, y: 0 };
    const gm = P(gateC + gateW / 4);
    box(root, gateW / 2 + 0.3, 1.55, 0.06, V({ x: gm.x + inward.x * 0.25, y: gm.y + inward.y * 0.25 }, G + 0.85, c), -ang, M.gate);
  }

  // ——— الشارع أمام البوابة ———
  const roadW = 7;
  {
    const horiz = side === "n" || side === "s";
    const len = (horiz ? plot.x1 - plot.x0 : plot.y1 - plot.y0) + 40;
    const off = 1.6 + roadW / 2; // رصيف ثم شارع
    const cx = horiz ? (plot.x0 + plot.x1) / 2 : side === "e" ? plot.x1 + off : plot.x0 - off;
    const cy = horiz ? (side === "s" ? plot.y1 + off : plot.y0 - off) : (plot.y0 + plot.y1) / 2;
    const rot = horiz ? 0 : Math.PI / 2;
    box(root, len, 0.02, roadW, V({ x: cx, y: cy }, G + 0.005, c), rot, M.asphalt, false);
    // رصيف
    const sx = horiz ? cx : side === "e" ? plot.x1 + 0.8 : plot.x0 - 0.8;
    const sy = horiz ? (side === "s" ? plot.y1 + 0.8 : plot.y0 - 0.8) : cy;
    box(root, len, 0.12, 1.4, V({ x: sx, y: sy }, G + 0.06, c), rot, M.curb, false);
    // خطوط الشارع المتقطعة
    for (let k = -len / 2 + 2; k < len / 2 - 2; k += 4) {
      const p = horiz ? { x: cx + k, y: cy } : { x: cx, y: cy + k };
      box(root, 2, 0.01, 0.15, V(p, G + 0.02, c), rot, M.marking, false);
    }
  }

  // ——— ممر السيارة من البوابة إلى المدخل ———
  if (main) {
    const doorMid = { x: (main.a.x + main.b.x) / 2, y: (main.a.y + main.b.y) / 2 };
    const gatePt: Pt = side === "s" ? { x: gateC, y: plot.y1 } : side === "n" ? { x: gateC, y: plot.y0 } : side === "e" ? { x: plot.x1, y: gateC } : { x: plot.x0, y: gateC };
    // مسار على شكل L: من البوابة عمودياً حتى صف الباب، ثم أفقياً إلى المصطبة
    const horiz = side === "n" || side === "s";
    const elbow: Pt = horiz ? { x: gateC, y: doorMid.y + main.out!.y * 1.6 } : { x: doorMid.x + main.out!.x * 1.6, y: gateC };
    const strip = (a: Pt, bb: Pt, w: number) => {
      const L = Math.hypot(bb.x - a.x, bb.y - a.y);
      if (L < 0.2) return;
      const ang = Math.atan2(bb.y - a.y, bb.x - a.x);
      box(root, L + w, 0.03, w, V({ x: (a.x + bb.x) / 2, y: (a.y + bb.y) / 2 }, G + 0.015, c), -ang, M.drive, false);
    };
    strip(gatePt, elbow, gateW - 0.4);
    strip(elbow, { x: doorMid.x + main.out!.x * 1.6, y: doorMid.y + main.out!.y * 1.6 }, 1.6);
  }

  // ——— مصطبة ودرجات عند كل باب خارجي، وأصص عند الرئيسي ———
  for (const f of sc.frames) {
    if (f.type !== "door" || !f.out) continue;
    entrance(root, M, f, c, f === main);
  }

  // ——— سياج نباتي ونخيل ———
  const inset = 0.6;
  const hedgeRun = (a: Pt, bb: Pt) => {
    const L = Math.hypot(bb.x - a.x, bb.y - a.y);
    const n = Math.floor(L / 0.9);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const p = { x: a.x + (bb.x - a.x) * t, y: a.y + (bb.y - a.y) * t };
      const s = shrub(M, 0.42 + ((k * 7) % 5) * 0.04);
      s.position.add(V(p, G, c));
      root.add(s);
    }
  };
  for (const e of edges) {
    if (e.s === side) continue;
    const ia = { x: Math.min(plot.x1 - inset, Math.max(plot.x0 + inset, e.a.x)), y: Math.min(plot.y1 - inset, Math.max(plot.y0 + inset, e.a.y)) };
    const ib = { x: Math.min(plot.x1 - inset, Math.max(plot.x0 + inset, e.b.x)), y: Math.min(plot.y1 - inset, Math.max(plot.y0 + inset, e.b.y)) };
    hedgeRun(ia, ib);
  }
  const corners: Pt[] = [
    { x: plot.x0 + 1.3, y: plot.y0 + 1.3 },
    { x: plot.x1 - 1.3, y: plot.y0 + 1.3 },
    { x: plot.x1 - 1.3, y: plot.y1 - 1.3 },
    { x: plot.x0 + 1.3, y: plot.y1 - 1.3 },
  ];
  corners.forEach((p, i) => {
    const t = palm(M, 4.2 + (i % 2) * 1.2, i + 1);
    t.position.copy(V(p, G, c));
    root.add(t);
  });

  return { group: root, plot };
}

/** عتبة خارجية للباب: مصطبة بعرض الباب ودرجتان نحو الأرض الطبيعية؛ للرئيسي مصطبة أوسع وأصص وإنارة */
function entrance(root: THREE.Group, M: ReturnType<typeof mats>, f: Frame, c: Pt, isMain: boolean) {
  const out = f.out!;
  const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
  const ang = Math.atan2(f.b.y - f.a.y, f.b.x - f.a.x);
  const mid = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 };
  const w = isMain ? L + 1.6 : L + 0.5;
  const depth = isMain ? 1.4 : 0.9;
  const at = (d: number): Pt => ({ x: mid.x + out.x * (f.t / 2 + d), y: mid.y + out.y * (f.t / 2 + d) });
  // المصطبة بمستوى أرضية البيت (0) فوق الأرض الطبيعية (−0.15)
  box(root, w, 0.15, depth, V(at(depth / 2), G + 0.075, c), -ang, M.step);
  box(root, w + 0.3, 0.075, 0.32, V(at(depth + 0.16), G + 0.0375, c), -ang, M.step);
  if (!isMain) return;
  for (const k of [-1, 1]) {
    const p = { x: at(depth * 0.55).x + Math.cos(ang) * k * (w / 2 - 0.3), y: at(depth * 0.55).y + Math.sin(ang) * k * (w / 2 - 0.3) };
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.5, 20), M.pot);
    pot.position.copy(V(p, 0.25, c));
    pot.castShadow = true;
    root.add(pot);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), M.leaf);
    bush.position.copy(V(p, 0.75, c));
    bush.scale.set(1, 1.3, 1);
    bush.castShadow = true;
    root.add(bush);
  }
}
