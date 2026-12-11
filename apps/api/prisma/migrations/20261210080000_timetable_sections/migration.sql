-- DropForeignKey
ALTER TABLE "timetable_slots" DROP CONSTRAINT "timetable_slots_courseId_fkey";

-- DropForeignKey
ALTER TABLE "timetable_slots" DROP CONSTRAINT "timetable_slots_roomId_fkey";

-- DropForeignKey
ALTER TABLE "timetable_slots" DROP CONSTRAINT "timetable_slots_semesterId_fkey";

-- AlterTable
ALTER TABLE "timetable_slots" ADD COLUMN     "sectionId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "timetable_policies" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enforceRoomCapacity" BOOLEAN NOT NULL DEFAULT true,
    "enforceLecturerAvailability" BOOLEAN NOT NULL DEFAULT true,
    "dayStart" TEXT NOT NULL DEFAULT '08:00',
    "dayEnd" TEXT NOT NULL DEFAULT '17:00',
    "sessionMinutes" INTEGER NOT NULL DEFAULT 90,
    "teachingDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timetable_policies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "timetable_slots_sectionId_idx" ON "timetable_slots"("sectionId");

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "batch_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Guard new and edited rows without failing on anything already stored.
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_time_check"
  CHECK ("startTime" < "endTime" AND "dayOfWeek" BETWEEN 1 AND 7) NOT VALID;
