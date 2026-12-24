import ky from 'ky';
console.log(await ky.get('/x', { timeout: 2000 }).text());
