-- Canonical copy of the trigger. The init migration contains it verbatim.
-- scripts/check-migrations.ts fails the build when a migration rebuilds "user" or "OutboxEvent"
-- (DROP TABLE / RedefineTables) without `DROP TRIGGER IF EXISTS "user_created_outbox";` first
-- and this exact CREATE TRIGGER last (P1 Q1d: a rebuild silently drops it or fails with P3018).
-- payload must parse with eventCatalog['user.created'].data (test: apps/api/src/outbox/user-created.trigger.test.ts).
-- Dates: strftime ISO with 'T' and offset, the format Prisma writes (P1, P2 Q2a). Never datetime('now').
CREATE TRIGGER "user_created_outbox" AFTER INSERT ON "user"
BEGIN
  INSERT INTO "OutboxEvent" ("id","eventId","eventType","eventKey","ownerId","payload","status","attempts","lockedUntil","createdAt")
  VALUES (
    lower(hex(randomblob(16))),
    lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
    'user.created',
    'user.created:'||NEW."id",
    NEW."id",
    json_object('id',NEW."id",'email',NEW."email",'name',NEW."name"),
    'pending', 0,
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now'),
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now')
  );
END;
