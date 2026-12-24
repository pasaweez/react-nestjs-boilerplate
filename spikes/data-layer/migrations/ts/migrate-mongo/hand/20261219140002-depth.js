module.exports = {
  async up(db, client) {
    // nullable field: schemaless, nothing to do
  },
  async down(db, client) {
    await db.collection("quakes").updateMany({}, { $unset: { depthKm: "" } });
  },
};
