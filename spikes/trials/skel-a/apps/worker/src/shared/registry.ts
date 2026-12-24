export type JobHandler = (payload: any) => Promise<unknown>;

/** In-process job registry: name -> handler. No Redis. */
export function createRegistry() {
  const handlers = new Map<string, JobHandler>();
  return {
    register(name: string, handler: JobHandler) {
      handlers.set(name, handler);
    },
    async run(name: string, payload: unknown) {
      const handler = handlers.get(name);
      if (!handler) throw new Error(`unknown job: ${name}`);
      return handler(payload);
    },
    names: () => [...handlers.keys()],
  };
}
