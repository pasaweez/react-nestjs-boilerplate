import axios from 'axios';
export const get = (url: string) => axios.get<string>(url, { timeout: 2000, responseType: 'text' }).then((r) => r.data);
console.log(await get('/x'));
