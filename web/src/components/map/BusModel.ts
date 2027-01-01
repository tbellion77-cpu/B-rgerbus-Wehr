// 3D-Bürgerbus: in Blender nach dem echten Wehrer Bus gebaut (blender/bus_blender.py → public/models/buergerbus.glb, ohne Herstellerlogo und Kennzeichen).
// busModel() ist der schlichte Ersatz aus Grundformen, falls die Datei nicht lädt.
// Maße in Metern, Y = oben, Front entlang +Z.
import * as THREE from "three";

export const LEN = 6.1; // Meter
export const BUS_GLB = "/models/buergerbus.glb";
const W = 2.0;
export const MIN_PX = 44; // Mindestlänge auf dem Bildschirm

/** T: three-Fassung des Aufrufers (die 3D-Welt bringt ihre eigene mit) */
export function busModel(accent: number, T: typeof THREE = THREE) {
  const g = new T.Group();
  const paint = new T.MeshStandardMaterial({ color: 0xf1f2f4, metalness: 0.25, roughness: 0.42 });
  const glass = new T.MeshStandardMaterial({ color: 0x18202a, metalness: 0.7, roughness: 0.18 });
  const dark = new T.MeshStandardMaterial({ color: 0x1a1b1e, metalness: 0.1, roughness: 0.8 });
  const stripe = new T.MeshStandardMaterial({ color: accent, metalness: 0.2, roughness: 0.5 });
  const lamp = new T.MeshBasicMaterial({ color: 0xfff6d8 });
  const rear = new T.MeshBasicMaterial({ color: 0xd8262e });

  // Seitenprofil (z = Länge, y = Höhe), als Körper in Fahrzeugbreite extrudiert
  const z0 = -LEN / 2, z1 = LEN / 2;
  const p = new T.Shape();
  p.moveTo(z0, 0.38);
  p.lineTo(z0, 2.45);
  p.quadraticCurveTo(z0, 2.62, z0 + 0.2, 2.62);
  p.lineTo(z1 - 1.0, 2.62);
  p.quadraticCurveTo(z1 - 0.75, 2.62, z1 - 0.62, 2.35);
  p.lineTo(z1 - 0.12, 1.32); // Windschutzscheibe
  p.quadraticCurveTo(z1, 1.2, z1, 0.95);
  p.lineTo(z1, 0.38);
  p.lineTo(z0, 0.38);
  const body = new T.ExtrudeGeometry(p, { depth: W, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  body.rotateY(-Math.PI / 2); // Profil-x → z, Breite → −x
  body.translate(W / 2, 0, 0);
  g.add(new T.Mesh(body, paint));

  // Fensterband rundum, Frontscheibe, Zierstreifen
  const band = new T.Mesh(new T.BoxGeometry(W + 0.1, 0.72, LEN - 1.75), glass);
  band.position.set(0, 1.86, z0 + (LEN - 1.75) / 2 + 0.12);
  g.add(band);
  const wsLen = Math.hypot(0.5, 1.03);
  const ws = new T.Mesh(new T.BoxGeometry(W - 0.12, wsLen, 0.06), glass);
  ws.position.set(0, 1.84, z1 - 0.38);
  ws.rotation.x = Math.atan2(0.5, 1.03);
  g.add(ws);
  const st = new T.Mesh(new T.BoxGeometry(W + 0.1, 0.2, LEN - 0.3), stripe);
  st.position.set(0, 1.18, 0);
  g.add(st);
  // Leuchten
  for (const x of [-0.72, 0.72]) {
    const h = new T.Mesh(new T.BoxGeometry(0.32, 0.14, 0.05), lamp);
    h.position.set(x, 0.86, z1 + 0.03);
    g.add(h);
    const r = new T.Mesh(new T.BoxGeometry(0.16, 0.5, 0.05), rear);
    r.position.set(x * 1.25, 1.1, z0 - 0.03);
    g.add(r);
  }
  // Räder
  const wheel = new T.CylinderGeometry(0.37, 0.37, 0.26, 20);
  wheel.rotateZ(Math.PI / 2);
  for (const z of [z1 - 1.0, z0 + 1.15]) for (const x of [-(W / 2 - 0.08), W / 2 - 0.08]) {
    const w = new T.Mesh(wheel, dark);
    w.position.set(x, 0.37, z);
    g.add(w);
  }
  // Schatten
  const sh = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.38, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(W * 0.62, LEN * 0.56, 1);
  sh.position.y = 0.02;
  g.add(sh);
  return g;
}


/** Himmel und Straße als Spiegelbild für Lack und Scheiben (kleines Rundumbild, selbst gezeichnet) */
function spiegelbild(T: typeof THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const x = c.getContext("2d")!, g = x.createLinearGradient(0, 0, 0, 128);
  for (const [o, f] of [[0, "#6f9fd0"], [0.3, "#a9c8e6"], [0.47, "#f3f6f8"], [0.5, "#8f9288"], [0.56, "#5d5f5a"], [1, "#3c3d3d"]] as const) g.addColorStop(o, f);
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 128);
  // Häuser und Bäume am Horizont, damit Spiegelungen lebendig wirken
  for (let i = 0; i < 40; i++) {
    x.fillStyle = ["#4e5a45", "#8c8478", "#5f6b52", "#a39a8c"][i % 4];
    const h = 5 + ((i * 37) % 11);
    x.fillRect(i * 6.4, 64 - h, 6.6, h);
  }
  const s = x.createRadialGradient(70, 30, 1, 70, 30, 26);
  s.addColorStop(0, "rgba(255,255,250,1)");
  s.addColorStop(1, "rgba(255,255,250,0)");
  x.fillStyle = s;
  x.fillRect(40, 0, 60, 60);
  const t = new T.CanvasTexture(c);
  t.mapping = T.EquirectangularReflectionMapping;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/** Werkstoffe einrichten und bewegliche Teile heraussuchen (Räder drehen, Vorderräder lenken, Licht bei Nacht) */
export function busFertig(bus: THREE.Object3D, T: typeof THREE = THREE, hochZ = false) {
  const env = spiegelbild(T);
  const raeder: THREE.Object3D[] = [];
  const stoffe = new Map<string, THREE.MeshStandardMaterial>();
  bus.traverse((o) => {
    if (/^rad_[vh][lr]$/.test(o.name)) {
      o.rotation.order = "YXZ";
      o.userData.vorn = o.name[4] === "v";
      raeder.push(o);
    }
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m) return;
    let n = stoffe.get(m.name);
    if (!n) {
      stoffe.set(m.name, (n = m.clone()));
      n.envMap = env;
      if (hochZ) n.envMapRotation.set(-Math.PI / 2, 0, 0); // Kartenwelt mit Z nach oben
      n.metalness = Math.min(n.metalness, 0.6);
      if (m.name === "lack_weiss") n.color.set(0xffffff);
      n.userData.spiegel = n.envMapIntensity = /^glas/.test(m.name) ? 1.5 : /^lack/.test(m.name) ? 1 : /chrom|licht/.test(m.name) ? 1 : 0.35;
      if (m.name === "aufkleber" && !n.map) {
        // eingebettetes Bild nicht ladbar (Gerätespeicher voll): dieselbe Beschriftung als eigene Datei
        n.map = new T.TextureLoader().load("/models/aufkleber.webp");
        n.map.flipY = false;
        n.map.colorSpace = T.SRGBColorSpace;
        n.transparent = true;
      }
      if (n.map) n.map.anisotropy = 8;
      if (n.transparent) n.depthWrite = false;
    }
    (o as THREE.Mesh).material = n;
  });
  return { vorn: stoffe.get("licht_vorn"), hint: stoffe.get("licht_hinten"), raeder, umgebung: [...stoffe.values()] };
}
