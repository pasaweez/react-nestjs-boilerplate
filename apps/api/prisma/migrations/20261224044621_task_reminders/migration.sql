-- AlterTable
ALTER TABLE "Task" ADD COLUMN "remindedDueAt" DATETIME;

-- CreateIndex
CREATE INDEX "Task_dueAt_idx" ON "Task"("dueAt");
