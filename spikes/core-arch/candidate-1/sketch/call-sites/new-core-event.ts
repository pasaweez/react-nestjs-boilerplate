// A new core event written by app code, e.g. "webhook-secret.rotated". Three edits:
// 1. packages/schemas/src/events/core.ts
export const secretRotated = defineEvent({
  type: 'webhook-secret.rotated', source: 'app', audience: 'user',
  description: 'A signing secret was rotated.',
  data: z.strictObject({ endpointId: z.string() }),
});
// 2. the owning module
//    imports: [OutboxModule.forFeature([webhookTest, userCreated, secretRotated])]
// 3. inside that module's *.prisma-repository.ts, next to the business write
await this.prisma.transaction(async (tx) => {
  await asPrismaTx(tx).someRow.update(/* ... */);
  await this.outbox.raise(tx, secretRotated, { ownerId, eventKey: `webhook-secret.rotated:${id}:${version}`, data: { endpointId: id } });
});
// OpenAPI webhooks, the subscribable list and the web picker follow from the catalog. No other edit.
//
// A core event born from a Better Auth table (no transaction of ours exists):
//    source: 'trigger' + one migration creating trigger "<type with . -> _>_outbox".
//    A test walks every 'trigger' definition and fails if that trigger is missing.
