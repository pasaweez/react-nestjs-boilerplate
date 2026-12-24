export const claim = async (prisma: any): Promise<any> => {
  const now = new Date(), until = new Date(now.getTime() + 5000);
  const rows = await prisma.$queryRaw`UPDATE OutboxEvent SET lockedUntil = ${until} WHERE id = (SELECT id FROM OutboxEvent WHERE status = 'pending' AND lockedUntil < ${now} LIMIT 1) RETURNING *`;
  return rows[0];
};
