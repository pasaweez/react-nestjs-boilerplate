-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_alerts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "area_id" TEXT NOT NULL,
    "quake_id" TEXT NOT NULL,
    "sent_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "alerts_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "watch_areas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_alerts" ("area_id", "id", "quake_id", "sent_at") SELECT "area_id", "id", "quake_id", "sent_at" FROM "alerts";
DROP TABLE "alerts";
ALTER TABLE "new_alerts" RENAME TO "alerts";
CREATE INDEX "alerts_area_id_idx" ON "alerts"("area_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
