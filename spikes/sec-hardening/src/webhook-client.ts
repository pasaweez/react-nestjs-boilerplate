import { HttpClient } from "@nestjs/http-client";
import { fetch as undiciFetch } from "undici";
import { assertWebhookUrl, ssrfDispatcher, type SsrfOptions } from "./ssrf.js";

/** Outbound webhook sender: pre-send check + connect-time dispatcher + no redirects + timeout. */
export function webhookClient(o: SsrfOptions & { timeout?: string | number } = {}) {
  const client = new HttpClient({ dispatcher: ssrfDispatcher(o) as any, redirect: "error", timeout: (o.timeout ?? "15s") as any, retry: false, fetch: undiciFetch as any, // a userland undici Agent only works with the same undici's fetch (global fetch: UND_ERR_INVALID_ARG)
    throwOnHttpError: false });
  return {
    send: async (url: string, json: unknown) => { await assertWebhookUrl(url, o); return client.post(url, { json }); }, // production path
    sendDispatcherOnly: (url: string, json: unknown) => client.post(url, { json }), // test hook: skips the pre-send check to prove the dispatcher alone blocks
    client,
  };
}
