import dgram from 'dgram';
import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createInitialArenaBlocks, SPAWN_POINTS } from './src/game/arenaLayout.ts';
import type { DestructibleBlueprint, RuneType } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UDP_DISCOVERY_PORT = 41234;
const UDP_MAGIC = 'SANCTUM_LAN_V1';
const ROUNDS_TO_WIN = 3;

interface UdpDiscoveredHost {
  id: string;
  ip: string;
  port: number;
  hostName: string;
  roomCode: string;
  players: number;
  maxPlayers: number;
  roundNumber: number;
  lastSeenMs: number;
}

const discoveredUdpHosts = new Map<string, UdpDiscoveredHost>();
const IPV4_RE = /^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/;

interface RoomPlayer {
  id: string;
  name: string;
  slotIndex: 0 | 1;
  ws: WebSocket;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  warding: boolean;
  charging: number;
  activeRune: RuneType;
  roundsWon: number;
}

interface ArenaRoom {
  code: string;
  hostName: string;
  roundNumber: number;
  roundResetTimer: NodeJS.Timeout | null;
  players: Map<string, RoomPlayer>;
  blocks: Map<string, DestructibleBlueprint>;
}

const rooms = new Map<string, ArenaRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const out: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        out.push(net.address);
      }
    }
  }
  return out;
}

function createRoom(code: string, hostName: string): ArenaRoom {
  const initialBlocks = createInitialArenaBlocks();
  const blockMap = new Map<string, DestructibleBlueprint>();
  for (const b of initialBlocks) {
    blockMap.set(b.id, { ...b });
  }
  const room: ArenaRoom = {
    code,
    hostName,
    roundNumber: 1,
    roundResetTimer: null,
    players: new Map(),
    blocks: blockMap,
  };
  rooms.set(code, room);
  return room;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: ArenaRoom, payload: unknown, excludeId?: string): void {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function serializePlayer(p: RoomPlayer) {
  return {
    id: p.id,
    name: p.name,
    slotIndex: p.slotIndex,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    maxHp: p.maxHp,
    warding: p.warding,
    charging: p.charging,
    activeRune: p.activeRune,
    roundsWon: p.roundsWon,
  };
}

function resetRoomRound(room: ArenaRoom, resetScores: boolean): void {
  if (room.roundResetTimer) {
    clearTimeout(room.roundResetTimer);
    room.roundResetTimer = null;
  }

  if (resetScores) {
    room.roundNumber = 1;
  } else {
    room.roundNumber += 1;
  }

  room.blocks.clear();
  for (const b of createInitialArenaBlocks()) {
    room.blocks.set(b.id, { ...b });
  }

  for (const p of room.players.values()) {
    const sp = SPAWN_POINTS[p.slotIndex];
    p.x = sp.x;
    p.y = 0.52;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.hp = p.maxHp;
    p.warding = false;
    p.charging = 0;
    if (resetScores) {
      p.roundsWon = 0;
    }
  }

  broadcast(room, {
    type: 'round:start',
    roundNumber: room.roundNumber,
    players: Array.from(room.players.values()).map(serializePlayer),
    blocks: Array.from(room.blocks.values()),
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
  });

  app.get('/api/lan-info', (_req, res) => {
    const now = Date.now();
    for (const [k, h] of discoveredUdpHosts.entries()) {
      if (now - h.lastSeenMs > 5500) {
        discoveredUdpHosts.delete(k);
      }
    }
    const summary = Array.from(rooms.values())
      .filter((r) => r.players.size > 0)
      .map((r) => ({
        code: r.code,
        hostName: r.hostName,
        players: r.players.size,
        maxPlayers: 2,
        roundNumber: r.roundNumber,
      }));
    res.json({
      port: PORT,
      addresses: getLanAddresses(),
      rooms: summary,
      udpHosts: Array.from(discoveredUdpHosts.values()),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    let currentRoom: ArenaRoom | null = null;
    let currentPlayer: RoomPlayer | null = null;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData));
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: msg.ts });
        return;
      }

      if (type === 'room:host' || type === 'room:join') {
        const playerName = String(msg.name ?? 'Archmage').trim().slice(0, 18) || 'Archmage';
        let room: ArenaRoom | undefined;

        if (type === 'room:host') {
          const requested = String(msg.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
          const code = requested.length === 4 && !rooms.has(requested) ? requested : generateRoomCode();
          room = createRoom(code, playerName);
        } else {
          const code = String(msg.code ?? '').trim().toUpperCase();
          room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'room:error', message: `Sanctum room "${code}" not found.` });
            return;
          }
          if (room.players.size >= 2) {
            sendJson(ws, { type: 'room:error', message: `Sanctum room "${code}" is full (2/2).` });
            return;
          }
        }

        // Leave previous room if any
        if (currentRoom && currentPlayer) {
          currentRoom.players.delete(currentPlayer.id);
          broadcast(currentRoom, { type: 'player:left', id: currentPlayer.id });
        }

        const takenSlots = new Set(Array.from(room.players.values()).map((p) => p.slotIndex));
        const slotIndex: 0 | 1 = takenSlots.has(0) ? 1 : 0;
        const sp = SPAWN_POINTS[slotIndex];
        const playerId = `wiz_${Math.random().toString(36).slice(2, 9)}`;

        const player: RoomPlayer = {
          id: playerId,
          name: playerName,
          slotIndex,
          ws,
          x: sp.x,
          y: 0.52,
          z: sp.z,
          yaw: sp.yaw,
          pitch: 0,
          hp: 100,
          maxHp: 100,
          warding: false,
          charging: 0,
          activeRune: 'ignis',
          roundsWon: 0,
        };

        room.players.set(playerId, player);
        currentRoom = room;
        currentPlayer = player;

        sendJson(ws, {
          type: 'room:joined',
          code: room.code,
          selfId: playerId,
          slotIndex,
          roundNumber: room.roundNumber,
          players: Array.from(room.players.values()).map(serializePlayer),
          blocks: Array.from(room.blocks.values()),
        });

        broadcast(
          room,
          {
            type: 'player:joined',
            player: serializePlayer(player),
          },
          playerId
        );
        return;
      }

      if (!currentRoom || !currentPlayer) return;

      if (type === 'player:state') {
        currentPlayer.x = Number(msg.x ?? currentPlayer.x);
        currentPlayer.y = Number(msg.y ?? currentPlayer.y);
        currentPlayer.z = Number(msg.z ?? currentPlayer.z);
        currentPlayer.yaw = Number(msg.yaw ?? currentPlayer.yaw);
        currentPlayer.pitch = Number(msg.pitch ?? currentPlayer.pitch);
        currentPlayer.warding = Boolean(msg.warding);
        currentPlayer.charging = Number(msg.charging ?? 0);
        if (typeof msg.activeRune === 'string') {
          currentPlayer.activeRune = msg.activeRune as RuneType;
        }
        broadcast(
          currentRoom,
          {
            type: 'player:state',
            id: currentPlayer.id,
            x: currentPlayer.x,
            y: currentPlayer.y,
            z: currentPlayer.z,
            yaw: currentPlayer.yaw,
            pitch: currentPlayer.pitch,
            warding: currentPlayer.warding,
            charging: currentPlayer.charging,
            activeRune: currentPlayer.activeRune,
          },
          currentPlayer.id
        );
        return;
      }

      if (type === 'spell:cast') {
        broadcast(
          currentRoom,
          {
            type: 'spell:cast',
            ownerId: currentPlayer.id,
            spellId: msg.spellId,
            origin: msg.origin,
            velocity: msg.velocity,
            recipe: msg.recipe,
            charge: msg.charge,
          },
          currentPlayer.id
        );
        return;
      }

      if (type === 'spell:parry') {
        broadcast(
          currentRoom,
          {
            type: 'spell:parry',
            parrierId: currentPlayer.id,
            origin: msg.origin,
            velocity: msg.velocity,
            recipe: msg.recipe,
          },
          currentPlayer.id
        );
        return;
      }

      if (type === 'block:damage') {
        const blockId = String(msg.blockId ?? '');
        const dmg = Math.max(0, Math.min(250, Number(msg.damage ?? 0)));
        const block = currentRoom.blocks.get(blockId);
        if (!block || block.destroyed) return;
        block.hp = Math.max(0, block.hp - dmg);
        if (block.hp <= 0) {
          block.destroyed = true;
        }
        broadcast(currentRoom, {
          type: 'block:update',
          blockId: block.id,
          hp: block.hp,
          destroyed: block.destroyed,
          impactPoint: msg.impactPoint,
          rune: msg.rune,
        });
        return;
      }

      if (type === 'block:spawn') {
        const bp = msg.block as DestructibleBlueprint | undefined;
        if (!bp || !bp.id) return;
        if (currentRoom.blocks.has(bp.id)) return;
        currentRoom.blocks.set(bp.id, bp);
        broadcast(currentRoom, { type: 'block:spawn', block: bp }, currentPlayer.id);
        return;
      }

      if (type === 'player:hit') {
        const targetId = String(msg.targetId ?? '');
        const dmg = Math.max(0, Math.min(90, Number(msg.damage ?? 0)));
        const target = currentRoom.players.get(targetId);
        if (!target || target.hp <= 0) return;

        target.hp = Math.max(0, target.hp - dmg);
        broadcast(currentRoom, {
          type: 'player:hp',
          targetId: target.id,
          attackerId: currentPlayer.id,
          hp: target.hp,
          damage: dmg,
          spellName: msg.spellName,
          knockback: msg.knockback,
        });

        if (target.hp <= 0) {
          const winner = currentPlayer.id !== target.id ? currentPlayer : Array.from(currentRoom.players.values()).find((p) => p.id !== target.id);
          if (winner) {
            winner.roundsWon += 1;
          }
          const matchOver = Boolean(winner && winner.roundsWon >= ROUNDS_TO_WIN);
          broadcast(currentRoom, {
            type: 'round:over',
            winnerId: winner?.id ?? null,
            loserId: target.id,
            matchOver,
            scores: Array.from(currentRoom.players.values()).map((p) => ({
              id: p.id,
              roundsWon: p.roundsWon,
            })),
          });

          const roomRef = currentRoom;
          if (roomRef.roundResetTimer) clearTimeout(roomRef.roundResetTimer);
          roomRef.roundResetTimer = setTimeout(() => {
            if (roomRef.players.size > 0) {
              resetRoomRound(roomRef, matchOver);
            }
          }, matchOver ? 5500 : 3200);
        }
        return;
      }

      if (type === 'room:rematch') {
        resetRoomRound(currentRoom, true);
      }
    });

    ws.on('close', () => {
      if (currentRoom && currentPlayer) {
        currentRoom.players.delete(currentPlayer.id);
        broadcast(currentRoom, { type: 'player:left', id: currentPlayer.id });
        if (currentRoom.players.size === 0) {
          if (currentRoom.roundResetTimer) {
            clearTimeout(currentRoom.roundResetTimer);
          }
          rooms.delete(currentRoom.code);
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Shattered Sanctum server listening on http://0.0.0.0:${PORT}`);
    startUdpLanServices();
  });
}

function startUdpLanServices(): void {
  // 1. UDP listener for discovering nearby Android/PC Wi-Fi hosts
  try {
    const listener = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    listener.on('error', () => {
      try {
        listener.close();
      } catch {
        // ignore
      }
    });
    listener.on('message', (msg, rinfo) => {
      if (msg.length > 1024) return;
      try {
        const parsed = JSON.parse(msg.toString('utf8')) as Record<string, unknown>;
        if (parsed.magic !== UDP_MAGIC) return;
        const ip = IPV4_RE.test(rinfo.address) ? rinfo.address : String(parsed.ip ?? '');
        if (!IPV4_RE.test(ip) || ip === '127.0.0.1' || ip === '0.0.0.0') return;
        const port = Number(parsed.port);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
        const roomCode = String(parsed.roomCode ?? '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 6);
        const hostName =
          String(parsed.hostName ?? 'Archmage')
            .trim()
            .replace(/[\r\n\t]/g, '')
            .slice(0, 18) || 'Archmage';
        const key = `${ip}:${port}:${roomCode}`;
        if (!discoveredUdpHosts.has(key) && discoveredUdpHosts.size >= 32) return;
        discoveredUdpHosts.set(key, {
          id: key,
          ip,
          port,
          hostName,
          roomCode,
          players: Math.max(0, Math.min(2, Number(parsed.players ?? 1))),
          maxPlayers: Math.max(2, Math.min(4, Number(parsed.maxPlayers ?? 2))),
          roundNumber: Math.max(1, Math.min(99, Number(parsed.roundNumber ?? 1))),
          lastSeenMs: Date.now(),
        });
      } catch {
        // ignore malformed packets
      }
    });
    listener.bind(UDP_DISCOVERY_PORT, () => {
      try {
        listener.setBroadcast(true);
      } catch {
        // ignore
      }
    });
  } catch {
    // UDP discovery disabled in restricted environments
  }

  // 2. UDP broadcaster announcing open rooms on this server to local Wi-Fi peers
  try {
    const sender = dgram.createSocket('udp4');
    sender.on('error', () => {
      // ignore broadcast errors in cloud containers
    });
    sender.bind(() => {
      try {
        sender.setBroadcast(true);
      } catch {
        // ignore
      }
    });
    setInterval(() => {
      const addresses = getLanAddresses();
      const primaryIp = addresses[0];
      if (!primaryIp) return;
      for (const r of rooms.values()) {
        if (r.players.size <= 0) continue;
        const payload = Buffer.from(
          JSON.stringify({
            magic: UDP_MAGIC,
            hostName: r.hostName,
            roomCode: r.code,
            ip: primaryIp,
            port: PORT,
            players: r.players.size,
            maxPlayers: 2,
            roundNumber: r.roundNumber,
          }),
          'utf8'
        );
        try {
          sender.send(payload, 0, payload.length, UDP_DISCOVERY_PORT, '255.255.255.255');
        } catch {
          // ignore
        }
      }
    }, 1000).unref();
  } catch {
    // ignore
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
