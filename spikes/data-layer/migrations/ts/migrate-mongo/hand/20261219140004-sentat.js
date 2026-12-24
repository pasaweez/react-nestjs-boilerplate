module.exports = {
  async up(db, client) {
    await db.collection("alerts").updateMany({ sentAt: { $exists: false } }, { $set: { sentAt: new Date() } });
  },
  async down(db, client) {
    // nothing to undo
  },
};
