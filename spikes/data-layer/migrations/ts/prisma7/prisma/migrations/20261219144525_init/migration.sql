-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "watch_areas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lon" REAL NOT NULL,
    "radius_km" REAL NOT NULL,
    "min_magnitude" REAL NOT NULL,
    CONSTRAINT "watch_areas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "quakes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "mag" REAL NOT NULL,
    "place" TEXT NOT NULL,
    "time" DATETIME NOT NULL,
    "lat" REAL NOT NULL,
    "lon" REAL NOT NULL
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "area_id" TEXT NOT NULL,
    "quake_id" TEXT NOT NULL,
    "sent_at" DATETIME NOT NULL,
    CONSTRAINT "alerts_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "watch_areas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "watch_areas_user_id_idx" ON "watch_areas"("user_id");

-- CreateIndex
CREATE INDEX "quakes_time_idx" ON "quakes"("time");

-- CreateIndex
CREATE INDEX "quakes_mag_idx" ON "quakes"("mag");

-- CreateIndex
CREATE INDEX "alerts_area_id_idx" ON "alerts"("area_id");
