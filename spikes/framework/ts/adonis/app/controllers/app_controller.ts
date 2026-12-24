import type { HttpContext } from '@adonisjs/core/http'
import jwt from 'jsonwebtoken'
import { SECRET, pool, toArea } from '#services/db'
import { areaValidator, loginValidator } from '#validators/area'

export default class AppController {
  health() {
    return { status: 'ok' }
  }

  async quakes({ request }: HttpContext) {
    const minMag = Number(request.input('minMag', 0)) || 0
    const r = await pool.query('SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50', [minMag])
    return r.rows
  }

  async login({ request, response }: HttpContext) {
    const b = await request.validateUsing(loginValidator)
    if (b.email !== 'demo@example.com' || b.password !== 'password123') return response.status(401).send({ error: 'unauthorized' })
    return { accessToken: jwt.sign({ sub: '1' }, SECRET, { algorithm: 'HS256', expiresIn: '15m' }) }
  }

  async areas({ userId }: HttpContext) {
    const r = await pool.query('SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50', [userId])
    return r.rows.map(toArea)
  }

  async createArea({ request, response, userId }: HttpContext) {
    const a = await request.validateUsing(areaValidator)
    const r = await pool.query('INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, name, lat, lon, radius_km, min_magnitude', [userId, a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude])
    return response.status(201).send(toArea(r.rows[0]))
  }

  boom() {
    throw new Error('boom')
  }
}
