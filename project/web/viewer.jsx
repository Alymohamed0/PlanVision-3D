import React, {useEffect, useRef, useState} from "react";
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {GLTFExporter} from "three/addons/exporters/GLTFExporter.js";

const palette = [0x8dbaa9, 0x92afd3, 0xc9a9c8, 0xcbbb94];

export function downloadBlob(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export default function Viewer({model, wallHeight, showGlass, topView, reset, exporter}) {
  const host = useRef(null);
  const runtime = useRef(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const container = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({antialias: true});
    } catch {
      setMessage("3D preview needs WebGL 2. The detection images and geometry JSON are available.");
      return;
    }
    setMessage("");
    renderer.setClearColor(0xe9efec);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "Interactive 3D floor plan");

    const scene = new THREE.Scene();
    const scale = model.pixels_per_metre;
    const size = Math.max(model.width, model.height) / scale;
    const camera = new THREE.PerspectiveCamera(39, 1, size / 100, size * 30 + 20);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.minDistance = Math.min(size / 8, 2);
    controls.maxDistance = size * 8;
    controls.maxPolarAngle = Math.PI * 0.49;
    const origin = [model.width / (2 * scale), model.height / (2 * scale)];
    const grid = new THREE.GridHelper(size * 2, 28, 0xa0b4aa, 0xcddad1);
    grid.position.y = -0.15;
    scene.add(grid, new THREE.HemisphereLight(0xffffff, 0x768a83, 2.35));
    const key = new THREE.DirectionalLight(0xfff3df, 2.8);
    key.position.set(-size / 2, size, size);
    scene.add(key);

    const building = new THREE.Group();
    building.name = "PlanVision floor plan";
    scene.add(building);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const createMaterial = (color, extra = {}) => new THREE.MeshPhongMaterial({color, shininess: 20, ...extra});
    const material = {
      wall: createMaterial(0xd8dbce),
      glass: createMaterial(0x539bbe, {opacity: 0.54, transparent: true, depthWrite: false}),
      rooms: palette.map(color => createMaterial(color)),
    };
    const blocks = [];

    function box([x0, z0, x1, z1], bottom, top, surface, name, glass = false) {
      const mesh = new THREE.Mesh(unit, surface);
      mesh.scale.set((x1 - x0) / scale, 1, (z1 - z0) / scale);
      mesh.position.set((x0 + x1) / (2 * scale) - origin[0], 0, (z0 + z1) / (2 * scale) - origin[1]);
      mesh.name = name;
      building.add(mesh);
      blocks.push({mesh, bottom, top, glass});
    }

    for (const wall of model.walls) box(wall, 0, 1, material.wall, "Wall");
    for (const room of model.rooms) {
      for (const floor of room.floor) box(floor, -0.08, 0, material.rooms[(room.id - 1) % palette.length], `Room ${room.id}`);
    }
    for (const opening of model.openings) {
      const window = opening.kind === "window";
      box(opening.bbox, 0.75, 1, material.wall, window ? "Window header" : "Door header");
      if (window) {
        box(opening.bbox, 0, 0.33, material.wall, "Window sill");
        const [x0, z0, x1, z1] = opening.bbox;
        const pane = x1 - x0 > z1 - z0
          ? [x0, (z0 + z1) / 2 - 0.6, x1, (z0 + z1) / 2 + 0.6]
          : [(x0 + x1) / 2 - 0.6, z0, (x0 + x1) / 2 + 0.6, z1];
        box(pane, 0.33, 0.75, material.glass, "Window glass", true);
      }
    }

    const resize = new ResizeObserver(() => {
      const {clientWidth: w, clientHeight: h} = container;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resize.observe(container);
    runtime.current = {camera, controls, size, blocks};
    exporter.current = async () => {
      const data = await new GLTFExporter().parseAsync(building, {binary: true, onlyVisible: true});
      downloadBlob(data, "planvision-model.glb", "model/gltf-binary");
    };
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });
    return () => {
      runtime.current = null;
      exporter.current = null;
      renderer.setAnimationLoop(null);
      resize.disconnect();
      controls.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      unit.dispose();
      [material.wall, material.glass, ...material.rooms].forEach(item => item.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [model, exporter]);

  useEffect(() => {
    if (!runtime.current) return;
    for (const {mesh, bottom, top, glass} of runtime.current.blocks) {
      const y0 = bottom < 0 ? bottom : bottom * wallHeight;
      const y1 = top * wallHeight;
      mesh.scale.y = y1 - y0;
      mesh.position.y = (y1 + y0) / 2;
      mesh.visible = !glass || showGlass;
    }
  }, [model, wallHeight, showGlass]);

  useEffect(() => {
    if (!runtime.current) return;
    const {camera, controls, size} = runtime.current;
    controls.target.set(0, 0, 0);
    if (topView) camera.position.set(0, size * 1.65, 0.001);
    else camera.position.set(size * 0.81, size * 0.96, size * 0.91);
    controls.update();
  }, [model, topView, reset]);

  return <div className="viewport" ref={host}>{message && <p className="webgl-message">{message}</p>}</div>;
}
