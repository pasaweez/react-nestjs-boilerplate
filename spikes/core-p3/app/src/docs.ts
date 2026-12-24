import { type INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule, type OpenAPIObject, type SwaggerDocumentOptions } from "@nestjs/swagger";
import { z } from "zod";
import { jsonSchema, webhooksBlock } from "./schemas.js";

export const docOptions: SwaggerDocumentOptions = {
  standardSchemaConverter: (s, { schemaType }) => ({ schema: jsonSchema(s as z.ZodType, schemaType) as any }),
};
export const baseConfig = () => new DocumentBuilder()
  .setTitle("core-p3").setDescription("Webhooks prototype").setVersion("0.0.0").setOpenAPIVersion("3.1.0")
  .addServer("http://localhost:57803").setContact("maintainers", "https://example.com", "api@example.com")
  .addTag("webhooks", "Events this API sends").addTag("demo", "Demo routes").build();

export const buildDocument = (app: INestApplication, how: "none" | "config" | "post" | "scan"): OpenAPIObject => {
  const config = how === "config" ? { ...baseConfig(), webhooks: webhooksBlock() as any } : baseConfig();
  const doc = SwaggerModule.createDocument(app, config, docOptions);
  if (how === "post") doc.webhooks = webhooksBlock() as any;
  return doc;
};
