import { login as l, listQuakes, listAreas } from './gen/api';
export const login = (email: string, password: string) => l({ email, password });
export const quakes = (minMag: number) => listQuakes({ minMag });
export const areas = (token: string) => listAreas({ headers: { authorization: `Bearer ${token}` } });
