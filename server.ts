import 'dotenv/config';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { attachSignalingServer } from './server/signaling.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getLocalNetworkAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const ifaceList of Object.values(interfaces)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

export async function createAppServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const signaling = attachSignalingServer(server, {
    allowedOrigins,
    maxParticipantsPerRoom: 10,
    idleRoomTtlMs: 5 * 60 * 1000,
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: signaling.getActiveRoomCount(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/ice-config', (_req, res) => {
    const stunList = (process.env.VITE_STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [];
    if (stunList.length > 0) {
      iceServers.push({ urls: stunList });
    }
    if (process.env.VITE_TURN_URL) {
      iceServers.push({
        urls: process.env.VITE_TURN_URL,
        username: process.env.VITE_TURN_USERNAME || undefined,
        credential: process.env.VITE_TURN_CREDENTIAL || undefined,
      });
    }
    res.json({ iceServers });
  });

  app.get('/api/local-info', (_req, res) => {
    res.json({
      port: PORT,
      addresses: getLocalNetworkAddresses(),
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return { app, server, signaling };
}

// Start server automatically when executed directly
const isMainModule =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  createAppServer()
    .then(({ server }) => {
      server.listen(PORT, '0.0.0.0', () => {
        console.log(`OpenCanvas server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start OpenCanvas server:', err);
      process.exit(1);
    });
}
