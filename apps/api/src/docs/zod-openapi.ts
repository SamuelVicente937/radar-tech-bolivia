import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, type SchemaObject } from '@nestjs/swagger';
import { z } from 'zod';

const IO = { INPUT: 'input', OUTPUT: 'output' } as const;

type Io = (typeof IO)[keyof typeof IO];

/** Converts a Zod schema into an OpenAPI 3.0 schema object (no `$schema` key). */
export function toOpenApiSchema(schema: z.ZodType, io: Io = IO.OUTPUT): SchemaObject {
  const json = z.toJSONSchema(schema, { target: 'openapi-3.0', io, unrepresentable: 'any' });
  const openApi: Record<string, unknown> = { ...json };
  delete openApi.$schema;
  return openApi as SchemaObject;
}

/**
 * Documents every property of a Zod object schema as a query parameter. Input mode is used
 * so params with defaults show up as optional and dates as plain strings.
 */
export function ApiZodQuery(schema: z.ZodType): MethodDecorator {
  const json = toOpenApiSchema(schema, IO.INPUT);
  const required = new Set(json.required ?? []);
  const params = Object.entries(json.properties ?? {}).map(([name, property]) =>
    ApiQuery({ name, required: required.has(name), schema: property }),
  );
  return applyDecorators(...params);
}

/** Documents the 200 response body with a Zod schema. */
export function ApiZodResponse(schema: z.ZodType, description?: string): MethodDecorator {
  return applyDecorators(ApiOkResponse({ description, schema: toOpenApiSchema(schema) }));
}
