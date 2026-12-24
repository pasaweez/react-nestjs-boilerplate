module.exports = {
  async up(db, client) {
    await db.collection("watch_areas").updateMany({}, { $rename: { name: "label" } });
  },
  async down(db, client) {
    await db.collection("watch_areas").updateMany({}, { $rename: { label: "name" } });
  },
};
