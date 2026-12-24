/*
  Warnings:

  - You are about to drop the column `min_magnitude` on the `watch_areas` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_watch_areas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lon" REAL NOT NULL,
    "radius_km" REAL NOT NULL,
    CONSTRAINT "watch_areas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_watch_areas" ("id", "label", "lat", "lon", "radius_km", "user_id") SELECT "id", "label", "lat", "lon", "radius_km", "user_id" FROM "watch_areas";
DROP TABLE "watch_areas";
ALTER TABLE "new_watch_areas" RENAME TO "watch_areas";
CREATE INDEX "watch_areas_user_id_idx" ON "watch_areas"("user_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
