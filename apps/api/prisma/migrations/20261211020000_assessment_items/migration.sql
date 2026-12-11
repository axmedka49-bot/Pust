-- CreateTable
CREATE TABLE "assessment_items" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "maxMarks" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assessment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_item_scores" (
    "itemId" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "enteredBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assessment_item_scores_pkey" PRIMARY KEY ("itemId","studentProfileId")
);

-- CreateIndex
CREATE UNIQUE INDEX "assessment_items_courseId_semesterId_name_key" ON "assessment_items"("courseId", "semesterId", "name");

-- CreateIndex
CREATE INDEX "assessment_item_scores_studentProfileId_idx" ON "assessment_item_scores"("studentProfileId");

-- AddForeignKey
ALTER TABLE "assessment_items" ADD CONSTRAINT "assessment_items_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_items" ADD CONSTRAINT "assessment_items_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_item_scores" ADD CONSTRAINT "assessment_item_scores_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "assessment_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_item_scores" ADD CONSTRAINT "assessment_item_scores_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

