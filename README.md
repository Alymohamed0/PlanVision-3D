# PlanVision 3D

**Convert 2D floor plans into interactive 3D building models.**

PlanVision uses OpenCV to clean floor-plan images, detect walls and openings, segment rooms and estimate measurements. A FastAPI backend returns geometry to a React and Three.js viewer.

## Interactive demo

[Try the live sample viewer](https://alymohamed0.github.io/PlanVision-3D/)

Explore the studio, apartment and noisy scan examples. Orbit the model, switch to a top view, inspect detection overlays and export GLB or geometry JSON. The hosted demo uses precomputed results. To analyze your own image, run the Python application locally.

## Features

- Floor-plan upload for PNG, JPEG and WebP images
- Wall cleanup, room segmentation, door and window detection
- Room dimensions and area estimates based on pixel scale
- Interactive 3D viewer with adjustable wall height and window glass
- Before/after comparison, detection overlay and skeleton views
- GLB and geometry JSON export

## Run locally

Install Python 3.13 or 3.14 on Windows, then clone the repository and run

```powershell
git clone https://github.com/Alymohamed0/PlanVision-3D.git
cd PlanVision-3D
.\RUN.bat
```

The launcher creates a virtual environment and installs dependencies on the first run. It opens the application in your browser. The prebuilt frontend is included.

To rebuild the frontend after editing its source, install Node.js and run

```powershell
cd project
npm ci
npm run build
```

## Use your own plan

Choose an image, enter its scale in pixels per metre and the approximate wall width in pixels, then select **Analyze floor plan**. Images can be up to 12 MB and 12 megapixels. Clear, enclosed wall boundaries give the best room estimates. Measurements depend on the supplied scale.

## Project structure

```text
app.py                 FastAPI application and analysis endpoints
PlanVision.ipynb       Computer vision pipeline and evaluation
RUN.bat                Windows launcher
samples/               Example plans and reference annotations
project/web/           React and Three.js source
project/dist/          Built local frontend
docs/                  Static interactive sample demo for GitHub Pages
```

The application loads shared pipeline definitions from tagged cells in the notebook. The notebook also demonstrates reconstruction and evaluates wall and room overlap against the included reference annotations.

## Technology

Python, OpenCV, NumPy, scikit-image, FastAPI, React, Three.js and Vite.

