# Camera sources — change these to your actual RTSP URLs or camera indexes
# For testing with a webcam, use 0 (built-in) or 1 (external USB)
# Default camera states on startup
CAMERA_DEFAULT_STATE = False   # False = off, True = on
ENTRY_CAMERA = "C:/Users/aoure/parking-system/IMG_6608.MOV"         or "rtsp://username:password@192.168.1.64/stream"
EXIT_CAMERA  = "C:/Users/aoure/parking-system/IMG_6608.MOV"          or "rtsp://username:password@192.168.1.65/stream"

# Backend API
API_BASE_URL = "http://localhost:8000"

# Frame server (local WebSocket for the desktop app)
FRAME_SERVER_HOST = "localhost"
FRAME_SERVER_PORT = 8765

# Detection settings
VEHICLE_CONFIDENCE   = 0.60   # 60% minimum to count as a vehicle
PLATE_CONFIDENCE     = 0.30   # 50% minimum for plate region
OCR_CONFIDENCE       = 0.35   # 40% minimum for plate text
STABILIZATION_FRAMES = 5      # frames vehicle must be still before OCR fires
STABILIZATION_DELTA  = 10     # max pixel movement to be considered "still"
VOTE_WINDOW          = 10
COOLDOWN_SECONDS     = 20     # seconds before same plate can trigger again
FRAME_PUSH_FPS = 30   # max frames per second to push to desktop app


# YOLO vehicle class IDs (COCO dataset)
VEHICLE_CLASSES = [2, 3, 5, 7]   # car, motorcycle, bus, truck

# Snapshot save folder
SNAPSHOT_DIR = "C:/parking-system/snapshots"