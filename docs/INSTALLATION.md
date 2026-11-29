# Installation

Suggested development environment: Windows, Python 3.11, Node.js 22.12+ (22 LTS), Rust stable, Visual Studio C++ build tools and WebView2. These versions are recommendations, not tested compatibility claims.

## Backend
From the repository root, in PowerShell:
```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```
Replace SECRET_KEY in `.env` with the generated value. The example uses SQLite for local testing; the original database engine is configurable and no actual database URL was supplied. For PostgreSQL, provision a database and install a driver matching the URL (e.g. psycopg for postgresql+psycopg). Never commit `.env` or database files.

Create an initial administrator using the supplied optional `create_admin.py` helper. Choose your own password. The current CV startup sync uses hardcoded development credentials; change that implementation to use a dedicated configurable account before relying on startup sync.
```powershell
.\.venv\Scripts\python.exe create_admin.py
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```
Tables are created on backend import. API documentation: http://localhost:8000/docs.

## CV engine
In a second terminal from the repository root:
```powershell
cd cv-engine
py -3.11 -m venv .venv
```
Install the appropriate PyTorch build using the official selector at https://pytorch.org/get-started/locally/ then run:
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
Supply the project's compatible `license_plate_detector.pt` in `cv-engine/`. YOLOv8n and EasyOCR may download weights on first run. The dedicated model is absent from the archive; obtain it from the project team with provenance and license information. Edit `config.py` to use valid local video paths, camera indexes or authorized camera streams, and a writable snapshot folder. The current `or` expressions do not provide fallback when a nonempty path is invalid. GPU inference is hardcoded (`device=0`, `gpu=True`); CPU-only installations require code changes and performance validation.
```powershell
.\.venv\Scripts\python.exe main.py
```

## Desktop
In a third terminal from the repository root:
```powershell
cd desktop
npm ci
npm run tauri dev
```
For browser-only development use `npm run dev`; native functionality may differ. To build the desktop bundle use `npm run tauri build`. The bundle does not automatically package or start the Python services. Start backend first, then CV, then desktop. Cameras default to off; enable them in the dashboard. Stop services with Ctrl+C.
