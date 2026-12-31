// 3D-Bürgerbus als MapLibre-Custom-Layer (three.js im WebGL-Kontext der Karte).
// Rechnet relativ zum Kartenmittelpunkt, damit die GPU-Genauigkeit für ein 6-m-Fahrzeug reicht.
import * as THREE from "three";
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from "maplibre-gl";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BUS_GLB, busFertig, busModel, LEN, MIN_PX } from "./BusModel";

export interface LayerBus {
  id: string;
  lon: number;
  lat: number;
  course: number;
}

export function createBusLayer(accent: number, getLatest: () => LayerBus[]) {
  let map: MLMap;
  let renderer: THREE.WebGLRenderer;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  let root: THREE.Group | null = null;
  let raeder: THREE.Object3D[] = [];
  let vorher: { x: number; y: number } | null = null;

  const layer: CustomLayerInterface = {
    id: "bus-3d",
    type: "custom",
    renderingMode: "3d",
    onAdd(m, gl) {
      map = m;
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl as WebGLRenderingContext, antialias: true });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2e, 2.3));
      const sun = new THREE.DirectionalLight(0xffffff, 2.1);
      sun.position.set(-0.6, -0.4, 1); // Mercator: z = oben, −y = Norden
      scene.add(sun);
    },
    render(_gl, args: CustomRenderMethodInput) {
      const v = getLatest()[0];
      if (!renderer) return;
      if (!v) {
        if (root) root.visible = false;
        return;
      }
      if (!root) {
        root = new THREE.Group();
        root.matrixAutoUpdate = false;
        scene.add(root);
        const ziel = root;
        const setze = (bus: THREE.Object3D) => {
          // Mercator-Projektion (y nach Süden) kehrt den Umlaufsinn um: Flächen beidseitig zeichnen
          bus.traverse((o) => {
            o.frustumCulled = false;
            const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
            (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => (x.side = THREE.DoubleSide));
          });
          ziel.add(bus);
          map.triggerRepaint();
        };
        new GLTFLoader()
          .loadAsync(BUS_GLB)
          .then((g) => {
            raeder = busFertig(g.scene, THREE, true).raeder;
            // Rückseiten-Zeichnung dreht die Normalen um: vorab gegendrehen, sonst fällt das Licht von der falschen Seite
            const fertig = new Set<THREE.BufferGeometry>();
            g.scene.traverse((o) => {
              const q = (o as THREE.Mesh).geometry;
              if (!q || fertig.has(q)) return;
              fertig.add(q);
              const n = q.getAttribute("normal");
              for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
            });
            setze(g.scene);
          })
          .catch(() => setze(busModel(accent)));
      }
      root.visible = true;
      const zoom = map.getZoom();
      const origin = MercatorCoordinate.fromLngLat(map.getCenter());
      const mc = MercatorCoordinate.fromLngLat([v.lon, v.lat], 0);
      const mpp = (40075016.686 * Math.cos((v.lat * Math.PI) / 180)) / (512 * 2 ** zoom);
      const k = Math.max(1, (MIN_PX * 1.5 * mpp) / LEN) * mc.meterInMercatorCoordinateUnits();
      // Modell: Y oben, Front +Z → nach X-Drehung zeigt +Z nach Norden; Drehung um Y = Kurs im Uhrzeigersinn
      root.matrix
        .makeTranslation(mc.x - origin.x, mc.y - origin.y, mc.z)
        .scale(new THREE.Vector3(k, k, k))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
        .multiply(new THREE.Matrix4().makeRotationY((v.course * Math.PI) / 180));
      const weg = vorher ? Math.hypot(mc.x - vorher.x, mc.y - vorher.y) / mc.meterInMercatorCoordinateUnits() : 0;
      vorher = { x: mc.x, y: mc.y };
      if (weg < 30) for (const r of raeder) r.rotation.x = (r.rotation.x + weg / 0.335) % (Math.PI * 2);
      root.matrixWorldNeedsUpdate = true;
      camera.projectionMatrix = new THREE.Matrix4()
        .fromArray(args.defaultProjectionData.mainMatrix as unknown as number[])
        .multiply(new THREE.Matrix4().makeTranslation(origin.x, origin.y, 0));
      renderer.resetState();
      const c = map.getCanvas();
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (size.x !== c.width || size.y !== c.height) {
        renderer.setPixelRatio(1);
        renderer.setSize(c.width, c.height, false);
      }
      renderer.setViewport(0, 0, c.width, c.height);
      renderer.clearDepth();
      renderer.render(scene, camera);
    },
  };
  return layer;
}
