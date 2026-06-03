from ultralytics import YOLO
import config

model = YOLO("yolov8n.pt")  # downloads automatically on first run (~6MB)

def detect_vehicles(frame):
    results = model(frame, verbose=False, device=0)[0]  # device=0 = first GPU
    vehicles = []
    for box in results.boxes:
        cls_id     = int(box.cls[0])
        confidence = float(box.conf[0])
        if cls_id in config.VEHICLE_CLASSES and confidence >= config.VEHICLE_CONFIDENCE:
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            label = results.names[cls_id]
            vehicles.append({
                "box":        [x1, y1, x2, y2],
                "type":       label,
                "confidence": confidence
            })
    return vehicles