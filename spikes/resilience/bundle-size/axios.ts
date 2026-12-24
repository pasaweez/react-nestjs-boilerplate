import axios from 'axios';
import axiosRetry, { exponentialDelay } from 'axios-retry';
const c = axios.create({ timeout: 2000, responseType: 'text' });
axiosRetry(c, { retries: 3, retryDelay: exponentialDelay, shouldResetTimeout: true, retryCondition: (e) => !e.response || e.response.status >= 500 });
export const get = (url: string) => c.get<string>(url).then((r) => r.data);
console.log(await get('/x'));
