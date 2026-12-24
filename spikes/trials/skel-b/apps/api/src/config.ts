export const config = {
  dbFile: process.env.DB_FILE ?? 'quake.sqlite',
  port: Number(process.env.PORT ?? 3000),
};
