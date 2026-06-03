import asyncio
import websockets
import cv2
import logging
import time
import json
from collections import defaultdict

logging.getLogger("websockets").setLevel(logging.CRITICAL)

connected_clients  = defaultdict(set)
detection_clients  = set()  # clients listening for detection events
camera_running     = {"entry": False, "exit": False}
last_push_time     = {"entry": 0.0,   "exit": 0.0}
MIN_PUSH_INTERVAL  = 1.0 / 20

async def handler(websocket):
    path      = websocket.request.path
    camera_id = path.strip("/") or "entry"

    if camera_id == "detections":
        detection_clients.add(websocket)
        try:
            async for _ in websocket:
                pass
        except websockets.exceptions.ConnectionClosed:
            pass
        finally:
            detection_clients.discard(websocket)
        return

    connected_clients[camera_id].add(websocket)
    try:
        async for _ in websocket:
            pass
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        connected_clients[camera_id].discard(websocket)

async def push_frame(camera_id: str, frame, info: dict = {}):
    if frame is None:
        return
    if not camera_running.get(camera_id, False):
        return

    now = time.time()
    if now - last_push_time[camera_id] < MIN_PUSH_INTERVAL:
        return
    last_push_time[camera_id] = now

    clients = connected_clients[camera_id].copy()
    if not clients:
        return

    _, buffer  = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 55])
    jpeg_bytes = buffer.tobytes()

    dead = set()
    for client in clients:
        try:
            await client.send(jpeg_bytes)
        except Exception:
            dead.add(client)
    for client in dead:
        connected_clients[camera_id].discard(client)

async def push_detection(camera_id: str, plate: str, vehicle_type: str, confidence: float):
    """Push a detection event to the desktop app instead of logging directly."""
    if not detection_clients:
        return

    event = json.dumps({
        "camera_id":    camera_id,
        "plate":        plate,
        "vehicle_type": vehicle_type,
        "confidence":   round(confidence, 2),
        "event":        "entry" if camera_id == "entry" else "exit"
    })

    dead = set()
    for client in detection_clients.copy():
        try:
            await client.send(event)
        except Exception:
            dead.add(client)
    for client in dead:
        detection_clients.discard(client)

async def start_server(host: str, port: int):
    print(f"[FrameServer] Starting on ws://{host}:{port}")
    async with websockets.serve(
        handler, host, port,
        max_size=5_000_000,
        ping_interval=30,
        ping_timeout=10
    ):
        await asyncio.Future()