import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { alaavStore } from './server/store.ts';
import type { SmsWebhookPayload } from './src/types/alaav.ts';

const PORT = Number.parseInt(process.env.PORT || '3000', 10);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const sseClients = new Set<express.Response>();

  const broadcastEvent = (event: string, payload: unknown) => {
    const serialized = JSON.stringify({
      event,
      payload,
      timestamp: new Date().toISOString(),
    });

    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }

    for (const res of sseClients) {
      try {
        res.write(`data: ${serialized}\n\n`);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  wss.on('connection', async (ws) => {
    try {
      const snapshot = await alaavStore.getDashboard();
      ws.send(
        JSON.stringify({
          event: 'dashboard:sync',
          payload: snapshot,
          timestamp: new Date().toISOString(),
        })
      );
    } catch (err) {
      console.error('[WS] Failed to send initial snapshot:', err);
    }
  });

  app.get('/api/health', async (_req, res) => {
    try {
      const dashboard = await alaavStore.getDashboard();
      res.json({
        status: 'ok',
        storageMode: dashboard.storageMode,
        smsGatewayReady: true,
        lastSmsAt: dashboard.lastSmsAt,
        serverTime: dashboard.serverTime,
      });
    } catch (err) {
      console.error('[GET /api/health]', err);
      res.status(503).json({ status: 'unavailable', error: 'Store unavailable' });
    }
  });

  app.get('/api/events', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    try {
      const snapshot = await alaavStore.getDashboard();
      res.write(
        `data: ${JSON.stringify({
          event: 'dashboard:sync',
          payload: snapshot,
          timestamp: new Date().toISOString(),
        })}\n\n`
      );
    } catch {
      // Ignore initial SSE write failure
    }

    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/dashboard', async (_req, res) => {
    try {
      const data = await alaavStore.getDashboard();
      res.json(data);
    } catch (err) {
      console.error('[GET /api/dashboard]', err);
      res.status(500).json({ error: 'Failed to load dashboard state' });
    }
  });

  app.get('/api/shelters', async (req, res) => {
    try {
      const dashboard = await alaavStore.getDashboard();
      let shelters = dashboard.shelters;

      const status = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : '';

      if (status === 'green' || status === 'yellow' || status === 'red') {
        shelters = shelters.filter((s) => s.status === status);
      } else if (status === 'stale') {
        shelters = shelters.filter((s) => s.isStale);
      }

      if (q) {
        shelters = shelters.filter(
          (s) =>
            s.id.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.location.toLowerCase().includes(q) ||
            s.zone.toLowerCase().includes(q)
        );
      }

      if (sort === 'occupancy_desc') {
        shelters.sort((a, b) => b.occupancyPercent - a.occupancyPercent);
      } else if (sort === 'occupancy_asc') {
        shelters.sort((a, b) => a.occupancyPercent - b.occupancyPercent);
      } else if (sort === 'free_asc') {
        shelters.sort((a, b) => a.freeBeds - b.freeBeds);
      } else if (sort === 'free_desc') {
        shelters.sort((a, b) => b.freeBeds - a.freeBeds);
      }

      res.json({
        shelters,
        serverTime: dashboard.serverTime,
      });
    } catch (err) {
      console.error('[GET /api/shelters]', err);
      res.status(500).json({ error: 'Failed to load shelters' });
    }
  });

  app.get('/api/shelters/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id || id.length > 32) {
        res.status(400).json({ error: 'Invalid shelter ID' });
        return;
      }

      const detail = await alaavStore.getShelterDetail(id);
      if (!detail) {
        res.status(404).json({ error: 'Shelter not found' });
        return;
      }
      res.json(detail);
    } catch (err) {
      console.error('[GET /api/shelters/:id]', err);
      res.status(500).json({ error: 'Failed to load shelter details' });
    }
  });

  app.get('/api/turnaways', async (req, res) => {
    try {
      const range = typeof req.query.range === 'string' ? req.query.range : 'tonight';
      const shelterId = typeof req.query.shelterId === 'string' ? req.query.shelterId : 'ALL';
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;

      const payload = await alaavStore.getTurnAways({ range, shelterId, from, to });
      res.json(payload);
    } catch (err) {
      console.error('[GET /api/turnaways]', err);
      res.status(500).json({ error: 'Failed to load turn-away records' });
    }
  });

  app.get('/api/alerts', async (_req, res) => {
    try {
      const dashboard = await alaavStore.getDashboard();
      res.json({
        alerts: dashboard.alerts,
        weatherState: dashboard.weatherState,
      });
    } catch (err) {
      console.error('[GET /api/alerts]', err);
      res.status(500).json({ error: 'Failed to load alerts' });
    }
  });

  app.post('/api/alerts/:id/acknowledge', async (req, res) => {
    try {
      const alertId = String(req.params.id || '').trim();
      if (!alertId || alertId.length > 64) {
        res.status(400).json({ error: 'Invalid alert ID' });
        return;
      }

      const coordinator =
        typeof req.body?.coordinator === 'string' && req.body.coordinator.trim()
          ? req.body.coordinator.trim().slice(0, 80)
          : 'Night Ops Coordinator';

      const result = await alaavStore.acknowledgeAlert(alertId, coordinator);
      if (!result) {
        res.status(404).json({ error: 'Alert not found' });
        return;
      }

      if (result.alreadyAcknowledged) {
        res.status(409).json({
          error: 'Alert has already been acknowledged',
          alert: result.alert,
        });
        return;
      }

      const dashboard = await alaavStore.getDashboard();
      broadcastEvent('dashboard:sync', dashboard);

      res.json({
        ok: true,
        alert: result.alert,
      });
    } catch (err) {
      console.error('[POST /api/alerts/:id/acknowledge]', err);
      res.status(500).json({ error: 'Failed to acknowledge alert' });
    }
  });

  app.post('/api/alerts/:id/resolve', async (req, res) => {
    try {
      const alertId = String(req.params.id || '').trim();
      if (!alertId || alertId.length > 64) {
        res.status(400).json({ error: 'Invalid alert ID' });
        return;
      }

      const coordinator =
        typeof req.body?.coordinator === 'string' && req.body.coordinator.trim()
          ? req.body.coordinator.trim().slice(0, 80)
          : 'Night Ops Coordinator';
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim().slice(0, 200)
          : undefined;

      const result = await alaavStore.resolveAlert(alertId, coordinator, reason);
      if (!result) {
        res.status(404).json({ error: 'Alert not found' });
        return;
      }

      if (result.alreadyResolved) {
        res.status(409).json({
          error: 'Alert is already resolved',
          alert: result.alert,
        });
        return;
      }

      const dashboard = await alaavStore.getDashboard();
      broadcastEvent('dashboard:sync', dashboard);

      res.json({
        ok: true,
        alert: result.alert,
      });
    } catch (err) {
      console.error('[POST /api/alerts/:id/resolve]', err);
      res.status(500).json({ error: 'Failed to resolve alert' });
    }
  });

  app.post('/api/weather/simulation', async (req, res) => {
    try {
      const active = Boolean(req.body?.active);
      const actor =
        typeof req.body?.actor === 'string' && req.body.actor.trim()
          ? req.body.actor.trim().slice(0, 80)
          : 'Night Ops Coordinator';

      const result = await alaavStore.setWeatherSimulation(active, actor);
      const dashboard = await alaavStore.getDashboard();
      broadcastEvent('dashboard:sync', dashboard);

      res.json({
        ok: true,
        weatherState: result.weatherState,
        generatedAlerts: result.generatedAlerts,
      });
    } catch (err) {
      console.error('[POST /api/weather/simulation]', err);
      res.status(500).json({ error: 'Failed to update weather simulation' });
    }
  });

  const handleIncomingSms = async (req: express.Request, res: express.Response) => {
    try {
      const configuredSecret = process.env.SMS_GATEWAY_SECRET;
      if (configuredSecret) {
        const providedSecret =
          req.header('x-gateway-secret') ||
          req.header('authorization')?.replace(/^Bearer\s+/i, '');
        if (!providedSecret || providedSecret !== configuredSecret) {
          res.status(401).json({ ok: false, error: 'Unauthorized SMS gateway request' });
          return;
        }
      }

      const body = (req.body || {}) as SmsWebhookPayload;
      const rawMessage = body.message || body.text || body.body;
      const senderPhone = body.from || body.phone || body.sender || 'SMS Gateway';

      if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
        res.status(400).json({ ok: false, error: 'Missing SMS message text' });
        return;
      }

      const result = await alaavStore.processIncomingSms({
        senderPhone: String(senderPhone).slice(0, 40),
        message: rawMessage.slice(0, 320),
        timestamp: typeof body.timestamp === 'string' ? body.timestamp : undefined,
      });

      if (!result.ok) {
        res.status(400).json(result);
        return;
      }

      const dashboard = await alaavStore.getDashboard();
      broadcastEvent('dashboard:sync', dashboard);

      res.json(result);
    } catch (err) {
      console.error('[POST /api/sms/incoming]', err);
      res.status(500).json({ ok: false, error: 'Failed to process incoming SMS' });
    }
  };

  app.post('/api/sms/incoming', handleIncomingSms);
  app.post('/api/webhooks/sms', handleIncomingSms);

  const sendTelegramReply = async (chatId: string, message: string) => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not configured');

    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Telegram sendMessage failed: ${response.status}`);
    }
  };

  app.post('/api/webhooks/telegram', async (req, res) => {
    try {
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

      if (!secret || req.header('x-telegram-bot-api-secret-token') !== secret) {
        res.sendStatus(401);
        return;
      }

      const message = req.body?.message;
      const chatId = String(message?.chat?.id ?? '');
      const text = typeof message?.text === 'string'
        ? message.text.trim()
        : '';

      if (!chatId || !text) {
        res.json({ ok: true });
        return;
      }

      const caretakerId = process.env.TELEGRAM_CARETAKER_CHAT_ID;
      const seekerId = process.env.TELEGRAM_SEEKER_CHAT_ID;

      const role =
        chatId === caretakerId ? 'caretaker' :
        chatId === seekerId ? 'seeker' :
        null;

      if (!role) {
        console.warn('[Telegram] Rejected unregistered chat:', chatId);
        res.json({ ok: true });
        return;
      }

      const command = text.split(/\s+/)[0].toUpperCase();

      const allowedCommands =
        role === 'caretaker'
          ? ['FREE', 'TURNED', 'STATUS']
          : ['SHELTER'];

      if (!allowedCommands.includes(command)) {
        await sendTelegramReply(
          chatId,
          role === 'caretaker'
            ? 'Allowed commands: FREE S12 12, TURNED S12 5, STATUS S12'
            : 'Allowed command: SHELTER DELHI'
        );
        res.json({ ok: true });
        return;
      }

      const result = await alaavStore.processIncomingSms({
        senderPhone: `Telegram:${chatId}`,
        message: text.slice(0, 320),
        timestamp: message.date
          ? new Date(message.date * 1000).toISOString()
          : undefined,
      });

      await sendTelegramReply(chatId, result.reply);

      if (result.ok) {
        const dashboard = await alaavStore.getDashboard();
        broadcastEvent('dashboard:sync', dashboard);
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('[Telegram Webhook]', err);
      res.status(500).json({ ok: false });
    }
  });

  // Scheduled cold-wave alert evaluation every 60 seconds
  setInterval(async () => {
    try {
      const created = await alaavStore.evaluateColdWaveAlerts();
      if (created.length > 0) {
        const dashboard = await alaavStore.getDashboard();
        broadcastEvent('dashboard:sync', dashboard);
      }
    } catch (err) {
      console.error('[AlertScheduler]', err);
    }
  }, 60_000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Alaav] Coordinator operations server listening on http://0.0.0.0:${PORT} (storage: ${alaavStore.getStorageMode()})`
    );
  });
}

startServer().catch((err) => {
  console.error('[Alaav] Fatal startup error:', err);
  process.exit(1);
});
