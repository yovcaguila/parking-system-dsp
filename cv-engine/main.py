import asyncio
import socketio
import httpx
import config
from frame_server import start_server, camera_running
from camera_worker import run_camera

sio_client = socketio.AsyncClient()

@sio_client.on("camera_state")
async def on_camera_state(data):
    camera_id = data.get("camera_id")
    running   = data.get("running")
    camera_running[camera_id] = running
    status = "▶ Started" if running else "⏹ Stopped"
    print(f"[Camera:{camera_id}] {status} via remote control")

async def sync_camera_states():
    """On startup, fetch the current camera states from the backend."""
    try:
        async with httpx.AsyncClient() as client:
            # We need a valid token — use the default admin credentials
            # In production, use a dedicated service account
            form = {"username": "admin", "password": "admin123"}
            res  = await client.post(
                f"{config.API_BASE_URL}/auth/login",
                data=form, timeout=5.0
            )
            if res.status_code == 200:
                token = res.json()["access_token"]
                headers = {"Authorization": f"Bearer {token}"}
                states = await client.get(
                    f"{config.API_BASE_URL}/cameras/state",
                    headers=headers, timeout=5.0
                )
                if states.status_code == 200:
                    data = states.json()
                    for cam_id, running in data.items():
                        camera_running[cam_id] = running
                    print(f"[Main] Camera states synced: {data}")
    except Exception as e:
        print(f"[Main] Could not sync camera states: {e}")
        # Default to off
        camera_running["entry"] = False
        camera_running["exit"]  = False

async def connect_socket():
    try:
        await sio_client.connect(config.API_BASE_URL)
        print("[Main] Connected to backend socket")
    except Exception as e:
        print(f"[Main] Could not connect to backend socket: {e}")

async def main():
    loop = asyncio.get_event_loop()

    # Sync camera states from backend before starting
    await sync_camera_states()

    await connect_socket()

    entry_task  = asyncio.create_task(run_camera(config.ENTRY_CAMERA, "entry", loop))
    exit_task   = asyncio.create_task(run_camera(config.EXIT_CAMERA,  "exit",  loop))
    server_task = asyncio.create_task(
        start_server(config.FRAME_SERVER_HOST, config.FRAME_SERVER_PORT)
    )

    print("[Main] CV Engine running. Press Ctrl+C to stop.")
    await asyncio.gather(entry_task, exit_task, server_task)

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[Main] Shutting down CV Engine.")