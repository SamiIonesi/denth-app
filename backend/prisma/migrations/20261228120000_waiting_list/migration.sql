-- CreateTable
CREATE TABLE "WaitingListEntry" (
    "_pk_WaitingListEntryId" SERIAL NOT NULL,
    "_fk_PatientId" INTEGER NOT NULL,
    "_fk_DoctorId" INTEGER NOT NULL,
    "_fk_ClinicMedicalServiceId" INTEGER NOT NULL,
    "WaitingListEntryDate" DATE NOT NULL,
    "WaitingListEntryNotifiedAt" TIMESTAMP(3),
    "WaitingListEntryCreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitingListEntry_pkey" PRIMARY KEY ("_pk_WaitingListEntryId")
);

-- CreateIndex
CREATE INDEX "WaitingListEntry__fk_DoctorId_WaitingListEntryDate_idx" ON "WaitingListEntry"("_fk_DoctorId", "WaitingListEntryDate");

-- CreateIndex
CREATE UNIQUE INDEX "WaitingListEntry__fk_PatientId__fk_DoctorId_WaitingListEntr_key" ON "WaitingListEntry"("_fk_PatientId", "_fk_DoctorId", "WaitingListEntryDate");

-- AddForeignKey
ALTER TABLE "WaitingListEntry" ADD CONSTRAINT "WaitingListEntry__fk_PatientId_fkey" FOREIGN KEY ("_fk_PatientId") REFERENCES "Patient"("_pk_PatientId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitingListEntry" ADD CONSTRAINT "WaitingListEntry__fk_DoctorId_fkey" FOREIGN KEY ("_fk_DoctorId") REFERENCES "Doctor"("_pk_DoctorId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitingListEntry" ADD CONSTRAINT "WaitingListEntry__fk_ClinicMedicalServiceId_fkey" FOREIGN KEY ("_fk_ClinicMedicalServiceId") REFERENCES "ClinicMedicalService"("_pk_ClinicMedicalServiceId") ON DELETE CASCADE ON UPDATE CASCADE;
