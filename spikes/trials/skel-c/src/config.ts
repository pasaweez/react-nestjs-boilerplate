export const config = {
  dbFile: process.env.DB_FILE ?? ':memory:',
  port: Number(process.env.PORT ?? 3000),
};
