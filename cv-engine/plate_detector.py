from ultralytics import YOLO
import config
import os

# Load the dedicated license plate detection model
MODEL_PATH = os.path.join(os.path.dirname(__file__), "license_plate_detector.pt")
model = YOLO(MODEL_PATH)

def detect_plate(vehicle_crop):
    results = model(vehicle_crop, verbose=False, device=0)[0]
    best      = None
    best_conf = config.PLATE_CONFIDENCE
    for box in results.boxes:
        confidence = float(box.conf[0])
        if confidence >= best_conf:
            best_conf = confidence
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            pad  = 8
            h, w = vehicle_crop.shape[:2]
            x1   = max(0, x1 - pad)
            y1   = max(0, y1 - pad)
            x2   = min(w, x2 + pad)
            y2   = min(h, y2 + pad)
            crop = vehicle_crop[y1:y2, x1:x2]
            if crop.size == 0:
                continue
            best = {"box": [x1, y1, x2, y2], "crop": crop}
    return best