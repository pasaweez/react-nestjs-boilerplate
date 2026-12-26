// Test bytes: the first bytes of each listed type, then some data.
const bytes = (head: Buffer, size: number) => {
  const data = Buffer.alloc(size, 1);
  head.copy(data);
  return data;
};

export const png = (size = 64) =>
  bytes(Buffer.from('89504e470d0a1a0a', 'hex'), size);
export const jpeg = (size = 64) => bytes(Buffer.from('ffd8ffe0', 'hex'), size);
export const pdf = (size = 64) => bytes(Buffer.from('%PDF-1.7\n'), size);
