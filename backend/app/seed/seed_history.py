from __future__ import annotations
import sys
import os
import random
from datetime import datetime, timedelta
from typing import Optional

# Add backend folder and .venv site-packages to python path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

venv_site_packages = os.path.join(backend_dir, '.venv', 'Lib', 'site-packages')
if os.path.exists(venv_site_packages) and venv_site_packages not in sys.path:
    sys.path.insert(0, venv_site_packages)

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.building import Building
from app.models.floor import Floor
from app.models.plan import PlanObject
from app.models.sensor import SensorDevice, SensorReading
from app.utils.status import evaluate_sensor_status

def seed_history(db: Optional[Session] = None):
    should_close = False
    if db is None:
        db = SessionLocal()
        should_close = True
    try:
        now = datetime.utcnow()
        
        # 1. Check if Gradient Demo / New Towers exist and seed devices for drawn plan objects
        gradient_buildings = db.query(Building).filter(Building.code.like("GRADIENT-%")).all()
        for g_bldg in gradient_buildings:
            print(f"Found building {g_bldg.name} ({g_bldg.code}). Seeding devices from its plan objects...")
            plan_objects = db.query(PlanObject).filter(
                PlanObject.building_id == g_bldg.id,
                PlanObject.type.in_(["sensor", "mq2", "temp"])
            ).all()
            
            devices_added = 0
            for p in plan_objects:
                clean_name = p.name or p.object_id
                
                # temp device
                temp_id = f"temp-{p.object_id}"
                if not db.query(SensorDevice).filter(SensorDevice.device_id == temp_id, SensorDevice.building_id == g_bldg.id).first():
                    db.add(SensorDevice(
                        building_id=g_bldg.id,
                        floor_id=p.floor_id,
                        room_name=clean_name,
                        device_id=temp_id,
                        name=clean_name,
                        sensor_type="temp",
                        threshold=50.0,
                        latest_value=25.0,
                        latest_status="safe",
                        unit="C",
                        last_seen_at=now
                    ))
                    devices_added += 1
                
                # mq2 device
                mq2_id = f"mq2-{p.object_id}"
                if not db.query(SensorDevice).filter(SensorDevice.device_id == mq2_id, SensorDevice.building_id == g_bldg.id).first():
                    db.add(SensorDevice(
                        building_id=g_bldg.id,
                        floor_id=p.floor_id,
                        room_name=clean_name,
                        device_id=mq2_id,
                        name=clean_name,
                        sensor_type="mq2",
                        threshold=600.0,
                        latest_value=180.0,
                        latest_status="safe",
                        unit="ppm",
                        last_seen_at=now
                    ))
                    devices_added += 1
            
            db.commit()
            print(f"Added {devices_added} new SensorDevice records for {g_bldg.name}!")

        # 2. Get all devices in database to seed history
        devices = db.query(SensorDevice).all()
        if not devices:
            print("No sensor devices found. Please seed the database first.")
            return

        # Clear existing readings to make it clean
        print("Clearing existing sensor readings...")
        db.query(SensorReading).delete()
        db.commit()

        # Seed readings for the last 24 hours (sampling every 30 seconds, logging on significant change or 10m heartbeat)
        print(f"Seeding history for {len(devices)} devices with 30s sampling & deadband logging...")
        readings_count = 0

        # 2,880 steps of 30 seconds = 24 hours
        total_steps = 2880
        step_seconds = 30
        start_time = now - timedelta(seconds=total_steps * step_seconds)

        for device in devices:
            last_logged_val: float | None = None
            last_logged_status: str | None = None
            last_logged_time: datetime | None = None

            for step in range(total_steps + 1):
                timestamp = start_time + timedelta(seconds=step * step_seconds)
                # i represents fractional 15-min interval index (0 to 96) for spike curve calculation
                i = (step * step_seconds) / 900.0

                base_val = 25.0 if device.sensor_type == 'temp' else 180.0
                val = base_val

                if device.sensor_type == 'temp':
                    noise = random.uniform(-0.4, 0.4)
                    val = base_val + noise
                    # Fire Scenario 1: t=1.5h ago -> Node Sat 1 / f1-junction
                    if 87 <= i <= 91 and ("sat-1" in device.device_id or "junction" in device.device_id):
                        val += 35.0 * (1.0 - abs(i - 89) / 2.0)

                    # Fire Scenario 2: t=4h ago -> Node Sat 2 / f1-safe
                    if 76 <= i <= 80 and ("sat-2" in device.device_id or "f1-safe" in device.device_id):
                        val += 38.0 * (1.0 - abs(i - 78) / 2.0)

                    # Fire Scenario 3: t=7.5h ago -> Node Sat 4 / f2-upper / office
                    if 62 <= i <= 66 and ("sat-4" in device.device_id or "upper" in device.device_id or "office" in device.device_id):
                        val += 33.0 * (1.0 - abs(i - 64) / 2.0)

                    # Fire Scenario 4: t=12h ago -> Node Sat 5 / f2-lower / meeting
                    if 44 <= i <= 48 and ("sat-5" in device.device_id or "lower" in device.device_id or "meeting" in device.device_id):
                        val += 40.0 * (1.0 - abs(i - 46) / 2.0)

                    # Fire Scenario 5: t=16.5h ago -> Node Master / f1-entry
                    if 26 <= i <= 30 and ("master" in device.device_id or "entry" in device.device_id):
                        val += 45.0 * (1.0 - abs(i - 28) / 2.0)

                    # Fire Scenario 6: t=21h ago -> Node Sat 3 / f3-merge / security
                    if 8 <= i <= 12 and ("sat-3" in device.device_id or "merge" in device.device_id or "security" in device.device_id):
                        val += 36.0 * (1.0 - abs(i - 10) / 2.0)

                elif device.sensor_type == 'mq2':
                    noise = random.uniform(-8.0, 8.0)
                    val = base_val + noise
                    # Fire Scenario 1: t=1.5h ago -> Node Sat 1 / f1-junction
                    if 87 <= i <= 91 and ("sat-1" in device.device_id or "junction" in device.device_id):
                        val += 580.0 * (1.0 - abs(i - 89) / 2.0)

                    # Fire Scenario 2: t=4h ago -> Node Sat 2 / f1-safe
                    if 76 <= i <= 80 and ("sat-2" in device.device_id or "f1-safe" in device.device_id):
                        val += 620.0 * (1.0 - abs(i - 78) / 2.0)

                    # Fire Scenario 3: t=7.5h ago -> Node Sat 4 / f2-upper / office
                    if 62 <= i <= 66 and ("sat-4" in device.device_id or "upper" in device.device_id or "office" in device.device_id):
                        val += 540.0 * (1.0 - abs(i - 64) / 2.0)

                    # Fire Scenario 4: t=12h ago -> Node Sat 5 / f2-lower / meeting
                    if 44 <= i <= 48 and ("sat-5" in device.device_id or "lower" in device.device_id or "meeting" in device.device_id):
                        val += 680.0 * (1.0 - abs(i - 46) / 2.0)

                    # Fire Scenario 5: t=16.5h ago -> Node Master / f1-entry
                    if 26 <= i <= 30 and ("master" in device.device_id or "entry" in device.device_id):
                        val += 750.0 * (1.0 - abs(i - 28) / 2.0)

                    # Fire Scenario 6: t=21h ago -> Node Sat 3 / f3-merge / security
                    if 8 <= i <= 12 and ("sat-3" in device.device_id or "merge" in device.device_id or "security" in device.device_id):
                        val += 610.0 * (1.0 - abs(i - 10) / 2.0)

                val = round(val, 1) if device.sensor_type == 'temp' else int(val)
                status = evaluate_sensor_status(device.sensor_type, val, device.threshold)

                # CHỈ GHI NHẬN KHI CÓ DẤU HIỆU CHÁY / DANGER
                should_log = (status == 'danger')

                if should_log:
                    db.add(SensorReading(
                        device_id=device.id,
                        value=val,
                        status=status,
                        unit=device.unit,
                        created_at=timestamp
                    ))
                    readings_count += 1

                # Update current device state on latest step
                if step == total_steps:
                    device.latest_value = val
                    device.latest_status = status
                    device.last_seen_at = timestamp

        db.commit()
        print(f"Successfully seeded {readings_count} deadband-filtered historical readings!")
    except Exception as e:
        db.rollback()
        print(f"Error seeding history: {e}")
    finally:
        if should_close:
            db.close()

if __name__ == "__main__":
    seed_history()
