#!/usr/bin/env python3
"""Writes the hand-written MikroORM Mongo migrations into ./hand (the blank files the tool makes have only an empty up())."""
import os
M = [
 ("0001", """    const db = this.getDb(); const session = this.ctx;
    for (const c of ["users", "watch_areas", "quakes", "alerts"]) await db.createCollection(c, { session });
    await db.collection("users").createIndex({ email: 1 }, { unique: true, session });
    await db.collection("watch_areas").createIndex({ user: 1 }, { session });
    await db.collection("quakes").createIndex({ time: 1 }, { session });
    await db.collection("quakes").createIndex({ mag: 1 }, { session });
    await db.collection("alerts").createIndex({ area: 1 }, { session });""",
  """    const db = this.getDb();
    for (const c of ["users", "watch_areas", "quakes", "alerts"]) await db.dropCollection(c, { session: this.ctx });"""),
 ("0002", """    // add nullable Quake.depthKm: schemaless, nothing to do (explicit no-op keeps the history complete)""",
  """    await this.getCollection("quakes").updateMany({}, { $unset: { depthKm: "" } }, { session: this.ctx });"""),
 ("0003", """    await this.getCollection("watch_areas").updateMany({}, { $rename: { name: "label" } }, { session: this.ctx });""",
  """    await this.getCollection("watch_areas").updateMany({}, { $rename: { label: "name" } }, { session: this.ctx });"""),
 ("0004", """    await this.getCollection("alerts").updateMany({ sentAt: { $exists: false } }, { $set: { sentAt: new Date() } }, { session: this.ctx });
    // Mongo has no column default: new-document defaults live in app code or a $jsonSchema validator.""",
  """    // nothing to undo: the backfill is harmless"""),
 ("0005", """    await this.getCollection("watch_areas").updateMany({}, { $unset: { minMagnitude: "" } }, { session: this.ctx });""",
  """    // the values are gone; restore the field with the old constant 4.5 (loses any other value)
    await this.getCollection("watch_areas").updateMany({}, { $set: { minMagnitude: 4.5 } }, { session: this.ctx });"""),
]
os.makedirs("hand", exist_ok=True)
for n, up, down in M:
    name = f"Migration2026121914{n}"
    open(f"hand/{name}.ts", "w").write(f"""import {{ Migration }} from '@mikro-orm/migrations-mongodb';

export class {name} extends Migration {{

  override name = '{name}';

  async up(): Promise<void> {{
{up}
  }}

  override async down(): Promise<void> {{
{down}
  }}

}}
""")
