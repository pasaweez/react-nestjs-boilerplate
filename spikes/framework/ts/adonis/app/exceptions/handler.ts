import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = false

  async handle(error: any, ctx: HttpContext) {
    const { response } = ctx
    if (error?.code === 'E_VALIDATION_ERROR') {
      return response.status(400).send({ errors: error.messages.map((m: any) => ({ field: m.field, message: m.message })) })
    }
    if (error?.code === 'E_TOO_MANY_REQUESTS') {
      for (const [k, v] of Object.entries(error.getDefaultHeaders())) response.header(k, v as string)
      return response.status(429).send({ error: 'rate_limited' })
    }
    if (error?.code === 'E_ROUTE_NOT_FOUND') return response.status(404).send({ error: 'not_found' })
    if (error?.status === 400) return response.status(400).send({ errors: [{ field: '', message: 'invalid JSON' }] })
    return response.status(500).send({ error: 'internal' })
  }

  async report() {}
}
