module.exports = {
  async up(db, client) {
    for (const c of ["users", "watch_areas", "quakes", "alerts"]) await db.createCollection(c);
    await db.collection("users").createIndex({ email: 1 }, { unique: true });
    await db.collection("watch_areas").createIndex({ user: 1 });
    await db.collection("quakes").createIndex({ time: 1 });
    await db.collection("quakes").createIndex({ mag: 1 });
    await db.collection("alerts").createIndex({ area: 1 });
  },
  async down(db, client) {
    for (const c of ["alerts", "quakes", "watch_areas", "users"]) await db.collection(c).drop();
  },
};
