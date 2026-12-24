import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import jwt from 'jsonwebtoken'
import { SECRET } from '#services/db'

export default class JwtAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const h = ctx.request.header('authorization')
    if (!h?.startsWith('Bearer ')) return ctx.response.status(401).send({ error: 'unauthorized' })
    try {
      const claims = jwt.verify(h.slice(7), SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload
      ctx.userId = Number(claims.sub)
    } catch {
      return ctx.response.status(401).send({ error: 'unauthorized' })
    }
    return next()
  }
}

declare module '@adonisjs/core/http' {
  interface HttpContext {
    userId: number
  }
}
