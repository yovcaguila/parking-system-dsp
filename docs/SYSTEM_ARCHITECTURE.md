# System architecture
```mermaid
flowchart TD
 A[Camera input] --> B[Vehicle detection]
 B --> C[Plate crop and stability check]
 C --> D[Preprocessing and OCR]
 D --> E[Validation and voting]
 E --> F[WebSocket detection notification]
 F --> G[Desktop confirmation or timeout]
 G --> H[Backend entry or exit endpoint]
 H --> I[(Database)]
 H --> J[Socket.IO vehicle update]
 J --> G
```
Backend port 8000 serves REST and Socket.IO. CV port 8765 serves `/entry`, `/exit` and `/detections`. Camera controls flow from desktop to backend to CV via `camera_state`. The current camera state is in memory and resets on restart. Snapshots are local files; the current desktop confirmation flow does not transmit their paths to the API.

## Data model
```mermaid
erDiagram
 USERS ||--o{ RATES : sets
 USERS ||--o{ SHIFTS : works
 USERS o|--o{ VEHICLES : records
 SHIFTS o|--o{ VEHICLES : associates
 VEHICLES ||--o{ DETECTION_SNAPSHOTS : has
```
The five SQLAlchemy models are User, Rate, Shift, Vehicle and DetectionSnapshot. Foreign keys associate records; some associations may be null.
