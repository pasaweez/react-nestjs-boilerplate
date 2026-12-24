DROP TRIGGER IF EXISTS "user_created_outbox";
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_OutboxEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "ownerId" TEXT,
    "payload" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handedOffAt" DATETIME
);
INSERT INTO "new_OutboxEvent" ("attempts", "createdAt", "eventId", "eventKey", "eventType", "handedOffAt", "id", "lockedUntil", "ownerId", "payload", "status") SELECT "attempts", "createdAt", "eventId", "eventKey", "eventType", "handedOffAt", "id", "lockedUntil", "ownerId", "payload", "status" FROM "OutboxEvent";
DROP TABLE "OutboxEvent";
ALTER TABLE "new_OutboxEvent" RENAME TO "OutboxEvent";
CREATE UNIQUE INDEX "OutboxEvent_eventId_key" ON "OutboxEvent"("eventId");
CREATE UNIQUE INDEX "OutboxEvent_eventKey_key" ON "OutboxEvent"("eventKey");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
CREATE TRIGGER "user_created_outbox" AFTER INSERT ON "user"
BEGIN
  INSERT INTO "OutboxEvent" ("id","eventId","eventType","eventKey","ownerId","payload","status","attempts","lockedUntil","createdAt")
  VALUES (
    lower(hex(randomblob(16))),
    lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
    'user.created',
    'user.created:'||NEW."id",
    NEW."id",
    json_object('id',NEW."id",'email',NEW."email"),
    'pending', 0,
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now'),
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now')
  );
END;
