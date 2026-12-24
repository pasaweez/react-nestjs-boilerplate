// Shared zod schemas. No Nest imports (ADR-0034).
import { z } from "zod";
export const NewPlace = z.object({ name: z.string().min(1).max(80), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
export type NewPlace = z.infer<typeof NewPlace>;
export const Place = NewPlace.extend({ id: z.string(), ownerId: z.string(), createdAt: z.date() });
export type Place = z.infer<typeof Place>;
export const NewRule = z.object({ userId: z.string(), district: z.string(), pm25Above: z.number().positive() });
export type NewRule = z.infer<typeof NewRule>;
export const LivePush = z.object({ id: z.string(), userId: z.string(), seq: z.number().int(), sentAt: z.number(), run: z.string() });
export type LivePush = z.infer<typeof LivePush>;
export const EvaluateJob = z.object({ userId: z.string(), seq: z.number().int(), run: z.string() });
export type EvaluateJob = z.infer<typeof EvaluateJob>;
export const LIVE_PUSH_QUEUE = "live-push";
export const EVALUATE_QUEUE = "evaluate-rules";
