import { client } from './gen/client.gen';
import { login as l, listQuakes, listAreas } from './gen';
client.setConfig({ baseUrl: 'http://127.0.0.1:56501' });
export const login = (email: string, password: string) => l({ body: { email, password } });
export const quakes = (minMag: number) => listQuakes({ query: { minMag } });
export const areas = (token: string) => listAreas({ headers: { authorization: `Bearer ${token}` } });
