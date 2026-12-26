import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { readFileSync } from 'node:fs';
import { Public } from '../auth/public.ts';

/**
 * This page shares an origin with the session cookie, so the Scalar script has an exact version and
 * a hash. To upgrade, change both: `openssl dgst -sha384 -binary standalone.js | openssl base64 -A`.
 */
const SCALAR_URL =
  'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.86.2/dist/browser/standalone.js';
const SCALAR_HASH =
  'sha384-YuOZ5jIbldSgSuttNfyeouw1g/AT8JOEM2ghjtTg9JAozxF7Ut4FOSqfQXp3LU33';
/** The Nest injection token of `BASE_PATH`. */
export const BASE_PATH = Symbol('BASE_PATH');

// No Scalar fonts, telemetry, AI chat or hosted tools: none of them may receive this document.
const page = (basePath: string) => {
  const options = JSON.stringify({
    telemetry: false,
    withDefaultFonts: false,
    agent: { disabled: true },
    mcp: { disabled: true },
    showDeveloperTools: 'never',
    // openapi.json has no base path: "try it" gets it here.
    servers: [{ url: basePath || '/' }],
  });
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>API reference</title>
  </head>
  <body>
    <script id="api-reference" data-url="${basePath}/api/docs/openapi.json" data-configuration='${options}'></script>
    <script src="${SCALAR_URL}" integrity="${SCALAR_HASH}" crossorigin="anonymous"></script>
  </body>
</html>
`;
};

/** The API reference, from the committed `openapi.json` (`spec:check` keeps it current). */
@Public()
@ApiExcludeController()
@Controller('docs')
export class DocsController {
  // Read on first use: `spec:generate` builds the app before the file exists.
  private document?: string;
  private readonly html: string;
  constructor(@Inject(BASE_PATH) basePath: string) {
    this.html = page(basePath);
  }

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  page() {
    return this.html;
  }

  @Get('openapi.json')
  @Header('content-type', 'application/json; charset=utf-8')
  spec() {
    return (this.document ??= readFileSync(
      new URL('../../openapi.json', import.meta.url),
      'utf8',
    ));
  }
}
