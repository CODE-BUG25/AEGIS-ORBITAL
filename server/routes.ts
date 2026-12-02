import type { Express } from "express";
import type { Server } from "http";
import { storage, seedDatabase } from "./storage";
import { api } from "../shared/routes";
import { z } from "zod";
import { twoline2satrec, propagate } from 'satellite.js';

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  await seedDatabase().catch(console.error);

  app.get(api.satellites.list.path, async (req, res) => {
    const search = req.query.search as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
    const satellites = await storage.getSatellites(search, limit);
    res.json(satellites);
  });

  app.get(api.satellites.get.path, async (req, res) => {
    const sat = await storage.getSpaceObject(Number(req.params.id));
    if (!sat || sat.type !== 'satellite') {
      return res.status(404).json({ message: 'Satellite not found' });
    }
    res.json(sat);
  });

  app.get(api.debris.list.path, async (req, res) => {
    const search = req.query.search as string;
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
    const debris = await storage.getDebris(search, limit);
    res.json(debris);
  });

  // Return pre-computed 3D positions for visualization
  app.get('/api/objects/positions', async (req, res) => {
    try {
      const satellites = await storage.getSatellites(undefined, 800);
      const debris = await storage.getDebris(undefined, 1200);
      const now = new Date();
      const scale = 1 / 6371; // km to scene units (earth radius = 1)

      const satPositions: number[] = [];
      const satMeta: { id: number; name: string; type: 'satellite'; altKm: number; speedKmS: number; x: number; y: number; z: number }[] = [];
      for (const sat of satellites) {
        try {
          const satrec = twoline2satrec(sat.tleLine1, sat.tleLine2);
          const result = propagate(satrec, now);
          if (!result || !result.position || typeof result.position === 'boolean') continue;
          const p = result.position as { x: number; y: number; z: number };
          const sx = p.x * scale;
          const sy = p.z * scale;
          const sz = -p.y * scale;
          satPositions.push(sx, sy, sz);

          const distKm = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
          const altKm = Math.round(distKm - 6371);
          let speedKmS = 7.5;
          if (result.velocity && typeof result.velocity !== 'boolean') {
            const v = result.velocity as { x: number; y: number; z: number };
            speedKmS = Math.round(Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) * 100) / 100;
          }

          satMeta.push({
            id: sat.id,
            name: sat.name,
            type: 'satellite',
            altKm,
            speedKmS,
            x: Math.round(sx * 1000) / 1000,
            y: Math.round(sy * 1000) / 1000,
            z: Math.round(sz * 1000) / 1000,
          });
        } catch { continue; }
      }

      const debPositions: number[] = [];
      const debMeta: { id: number; name: string; type: 'debris'; altKm: number; speedKmS: number; x: number; y: number; z: number }[] = [];
      for (const deb of debris) {
        try {
          const satrec = twoline2satrec(deb.tleLine1, deb.tleLine2);
          const result = propagate(satrec, now);
          if (!result || !result.position || typeof result.position === 'boolean') continue;
          const p = result.position as { x: number; y: number; z: number };
          const dx = p.x * scale;
          const dy = p.z * scale;
          const dz = -p.y * scale;
          debPositions.push(dx, dy, dz);

          const distKm = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
          const altKm = Math.round(distKm - 6371);
          let speedKmS = 7.5;
          if (result.velocity && typeof result.velocity !== 'boolean') {
            const v = result.velocity as { x: number; y: number; z: number };
            speedKmS = Math.round(Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) * 100) / 100;
          }

          debMeta.push({
            id: deb.id,
            name: deb.name,
            type: 'debris',
            altKm,
            speedKmS,
            x: Math.round(dx * 1000) / 1000,
            y: Math.round(dy * 1000) / 1000,
            z: Math.round(dz * 1000) / 1000,
          });
        } catch { continue; }
      }

      res.json({
        satellites: satPositions,
        debris: debPositions,
        satMeta,
        debMeta,
        satCount: satPositions.length / 3,
        debCount: debPositions.length / 3,
        computedAt: now.toISOString(),
      });
    } catch (err) {
      console.error("Position computation error:", err);
      res.status(500).json({ message: "Error computing positions" });
    }
  });

  app.post(api.conjunctions.predict.path, async (req, res) => {
    try {
      const { satelliteId, hoursAhead } = api.conjunctions.predict.input.parse(req.body);
      const sat = await storage.getSpaceObject(satelliteId);
      
      if (!sat || sat.type !== 'satellite') {
        return res.status(404).json({ message: "Satellite not found" });
      }

      const debrisList = await storage.getAllDebris();
      
      let satrec: any;
      try {
        satrec = twoline2satrec(sat.tleLine1, sat.tleLine2);
      } catch {
        return res.status(400).json({ message: "Invalid TLE data for satellite" });
      }

      const debrisRecs = debrisList.map(d => {
        try {
          return { id: d.id, name: d.name, satrec: twoline2satrec(d.tleLine1, d.tleLine2) };
        } catch {
          return null;
        }
      }).filter(Boolean) as { id: number; name: string; satrec: any }[];

      const results: any[] = [];
      const thresholdKm = 50;
      const now = new Date();
      const stepMinutes = 10;
      const totalSteps = (hoursAhead * 60) / stepMinutes;

      for (let i = 0; i <= totalSteps; i++) {
        const t = new Date(now.getTime() + i * stepMinutes * 60000);
        
        let satPosVel: any;
        try {
          satPosVel = propagate(satrec, t);
        } catch { continue; }
        
        if (!satPosVel || !satPosVel.position || typeof satPosVel.position === 'boolean') continue;
        const satPos = satPosVel.position as { x: number; y: number; z: number };
        
        for (const deb of debrisRecs) {
          let debPosVel: any;
          try {
            debPosVel = propagate(deb.satrec, t);
          } catch { continue; }
          
          if (!debPosVel || !debPosVel.position || typeof debPosVel.position === 'boolean') continue;
          const debPos = debPosVel.position as { x: number; y: number; z: number };
          
          const dx = satPos.x - debPos.x;
          const dy = satPos.y - debPos.y;
          const dz = satPos.z - debPos.z;
          const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
          
          if (dist < thresholdKm) {
            let relSpeed = 0;
            if (satPosVel.velocity && debPosVel.velocity && 
                typeof satPosVel.velocity !== 'boolean' && typeof debPosVel.velocity !== 'boolean') {
              const sv = satPosVel.velocity as { x: number; y: number; z: number };
              const dv = debPosVel.velocity as { x: number; y: number; z: number };
              const vx = sv.x - dv.x;
              const vy = sv.y - dv.y;
              const vz = sv.z - dv.z;
              relSpeed = Math.sqrt(vx*vx + vy*vy + vz*vz);
            }
            
            results.push({
              satelliteId: sat.id,
              debrisId: deb.id,
              debrisName: deb.name,
              time: t.toISOString(),
              distanceKm: Math.round(dist * 100) / 100,
              relativeSpeedKmS: Math.round(relSpeed * 100) / 100
            });
          }
        }
      }

      const closestApproaches = new Map<number, any>();
      for (const r of results) {
        if (!closestApproaches.has(r.debrisId) || closestApproaches.get(r.debrisId).distanceKm > r.distanceKm) {
          closestApproaches.set(r.debrisId, r);
        }
      }

      res.json(Array.from(closestApproaches.values()).sort((a,b) => a.distanceKm - b.distanceKm));
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      console.error("Prediction error:", err);
      res.status(500).json({ message: "Internal server error during prediction" });
    }
  });

  return httpServer;
}
