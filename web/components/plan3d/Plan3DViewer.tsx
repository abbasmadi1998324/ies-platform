"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Armchair, Box, Download, Eye, ImageDown, Layers, Loader2, MoreHorizontal, PencilRuler, RotateCcw, Scissors, Tag } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { btn } from "@/components/ui/controls";
import { buildScene, type RoomUse, type Scene3D } from "@/lib/plan3d/build";
import { furnish, type Item } from "@/lib/plan3d/furnish";
import { buildFurniture } from "./furniture";
import { buildSite } from "./site";
import type { ExtractResult as BaseExtract } from "@/lib/quantities/extract";

/** رد الاستخراج مع البحث التلقائي عن صفحة المسقط (?auto=1) */
type ExtractResult = BaseExtract & { page?: number; pages?: number; reason?: "scanned" | "no-scale" | "no-walls" | null; scaleMethod?: string | null };

const FAIL: Record<"scanned" | "no-scale" | "no-walls", { title: string; hint: string }> = {
  scanned: {
    title: "الصفحة صورة ممسوحة وليست رسماً متجهاً.",
    hint: "الملف يحمل صورة للمخطط لا خطوطه، فلا يمكن قراءة الجدران منها. صدِّر المخطط من AutoCAD مباشرة: File ‹ Plot بطابعة «DWG To PDF»، أو ارفع ملف DWG/DXF نفسه.",
  },
  "no-scale": {
    title: "لم نستطع تحديد مقياس الرسم.",
    hint: "لا أبعاد مكتوبة مقروءة ولا مقياس رسم في الصفحة، ولم تكفِ الجدران لتقديره. ارفع ملف DWG/DXF، أو PDF فيه خطوط الأبعاد أو عبارة المقياس (مثل 1:100).",
  },
  "no-walls": {
    title: "لم نجد جدراناً في هذه الصفحة.",
    hint: "نقرأ الجدار من خطين متوازيين. إن كانت الجدران مرسومة بخط واحد أو مهشّرة بالكامل، أو كانت الصفحة واجهة أو مقطعاً، جرّب صفحة المسقط الأفقي أو ملف DWG/DXF.",
  },
};
import type { Pt } from "@/lib/quantities/model";

/**
 * عارض ثلاثي الأبعاد للمخطط: يقرأ عناصر المخطط من واجهة الاستخراج الحالية (نفس قارئ حصر الكميات)،
 * ويبنيها بـ lib/plan3d/build ثم يرسمها بـ Three.js بطابع معماري: جدران بيضاء مطفأة بحواف داكنة، أرضيات بحسب الفضاء،
 * زجاج شفاف، ظلال ناعمة، وإضاءة سماوية. لا يُحفظ شيء على الخادم.
 */

/** أسلوب «بيت الدمية» (Dollhouse): جدران بيضاء نقية مقصوصة من الأعلى، أرضيات سيراميك فاتحة، أسماء الغرف على الأرض */
const WALL_EXT = "#FBFBFA";
const WALL_INT = "#FFFFFF";
/** قمة الجدار المقصوصة: بيضاء أيضاً مع ظل خفيف من الحواف (كما في صور العرض المعمارية) */
const WALL_TOP = "#E3E3DF";
const SKY_TOP = "#DCE3DA";
const SKY_BOTTOM = "#EEF1EA";
const CUT = 1.2;

type View = "persp" | "top";

/** نقطة المسقط → إحداثيات المشهد (x يمين، y للأعلى، z باتجاه أسفل المسقط) */
const V3 = (p: Pt, y: number, c: Pt) => new THREE.Vector3(p.x - c.x, y, p.y - c.y);

function shapeOf(poly: Pt[], c: Pt) {
  // الشكل يُدار −90° حول x: (sx, sy) ← (x, −z) فنعكس y حتى تقع الأرضية تحت مكانها الصحيح
  const s = new THREE.Shape();
  poly.forEach((p, i) => (i ? s.lineTo(p.x - c.x, -(p.y - c.y)) : s.moveTo(p.x - c.x, -(p.y - c.y))));
  s.closePath();
  return s;
}

function inside(p: Pt, poly: Pt[]) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

/** مولّد أرقام شبه عشوائية ثابت (حتى تبقى الخامات نفسها في كل عرض) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ——— خامات مرسومة برمجياً (بلا ملفات صور): وحدة UV = متر، و«span» طول النقشة بالمتر ———
function canvasTex(size: number, span: number, aniso: number, draw: (g: CanvasRenderingContext2D, n: number) => void) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1 / span, 1 / span);
  t.anisotropy = aniso;
  return t;
}

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

/** عشب */
const grass = (aniso: number) =>
  canvasTex(512, 5, aniso, (g, n) => {
    const r = rng(3);
    g.fillStyle = "#8FA978";
    g.fillRect(0, 0, n, n);
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = hsl(88 + r() * 18, 26 + r() * 14, 42 + r() * 18);
      g.fillRect(r() * n, r() * n, 1 + r() * 2, 2 + r() * 3);
    }
  });

/** بلاط ممرات 40×40 سم */
const paving = (aniso: number) =>
  canvasTex(512, 1.2, aniso, (g, n) => {
    const r = rng(11);
    const t = n / 3;
    g.fillStyle = "#9C968C";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        g.fillStyle = hsl(36, 10, 72 + (r() - 0.5) * 6);
        g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
      }
  });

/** سيراميك فاتح كبير 80×80 سم بفواصل رمادية رفيعة (الأسلوب الشائع في البيوت العراقية الحديثة) */
const lightTiles = (aniso: number, span: number, l: number) =>
  canvasTex(1024, span * 2, aniso, (g, n) => {
    const r = rng(Math.round(l * 10));
    const t = n / 2;
    g.fillStyle = "#AEB3B6";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const x = i * t + 2;
        const y = j * t + 2;
        const grd = g.createLinearGradient(x, y, x + t, y + t);
        grd.addColorStop(0, hsl(210, 6, l + 1.5));
        grd.addColorStop(1, hsl(210, 5, l - 1.5 + (r() - 0.5) * 2));
        g.fillStyle = grd;
        g.fillRect(x, y, t - 4, t - 4);
        // عروق رخامية خفيفة جداً
        g.strokeStyle = "rgba(150,155,160,0.07)";
        g.lineWidth = 2;
        for (let q = 0; q < 3; q++) {
          g.beginPath();
          g.moveTo(x + r() * t, y);
          g.bezierCurveTo(x + r() * t, y + t * 0.3, x + r() * t, y + t * 0.7, x + r() * t, y + t - 4);
          g.stroke();
        }
      }
  });

function floorMaterial(use: RoomUse, aniso: number) {
  switch (use) {
    case "bath":
      return new THREE.MeshStandardMaterial({ map: lightTiles(aniso, 0.4, 84), roughness: 0.3 });
    case "outdoor":
      return new THREE.MeshStandardMaterial({ map: paving(aniso), roughness: 0.95 });
    default:
      return new THREE.MeshStandardMaterial({ map: lightTiles(aniso, 0.8, 80), roughness: 0.32 });
  }
}

function edges(mesh: THREE.Mesh, opacity: number, clippingPlanes?: THREE.Plane[]) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({ color: "#2B2F36", transparent: true, opacity, ...(clippingPlanes ? { clippingPlanes } : {}) }));
  mesh.add(l);
}

/** صندوق بطول L (على x) وارتفاع h وعمق d، موجّه بزاوية الجدار ومتمركز عند mid */
function boxAlong(L: number, h: number, d: number, mat: THREE.Material | THREE.Material[], mid: THREE.Vector3, angle: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(L, h, d), mat);
  m.position.copy(mid);
  m.rotation.y = -angle;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildThree(sc: Scene3D, labels: boolean, aniso: number) {
  const c = { x: (sc.bounds.x0 + sc.bounds.x1) / 2, y: (sc.bounds.y0 + sc.bounds.y1) / 2 };
  const root = new THREE.Group();
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
  const clip = [cut];

  // ——— الجدران ———
  // DoubleSide: عند المقطع الأفقي يظهر داخل الجدار المقصوص مصمتاً بدل أن يبدو مجوّفاً
  const extMat = new THREE.MeshStandardMaterial({ color: WALL_EXT, roughness: 0.92, clippingPlanes: clip, side: THREE.DoubleSide });
  const intMat = new THREE.MeshStandardMaterial({ color: WALL_INT, roughness: 0.95, clippingPlanes: clip, side: THREE.DoubleSide });
  const topMat = new THREE.MeshStandardMaterial({ color: WALL_TOP, roughness: 0.8, clippingPlanes: clip, side: THREE.DoubleSide });
  for (const w of sc.walls) {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    const h = w.z1 - w.z0;
    if (L < 0.01 || h < 0.01) continue;
    // أوجه الصندوق: +x, −x, +y (الأعلى), −y, +z, −z — الأعلى داكن في رأس الجدار فقط (لا فوق جلسة الشباك)
    const side = w.kind === "external" ? extMat : intMat;
    const top = w.z1 >= sc.height - 0.01 ? topMat : side;
    const m = boxAlong(L, h, w.t, [side, side, top, side, side, side], V3({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, w.z0 + h / 2, c), Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x));
    edges(m, 0.22, clip);
    root.add(m);
  }

  // ——— الزجاج ———
  const glassMat = new THREE.MeshStandardMaterial({ color: "#A7C8DC", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false, clippingPlanes: clip });
  for (const g of sc.glass) {
    const L = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y);
    const h = g.z1 - g.z0;
    const m = boxAlong(L, h, g.t, glassMat, V3({ x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 }, g.z0 + h / 2, c), Math.atan2(g.b.y - g.a.y, g.b.x - g.a.x));
    m.castShadow = false;
    root.add(m);
  }

  // ——— إطارات الشبابيك وعتباتها، وإطارات الأبواب وضلفها ———
  const alu = new THREE.MeshStandardMaterial({ color: "#CDD2D6", roughness: 0.4, metalness: 0.35, clippingPlanes: clip });
  const stone = new THREE.MeshStandardMaterial({ color: "#D9D3C7", roughness: 0.7, clippingPlanes: clip });
  const woodFrame = new THREE.MeshStandardMaterial({ color: "#5A4434", roughness: 0.6, clippingPlanes: clip });
  const woodLeaf = new THREE.MeshStandardMaterial({ color: "#8E5F3B", roughness: 0.45, clippingPlanes: clip });
  const brass = new THREE.MeshStandardMaterial({ color: "#C8A96A", roughness: 0.3, metalness: 0.9, clippingPlanes: clip });
  for (const f of sc.frames) {
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
    const ang = Math.atan2(f.b.y - f.a.y, f.b.x - f.a.x);
    const ux = (f.b.x - f.a.x) / L;
    const uy = (f.b.y - f.a.y) / L;
    const at = (s: number, n = 0): Pt => ({ x: f.a.x + ux * s - uy * n, y: f.a.y + uy * s + ux * n });
    const h = f.z1 - f.z0;
    const bar = 0.05;
    if (f.type === "window") {
      const d = Math.min(0.07, f.t * 0.6);
      root.add(boxAlong(L, bar, d, alu, V3(at(L / 2), f.z0 + bar / 2, c), ang));
      root.add(boxAlong(L, bar, d, alu, V3(at(L / 2), f.z1 - bar / 2, c), ang));
      root.add(boxAlong(bar, h, d, alu, V3(at(bar / 2), f.z0 + h / 2, c), ang));
      root.add(boxAlong(bar, h, d, alu, V3(at(L - bar / 2), f.z0 + h / 2, c), ang));
      const parts = Math.max(1, Math.round(L / 0.8));
      for (let k = 1; k < parts; k++) root.add(boxAlong(0.035, h, d * 0.8, alu, V3(at((L * k) / parts), f.z0 + h / 2, c), ang));
      if (f.z0 > 0.05) root.add(boxAlong(L + 0.1, 0.035, f.t + 0.08, stone, V3(at(L / 2), f.z0 - 0.0175, c), ang));
    } else {
      const d = f.t + 0.02;
      root.add(boxAlong(bar, h, d, woodFrame, V3(at(bar / 2), h / 2, c), ang));
      root.add(boxAlong(bar, h, d, woodFrame, V3(at(L - bar / 2), h / 2, c), ang));
      root.add(boxAlong(L, bar, d, woodFrame, V3(at(L / 2), h - bar / 2, c), ang));
      // الضلفة مفتوحة 70° نحو أحد وجهي الجدار، محورها عند الإطار الأول
      const leafW = L - 2 * bar;
      const leafH = h - bar - 0.01;
      if (leafW > 0.3) {
        const pivot = new THREE.Group();
        pivot.position.copy(V3(at(bar, f.t / 2 - 0.025), 0, c));
        pivot.rotation.y = -ang - (70 * Math.PI) / 180;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.04), woodLeaf);
        leaf.position.set(leafW / 2, leafH / 2 + 0.005, 0);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        edges(leaf, 0.3, clip);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), brass);
        knob.position.set(leafW - 0.08, 1.0 - leafH / 2, 0.04);
        leaf.add(knob);
        pivot.add(leaf);
        root.add(pivot);
      }
    }
  }

  // ——— الدرج: درجات خشب فوق قاعدة بيضاء، ومحجّر زجاجي على الضلع المفتوح ———
  const tread = new THREE.MeshStandardMaterial({ color: "#7A5233", roughness: 0.45, clippingPlanes: clip });
  const riserMat = new THREE.MeshStandardMaterial({ color: "#F6F5F2", roughness: 0.8, clippingPlanes: clip });
  const railGlass = new THREE.MeshStandardMaterial({ color: "#BFD9E6", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false, clippingPlanes: clip });
  const railTop = new THREE.MeshStandardMaterial({ color: "#C8CDD2", roughness: 0.3, metalness: 0.7, clippingPlanes: clip });
  for (const st of sc.stairs) {
    const [p0, p1, , p3] = st.polygon;
    const e1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const e3 = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    // المحور الطويل اتجاه الصعود، والقصير عرض الدرج
    const [along, acrossV, Lr, Wd] = e1 >= e3 ? [p1, p3, e1, e3] : [p3, p1, e3, e1];
    const u = { x: (along.x - p0.x) / Lr, y: (along.y - p0.y) / Lr };
    const v = { x: (acrossV.x - p0.x) / Wd, y: (acrossV.y - p0.y) / Wd };
    const ang = Math.atan2(u.y, u.x);
    const n = st.steps;
    const run = Lr / n;
    for (let i = 0; i < n; i++) {
      const k = st.reverse ? n - 1 - i : i;
      const h = Math.min(sc.height - 0.05, st.riser * (k + 1));
      const s0 = (i + 0.5) * run;
      const m = { x: p0.x + u.x * s0 + v.x * (Wd / 2), y: p0.y + u.y * s0 + v.y * (Wd / 2) };
      const body = boxAlong(run, h - 0.04, Wd, riserMat, V3(m, (h - 0.04) / 2, c), ang);
      root.add(body);
      root.add(boxAlong(run + 0.02, 0.04, Wd + 0.02, tread, V3(m, h - 0.02, c), ang));
      // لوح زجاج المحجّر على الضلع الثاني (v = Wd)
      const rm = { x: p0.x + u.x * s0 + v.x * (Wd - 0.03), y: p0.y + u.y * s0 + v.y * (Wd - 0.03) };
      const g = boxAlong(run, 0.9, 0.015, railGlass, V3(rm, h + 0.45, c), ang);
      g.castShadow = false;
      root.add(g);
      root.add(boxAlong(run, 0.04, 0.05, railTop, V3(rm, h + 0.92, c), ang));
    }
  }

  // ——— الأرضيات ———
  if (sc.footprint) {
    const base = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shapeOf(sc.footprint, c), { depth: 0.15, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: "#E4E4E1", roughness: 1 }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.15;
    base.receiveShadow = true;
    base.castShadow = true;
    root.add(base);
  }
  const labelGroup = new THREE.Group();
  const mats = new Map<RoomUse, THREE.Material>();
  for (const f of sc.floors) {
    const mat = mats.get(f.use) ?? floorMaterial(f.use, aniso);
    mats.set(f.use, mat);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(f.polygon, c)), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.004;
    m.receiveShadow = true;
    root.add(m);
    // الفضاء غير المسمّى في المخطط يأخذ اسماً آلياً «فضاء n» من القارئ: نعرض مساحته فقط، ونخفي الصغيرة جداً لتجنّب الازدحام
    // بطاقة بيج على أرضية الغرفة (أسلوب صور العرض): الاسم فقط؛ الفضاءات غير المسمّاة بلا بطاقة لتجنّب الازدحام
    const named = !!f.name && !/^فضاء\s*\d+$/.test(f.name.trim());
    if (named && f.area >= 2) {
      const el = document.createElement("div");
      el.className = "rounded-[4px] bg-[#EFE6D6]/95 px-2.5 py-1 text-[12px] font-bold leading-none tracking-wide text-[#2A2622] shadow-[0_2px_6px_rgb(0_0_0/0.18)] ring-1 ring-black/10";
      el.dir = "rtl";
      el.textContent = f.name;
      el.title = `${f.name} · ${f.area.toFixed(1)} م²`;
      const o = new CSS2DObject(el);
      o.position.copy(V3(f.label, 0.05, c));
      labelGroup.add(o);
    }
  }
  labelGroup.visible = labels;
  root.add(labelGroup);

  // ——— الموقع: ممر مبلّط حول المبنى وعشب ———
  const R = Math.max(sc.bounds.x1 - sc.bounds.x0, sc.bounds.y1 - sc.bounds.y0, 6);
  const site = new THREE.Group();
  const pw = sc.bounds.x1 - sc.bounds.x0 + 3;
  const pd = sc.bounds.y1 - sc.bounds.y0 + 3;
  const pv = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), new THREE.MeshStandardMaterial({ map: paving(aniso), roughness: 0.95 }));
  // PlaneGeometry فيها UV من 0 إلى 1 فنضبط التكرار بأبعادها
  (pv.material as THREE.MeshStandardMaterial).map!.repeat.set(pw / 1.2, pd / 1.2);
  pv.rotation.x = -Math.PI / 2;
  pv.position.y = -0.148;
  pv.receiveShadow = true;
  site.add(pv);
  const gr = new THREE.Mesh(new THREE.CircleGeometry(R * 7, 64), new THREE.MeshStandardMaterial({ map: grass(aniso), roughness: 1 }));
  (gr.material as THREE.MeshStandardMaterial).map!.repeat.set((R * 14) / 5, (R * 14) / 5);
  gr.rotation.x = -Math.PI / 2;
  gr.position.y = -0.155;
  gr.receiveShadow = true;
  site.add(gr);

  // ——— السقف والستارة (تُخفى افتراضياً لرؤية الداخل) ———
  const roof = new THREE.Group();
  if (sc.footprint) {
    const slab = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shapeOf(sc.footprint, c), { depth: sc.slab, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: "#E7E2D9", roughness: 0.9 }),
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = sc.height;
    slab.castShadow = true;
    slab.receiveShadow = true;
    edges(slab, 0.4);
    roof.add(slab);
    const fp = sc.footprint;
    const pt = 0.2;
    const ph = 1.0;
    const pMat = new THREE.MeshStandardMaterial({ color: WALL_EXT, roughness: 0.92 });
    const pTop = new THREE.MeshStandardMaterial({ color: "#D7D0C4", roughness: 0.8 });
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const b = fp[(i + 1) % fp.length];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < 0.2) continue;
      const nx = -(b.y - a.y) / L;
      const ny = (b.x - a.x) / L;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = inside({ x: mid.x + nx * 0.15, y: mid.y + ny * 0.15 }, fp) ? 1 : -1;
      const cm = { x: mid.x + nx * s * (pt / 2), y: mid.y + ny * s * (pt / 2) };
      const m = boxAlong(L, ph, pt, [pMat, pMat, pTop, pMat, pMat, pMat], V3(cm, sc.height + sc.slab + ph / 2, c), Math.atan2(b.y - a.y, b.x - a.x));
      edges(m, 0.3);
      roof.add(m);
    }
  }
  roof.visible = false;
  root.add(roof);

  return { root, site, roof, labelGroup, cut, size: R };
}

function skyTexture() {
  const cv = document.createElement("canvas");
  cv.width = 2;
  cv.height = 512;
  const g = cv.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, SKY_TOP);
  grd.addColorStop(1, SKY_BOTTOM);
  g.fillStyle = grd;
  g.fillRect(0, 0, 2, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function Plan3DViewer({ planId, fileName, page: initialPage }: { planId: string; fileName: string; page: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [ex, setEx] = useState<ExtractResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(3);
  const [view, setView] = useState<View>("persp");
  const [roofOn, setRoofOn] = useState(false);
  const [cutOn, setCutOn] = useState(false);
  const [labels, setLabels] = useState(true);
  const [furnOn, setFurnOn] = useState(true);
  const [more, setMore] = useState(false);
  const api = useRef<{
    shot: () => string;
    glb: () => Promise<Blob>;
    reset: () => void;
    setView: (v: View) => void;
    setRoof: (on: boolean) => void;
    setCut: (on: boolean) => void;
    setLabels: (on: boolean) => void;
    setFurniture: (on: boolean) => void;
  } | null>(null);

  useEffect(() => {
    let live = true;
    setError(null);
    setEx(null);
    fetch(`/api/quantities/plans/${planId}/extract?page=${page}&auto=1`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "تعذّرت قراءة المخطط.");
        return j as ExtractResult;
      })
      .then((r) => {
        if (!live) return;
        setEx(r);
        // البحث التلقائي قد يعرض صفحة غير المطلوبة: نحدّث الحقل دون إعادة الطلب
        if (r.page && r.page !== page) setPageInput(String(r.page));
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "تعذّرت قراءة المخطط."));
    return () => {
      live = false;
    };
  }, [planId, page]);

  const scene3d = useMemo(() => (ex && ex.model.walls.length ? buildScene(ex.model, { height, slab: 0.2, stairsGeo: ex.stairsGeo }) : null), [ex, height]);
  // الأثاث يتجنب الدرج المرسوم
  const items = useMemo<Item[]>(() => (ex ? furnish(ex.model, scene3d?.stairs.map((st) => st.polygon) ?? []) : []), [ex, scene3d]);

  useEffect(() => {
    const el = host.current;
    if (!el || !scene3d) return;
    const W = () => el.clientWidth;
    const H = () => el.clientHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const pr = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(pr);
    renderer.setSize(W(), H());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);

    const css = new CSS2DRenderer();
    css.setSize(W(), H());
    css.domElement.style.position = "absolute";
    css.domElement.style.inset = "0";
    css.domElement.style.pointerEvents = "none";
    // CSS2DRenderer يضع العناوين بموضع مطلق دون left؛ في صفحة RTL تنزاح خارج الإطار، فنثبت اتجاه الحاوية
    css.domElement.dir = "ltr";
    el.appendChild(css.domElement);

    const scene = new THREE.Scene();
    const sky = skyTexture();
    scene.background = sky;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.75;

    const built = buildThree(scene3d, labels, renderer.capabilities.getMaxAnisotropy());
    scene.add(built.root, built.site);
    const cxy = { x: (scene3d.bounds.x0 + scene3d.bounds.x1) / 2, y: (scene3d.bounds.y0 + scene3d.bounds.y1) / 2 };
    const furniture = buildFurniture(items, cxy);
    furniture.visible = furnOn;
    scene.add(furniture);
    // الموقع الواقعي: سياج وبوابة، ممر سيارة، مدخل بدرجات، نخيل وسياج نباتي، وشارع
    scene.add(buildSite(scene3d, cxy).group);
    const R = built.size;
    scene.fog = new THREE.Fog(SKY_BOTTOM, R * 4, R * 9);

    // إضاءة: سماء ناعمة + شمس عصرية بظلال ناعمة
    // ضوء نهاري ناعم من الأعلى-اليسار كصور العرض: سماء ساطعة + شمس دافئة بظلال لينة
    scene.add(new THREE.HemisphereLight("#FFFFFF", "#C9C4B8", 0.7));
    const sun = new THREE.DirectionalLight("#FFF3E2", 2.2);
    sun.position.set(-R * 0.6, R * 1.6, -R * 0.45);
    sun.castShadow = true;
    const big = Math.min(W(), H()) > 520;
    sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 5;
    const sc2 = sun.shadow.camera as THREE.OrthographicCamera;
    sc2.left = -R * 0.85;
    sc2.right = R * 0.85;
    sc2.top = R * 0.85;
    sc2.bottom = -R * 0.85;
    sc2.near = 0.5;
    sc2.far = R * 5;
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(35, W() / H(), 0.1, R * 30);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2;
    controls.maxDistance = R * 5;
    controls.autoRotateSpeed = 0.6;

    // التظليل المحيطي (GTAO): يعمّق الزوايا والتقاء الجدران بالأرض — سرّ المظهر الاحترافي
    const rt = new THREE.WebGLRenderTarget(W() * pr, H() * pr, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.setSize(W(), H());
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, W(), H());
    gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1, thickness: 1, scale: 1.15, samples: 16 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
    gtao.blendIntensity = 1;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());

    // الزاوية الافتراضية «بيت الدمية»: من الأعلى بميل ~60° ومن جهة المدخل (أسفل المسقط)، والبيت كامل في الإطار
    const fit = () => Math.max(R * 0.82, (R * 0.62) / Math.max(0.6, W() / H()));
    const homePos = (v: View) => (v === "top" ? new THREE.Vector3(0, fit() * 1.9, 0.001) : new THREE.Vector3(fit() * 0.12, fit() * 1.95, fit() * 0.78));
    // حركة دخول: من بعيد إلى الزاوية الافتراضية، ثم دوران هادئ حتى يلمس المستخدم الشاشة
    let fly: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null;
    const home = (v: View, animate = true) => {
      controls.target.set(0, 0, 0);
      const to = homePos(v);
      if (animate) fly = { from: camera.position.clone(), to, t0: performance.now() };
      else camera.position.copy(to);
      controls.update();
    };
    camera.position.copy(homePos("persp").multiplyScalar(1.8).setY(R * 1.6));
    home(view);
    controls.autoRotate = false;
    const stopSpin = () => {
      controls.autoRotate = false;
      fly = null;
    };
    controls.addEventListener("start", stopSpin);
    built.roof.visible = roofOn;
    // أسماء الفضاءات تُخفى حين يظهر السقف (لا معنى لها فوقه)
    let labelsOn = labels;
    built.labelGroup.visible = labelsOn && !roofOn;
    built.cut.constant = cutOn ? CUT : 1e6;
    gtao.enabled = !cutOn;

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (fly) {
        const k = Math.min(1, (performance.now() - fly.t0) / 1400);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(fly.from, fly.to, e);
        if (k >= 1) fly = null;
      }
      controls.update();
      composer.render();
      css.render(scene, camera);
    };
    loop();

    const ro = new ResizeObserver(() => {
      camera.aspect = W() / H();
      camera.updateProjectionMatrix();
      renderer.setSize(W(), H());
      composer.setSize(W(), H());
      css.setSize(W(), H());
    });
    ro.observe(el);

    api.current = {
      shot: () => {
        // صورة عالية الدقة: نرفع دقة الرسم مؤقتاً (حتى ~3000 بكسل عرضاً) ثم نعيدها
        const scale = Math.max(1, Math.min(3, 3000 / Math.max(1, W() * pr)));
        if (scale > 1) {
          renderer.setPixelRatio(pr * scale);
          composer.setPixelRatio(pr * scale);
          composer.setSize(W(), H());
        }
        composer.render();
        const url = renderer.domElement.toDataURL("image/png");
        if (scale > 1) {
          renderer.setPixelRatio(pr);
          composer.setPixelRatio(pr);
          composer.setSize(W(), H());
          composer.render();
        }
        return url;
      },
      glb: () =>
        new Promise<Blob>((res, rej) => {
          new GLTFExporter().parse(
            built.root,
            (out: unknown) => res(new Blob([out as ArrayBuffer], { type: "model/gltf-binary" })),
            (e: unknown) => rej(e),
            { binary: true, onlyVisible: true },
          );
        }),
      reset: () => home(view),
      setView: (v) => {
        controls.autoRotate = false;
        home(v);
      },
      setRoof: (on) => {
        built.roof.visible = on;
        built.labelGroup.visible = labelsOn && !on;
      },
      setCut: (on) => {
        built.cut.constant = on ? CUT : 1e6;
        // تمريرة التظليل لا تحترم مستوى القص، فتُطفأ أثناء المقطع
        gtao.enabled = !on;
      },
      setFurniture: (on) => {
        furniture.visible = on;
      },
      setLabels: (on) => {
        labelsOn = on;
        built.labelGroup.visible = on && !built.roof.visible;
      },
    };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.removeEventListener("start", stopSpin);
      controls.dispose();
      scene.traverse((o: THREE.Object3D) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          (x as THREE.MeshStandardMaterial).map?.dispose();
          x.dispose();
        }
      });
      sky.dispose();
      envTex.dispose();
      pmrem.dispose();
      gtao.dispose();
      composer.dispose();
      rt.dispose();
      renderer.dispose();
      el.replaceChildren();
      api.current = null;
    };
    // إعدادات العرض تُطبّق عبر api دون إعادة بناء المشهد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene3d, items]);

  function download(url: string, name: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  }
  const base = fileName.replace(/\.[^.]+$/, "") || "plan";

  const toggle = "inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold ring-1 transition";
  const on = (x: boolean) => (x ? "bg-heading text-white ring-heading" : "bg-white text-charcoal ring-line hover:bg-sand");

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-5 py-6 sm:px-6">
      <div className="relative overflow-hidden rounded-md bg-[#DCE5EE] ring-1 ring-line" style={{ height: "min(72vh, 680px)" }}>
        <div ref={host} className="absolute inset-0" aria-label="نموذج ثلاثي الأبعاد للمخطط" role="img" />
        {!ex && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted">
            <Loader2 aria-hidden className="size-6 animate-spin" /> جارٍ قراءة المخطط والبحث عن المسقط الأفقي وبناء النموذج…
          </div>
        )}
        {(error || (ex && !scene3d)) && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div role="alert" className="max-w-md rounded-md bg-white p-5 text-sm leading-7 text-charcoal shadow ring-1 ring-line">
              <p className="font-semibold text-danger">{error ?? FAIL[ex?.reason ?? "no-walls"].title}</p>
              <p className="mt-2 text-muted">
                {error
                  ? "تأكد أن الملف PDF مصدَّر من برنامج الرسم أو DWG/DXF. المخطط الممسوح ضوئياً أو الصورة لا تُقرأ منها الجدران."
                  : FAIL[ex?.reason ?? "no-walls"].hint}
              </p>
              {!error && ex?.pages && ex.pages > 1 ? <p className="mt-2 text-xs text-muted">بحثنا في صفحات الملف ({ex.pages}) ولم نجد صفحة فيها مسقط أفقي مقروء.</p> : null}
            </div>
          </div>
        )}
        {scene3d && (
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
            {items.length > 0 && (
              <button type="button" className={`${toggle} ${on(furnOn)}`} aria-pressed={furnOn} onClick={() => (setFurnOn(!furnOn), api.current?.setFurniture(!furnOn))}>
                <Armchair aria-hidden className="size-3.5" /> الأثاث
              </button>
            )}
            <button type="button" className={`${toggle} ${on(roofOn)}`} aria-pressed={roofOn} onClick={() => (setRoofOn(!roofOn), api.current?.setRoof(!roofOn))}>
              <Layers aria-hidden className="size-3.5" /> السقف
            </button>
            <button type="button" className={`${toggle} ${on(cutOn)}`} aria-pressed={cutOn} onClick={() => (setCutOn(!cutOn), api.current?.setCut(!cutOn))}>
              <Scissors aria-hidden className="size-3.5" /> مقطع أفقي
            </button>
            {/* الخيارات الأقل استعمالاً في قائمة واحدة حتى تبقى الأدوات الأساسية واضحة */}
            <div className="relative">
              <button type="button" className={`${toggle} ${on(more)}`} aria-expanded={more} aria-haspopup="menu" onClick={() => setMore(!more)}>
                <MoreHorizontal aria-hidden className="size-3.5" /> المزيد
              </button>
              {more && (
                <div role="menu" className="absolute end-0 top-full z-10 mt-1.5 w-48 overflow-hidden rounded-md bg-white py-1 text-sm shadow-lg ring-1 ring-line">
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 px-3 py-2 text-start text-charcoal hover:bg-sand"
                    onClick={() => {
                      const v: View = view === "top" ? "persp" : "top";
                      setView(v);
                      api.current?.setView(v);
                      setMore(false);
                    }}
                  >
                    {view === "top" ? <Box aria-hidden className="size-4 text-muted" /> : <Eye aria-hidden className="size-4 text-muted" />}
                    {view === "top" ? "عرض منظور" : "عرض من الأعلى"}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={labels}
                    className="flex w-full items-center gap-2 px-3 py-2 text-start text-charcoal hover:bg-sand"
                    onClick={() => {
                      setLabels(!labels);
                      api.current?.setLabels(!labels);
                      setMore(false);
                    }}
                  >
                    <Tag aria-hidden className="size-4 text-muted" /> {labels ? "إخفاء أسماء الفضاءات" : "إظهار أسماء الفضاءات"}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 px-3 py-2 text-start text-charcoal hover:bg-sand"
                    onClick={() => {
                      api.current?.reset();
                      setMore(false);
                    }}
                  >
                    <RotateCcw aria-hidden className="size-4 text-muted" /> إعادة ضبط الكاميرا
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {scene3d && <p className="pointer-events-none absolute bottom-3 start-3 rounded-sm bg-white/80 px-2 py-1 text-[11px] text-muted">اسحب للتدوير · العجلة للتكبير · زر الفأرة الأيمن للتحريك</p>}
      </div>

      {scene3d && (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="ies-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-heading">الإعدادات</h2>
            <label className="block text-sm text-charcoal">
              ارتفاع الطابق (م)
              <input
                type="number"
                min={2.4}
                max={6}
                step={0.1}
                value={height}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setHeight(Math.min(6, Math.max(2.4, v)));
                }}
                className="mt-1 block w-full rounded-sm border border-line px-3 py-2"
              />
            </label>
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Math.max(1, Math.floor(Number(pageInput) || 1));
                setPage(n);
              }}
            >
              <label className="block flex-1 text-sm text-charcoal">
                صفحة المخطط
                <input type="number" min={1} value={pageInput} onChange={(e) => setPageInput(e.target.value)} className="mt-1 block w-full rounded-sm border border-line px-3 py-2" />
              </label>
              <button type="submit" className={btn.secondary}>
                عرض
              </button>
            </form>
          </section>

          <section className="ies-card space-y-2 p-5 text-sm">
            <h2 className="text-sm font-semibold text-heading">ما قُرئ من المخطط</h2>
            <p>
              المساحة المبنية: <b>{scene3d.stats.builtArea.toFixed(1)} م²</b>
            </p>
            <p>
              الجدران: <b>{scene3d.stats.walls}</b> · الفتحات: <b>{scene3d.stats.openings}</b> · الفضاءات: <b>{scene3d.stats.rooms}</b>
            </p>
            {ex?.pages && ex.pages > 1 ? (
              <p>
                الصفحة: <b>{ex.page ?? page}</b> من {ex.pages}
              </p>
            ) : null}
            {ex?.scaleMethod === "wall-thickness" && (
              <p className="rounded-sm bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900 ring-1 ring-amber-200">
                المخطط بلا أبعاد مكتوبة مقروءة، فقدّرنا المقياس من سماكة الجدار الخارجي (≈ 25 سم). الشكل صحيح والأبعاد تقريبية (±5% تقريباً).
              </p>
            )}
            <p className="text-xs leading-6 text-muted">نموذج تقريبي مبني آلياً من المسقط الأفقي لطابق واحد؛ الأبواب والشبابيك بارتفاعات قياسية، والأثاث توضيحي بحسب اسم الغرفة. للتأكد من الأبعاد راجع المخطط الأصلي.</p>
          </section>

          <section className="ies-card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-heading">التنزيل والمتابعة</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.primary} onClick={() => api.current && download(api.current.shot(), `${base}-3d.png`)}>
                <ImageDown aria-hidden className="size-4" /> صورة عالية الدقة
              </button>
              <button
                type="button"
                className={btn.secondary}
                onClick={async () => {
                  if (!api.current) return;
                  const b = await api.current.glb();
                  const u = URL.createObjectURL(b);
                  download(u, `${base}-3d.glb`);
                  setTimeout(() => URL.revokeObjectURL(u), 5000);
                }}
              >
                <Download aria-hidden className="size-4" /> نموذج GLB
              </button>
            </div>
            <p className="text-xs leading-6 text-muted">ملف GLB يُفتح في Blender وSketchUp وغيرها.</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <Link href={`/quantities/plan/${planId}`} className="font-semibold text-gold-ink hover:underline">
                احسب كميات هذا المخطط
              </Link>
              <Link href="/services/design" className="font-semibold text-gold-ink hover:underline">
                اطلب تصميماً من مهندس
              </Link>
            </div>
          </section>
        </div>
      )}

      {scene3d && (
        <section className="ies-card flex flex-col gap-4 overflow-hidden p-6 sm:flex-row sm:items-center" aria-labelledby="pro-3d">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-gold-soft text-gold-ink">
            <PencilRuler aria-hidden className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="pro-3d" className="text-base font-semibold text-heading">
              تريد تصميماً واقعياً لبيتك؟
            </h2>
            <p className="mt-1 text-sm leading-7 text-muted">
              هذا النموذج تصوّر آلي سريع. للحصول على واجهة بموادها وألوانها، أو تصميم داخلي برندرات واقعية، اطلبه من مصممين مسجّلين في المنصة وقارن عروضهم.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/services/design/facade-design" className={btn.primary}>
              تصميم الواجهة
            </Link>
            <Link href="/services/design/design-interior" className={btn.secondary}>
              تصميم داخلي
            </Link>
          </div>
        </section>
      )}

      {ex && ex.warnings.length > 0 && scene3d && (
        <details className="ies-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-heading">ملاحظات القراءة ({ex.warnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-muted">
            {ex.warnings.slice(0, 12).map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
