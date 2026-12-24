export default async function () {
  await globalThis.__MONGO__?.stop();
}
