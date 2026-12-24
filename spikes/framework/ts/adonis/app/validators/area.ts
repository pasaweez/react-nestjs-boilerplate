import vine from '@vinejs/vine'

export const loginValidator = vine.create({
  email: vine.string(),
  password: vine.string(),
})

export const areaValidator = vine.create({
  name: vine.string().minLength(1).maxLength(80),
  lat: vine.number({ strict: true }).min(-90).max(90),
  lon: vine.number({ strict: true }).min(-180).max(180),
  radiusKm: vine.number({ strict: true }).min(1).max(500),
  minMagnitude: vine.number({ strict: true }).min(0).max(10),
})
