from sqlalchemy import Column, Integer, String, Boolean, Numeric, DateTime, ForeignKey
from sqlalchemy.sql import func
from database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    role = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

class Rate(Base):
    __tablename__ = "rates"
    id = Column(Integer, primary_key=True, index=True)
    rate_per_hour = Column(Numeric(10, 2), nullable=False)
    effective_from = Column(DateTime, default=func.now())
    set_by = Column(Integer, ForeignKey("users.id"))

class Shift(Base):
    __tablename__ = "shifts"
    id = Column(Integer, primary_key=True, index=True)
    staff_id = Column(Integer, ForeignKey("users.id"))
    start_time = Column(DateTime, default=func.now())
    end_time = Column(DateTime)
    cash_expected = Column(Numeric(10, 2), default=0)
    cash_declared = Column(Numeric(10, 2))
    is_reconciled = Column(Boolean, default=False)
    is_open = Column(Boolean, default=True)

class Vehicle(Base):
    __tablename__ = "vehicles"
    id = Column(Integer, primary_key=True, index=True)
    plate_number = Column(String, nullable=False)
    vehicle_type = Column(String, default="unknown")
    entry_time = Column(DateTime, default=func.now())
    exit_time = Column(DateTime)
    duration_minutes = Column(Integer)
    rate_at_entry = Column(Numeric(10, 2))
    fee_calculated = Column(Numeric(10, 2))
    is_paid = Column(Boolean, default=False)
    shift_id = Column(Integer, ForeignKey("shifts.id"))
    staff_id = Column(Integer, ForeignKey("users.id"))

class DetectionSnapshot(Base):
    __tablename__ = "detection_snapshots"
    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"))
    snapshot_type = Column(String)
    image_path = Column(String)
    detected_at = Column(DateTime, default=func.now())