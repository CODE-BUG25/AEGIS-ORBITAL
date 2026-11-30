import express, { type Request, type Response } from "express";
import { createServer } from "http";
import { registerRoutes } from "../server/routes";

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Ensure /api prefix matches registered routes regardless of Vercel rewrite behavior
app.use((req, _res, next) => {
  if (!req.url.startsWith("/api")) {
    req.url = "/api" + (req.url.startsWith("/") ? req.url : "/" + req.url);
  }
  next();
});

const httpServer = createServer(app);

let isReady = false;
let initPromise: Promise<void> | null = null;

async function ensureInitialized() {
  if (isReady) return;
  if (!initPromise) {
    initPromise = (async () => {
      await registerRoutes(httpServer, app);
      isReady = true;
    })();
  }
  await initPromise;
}

export default async function handler(req: Request, res: Response) {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err: any) {
    console.error("Vercel Serverless Function Error:", err);
    return res.status(500).json({ 
      error: "Internal Server Error", 
      message: err?.message || String(err) 
    });
  }
}
