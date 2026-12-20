"""Exercise the app's actual SQL migrations against SQLite, without a phone."""
import re
import sqlite3
import unittest
from pathlib import Path

class DatabaseTests(unittest.TestCase):
    def setUp(self):
        source = (Path(__file__).resolve().parent.parent / 'src/database/index.ts').read_text()
        section = source.split('const migrations = [', 1)[1].split('];', 1)[0]
        self.db = sqlite3.connect(':memory:')
        self.db.execute('PRAGMA foreign_keys = ON')
        for migration in re.findall(r'`(.*?)`', section, re.DOTALL):
            self.db.executescript(migration)
        repository = (Path(__file__).resolve().parent.parent / 'src/database/repositories.ts').read_text()
        self.insert_alarm = re.search(r'`(INSERT INTO alarms[^`]+)`', repository).group(1)
        self.db.execute(self.insert_alarm, ('alarm',7,0,'Morning',1,'[1,2,3,4,5]',1,1,5,1,0,0,0,3,None,'System default',0,None,None,0))
        self.db.execute("INSERT INTO saved_qr (id,name,payload_hash,created_at) VALUES ('bath','Bathroom','hash-a',0)")
        self.db.execute("INSERT INTO alarm_qr VALUES ('alarm','bath')")

    def tearDown(self):
        self.db.close()

    def test_emergency_dismissal_is_saved_and_validated(self):
        self.assertEqual(self.db.execute('SELECT emergency_dismiss_enabled FROM alarms').fetchone(), (0,))
        self.db.execute('UPDATE alarms SET emergency_dismiss_enabled=1')
        self.assertEqual(self.db.execute('SELECT emergency_dismiss_enabled FROM alarms').fetchone(), (1,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute('UPDATE alarms SET emergency_dismiss_enabled=2')

    def test_gradual_volume_defaults_and_constraints(self):
        self.assertEqual(self.db.execute('SELECT gradual_volume,snooze_enabled,snooze_minutes FROM alarms').fetchone(), (0,1,5))
        self.db.execute('UPDATE alarms SET gradual_volume=1,snooze_minutes=15')
        self.assertEqual(self.db.execute('SELECT gradual_volume,snooze_minutes FROM alarms').fetchone(), (1,15))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute('UPDATE alarms SET gradual_volume=2')

    def test_duplicate_hash_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO saved_qr (id,name,payload_hash,created_at) VALUES ('other','Duplicate','hash-a',0)")

    def test_repository_upsert_keeps_created_at_and_updates_fields(self):
        self.db.execute(self.insert_alarm, ('alarm',8,15,'Updated',0,'[]',0,0,10,0,999,1234,0,3,'content://tones/42','Wake up',1,None,None,1))
        self.assertEqual(self.db.execute("SELECT hour,minute,label,enabled,created_at,updated_at FROM alarms WHERE id='alarm'").fetchone(), (8,15,'Updated',0,0,1234))
        self.assertEqual(self.db.execute("SELECT ringtone_uri,ringtone_name,gradual_volume FROM alarms").fetchone(), ('content://tones/42','Wake up',1))

    def test_barcode_metadata_and_hash_uniqueness_across_formats(self):
        self.db.execute("INSERT INTO saved_qr VALUES ('tag','Soap','barcode-hash',1,'ean13')")
        self.db.execute("INSERT INTO alarm_qr VALUES ('alarm','tag')")
        self.assertEqual(self.db.execute("SELECT format FROM saved_qr WHERE id='tag'").fetchone(), ('ean13',))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO saved_qr VALUES ('qr-tag','Duplicate','barcode-hash',2,'qr')")
        self.db.execute("UPDATE saved_qr SET name='Soap bottle' WHERE id='tag'")
        self.assertEqual(self.db.execute("SELECT name,format FROM saved_qr WHERE id='tag'").fetchone(), ('Soap bottle','ean13'))

    def test_version_3_upgrade_preserves_validated_face_wash_and_assignments(self):
        source = (Path(__file__).resolve().parent.parent / 'src/database/index.ts').read_text()
        migrations = re.findall(r'`(.*?)`', source.split('const migrations = [', 1)[1].split('];', 1)[0], re.DOTALL)
        old = sqlite3.connect(':memory:')
        try:
            for migration in migrations[:3]:
                old.executescript(migration)
            old.execute("INSERT INTO alarms VALUES ('old',6,30,'Existing',1,'[1]',1,1,5,1,123,456,1,4)")
            old.execute("INSERT INTO saved_qr VALUES ('code','Bathroom','hash',123)")
            old.execute("INSERT INTO alarm_qr VALUES ('old','code')")
            old.execute("INSERT INTO app_state VALUES ('faceWashCapability','preserved')")
            for migration in migrations[3:]:
                old.executescript(migration)
            self.assertEqual(old.execute('SELECT face_wash_enabled,face_wash_required_cycles,ringtone_uri,ringtone_name,gradual_volume FROM alarms').fetchone(), (1,4,None,'System default',0))
            self.assertEqual(old.execute('SELECT exercise,exercise_reps,emergency_dismiss_enabled FROM alarms').fetchone(), (None,None,1))
            self.assertEqual(old.execute('SELECT format FROM saved_qr').fetchone(), ('qr',))
            self.assertEqual(old.execute('SELECT * FROM alarm_qr').fetchone(), ('old','code'))
            self.assertEqual(old.execute('SELECT value FROM app_state').fetchone(), ('preserved',))
        finally:
            old.close()

    def test_exercise_requires_scan_and_valid_repetitions(self):
        self.db.execute("UPDATE alarms SET face_wash_enabled=1,exercise='squats',exercise_reps=5")
        self.assertEqual(self.db.execute("SELECT exercise,exercise_reps FROM alarms").fetchone(), ('squats',5))
        for change in ['qr_required=0', 'face_wash_enabled=0', 'exercise_reps=11', 'exercise_reps=1.5', "exercise='other'"]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("UPDATE alarms SET " + change)
        self.db.execute("UPDATE alarms SET face_wash_enabled=0,exercise=NULL,exercise_reps=NULL")

    def test_used_qr_cannot_be_deleted(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM saved_qr WHERE id='bath'")

    def test_alarm_deletion_cascades_assignments(self):
        self.db.execute("DELETE FROM alarms WHERE id='alarm'")
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM alarm_qr').fetchone()[0], 0)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM saved_qr').fetchone()[0], 1)

    def test_missing_qr_reference_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO alarm_qr VALUES ('alarm','missing')")

    def test_invalid_clock_time_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE alarms SET hour=24 WHERE id='alarm'")

    def test_face_wash_defaults_and_update(self):
        self.assertEqual(self.db.execute("SELECT face_wash_enabled,face_wash_required_cycles FROM alarms").fetchone(), (0,3))
        self.db.execute("UPDATE alarms SET face_wash_enabled=1,face_wash_required_cycles=4 WHERE id='alarm'")
        self.assertEqual(self.db.execute("SELECT face_wash_enabled,face_wash_required_cycles FROM alarms").fetchone(), (1,4))

    def test_face_wash_requires_qr_and_valid_cycles(self):
        for sql in ["UPDATE alarms SET qr_required=0,face_wash_enabled=1", "UPDATE alarms SET face_wash_required_cycles=0", "UPDATE alarms SET face_wash_required_cycles=11"]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(sql)

    def test_upgrade_preserves_existing_alarms_and_qr_assignments(self):
        source = (Path(__file__).resolve().parent.parent / 'src/database/index.ts').read_text()
        migrations = re.findall(r'`(.*?)`', source.split('const migrations = [', 1)[1].split('];', 1)[0], re.DOTALL)
        old = sqlite3.connect(':memory:')
        try:
            for migration in migrations[:2]:
                old.executescript(migration)
            old.execute("INSERT INTO alarms VALUES ('old',6,30,'Existing',1,'[1]',1,1,5,1,123,456)")
            old.execute("INSERT INTO saved_qr VALUES ('code','Bathroom','hash',123)")
            old.execute("INSERT INTO alarm_qr VALUES ('old','code')")
            for migration in migrations[2:]:
                old.executescript(migration)
            self.assertEqual(old.execute('SELECT id,hour,minute,label,enabled,face_wash_enabled,face_wash_required_cycles FROM alarms').fetchone(), ('old',6,30,'Existing',1,0,3))
            self.assertEqual(old.execute('SELECT * FROM alarm_qr').fetchone(), ('old','code'))
        finally:
            old.close()

if __name__ == '__main__':
    unittest.main()
