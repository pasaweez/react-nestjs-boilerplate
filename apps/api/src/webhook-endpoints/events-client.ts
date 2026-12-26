import { BadGatewayException, HttpException } from '@nestjs/common';
import { currentRequestId, REQUEST_ID_HEADER } from '@repo/nest-common';

/** Client errors that the caller caused. Anything else from events is our fault. */
const PASSED_ON = new Set([400, 404, 409]);

/** Calls events with the internal token (ADR-0031). */
export class EventsClient {
  private readonly url: string;
  private readonly token: string;
  constructor(url: string, token: string) {
    this.url = url;
    this.token = token;
  }

  /** `ownerId` is the session user id. Path parts must be checked by the caller. */
  async webhookEndpoints<T>(
    ownerId: string,
    method: 'GET' | 'POST' | 'DELETE',
    path = '',
    body?: object,
  ): Promise<T> {
    const requestId = currentRequestId();
    let response: Response;
    let json: unknown;
    try {
      response = await fetch(
        `${this.url}/owners/${encodeURIComponent(ownerId)}/webhook-endpoints${path}`,
        {
          method,
          headers: {
            'x-internal-token': this.token,
            ...(requestId && { [REQUEST_ID_HEADER]: requestId }),
            ...(body && { 'content-type': 'application/json' }),
          },
          // GET and DELETE callers pass no body.
          // oxlint-disable-next-line unicorn/no-invalid-fetch-options
          body: body ? JSON.stringify(body) : null,
          redirect: 'error', // the token must not follow a redirect
          signal: AbortSignal.timeout(10_000),
        },
      );
      json = response.status === 204 ? undefined : await response.json();
    } catch (error) {
      throw new BadGatewayException('events is unavailable', { cause: error });
    }
    if (response.ok) return json as T;
    if (PASSED_ON.has(response.status))
      throw new HttpException(json as object, response.status);
    throw new BadGatewayException('events is unavailable');
  }
}
