import { pgTable, text, serial, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const spaceObjects = pgTable("space_objects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(), // 'satellite' | 'debris'
  tleLine1: text("tle_line1").notNull(),
  tleLine2: text("tle_line2").notNull(),
  sourceFile: text("source_file"),
  isActive: boolean("is_active").default(true),
});

export const insertSpaceObjectSchema = createInsertSchema(spaceObjects).omit({ id: true });
export type SpaceObject = typeof spaceObjects.$inferSelect;
export type InsertSpaceObject = z.infer<typeof insertSpaceObjectSchema>;

export const conjunctionRequestSchema = z.object({
  satelliteId: z.number(),
  hoursAhead: z.number().min(1).max(72).default(24),
});

export type ConjunctionRequest = z.infer<typeof conjunctionRequestSchema>;

export interface ConjunctionResponse {
  satelliteId: number;
  debrisId: number;
  debrisName: string;
  time: string; // ISO timestamp
  distanceKm: number;
  relativeSpeedKmS: number;
}
