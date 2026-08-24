import unittest

from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from app.db.schema import ensure_sqlite_columns


class SqliteSchemaMigrationTests(unittest.TestCase):
    def test_legacy_device_id_unique_index_becomes_building_scoped(self):
        engine = create_engine("sqlite:///:memory:")
        with engine.begin() as connection:
            connection.exec_driver_sql(
                "CREATE TABLE sensor_devices ("
                "id INTEGER PRIMARY KEY, "
                "building_id INTEGER NOT NULL, "
                "device_id VARCHAR(80) NOT NULL)"
            )
            connection.exec_driver_sql(
                "CREATE UNIQUE INDEX ix_sensor_devices_device_id "
                "ON sensor_devices (device_id)"
            )

        ensure_sqlite_columns(engine)

        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO sensor_devices (building_id, device_id) "
                    "VALUES (1, 'temp-master'), (2, 'temp-master')"
                )
            )

        with self.assertRaises(IntegrityError):
            with engine.begin() as connection:
                connection.execute(
                    text(
                        "INSERT INTO sensor_devices (building_id, device_id) "
                        "VALUES (1, 'temp-master')"
                    )
                )

        engine.dispose()


if __name__ == "__main__":
    unittest.main()
