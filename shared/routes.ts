import { z } from 'zod';
import { insertSpaceObjectSchema, spaceObjects, conjunctionRequestSchema } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  satellites: {
    list: {
      method: 'GET' as const,
      path: '/api/satellites' as const,
      input: z.object({
        search: z.string().optional(),
        limit: z.coerce.number().optional().default(100),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof spaceObjects.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/satellites/:id' as const,
      responses: {
        200: z.custom<typeof spaceObjects.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  debris: {
    list: {
      method: 'GET' as const,
      path: '/api/debris' as const,
      input: z.object({
        search: z.string().optional(),
        limit: z.coerce.number().optional().default(100),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof spaceObjects.$inferSelect>()),
      },
    },
  },
  conjunctions: {
    predict: {
      method: 'POST' as const,
      path: '/api/conjunctions/predict' as const,
      input: conjunctionRequestSchema,
      responses: {
        200: z.array(z.object({
          satelliteId: z.number(),
          debrisId: z.number(),
          debrisName: z.string(),
          time: z.string(),
          distanceKm: z.number(),
          relativeSpeedKmS: z.number(),
        })),
        400: errorSchemas.validation,
      },
    },
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type SpaceObjectResponse = z.infer<typeof api.satellites.list.responses[200]>[0];
export type ConjunctionResponse = z.infer<typeof api.conjunctions.predict.responses[200]>[0];
export type PredictInput = z.infer<typeof api.conjunctions.predict.input>;
