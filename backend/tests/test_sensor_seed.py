import json
import unittest

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.models import Building, Floor, FloorPlan, PlanObject, SensorDevice, SensorReading
from app.seed.seed_data import ensure_physical_sensor_devices


class PhysicalSensorSeedTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

        building = Building(name="Building A", code="B01")
        self.db.add(building)
        self.db.flush()
        self.floor = Floor(building_id=building.id, name="Tầng 1", order_index=1)
        self.db.add(self.floor)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_existing_database_gets_all_physical_sensor_channels_only_once(self):
        ensure_physical_sensor_devices(self.db)
        ensure_physical_sensor_devices(self.db)

        devices = self.db.scalars(
            select(SensorDevice).order_by(SensorDevice.device_id)
        ).all()
        self.assertEqual(
            [device.device_id for device in devices],
            [
                "mq2-master",
                "mq2-sat-1",
                "mq2-sat-2",
                "mq2-sat-3",
                "mq2-sat-4",
                "mq2-sat-5",
                "mq2-sat-6",
                "temp-master",
                "temp-sat-1",
                "temp-sat-2",
                "temp-sat-3",
                "temp-sat-4",
                "temp-sat-5",
                "temp-sat-6",
            ],
        )
        self.assertTrue(all(device.floor_id == self.floor.id for device in devices))
        reading_count = self.db.scalar(select(func.count()).select_from(SensorReading))
        self.assertEqual(reading_count, 14)

    def test_gradient_new_recovers_missing_devices_and_legacy_plan_ids(self):
        building = Building(name="Gradient New Tower", code="GRADIENT-NEW")
        self.db.add(building)
        self.db.flush()
        floor = Floor(building_id=building.id, name="Tầng 1", order_index=1)
        self.db.add(floor)
        self.db.flush()

        legacy_master_id = "sensor-022000bd-7fd1-4100-b5c7-97d453a6b42d"
        legacy_sat6_id = "sensor-c3f34123-f341-471b-89ab-2c8d2de36c0b"
        objects = [
            {"id": legacy_master_id, "type": "sensor", "name": "Cảm biến", "x": 0, "y": 0},
            {"id": legacy_sat6_id, "type": "sensor", "name": "Cảm biến", "x": 100, "y": 0},
            {
                "id": "wire-1",
                "type": "led_wire",
                "name": "Dây LED",
                "x": 0,
                "y": 0,
                "fromNodeId": legacy_master_id,
                "toNodeId": legacy_sat6_id,
            },
        ]
        plan = FloorPlan(
            building_id=building.id,
            floor_id=floor.id,
            canvas_json=json.dumps(objects),
            version=1,
        )
        self.db.add(plan)
        self.db.flush()
        self.db.add_all([
            PlanObject(
                plan_id=plan.id,
                building_id=building.id,
                floor_id=floor.id,
                object_id=obj["id"],
                type=obj["type"],
                name=obj["name"],
                x=obj["x"],
                y=obj["y"],
            )
            for obj in objects
        ])
        self.db.commit()

        ensure_physical_sensor_devices(self.db)
        ensure_physical_sensor_devices(self.db)

        device_ids = self.db.scalars(
            select(SensorDevice.device_id)
            .where(SensorDevice.building_id == building.id)
            .order_by(SensorDevice.device_id)
        ).all()
        self.assertEqual(len(device_ids), 14)
        self.assertIn("temp-master", device_ids)
        self.assertIn("temp-sat-6", device_ids)

        repaired_objects = json.loads(plan.canvas_json)
        repaired_ids = {obj["id"] for obj in repaired_objects}
        self.assertIn("temp-master", repaired_ids)
        self.assertIn("temp-sat-6", repaired_ids)
        self.assertNotIn(legacy_master_id, repaired_ids)
        self.assertNotIn(legacy_sat6_id, repaired_ids)
        repaired_wire = next(obj for obj in repaired_objects if obj["id"] == "wire-1")
        self.assertEqual(repaired_wire["fromNodeId"], "temp-master")
        self.assertEqual(repaired_wire["toNodeId"], "temp-sat-6")
        self.assertEqual(plan.version, 2)

        plan_object_ids = set(self.db.scalars(
            select(PlanObject.object_id).where(PlanObject.building_id == building.id)
        ).all())
        self.assertIn("temp-master", plan_object_ids)
        self.assertIn("temp-sat-6", plan_object_ids)


if __name__ == "__main__":
    unittest.main()
