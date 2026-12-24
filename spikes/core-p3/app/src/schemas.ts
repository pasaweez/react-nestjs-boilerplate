import { z } from "zod";

const envelope = <T extends string, D extends z.ZodType>(type: T, data: D) =>
  z.strictObject({ type: z.literal(type), timestamp: z.iso.datetime(), data });

export const events = {
  "webhook.test": envelope("webhook.test", z.strictObject({ message: z.string().min(1) })),
  "user.created": envelope("user.created", z.strictObject({ id: z.string(), email: z.email(), name: z.string().nullable() })),
} as const;

export const jsonSchema = (s: z.ZodType, io: "input" | "output" = "output") => {
  const { $schema, ...rest } = z.toJSONSchema(s, { io, target: "draft-2020-12", unrepresentable: "any" });
  return rest;
};

// One registry -> OpenAPI 3.1 `webhooks` object. Pure data: no route is created.
const header = (name: string, description: string) => ({ name, in: "header" as const, required: true, description, schema: { type: "string" as const } });
export const webhooksBlock = () => Object.fromEntries(Object.entries(events).map(([name, schema]) => [name, {
  post: {
    operationId: `webhook_${name.replace(".", "_")}`,
    summary: `${name} event`,
    description: `Sent to subscribed endpoints, signed per Standard Webhooks.`,
    tags: ["webhooks"],
    parameters: [header("webhook-id", "Unique message id"), header("webhook-timestamp", "Unix seconds"), header("webhook-signature", "v1,<base64 HMAC>")],
    requestBody: { required: true, content: { "application/json": { schema: jsonSchema(schema) as any } } },
    responses: { "2XX": { description: "Delivery accepted" } },
  },
}]));
