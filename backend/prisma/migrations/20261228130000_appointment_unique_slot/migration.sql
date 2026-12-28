-- One active appointment per doctor and start time. Prisma cannot express a partial unique index,
-- so it is created here. The bookings code already serialises with an advisory lock; this is the
-- database-level guarantee behind it. Skipped (with a notice) if old data already has duplicates.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Appointment"
    WHERE "AppointmentStatus" <> 'CANCELLED'
    GROUP BY "_fk_DoctorId", "AppointmentDateTime"
    HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'Duplicate active appointments exist; unique slot index not created.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_doctor_datetime_active_idx"
      ON "Appointment" ("_fk_DoctorId", "AppointmentDateTime")
      WHERE "AppointmentStatus" <> 'CANCELLED';
  END IF;
END $$;
