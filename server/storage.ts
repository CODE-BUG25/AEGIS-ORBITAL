import { db } from "./db";
import { spaceObjects, type InsertSpaceObject, type SpaceObject } from "@shared/schema";
import { eq, and, sql, ilike } from "drizzle-orm";
import fs from "fs";
import path from "path";

export interface IStorage {
  getSatellites(search?: string, limit?: number): Promise<SpaceObject[]>;
  getDebris(search?: string, limit?: number): Promise<SpaceObject[]>;
  getSpaceObject(id: number): Promise<SpaceObject | undefined>;
  insertSpaceObjects(objects: InsertSpaceObject[]): Promise<void>;
  getAllDebris(): Promise<SpaceObject[]>;
}

export class DatabaseStorage implements IStorage {
  async getSatellites(search?: string, limit: number = 100): Promise<SpaceObject[]> {
    const conditions = [eq(spaceObjects.type, 'satellite')];
    if (search) {
      conditions.push(ilike(spaceObjects.name, `%${search}%`));
    }
    return await db.select().from(spaceObjects).where(and(...conditions)).limit(limit);
  }

  async getDebris(search?: string, limit: number = 100): Promise<SpaceObject[]> {
    const conditions = [eq(spaceObjects.type, 'debris')];
    if (search) {
      conditions.push(ilike(spaceObjects.name, `%${search}%`));
    }
    return await db.select().from(spaceObjects).where(and(...conditions)).limit(limit);
  }

  async getSpaceObject(id: number): Promise<SpaceObject | undefined> {
    const [obj] = await db.select().from(spaceObjects).where(eq(spaceObjects.id, id));
    return obj;
  }

  async insertSpaceObjects(objects: InsertSpaceObject[]): Promise<void> {
    const batchSize = 1000;
    for (let i = 0; i < objects.length; i += batchSize) {
      const batch = objects.slice(i, i + batchSize);
      await db.insert(spaceObjects).values(batch).onConflictDoNothing();
    }
  }

  async getAllDebris(): Promise<SpaceObject[]> {
    return await db.select().from(spaceObjects).where(eq(spaceObjects.type, 'debris'));
  }
}

export class MemStorage implements IStorage {
  private objects: SpaceObject[] = [];
  private currentId: number = 1;

  async getSatellites(search?: string, limit: number = 100): Promise<SpaceObject[]> {
    let result = this.objects.filter(obj => obj.type === 'satellite');
    if (search) {
      const query = search.toLowerCase();
      result = result.filter(obj => obj.name.toLowerCase().includes(query));
    }
    return result.slice(0, limit);
  }

  async getDebris(search?: string, limit: number = 100): Promise<SpaceObject[]> {
    let result = this.objects.filter(obj => obj.type === 'debris');
    if (search) {
      const query = search.toLowerCase();
      result = result.filter(obj => obj.name.toLowerCase().includes(query));
    }
    return result.slice(0, limit);
  }

  async getSpaceObject(id: number): Promise<SpaceObject | undefined> {
    return this.objects.find(obj => obj.id === id);
  }

  async insertSpaceObjects(objects: InsertSpaceObject[]): Promise<void> {
    for (const obj of objects) {
      this.objects.push({
        id: this.currentId++,
        name: obj.name,
        type: obj.type,
        tleLine1: obj.tleLine1,
        tleLine2: obj.tleLine2,
        sourceFile: obj.sourceFile ?? null,
        isActive: obj.isActive ?? true,
      });
    }
  }

  async getAllDebris(): Promise<SpaceObject[]> {
    return this.objects.filter(obj => obj.type === 'debris');
  }
}

export const storage: IStorage = process.env.DATABASE_URL
  ? new DatabaseStorage()
  : new MemStorage();

export async function seedDatabase() {
  try {
    if (process.env.DATABASE_URL) {
      const existingCount = await db.select({ count: sql<number>`count(*)` }).from(spaceObjects);
      if (existingCount[0].count > 0) {
        console.log("Database already seeded");
        return;
      }
    } else {
      const existing = await storage.getSatellites(undefined, 1);
      if (existing.length > 0) {
        console.log("Storage already seeded");
        return;
      }
    }

    console.log("Seeding database with TLE data...");

    const parseTleFile = (filePath: string, type: 'satellite' | 'debris') => {
      const objects: InsertSpaceObject[] = [];
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      
      for (let i = 0; i < lines.length; i += 3) {
        if (i + 2 < lines.length) {
          objects.push({
            name: lines[i],
            type,
            tleLine1: lines[i + 1],
            tleLine2: lines[i + 2],
            sourceFile: path.basename(filePath),
            isActive: type === 'satellite'
          });
        }
      }
      return objects;
    };

    const toInsert: InsertSpaceObject[] = [];
    
    let assetDir = path.join(process.cwd(), 'attached_assets');
    if (!fs.existsSync(assetDir) && typeof import.meta.dirname !== 'undefined') {
      assetDir = path.join(import.meta.dirname, '..', 'attached_assets');
    }
    if (!fs.existsSync(assetDir)) {
      assetDir = path.resolve(__dirname || process.cwd(), '..', 'attached_assets');
    }
    if (fs.existsSync(assetDir)) {
      const files = fs.readdirSync(assetDir);
      for (const file of files) {
        if (file.endsWith('.txt')) {
          const type = file.toLowerCase().includes('debris') ? 'debris' : 'satellite';
          const parsed = parseTleFile(path.join(assetDir, file), type);
          toInsert.push(...parsed);
        }
      }
      
      if (toInsert.length > 0) {
        await storage.insertSpaceObjects(toInsert);
        console.log(`Successfully seeded ${toInsert.length} space objects.`);
      }
    }
  } catch (err) {
    console.error("Error seeding database:", err);
  }
}
