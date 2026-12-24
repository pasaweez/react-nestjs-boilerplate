export const connection = { host: '127.0.0.1', port: Number(process.env.REDIS_PORT ?? 6399) };
export const SCHEDULE_QUEUE = 'api-schedules';
