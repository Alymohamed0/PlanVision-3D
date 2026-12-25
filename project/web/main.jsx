import React, {useEffect, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import Viewer, {downloadBlob} from "./viewer";
import "./style.css";

const tabs = [["3d", "3D model"], ["overlay", "Detection"], ["compare", "Before / after"], ["skeleton", "Skeleton"]];

function BeforeAfter({before, after, beforeAlt, afterAlt}) {
  const [amount, setAmount] = useState(50);
  const wrap = useRef(null);

  function move(event) {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const x = (event.clientX ?? event.touches?.[0]?.clientX) - box.left;
    setAmount(Math.min(100, Math.max(0, (x / box.width) * 100)));
  }

  return (
    <div
      className="compare-slider"
      ref={wrap}
      role="slider"
      aria-label="Before and after cleanup"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(amount)}
      tabIndex={0}
      onPointerDown={event => { wrap.current.setPointerCapture(event.pointerId); move(event); }}
      onPointerMove={event => { if (event.buttons) move(event); }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft") setAmount(value => Math.max(0, value - 4));
        if (event.key === "ArrowRight") setAmount(value => Math.min(100, value + 4));
      }}
    >
      <img src={after} alt={afterAlt}/>
      <div className="compare-before" style={{clipPath: `inset(0 ${100 - amount}% 0 0)`}}>
        <img src={before} alt={beforeAlt}/>
      </div>
      <div className="compare-handle" style={{left: `${amount}%`}} aria-hidden="true"/>
      <span className="compare-tag before-tag">Before</span>
      <span className="compare-tag after-tag">After</span>
    </div>
  );
}

async function getData(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Check the image and calibration values.");
  }
  return data;
}

function App() {
  const [samples, setSamples] = useState([]);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("3d");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [scale, setScale] = useState("50");
  const [width, setWidth] = useState("12");
  const [height, setHeight] = useState(2.8);
  const [glass, setGlass] = useState(true);
  const [top, setTop] = useState(false);
  const [reset, setReset] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const exporter = useRef(null);
  const picker = useRef(null);

  async function run(url, name, options) {
    setBusy(true);
    setError("");
    try {
      const result = await getData(url, options);
      setData(result);
      setTitle(name);
      setTab("3d");
      setReset(value => value + 1);
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function loadSample(sample) {
    if (await run(`/api/samples/${sample.id}`, sample.title)) {
      setFile(null);
      setScale(String(sample.scale));
      setWidth(String(sample.width));
      if (picker.current) picker.current.value = "";
    }
  }

  useEffect(() => {
    getData("/api/samples").then(list => {
      setSamples(list);
      return loadSample(list[0]);
    }).catch(failure => {
      setError(failure.message);
      setBusy(false);
    });
  }, []);

  function upload(event) {
    event.preventDefault();
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    body.set("pixels_per_metre", scale);
    body.set("wall_width", width);
    run("/api/analyze", file.name, {method: "POST", body});
  }

  async function exportModel() {
    try {
      if (!exporter.current) throw new Error("GLB export needs the 3D preview. Geometry JSON is available.");
      await exporter.current();
    } catch (failure) {
      setError(failure.message);
    }
  }

  const model = data?.model;
  const doors = model?.openings.filter(item => item.kind === "door").length;
  const windows = model?.openings.length - doors;

  return <>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">◩</span> PlanVision <b>3D</b></div>
      <span className="top-meta">Floor Plan Studio</span>
    </header>
    <main className="workspace">
      <aside className="sidebar" aria-label="Floor plan controls">
        <section>
          <h2>Floor plan</h2>
          <form onSubmit={upload}>
            <label className="file-picker">
              <span className="upload-icon" aria-hidden="true">↑</span>
              <strong>{file ? file.name : "Choose a floor plan"}</strong>
              <small>PNG, JPEG or WebP · Up to 12 MB</small>
              <input ref={picker} type="file" accept=".png,.jpg,.jpeg,.webp" disabled={busy} onChange={event => setFile(event.target.files[0] || null)}/>
            </label>
            <div className="field-pair">
              <label>Scale (px/m)<input type="number" min="1" max="5000" step="any" value={scale} onChange={e => setScale(e.target.value)} required/></label>
              <label>Wall width (px)<input type="number" min="4" max="100" value={width} onChange={e => setWidth(e.target.value)} required/></label>
            </div>
            <button className="primary" disabled={busy || !file}>Analyze floor plan <span aria-hidden="true">→</span></button>
          </form>
        </section>
        <section>
          <h2>Sample plans</h2>
          <div className="sample-list">
            {samples.map(sample => <button key={sample.id} disabled={busy} aria-pressed={title === sample.title}
              onClick={() => loadSample(sample)}><span aria-hidden="true">▤</span> {sample.title} <span aria-hidden="true">↗</span></button>)}
          </div>
        </section>
        <section className="model-settings">
          <h2>Model settings</h2>
          <label className="height-label" htmlFor="wall-height">Wall height <output>{height.toFixed(2)} m</output></label>
          <input id="wall-height" type="range" min="1.5" max="5" step=".05" value={height} onChange={e => setHeight(+e.target.value)} />
          <label className="check"><input type="checkbox" checked={glass} onChange={e => setGlass(e.target.checked)}/> Show window glass</label>
        </section>
      </aside>
      <div className="main-area">
        <div className="page-heading">
          <div><p className="eyebrow">2D → 3D RECONSTRUCTION</p><h1>{title || "Floor Plan Studio"}</h1></div>
          <div className="exports">
            <button disabled={!model || !model.walls.length || busy || tab !== "3d"} onClick={exportModel}>↓ Export GLB</button>
            <button disabled={!model || busy} onClick={() => downloadBlob(JSON.stringify({...model, wall_height: height, show_glass: glass}, null, 2), "planvision-geometry.json", "application/json")}>↓ Geometry</button>
          </div>
        </div>
        {error && <p className="notice error" role="alert">{error}</p>}
        {busy && <p className="notice" role="status">Analyzing floor plan…</p>}
        {model && !model.rooms.length && !busy && <p className="notice" role="status">No enclosed rooms were found. Check the wall width and use a plan with visible room boundaries.</p>}
        <section className="workbench" aria-label="Analysis preview">
          <nav className="tabs" aria-label="Preview modes">
            {tabs.map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
          </nav>
          {model && tab === "3d" && <div className="viewer-wrap">
            <Viewer model={model} wallHeight={height} showGlass={glass} topView={top} reset={reset} exporter={exporter}/>
            <div className="viewer-tools">
              <button aria-pressed={top} onClick={() => setTop(value => !value)}>{top ? "Perspective" : "Top view"}</button>
              <button onClick={() => { setTop(false); setReset(value => value + 1); }}>Reset view</button>
            </div>
            <span className="viewer-hint">Drag to orbit · Scroll to zoom</span>
          </div>}
          {data && tab === "compare" && <div className="compare">
            <BeforeAfter
              before={data.images.original}
              after={data.images.walls}
              beforeAlt="Floor plan before cleanup"
              afterAlt="Floor plan after cleanup"
            />
            <p className="compare-hint">Drag the slider to compare the photo before and after cleanup.</p>
          </div>}
          {data && ["overlay", "skeleton"].includes(tab) && <div className="image-panel">
            <img src={data.images[tab]} alt={tab === "overlay" ? "Floor plan with room shading and door and window outlines" : "Thinned wall centerlines"}/>
            {tab === "overlay" && <div className="legend"><span className="room-dot">Room</span><span className="door-dot">Door</span><span className="window-dot">Window</span></div>}
          </div>}
          {!model && <div className="empty">Choose a sample or upload a floor plan.</div>}
          {model && <div className="stats">
            {[[model.rooms.length, "Rooms"], [doors, "Doors"], [windows, "Windows"], [`${model.elapsed_ms} ms`, "Processing time"]].map(([value, label]) =>
              <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
          </div>}
        </section>
        {model?.rooms.length > 0 && <section className="room-list">
          <h2>Room measurements</h2>
          <p>Estimated from the supplied scale. Width and depth are bounding dimensions.</p>
          <div className="room-grid">{model.rooms.map(room => <div key={room.id} className="room-card">
            <div><strong>Room {room.id}</strong><small>{room.width.toFixed(2)} × {room.depth.toFixed(2)} m</small></div>
            <b>{room.area.toFixed(2)} m²</b>
          </div>)}</div>
        </section>}
      </div>
    </main>
  </>;
}
createRoot(document.getElementById("root")).render(<App/>);
