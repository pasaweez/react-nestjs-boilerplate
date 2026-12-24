import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { publicThrottle } from '#start/limiter'

const AppController = () => import('#controllers/app_controller')

router.get('/health', [AppController, 'health'])
const quakes = router.get('/public/quakes', [AppController, 'quakes'])
if (process.env.RATE_LIMIT !== 'off') quakes.use(publicThrottle)
router.post('/auth/login', [AppController, 'login'])
router.get('/me/areas', [AppController, 'areas']).use(middleware.auth())
router.post('/me/areas', [AppController, 'createArea']).use(middleware.auth())
router.get('/boom', [AppController, 'boom'])
