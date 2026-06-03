from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy import desc
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import math
import socketio
import uvicorn

from database import get_db, engine
from models import Base, User, Rate, Shift, Vehicle, DetectionSnapshot
from auth import verify_password, hash_password, create_access_token, decode_token

Base.metadata.create_all(bind=engine)

# --- Socket.io setup ---
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")
fastapi_app = FastAPI()

fastapi_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app = socketio.ASGIApp(sio, other_asgi_app=fastapi_app)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")

# --- Pydantic schemas ---
class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    full_name: str
    user_id: int

class VehicleEntryRequest(BaseModel):
    plate_number: str
    vehicle_type: str = "unknown"
    camera_id: str = "entry"
    image_path: Optional[str] = None
    is_pending: bool = True

class VehicleExitRequest(BaseModel):
    plate_number: str
    camera_id: str = "exit"
    image_path: Optional[str] = None

class VehicleConfirmRequest(BaseModel):
    vehicle_id: int
    plate_number: str

class VehicleExitConfirmRequest(BaseModel):
    vehicle_id: int
    plate_number: str

class ManualVehicleRequest(BaseModel):
    plate_number: str
    vehicle_type: str = "car"
    event: str = "entry"

class ShiftCloseRequest(BaseModel):
    cash_declared: float

class RateUpdateRequest(BaseModel):
    rate_per_hour: float

class UserCreateRequest(BaseModel):
    username: str
    password: str
    full_name: str
    role: str = "staff"

class CameraControlRequest(BaseModel):
    camera_id: str
    running: bool

# --- Auth helpers ---
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = db.query(User).filter(User.id == payload.get("user_id")).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def require_admin(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# --- Auth routes ---
@fastapi_app.post("/auth/login", response_model=TokenResponse)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    token = create_access_token({"user_id": user.id, "role": user.role})
    return {"access_token": token, "token_type": "bearer",
            "role": user.role, "full_name": user.full_name, "user_id": user.id}

# --- Shift routes ---
@fastapi_app.post("/shifts/open")
def open_shift(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = db.query(Shift).filter(
        Shift.staff_id == current_user.id,
        Shift.is_open == True
    ).order_by(desc(Shift.id)).first()

    if existing:
        print(f"[Shift] Resuming existing shift {existing.id} for {current_user.username}")
        return {"shift_id": existing.id, "message": "Shift already open"}

    lingering = db.query(Shift).filter(
        Shift.staff_id == current_user.id,
        Shift.is_open == True
    ).all()
    for s in lingering:
        s.is_open = False
        s.end_time = datetime.now()
    if lingering:
        db.commit()

    shift = Shift(staff_id=current_user.id)
    db.add(shift)
    db.commit()
    db.refresh(shift)
    print(f"[Shift] Opened new shift {shift.id} for {current_user.username}")
    return {"shift_id": shift.id, "message": "Shift opened"}

@fastapi_app.post("/shifts/close")
async def close_shift(
    body: ShiftCloseRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    shift = db.query(Shift).filter(
        Shift.staff_id == current_user.id, Shift.is_open == True).first()
    if not shift:
        raise HTTPException(status_code=404, detail="No open shift found")

    end_time = datetime.now()

    completed = db.query(Vehicle).filter(
        Vehicle.fee_calculated != None,
        Vehicle.exit_time != None,
        Vehicle.exit_time >= shift.start_time,
        Vehicle.exit_time <= end_time
    ).all()

    cash_expected = round(sum(float(v.fee_calculated) for v in completed), 2)

    print(f"[Shift] Closing shift {shift.id} for staff {current_user.full_name}")
    print(f"[Shift] Window: {shift.start_time} → {end_time}")
    print(f"[Shift] Completed exits: {len(completed)} → ₱{cash_expected}")
    for v in completed:
        print(f"  {v.plate_number} — ₱{v.fee_calculated} — exit: {v.exit_time}")

    shift.cash_declared = body.cash_declared
    shift.cash_expected = cash_expected
    shift.end_time = end_time
    shift.is_open = False
    shift.is_reconciled = True
    db.commit()

    return {"message": "Shift closed successfully"}

# --- Vehicle routes ---
@fastapi_app.post("/vehicles/entry")
async def vehicle_entry(body: VehicleEntryRequest, db: Session = Depends(get_db)):
    existing = db.query(Vehicle).filter(
        Vehicle.plate_number == body.plate_number,
        Vehicle.exit_time == None).first()
    if existing:
        return {"message": "Vehicle already inside", "vehicle_id": existing.id}
    current_rate = db.query(Rate).order_by(desc(Rate.effective_from)).first()
    rate_value = float(current_rate.rate_per_hour) if current_rate else 50.0
    open_shift = db.query(Shift).filter(Shift.is_open == True).order_by(
        desc(Shift.start_time)).first()
    vehicle = Vehicle(
        plate_number=body.plate_number,
        vehicle_type=body.vehicle_type,
        rate_at_entry=rate_value,
        shift_id=open_shift.id if open_shift else None,
        staff_id=open_shift.staff_id if open_shift else None
    )
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    if body.image_path:
        snap = DetectionSnapshot(vehicle_id=vehicle.id,
                                 snapshot_type="entry", image_path=body.image_path)
        db.add(snap)
        db.commit()
    await sio.emit("vehicle_update", {
        "event":        "entry",
        "plate":        body.plate_number,
        "vehicle_type": body.vehicle_type,
        "entry_time":   vehicle.entry_time.isoformat(),
        "vehicle_id":   vehicle.id
    })
    return {"message": "Entry logged", "vehicle_id": vehicle.id}

@fastapi_app.post("/vehicles/exit")
async def vehicle_exit(body: VehicleExitRequest, db: Session = Depends(get_db)):
    vehicle = db.query(Vehicle).filter(
        Vehicle.plate_number == body.plate_number,
        Vehicle.exit_time == None).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="No active entry found for this plate")
    exit_time = datetime.now()
    entry_time = vehicle.entry_time.replace(tzinfo=None)
    duration = int((exit_time - entry_time).total_seconds() / 60)
    hours_billed = math.ceil(max(duration, 1) / 60)
    hours_billed = max(hours_billed, 1)
    fee = round(hours_billed * float(vehicle.rate_at_entry), 2)
    vehicle.exit_time = exit_time
    vehicle.duration_minutes = duration
    vehicle.fee_calculated = fee
    vehicle.is_paid = True
    db.commit()
    if body.image_path:
        snap = DetectionSnapshot(vehicle_id=vehicle.id,
                                 snapshot_type="exit", image_path=body.image_path)
        db.add(snap)
        db.commit()
    await sio.emit("vehicle_update", {
        "event":        "exit",
        "plate":        body.plate_number,
        "vehicle_type": vehicle.vehicle_type,
        "exit_time":    exit_time.isoformat(),
        "duration_minutes": duration,
        "fee":          fee,
        "vehicle_id":   vehicle.id
    })
    return {"message": "Exit logged", "fee": fee, "duration_minutes": duration}

@fastapi_app.post("/vehicles/confirm")
async def confirm_vehicle(
    body: VehicleConfirmRequest,
    db: Session = Depends(get_db)
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == body.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    old_plate = vehicle.plate_number
    vehicle.plate_number = body.plate_number.upper().strip()
    vehicle.is_paid = False
    db.commit()

    print(f"[Vehicle] Confirmed: {old_plate} → {vehicle.plate_number}")

    await sio.emit("vehicle_update", {
        "event":        "confirmed",
        "plate":        vehicle.plate_number,
        "vehicle_type": vehicle.vehicle_type,
        "entry_time":   vehicle.entry_time.isoformat(),
        "vehicle_id":   vehicle.id
    })

    return {"message": "Vehicle confirmed", "vehicle_id": vehicle.id}

@fastapi_app.post("/vehicles/confirm-exit")
async def confirm_exit(
    body: VehicleExitConfirmRequest,
    db: Session = Depends(get_db)
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == body.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    old_plate = vehicle.plate_number
    vehicle.plate_number = body.plate_number.upper().strip()
    db.commit()

    print(f"[Vehicle] Exit confirmed: {old_plate} → {vehicle.plate_number}")

    await sio.emit("vehicle_update", {
        "event":        "exit_confirmed",
        "plate":        vehicle.plate_number,
        "old_plate":    old_plate,
        "fee":          float(vehicle.fee_calculated) if vehicle.fee_calculated else 0,
        "vehicle_id":   vehicle.id
    })

    return {"message": "Exit confirmed", "vehicle_id": vehicle.id}

@fastapi_app.post("/vehicles/manual")
async def manual_vehicle(
    body: ManualVehicleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    plate = body.plate_number.upper().strip()

    if body.event == "entry":
        existing = db.query(Vehicle).filter(
            Vehicle.plate_number == plate,
            Vehicle.exit_time == None
        ).first()
        if existing:
            return {"message": "Vehicle already inside", "vehicle_id": existing.id}

        current_rate = db.query(Rate).order_by(desc(Rate.effective_from)).first()
        rate_value = float(current_rate.rate_per_hour) if current_rate else 50.0
        open_shift = db.query(Shift).filter(Shift.is_open == True).order_by(
            desc(Shift.start_time)).first()

        vehicle = Vehicle(
            plate_number=plate,
            vehicle_type=body.vehicle_type,
            rate_at_entry=rate_value,
            shift_id=open_shift.id if open_shift else None,
            staff_id=current_user.id
        )
        db.add(vehicle)
        db.commit()
        db.refresh(vehicle)

        await sio.emit("vehicle_update", {
            "event":        "entry",
            "plate":        plate,
            "vehicle_type": body.vehicle_type,
            "entry_time":   vehicle.entry_time.isoformat(),
            "vehicle_id":   vehicle.id
        })

        print(f"[Manual] Entry logged: {plate} by {current_user.username}")
        return {"message": "Manual entry logged", "vehicle_id": vehicle.id}

    elif body.event == "exit":
        vehicle = db.query(Vehicle).filter(
            Vehicle.plate_number == plate,
            Vehicle.exit_time == None
        ).first()
        if not vehicle:
            raise HTTPException(status_code=404,
                                detail="No active entry found for this plate")

        exit_time = datetime.now()
        entry_time = vehicle.entry_time.replace(tzinfo=None)
        duration = int((exit_time - entry_time).total_seconds() / 60)
        hours_billed = max(math.ceil(max(duration, 1) / 60), 1)
        fee = round(hours_billed * float(vehicle.rate_at_entry), 2)

        vehicle.exit_time = exit_time
        vehicle.duration_minutes = duration
        vehicle.fee_calculated = fee
        vehicle.is_paid = True
        db.commit()

        await sio.emit("vehicle_update", {
            "event":            "exit",
            "plate":            plate,
            "vehicle_type":     vehicle.vehicle_type,
            "exit_time":        exit_time.isoformat(),
            "duration_minutes": duration,
            "fee":              fee,
            "vehicle_id":       vehicle.id
        })

        print(f"[Manual] Exit logged: {plate} by {current_user.username}")
        return {"message": "Manual exit logged", "fee": fee}

@fastapi_app.get("/vehicles/logs")
def get_vehicle_logs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    vehicles = db.query(Vehicle).order_by(desc(Vehicle.entry_time)).limit(100).all()
    return [{"id": v.id, "plate_number": v.plate_number, "vehicle_type": v.vehicle_type,
             "entry_time": v.entry_time.isoformat() if v.entry_time else None,
             "exit_time": v.exit_time.isoformat() if v.exit_time else None,
             "duration_minutes": v.duration_minutes,
             "fee_calculated": float(v.fee_calculated) if v.fee_calculated else None,
             "is_paid": v.is_paid} for v in vehicles]

# --- Admin routes ---
@fastapi_app.get("/admin/reconciliation")
def get_reconciliation(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    shifts = db.query(Shift).order_by(desc(Shift.start_time)).all()
    result = []
    for s in shifts:
        staff = db.query(User).filter(User.id == s.staff_id).first()
        result.append({
            "shift_id": s.id,
            "staff_name": staff.full_name if staff else "Unknown",
            "start_time": s.start_time.isoformat() if s.start_time else None,
            "end_time": s.end_time.isoformat() if s.end_time else None,
            "cash_expected": float(s.cash_expected) if s.cash_expected else 0,
            "cash_declared": float(s.cash_declared) if s.cash_declared else None,
            "variance": round(float(s.cash_declared or 0) - float(s.cash_expected or 0), 2),
            "is_open": s.is_open
        })
    return result

@fastapi_app.put("/admin/rates")
def update_rate(
    body: RateUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    rate = Rate(rate_per_hour=body.rate_per_hour, set_by=admin.id)
    db.add(rate)
    db.commit()
    return {"message": "Rate updated", "rate_per_hour": body.rate_per_hour}

@fastapi_app.get("/admin/rates/current")
def get_current_rate(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rate = db.query(Rate).order_by(desc(Rate.effective_from)).first()
    return {"rate_per_hour": float(rate.rate_per_hour) if rate else 50.0}

@fastapi_app.post("/admin/users")
def create_user(
    body: UserCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    existing = db.query(User).filter(User.username == body.username).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    user = User(username=body.username, password_hash=hash_password(body.password),
                full_name=body.full_name, role=body.role)
    db.add(user)
    db.commit()
    return {"message": "User created"}

@fastapi_app.get("/admin/users")
def get_users(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).all()
    return [{"id": u.id, "username": u.username, "full_name": u.full_name,
             "role": u.role, "is_active": u.is_active} for u in users]

# --- Camera control state (in-memory) ---
camera_states = {"entry": False, "exit": False}

@fastapi_app.post("/cameras/control")
async def control_camera(
    body: CameraControlRequest,
    current_user: User = Depends(get_current_user)
):
    camera_states[body.camera_id] = body.running
    await sio.emit("camera_state", {
        "camera_id": body.camera_id,
        "running": body.running
    })
    return {"message": f"Camera {body.camera_id} {'started' if body.running else 'stopped'}"}

@fastapi_app.get("/cameras/state")
def get_camera_states(current_user: User = Depends(get_current_user)):
    return camera_states

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)