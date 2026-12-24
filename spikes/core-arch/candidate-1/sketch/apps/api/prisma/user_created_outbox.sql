-- hand-written migration (migrate dev --create-only); SQL as observed in spikes/core-p1,
-- with ownerId = 'system' instead of NEW.id.
-- RULE: any later migration that rebuilds "user" or "OutboxEvent" starts with
--   DROP TRIGGER IF EXISTS "user_created_outbox";  and ends with this CREATE TRIGGER.
CREATE TRIGGER "user_created_outbox" AFTER INSERT ON "user"
BEGIN
  INSERT INTO "OutboxEvent" ("id","eventId","eventType","eventKey","ownerId","payload","status","attempts","lockedUntil","createdAt")
  VALUES (
    lower(hex(randomblob(16))),
    lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
    'user.created', 'user.created:'||NEW."id", 'system',
    json_object('id',NEW."id",'email',NEW."email"),
    'pending', 0,
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now'),
    strftime('%Y-%m-%dT%H:%M:%f+00:00','now')
  );
END;
