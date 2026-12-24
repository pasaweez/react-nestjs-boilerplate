module.exports = {
  async up(db, client) {
    await db.collection("watch_areas").updateMany({}, { $unset: { minMagnitude: "" } });
  },
  async down(db, client) {
    await db.collection("watch_areas").updateMany({}, { $set: { minMagnitude: 4.5 } }); // old values are lost
  },
};
