import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { getIO } from '../sockets/index.js';

interface LatencySample {
  ms: number;
  status: number;
  method: string;
  route: string;
  ts: number;
}

interface SanitizedErrorEntry {
  message: string;
  status: number;
  route: string;
  method: string;
  ts: string;
}

interface JobHealth {
  name: string;
  lastRunAt?: string;
  lastOkAt?: string;
  lastError?: string;
  runCount: number;
  errorCount: number;
}

const MAX_SAMPLES = 500;
const MAX_ERRORS = 40;

const startedAt = Date.now();
const samples: LatencySample[] = [];
const recentErrors: SanitizedErrorEntry[] = [];
const jobHealthMap = new Map<string, JobHealth>();
let totalRequests = 0;
let status2xx = 0;
let status4xx = 0;
let status5xx = 0;

function sanitizeRoute(raw: string): string {
  // Remove query strings and mask MongoDB ObjectIds / long hex tokens so metrics never leak IDs or secrets
  return raw
    .split('?')[0]
    .replace(/\/[a-f0-9]{24}(?=\/|$)/gi, '/:id')
    .replace(/\/[A-Za-z0-9_-]{32,}(?=\/|$)/g, '/:token');
}

export function recordJobRun(name: string, ok: boolean, error?: unknown) {
  const existing = jobHealthMap.get(name) || { name, runCount: 0, errorCount: 0 };
  const now = new Date().toISOString();
  existing.runCount += 1;
  existing.lastRunAt = now;
  if (ok) {
    existing.lastOkAt = now;
  } else {
    existing.errorCount += 1;
    existing.lastError = error instanceof Error ? error.message.slice(0, 180) : 'Job execution error';
  }
  jobHealthMap.set(name, existing);
}

export function requestTelemetryMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = performance.now();
  res.on('finish', () => {
    const ms = Math.round((performance.now() - start) * 10) / 10;
    const status = res.statusCode;
    const route = sanitizeRoute(req.originalUrl || req.url);

    totalRequests += 1;
    if (status >= 500) status5xx += 1;
    else if (status >= 400) status4xx += 1;
    else status2xx += 1;

    samples.push({ ms, status, method: req.method, route, ts: Date.now() });
    if (samples.length > MAX_SAMPLES) samples.shift();

    if (status >= 500) {
      recentErrors.unshift({
        message: `HTTP ${status} on ${req.method} ${route}`,
        status,
        route,
        method: req.method,
        ts: new Date().toISOString(),
      });
      if (recentErrors.length > MAX_ERRORS) recentErrors.pop();
    }
  });
  next();
}

export function recordErrorEvent(route: string, method: string, status: number, message: string) {
  recentErrors.unshift({
    message: message.slice(0, 180),
    status,
    route: sanitizeRoute(route),
    method,
    ts: new Date().toISOString(),
  });
  if (recentErrors.length > MAX_ERRORS) recentErrors.pop();
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

export async function getPlatformHealthSnapshot() {
  const durations = samples.map((s) => s.ms).sort((a, b) => a - b);
  const avgMs = durations.length
    ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
    : 0;

  let dbState = mongoose.connection.readyState; // 1 = connected
  let dbPingMs: number | null = null;
  if (dbState === 1 && mongoose.connection.db) {
    try {
      const t0 = performance.now();
      await mongoose.connection.db.admin().ping();
      dbPingMs = Math.round((performance.now() - t0) * 10) / 10;
    } catch {
      dbPingMs = null;
    }
  }

  const io = getIO();
  const socketClients = io?.engine?.clientsCount ?? 0;
  const mem = process.memoryUsage();

  return {
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
    },
    database: {
      status: dbState === 1 ? 'connected' : dbState === 2 ? 'connecting' : 'disconnected',
      pingMs: dbPingMs,
    },
    sockets: {
      connectedClients: socketClients,
    },
    requests: {
      total: totalRequests,
      sampleSize: samples.length,
      status2xx,
      status4xx,
      status5xx,
      errorRatePercent: totalRequests ? Math.round((status5xx / totalRequests) * 10000) / 100 : 0,
      latencyMs: {
        avg: avgMs,
        p50: percentile(durations, 50),
        p95: percentile(durations, 95),
        max: durations.length ? durations[durations.length - 1] : 0,
      },
    },
    jobs: Array.from(jobHealthMap.values()),
    recentErrors: recentErrors.slice(0, 15),
    timestamp: new Date().toISOString(),
  };
}
