import base64
import io
import json
import socket
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import cv2 as cv
import numpy as np
import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parent


def load_pipeline():
    notebook_path = ROOT / "PlanVision.ipynb"
    notebook = json.loads(notebook_path.read_text(encoding="utf-8"))
    scope = {"PROJECT_ROOT": ROOT}
    # Run the shared definitions without running the plots or evaluation.
    for number, cell in enumerate(notebook["cells"], 1):
        if cell["cell_type"] == "code" and "pipeline" in cell["metadata"].get("tags", []):
            code = "".join(cell["source"])
            exec(compile(code, f"{notebook_path.name} (cell {number})", "exec"), scope)
    return scope["analyze"], scope["CONFIGS"], scope["SAMPLES"]


analyze, CONFIGS, SAMPLES = load_pipeline()
app = FastAPI(title="PlanVision 3D")
MAX_BYTES = 12 * 1024 * 1024


def load_image(data):
    try:
        with Image.open(io.BytesIO(data), formats=["PNG", "JPEG", "WEBP"]) as image:
            if min(image.size) < 80 or image.width * image.height > 12_000_000:
                raise ValueError("Use an image at least 80 px on each side and up to 12 megapixels.")
            upright = ImageOps.exif_transpose(image)
            if "A" in upright.getbands() or "transparency" in upright.info:
                foreground = upright.convert("RGBA")
                paper = Image.new("RGBA", foreground.size, "white")
                upright = Image.alpha_composite(paper, foreground)
            return np.array(upright.convert("L"))
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise ValueError("Upload a valid PNG, JPEG or WebP floor plan.") from error


def response(gray, scale, width):
    factor = min(1.0, 1400 / max(gray.shape))
    if factor < 1:
        gray = cv.resize(gray, None, fx=factor, fy=factor, interpolation=cv.INTER_AREA)
    model, images, _ = analyze(gray, scale * factor, max(4, round(width * factor)))
    images = {name: "data:image/png;base64," + base64.b64encode(cv.imencode(".png", image)[1]).decode("ascii")
              for name, image in images.items() if name in {"original", "ink", "walls", "overlay", "skeleton"}}
    return {"model": model, "images": images}


@app.get("/api/health")
def health():
    return {"status": "ready"}


@app.get("/api/samples")
def samples():
    return [{"id": name, **config} for name, config in CONFIGS.items()]


@app.get("/api/samples/{name}")
def sample(name: str):
    if name not in CONFIGS:
        raise HTTPException(404, "Sample not found.")
    spec = CONFIGS[name]
    return response(load_image((SAMPLES / f"{name}.png").read_bytes()), spec["scale"], spec["width"])


@app.post("/api/analyze")
def upload(
    file: UploadFile = File(...),
    pixels_per_metre: float = Form(50, ge=1, le=5000),
    wall_width: int = Form(12, ge=4, le=100),
):
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose an image smaller than 12 MB.")
    try:
        gray = load_image(data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    return response(gray, pixels_per_metre, wall_width)


app.mount("/", StaticFiles(directory=ROOT / "project" / "dist", html=True), name="web")


def main():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        sock.listen()
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        print(f"PlanVision 3D is starting at {url}", flush=True)

        def open_when_ready():
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            for _ in range(80):
                try:
                    with opener.open(url + "/api/health", timeout=1):
                        webbrowser.open(url)
                        return
                except OSError:
                    time.sleep(0.25)

        threading.Thread(target=open_when_ready, daemon=True).start()
        uvicorn.Server(uvicorn.Config(app, log_level="info")).run(sockets=[sock])


if __name__ == "__main__":
    main()
