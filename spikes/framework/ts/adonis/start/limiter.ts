import limiter from '@adonisjs/limiter/services/main'

export const publicThrottle = limiter.define('public', (ctx) =>
  limiter.allowRequests(20).every('10 seconds').usingKey(ctx.request.ip())
)
