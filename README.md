# ParkSys — Parking Management System

![Python](https://img.shields.io/badge/Python-3-blue) ![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688) ![React](https://img.shields.io/badge/React-19-61DAFB) ![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB) ![Status](https://img.shields.io/badge/status-development-orange)

ParkSys is an academic parking management prototype combining digital image processing, vehicle detection and automatic license plate recognition (ALPR) with a desktop parking operations interface.

## Features
- Entry and exit camera feeds with YOLOv8 vehicle detection and dedicated plate detection.
- OpenCV preprocessing, EasyOCR recognition, plate format validation and multi-frame voting.
- Detection notifications with editable plate text and an eight-second auto-confirmation countdown.
- Manual entry and exit, parking logs, hourly fee calculation and staff shifts.
- Administrator tools for user creation, rate changes and cash reconciliation.
- REST API, Socket.IO updates and local WebSocket video streams.

## System screenshots

Screenshots from the development prototype.

### Login interface

Sign-in screen for staff and administrators.

![Login interface](docs/screenshots/login.png)

### Admin shift reconciliation

Displays expected and declared cash totals, variance and shift status.

![Admin shift reconciliation](docs/screenshots/admin-reconciliation.png)

### Parking rate configuration

Allows administrators to update the hourly parking rate.

![Parking rate configuration](docs/screenshots/admin-rates.png)

### User management

User creation and role listing.

![User management](docs/screenshots/admin-users.png)

### License plate detection

Entry detection notification with editable plate text and confirmation.

![License plate detection](docs/screenshots/plate-detection.png)

### Staff dashboard

Entry and exit camera controls, parked vehicle count and vehicle log.

![Staff dashboard](docs/screenshots/staff-dashboard.png)

## Architecture
```mermaid
flowchart LR
  C[Entry and exit cameras] --> V[CV engine: YOLO / OpenCV / EasyOCR]
  V -->|Frames and detections: 8765| D[React / Tauri desktop]
  D -->|REST: 8000| B[FastAPI backend]
  B -->|Socket.IO updates| D
  B -->|Camera control| V
  B <--> S[(SQLAlchemy database)]
```

## Repository layout
- `backend/`: API, authentication and database models.
- `cv-engine/`: camera workers, detection, OCR and frame server.
- `desktop/`: React/TypeScript UI and Tauri application.
- `docs/`: setup, architecture, operation, testing and maintenance guides.

## Quick start
Follow [Installation](docs/INSTALLATION.md) to install Python dependencies, configure the database, create an initial user, supply model weights and configure cameras. Start the backend, CV engine and desktop in separate terminals. The desktop can also be run without the CV engine for manual workflow testing.

## Documentation
- [System overview](docs/SYSTEM_OVERVIEW.md)
- [Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Requirements](docs/REQUIREMENTS.md)
- [Installation](docs/INSTALLATION.md)
- [User manual](docs/USER_MANUAL.md)
- [Technical documentation](docs/TECHNICAL_DOCUMENTATION.md)
- [DSP implementation](docs/DSP_IMPLEMENTATION.md)
- [Testing](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Future enhancements](docs/FUTURE_ENHANCEMENTS.md)
- [Security](SECURITY.md) and [Contributing](CONTRIBUTING.md)

## Limitations
This is a development prototype, not a production payment or access-control system. Model weights, camera media and private environment settings are not included in the reviewed archive. No measured recognition accuracy or runtime performance is claimed. See the improvement backlog before deployment.

## License and credits
No project license was present in the reviewed source. The project owners must select a license and verify third-party model and library terms before redistribution. Built using FastAPI, SQLAlchemy, Ultralytics, OpenCV, EasyOCR, React and Tauri.
