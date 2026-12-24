// Typed upstream errors, shared by exceptions.ts and the axios client files.
export class UpstreamError extends Error {}
export class UpstreamTimeout extends UpstreamError {}
export class UpstreamNetwork extends UpstreamError {}
export class UpstreamStatus extends UpstreamError { status: number; constructor(status: number) { super(`upstream status ${status}`); this.status = status; } }
export class UpstreamBadData extends UpstreamError {}
export class CircuitOpen extends UpstreamError {}
