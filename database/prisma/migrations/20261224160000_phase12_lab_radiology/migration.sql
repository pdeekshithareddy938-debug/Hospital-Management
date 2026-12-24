-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN     "clinicalNotes" TEXT,
ADD COLUMN     "criticalAckAt" TIMESTAMP(3),
ADD COLUMN     "criticalAckBy" TEXT,
ADD COLUMN     "releasedAt" TIMESTAMP(3),
ADD COLUMN     "requestingDoctorId" TEXT,
ADD COLUMN     "requestingDoctorName" TEXT;

-- AlterTable
ALTER TABLE "LabTestCatalog" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sampleRequirement" TEXT DEFAULT 'Whole Blood / Serum',
ADD COLUMN     "turnaroundHours" INTEGER NOT NULL DEFAULT 6;

-- AlterTable
ALTER TABLE "RadiologyOrder" ADD COLUMN     "bodyPart" TEXT,
ADD COLUMN     "clinicalIndication" TEXT,
ADD COLUMN     "equipmentCode" TEXT,
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'ROUTINE',
ADD COLUMN     "releasedAt" TIMESTAMP(3),
ADD COLUMN     "requestingDoctorId" TEXT,
ADD COLUMN     "requestingDoctorName" TEXT,
ADD COLUMN     "scheduledSlot" TIMESTAMP(3),
ADD COLUMN     "technicianName" TEXT;

-- AlterTable
ALTER TABLE "RadiologyReport" ADD COLUMN     "documentRef" TEXT;
