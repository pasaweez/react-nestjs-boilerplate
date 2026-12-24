// apps/api/src/common/tx.ts  -- no Prisma import, so services and producers may name the type.
declare const txBrand: unique symbol;

/**
 * An open write transaction. The only constructor is PrismaService.transaction().
 * Holding one is the proof that a business row and its outbox row commit together.
 */
export interface Tx {
  readonly [txBrand]: true;
}
