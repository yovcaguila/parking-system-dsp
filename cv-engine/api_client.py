import httpx
import config

async def post_entry(plate: str, vehicle_type: str, image_path: str = None):
    """Notify backend of a vehicle entry."""
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{config.API_BASE_URL}/vehicles/entry",
                json={
                    "plate_number":  plate,
                    "vehicle_type":  vehicle_type,
                    "camera_id":     "entry",
                    "image_path":    image_path
                },
                timeout=5.0
            )
            print(f"[API] Entry logged: {plate} → {response.status_code}")
            return response.json()
    except Exception as e:
        print(f"[API] Entry error: {e}")

async def post_exit(plate: str, image_path: str = None):
    """Notify backend of a vehicle exit."""
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{config.API_BASE_URL}/vehicles/exit",
                json={
                    "plate_number": plate,
                    "camera_id":    "exit",
                    "image_path":   image_path
                },
                timeout=5.0
            )
            print(f"[API] Exit logged: {plate} → {response.status_code}")
            return response.json()
    except Exception as e:
        print(f"[API] Exit error: {e}")