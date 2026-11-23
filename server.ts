import dgram from 'dgram';
import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createInitialArenaBlocks,
  getArenaRelicPads,
  groundHeightAt,
  sanitizeArenaId,
  SPAWN_POINTS,
} from './src/game/arenaLayout.ts';
import type {
  ArenaEventKind,
  ArenaId,
  DestructibleBlueprint,
  LanMatchMode,
  PowerUpKind,
  PowerUpState,
  RuneType,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UDP_DISCOVERY_PORT = 41234;
const UDP_MAGIC = 'SANCTUM_LAN_V1';
const ROUNDS_TO_WIN = 3;
const MAX_PLAYERS = 4;

const POWERUP_KINDS: PowerUpKind[] = ['overdrive', 'aegis', 'aether', 'zephyr'];
const EVENT_KINDS: ArenaEventKind[] = [
  'low_gravity',
  'meteor_storm',
  'mana_overcharge',
  'sanctum_quake',
];

interface UdpDiscoveredHost {
  id: string;
  ip: string;
  port: number;
  hostName: string;
  roomCode: string;
  arenaId: ArenaId;
  lanMode: LanMatchMode;
  eventsEnabled: boolean;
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
  slotIndex: number;
  team: 0 | 1;
  ws: WebSocket;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  warding: boolean;
  charging: number;
  activeRune: RuneType;
  roundsWon: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  blocksDestroyed: number;
  parries: number;
  damageDealt: number;
}

interface ArenaRoom {
  code: string;
  hostId: string;
  hostName: string;
  arenaId: ArenaId;
  lanMode: LanMatchMode;
  eventsEnabled: boolean;
  roundNumber: number;
  roundOver: boolean;
  teamRounds: [number, number];
  roundResetTimer: NodeJS.Timeout | null;
  players: Map<string, RoomPlayer>;
  blocks: Map<string, DestructibleBlueprint>;
  powerups: Map<string, PowerUpState>;
  activeEvent: { kind: ArenaEventKind; remaining: number; duration: number } | null;
  nextPowerupSec: number;
  nextEventSec: number;
  meteorSubSec: number;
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

function sanitizeLanMode(raw: unknown): LanMatchMode {
  return raw === 'teams' ? 'teams' : 'ffa';
}

function createRoom(
  code: string,
  hostName: string,
  arenaId: ArenaId,
  lanMode: LanMatchMode,
  eventsEnabled: boolean
): ArenaRoom {
  const initialBlocks = createInitialArenaBlocks(arenaId);
  const blockMap = new Map<string, DestructibleBlueprint>();
  for (const b of initialBlocks) {
    blockMap.set(b.id, { ...b });
  }
  const room: ArenaRoom = {
    code,
    hostId: '',
    hostName,
    arenaId,
    lanMode,
    eventsEnabled,
    roundNumber: 1,
    roundOver: false,
    teamRounds: [0, 0],
    roundResetTimer: null,
    players: new Map(),
    blocks: blockMap,
    powerups: new Map(),
    activeEvent: null,
    nextPowerupSec: 9,
    nextEventSec: 26,
    meteorSubSec: 0,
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

function serializePlayer(p: RoomPlayer, hostId: string) {
  return {
    id: p.id,
    name: p.name,
    slotIndex: p.slotIndex,
    team: p.team,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    maxHp: p.maxHp,
    shield: p.shield,
    alive: p.alive,
    warding: p.warding,
    charging: p.charging,
    activeRune: p.activeRune,
    roundsWon: p.roundsWon,
    kills: p.kills,
    shotsFired: p.shotsFired,
    shotsHit: p.shotsHit,
    blocksDestroyed: p.blocksDestroyed,
    parries: p.parries,
    damageDealt: Math.round(p.damageDealt),
    isHost: p.id === hostId,
  };
}

function spawnRelicInRoom(room: ArenaRoom): void {
  const pads = getArenaRelicPads(room.arenaId);
  const activePads = new Set<string>();
  for (const pu of room.powerups.values()) {
    if (pu.active) {
      activePads.add(`${pu.x.toFixed(1)},${pu.z.toFixed(1)}`);
    }
  }
  const freePads = pads.filter((p) => !activePads.has(`${p.x.toFixed(1)},${p.z.toFixed(1)}`));
  if (freePads.length === 0) return;

  const chosen = freePads[Math.floor(Math.random() * freePads.length)];
  const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
  const powerup: PowerUpState = {
    id: `pu_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    kind,
    x: chosen.x,
    y: groundHeightAt(chosen.x, chosen.z, room.arenaId),
    z: chosen.z,
    active: true,
  };
  room.powerups.set(powerup.id, powerup);
  broadcast(room, { type: 'powerup:spawn', powerup });
}

function resetRoomRound(room: ArenaRoom, resetScores: boolean): void {
  if (room.roundResetTimer) {
    clearTimeout(room.roundResetTimer);
    room.roundResetTimer = null;
  }

  room.roundOver = false;
  room.activeEvent = null;
  room.powerups.clear();
  room.nextPowerupSec = 8;
  room.nextEventSec = 26;
  room.meteorSubSec = 0;

  if (resetScores) {
    room.roundNumber = 1;
    room.teamRounds = [0, 0];
  } else {
    room.roundNumber += 1;
  }

  room.blocks.clear();
  for (const b of createInitialArenaBlocks(room.arenaId)) {
    room.blocks.set(b.id, { ...b });
  }

  for (const p of room.players.values()) {
    const sp = SPAWN_POINTS[p.slotIndex % SPAWN_POINTS.length];
    p.x = sp.x;
    p.y = groundHeightAt(sp.x, sp.z, room.arenaId);
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.hp = p.maxHp;
    p.shield = 0;
    p.alive = true;
    p.warding = false;
    p.charging = 0;
    if (resetScores) {
      p.roundsWon = 0;
      p.kills = 0;
      p.shotsFired = 0;
      p.shotsHit = 0;
      p.blocksDestroyed = 0;
      p.parries = 0;
      p.damageDealt = 0;
    }
  }

  broadcast(room, {
    type: 'round:start',
    roundNumber: room.roundNumber,
    arenaId: room.arenaId,
    lanMode: room.lanMode,
    eventsEnabled: room.eventsEnabled,
    teamRounds: room.teamRounds,
    players: Array.from(room.players.values()).map((p) => serializePlayer(p, room.hostId)),
    blocks: Array.from(room.blocks.values()),
    powerups: Array.from(room.powerups.values()),
  });
}

function checkRoundVictory(room: ArenaRoom, lastEliminated: RoomPlayer): void {
  if (room.roundOver || room.players.size < 2) return;

  const allPlayers = Array.from(room.players.values());
  const alivePlayers = allPlayers.filter((p) => p.alive);

  let roundFinished = false;
  let winnerId: string | null = null;
  let winnerTeam: 0 | 1 | null = null;
  let winnerLabel = '';
  let matchOver = false;

  if (room.lanMode === 'teams') {
    const team0Alive = alivePlayers.some((p) => p.team === 0);
    const team1Alive = alivePlayers.some((p) => p.team === 1);
    const hasBothTeams =
      allPlayers.some((p) => p.team === 0) && allPlayers.some((p) => p.team === 1);
    if (hasBothTeams && (!team0Alive || !team1Alive)) {
      roundFinished = true;
      if (team0Alive && !team1Alive) {
        winnerTeam = 0;
        room.teamRounds[0] += 1;
        for (const p of allPlayers) {
          if (p.team === 0) p.roundsWon += 1;
        }
        winnerLabel = 'Solar Vanguard';
        matchOver = room.teamRounds[0] >= ROUNDS_TO_WIN;
      } else if (team1Alive && !team0Alive) {
        winnerTeam = 1;
        room.teamRounds[1] += 1;
        for (const p of allPlayers) {
          if (p.team === 1) p.roundsWon += 1;
        }
        winnerLabel = 'Astral Covenant';
        matchOver = room.teamRounds[1] >= ROUNDS_TO_WIN;
      }
    } else if (!hasBothTeams && alivePlayers.length <= 1) {
      // Fallback if everyone swapped to same team
      roundFinished = true;
      const survivor = alivePlayers[0] ?? null;
      if (survivor) {
        winnerId = survivor.id;
        survivor.roundsWon += 1;
        winnerLabel = survivor.name;
        matchOver = survivor.roundsWon >= ROUNDS_TO_WIN;
      }
    }
  } else {
    if (alivePlayers.length <= 1) {
      roundFinished = true;
      const survivor = alivePlayers[0] ?? null;
      if (survivor) {
        winnerId = survivor.id;
        survivor.roundsWon += 1;
        winnerLabel = survivor.name;
        matchOver = survivor.roundsWon >= ROUNDS_TO_WIN;
      }
    }
  }

  if (!roundFinished) return;

  room.roundOver = true;
  broadcast(room, {
    type: 'round:over',
    winnerId,
    winnerTeam,
    winnerLabel,
    loserId: lastEliminated.id,
    matchOver,
    teamRounds: room.teamRounds,
    scores: allPlayers.map((p) => ({
      id: p.id,
      name: p.name,
      slotIndex: p.slotIndex,
      team: p.team,
      roundsWon: p.roundsWon,
      kills: p.kills,
      shotsFired: p.shotsFired,
      shotsHit: p.shotsHit,
      blocksDestroyed: p.blocksDestroyed,
      parries: p.parries,
      damageDealt: Math.round(p.damageDealt),
    })),
  });

  if (room.roundResetTimer) {
    clearTimeout(room.roundResetTimer);
    room.roundResetTimer = null;
  }
  // Keep Match Results modal open until players choose Rematch; auto-advance intermediate rounds
  if (!matchOver) {
    room.roundResetTimer = setTimeout(() => {
      if (room.players.size > 0) {
        resetRoomRound(room, false);
      }
    }, 3400);
  }
}

function tickArenaDirectors(): void {
  for (const room of rooms.values()) {
    if (!room.eventsEnabled || room.players.size === 0 || room.roundOver) continue;

    // 1. Power-up relic spawner
    room.nextPowerupSec -= 1;
    if (room.nextPowerupSec <= 0) {
      room.nextPowerupSec = 17;
      let activeCount = 0;
      for (const pu of room.powerups.values()) {
        if (pu.active) activeCount++;
      }
      if (activeCount < 2) {
        spawnRelicInRoom(room);
      }
    }

    // 2. Random Arena Event director
    if (room.activeEvent) {
      room.activeEvent.remaining -= 1;

      if (room.activeEvent.kind === 'meteor_storm') {
        room.meteorSubSec -= 1;
        if (room.meteorSubSec <= 0) {
          room.meteorSubSec = 2;
          const ang = Math.random() * Math.PI * 2;
          const r = 3 + Math.random() * 16.5;
          const mx = Math.cos(ang) * r;
          const mz = Math.sin(ang) * r;
          const my = groundHeightAt(mx, mz, room.arenaId);
          const radius = 3.8;
          broadcast(room, {
            type: 'event:meteor',
            x: mx,
            y: my,
            z: mz,
            radius,
            delaySec: 1.15,
          });

          // Apply authoritative meteor impact after telegraph delay
          const roomRef = room;
          setTimeout(() => {
            if (roomRef.roundOver || roomRef.players.size === 0) return;
            for (const b of roomRef.blocks.values()) {
              if (b.destroyed) continue;
              const dist = Math.hypot(b.x - mx, b.z - mz);
              if (dist <= radius + 1.4) {
                b.hp = Math.max(0, b.hp - 55);
                if (b.hp <= 0) b.destroyed = true;
                broadcast(roomRef, {
                  type: 'block:update',
                  blockId: b.id,
                  hp: b.hp,
                  destroyed: b.destroyed,
                  impactPoint: [mx, my, mz],
                  rune: 'ignis',
                });
              }
            }
            for (const p of roomRef.players.values()) {
              if (!p.alive) continue;
              const dist = Math.hypot(p.x - mx, p.z - mz);
              if (dist <= radius + 0.5) {
                let dmg = 26 * (1 - dist / (radius + 2.2));
                if (p.warding) dmg *= 0.35;
                let rem = dmg;
                if (p.shield > 0) {
                  const absorbed = Math.min(p.shield, rem);
                  p.shield -= absorbed;
                  rem -= absorbed;
                }
                p.hp = Math.max(0, p.hp - rem);
                if (p.hp <= 0) p.alive = false;
                broadcast(roomRef, {
                  type: 'player:hp',
                  targetId: p.id,
                  attackerId: 'meteor',
                  hp: p.hp,
                  shield: p.shield,
                  alive: p.alive,
                  damage: dmg,
                  spellName: 'Arcane Meteor',
                  knockback: [(p.x - mx) * 1.4, 5.2, (p.z - mz) * 1.4],
                });
                if (!p.alive) {
                  checkRoundVictory(roomRef, p);
                }
              }
            }
          }, 1150);
        }
      }

      if (room.activeEvent.remaining <= 0) {
        const endedKind = room.activeEvent.kind;
        room.activeEvent = null;
        room.nextEventSec = 28;
        broadcast(room, { type: 'event:end', kind: endedKind });
      }
    } else {
      room.nextEventSec -= 1;
      if (room.nextEventSec <= 0) {
        const kind = EVENT_KINDS[Math.floor(Math.random() * EVENT_KINDS.length)];
        const duration =
          kind === 'low_gravity'
            ? 18
            : kind === 'mana_overcharge'
            ? 16
            : kind === 'meteor_storm'
            ? 15
            : 10;
        room.activeEvent = { kind, remaining: duration, duration };
        room.meteorSubSec = 1;
        broadcast(room, { type: 'event:start', kind, duration });

        if (kind === 'sanctum_quake') {
          spawnRelicInRoom(room);
          spawnRelicInRoom(room);
          const intact = Array.from(room.blocks.values()).filter((b) => !b.destroyed);
          for (let k = 0; k < Math.min(6, intact.length); k++) {
            const pick = intact[Math.floor(Math.random() * intact.length)];
            pick.hp = Math.max(0, pick.hp - 42);
            if (pick.hp <= 0) pick.destroyed = true;
            broadcast(room, {
              type: 'block:update',
              blockId: pick.id,
              hp: pick.hp,
              destroyed: pick.destroyed,
              impactPoint: [pick.x, pick.y + 1, pick.z],
              rune: 'terra',
            });
          }
        }
      }
    }
  }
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
        arenaId: r.arenaId,
        lanMode: r.lanMode,
        eventsEnabled: r.eventsEnabled,
        players: r.players.size,
        maxPlayers: MAX_PLAYERS,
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

  setInterval(tickArenaDirectors, 1000).unref();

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
        const playerName =
          String(msg.name ?? 'Archmage')
            .trim()
            .replace(/[\r\n\t]/g, '')
            .slice(0, 18) || 'Archmage';
        let room: ArenaRoom | undefined;

        if (type === 'room:host') {
          const requested = String(msg.code ?? '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 4);
          const code =
            requested.length === 4 && !rooms.has(requested) ? requested : generateRoomCode();
          const arenaId = sanitizeArenaId(msg.arenaId);
          const lanMode = sanitizeLanMode(msg.lanMode);
          const eventsEnabled = msg.eventsEnabled !== false;
          room = createRoom(code, playerName, arenaId, lanMode, eventsEnabled);
        } else {
          const code = String(msg.code ?? '').trim().toUpperCase();
          room = code ? rooms.get(code) : Array.from(rooms.values())[0];
          if (!room) {
            sendJson(ws, { type: 'room:error', message: `Sanctum room "${code}" not found.` });
            return;
          }
          if (room.players.size >= MAX_PLAYERS) {
            sendJson(ws, {
              type: 'room:error',
              message: `Sanctum room "${room.code}" is full (${MAX_PLAYERS}/${MAX_PLAYERS}).`,
            });
            return;
          }
        }

        if (currentRoom && currentPlayer) {
          currentRoom.players.delete(currentPlayer.id);
          broadcast(currentRoom, {
            type: 'player:left',
            id: currentPlayer.id,
            hostId: currentRoom.hostId,
          });
        }

        const takenSlots = new Set(Array.from(room.players.values()).map((p) => p.slotIndex));
        let slotIndex = 0;
        for (let s = 0; s < MAX_PLAYERS; s++) {
          if (!takenSlots.has(s)) {
            slotIndex = s;
            break;
          }
        }
        const team: 0 | 1 = slotIndex % 2 === 0 ? 0 : 1;
        const sp = SPAWN_POINTS[slotIndex % SPAWN_POINTS.length];
        const playerId = `wiz_${Math.random().toString(36).slice(2, 9)}`;

        const player: RoomPlayer = {
          id: playerId,
          name: playerName,
          slotIndex,
          team,
          ws,
          x: sp.x,
          y: groundHeightAt(sp.x, sp.z, room.arenaId),
          z: sp.z,
          yaw: sp.yaw,
          pitch: 0,
          hp: 100,
          maxHp: 100,
          shield: 0,
          alive: true,
          warding: false,
          charging: 0,
          activeRune: 'ignis',
          roundsWon: 0,
          kills: 0,
          shotsFired: 0,
          shotsHit: 0,
          blocksDestroyed: 0,
          parries: 0,
          damageDealt: 0,
        };

        if (!room.hostId || !room.players.has(room.hostId)) {
          room.hostId = playerId;
          room.hostName = playerName;
        }

        room.players.set(playerId, player);
        currentRoom = room;
        currentPlayer = player;

        sendJson(ws, {
          type: 'room:joined',
          code: room.code,
          selfId: playerId,
          hostId: room.hostId,
          slotIndex,
          team,
          arenaId: room.arenaId,
          lanMode: room.lanMode,
          eventsEnabled: room.eventsEnabled,
          roundNumber: room.roundNumber,
          teamRounds: room.teamRounds,
          players: Array.from(room.players.values()).map((p) => serializePlayer(p, room!.hostId)),
          blocks: Array.from(room.blocks.values()),
          powerups: Array.from(room.powerups.values()).filter((pu) => pu.active),
          activeEvent: room.activeEvent,
        });

        broadcast(
          room,
          {
            type: 'player:joined',
            player: serializePlayer(player, room.hostId),
          },
          playerId
        );
        return;
      }

      if (!currentRoom || !currentPlayer) return;

      if (type === 'room:config') {
        if (currentPlayer.id !== currentRoom.hostId) return;
        if (msg.arenaId !== undefined) {
          currentRoom.arenaId = sanitizeArenaId(msg.arenaId);
        }
        if (msg.lanMode !== undefined) {
          currentRoom.lanMode = sanitizeLanMode(msg.lanMode);
        }
        if (typeof msg.eventsEnabled === 'boolean') {
          currentRoom.eventsEnabled = msg.eventsEnabled;
        }
        resetRoomRound(currentRoom, true);
        return;
      }

      if (type === 'room:swap_team') {
        currentPlayer.team = currentPlayer.team === 0 ? 1 : 0;
        broadcast(currentRoom, {
          type: 'player:team',
          id: currentPlayer.id,
          team: currentPlayer.team,
        });
        return;
      }

      if (type === 'player:state') {
        const cx = Number(msg.x ?? currentPlayer.x);
        const cy = Number(msg.y ?? currentPlayer.y);
        const cz = Number(msg.z ?? currentPlayer.z);
        if (Number.isFinite(cx)) currentPlayer.x = Math.max(-28, Math.min(28, cx));
        if (Number.isFinite(cy)) currentPlayer.y = Math.max(-4, Math.min(24, cy));
        if (Number.isFinite(cz)) currentPlayer.z = Math.max(-28, Math.min(28, cz));
        const yaw = Number(msg.yaw ?? currentPlayer.yaw);
        const pitch = Number(msg.pitch ?? currentPlayer.pitch);
        if (Number.isFinite(yaw)) currentPlayer.yaw = yaw;
        if (Number.isFinite(pitch)) currentPlayer.pitch = pitch;
        currentPlayer.warding = Boolean(msg.warding);
        currentPlayer.charging = Math.max(0, Math.min(1, Number(msg.charging ?? 0) || 0));
        if (typeof msg.activeRune === 'string' && msg.activeRune.length <= 16) {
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
        currentPlayer.shotsFired += 1;
        broadcast(
          currentRoom,
          {
            type: 'spell:cast',
            ownerId: currentPlayer.id,
            ownerTeam: currentPlayer.team,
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

      if (type === 'spell:nova') {
        currentPlayer.shotsFired += 1;
        broadcast(
          currentRoom,
          {
            type: 'spell:nova',
            ownerId: currentPlayer.id,
            origin: msg.origin,
            radius: Math.max(2, Math.min(14, Number(msg.radius ?? 7.5))),
            primaryHex: Number(msg.primaryHex ?? 0xff642e),
            secondaryHex: Number(msg.secondaryHex ?? 0xfacc15),
          },
          currentPlayer.id
        );
        return;
      }

      if (type === 'spell:parry') {
        currentPlayer.parries += 1;
        broadcast(
          currentRoom,
          {
            type: 'spell:parry',
            ownerId: currentPlayer.id,
            ownerTeam: currentPlayer.team,
            parrierId: currentPlayer.id,
            origin: msg.origin,
            velocity: msg.velocity,
            recipe: msg.recipe,
          },
          currentPlayer.id
        );
        return;
      }

      if (type === 'skill:bulwark') {
        if (currentPlayer.alive) {
          currentPlayer.shield = Math.min(50, currentPlayer.shield + 22);
          broadcast(currentRoom, {
            type: 'player:hp',
            targetId: currentPlayer.id,
            attackerId: currentPlayer.id,
            hp: currentPlayer.hp,
            shield: currentPlayer.shield,
            alive: currentPlayer.alive,
            damage: 0,
            spellName: 'Runic Bulwark',
          });
        }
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
          currentPlayer.blocksDestroyed += 1;
        }
        broadcast(currentRoom, {
          type: 'block:update',
          blockId: block.id,
          hp: block.hp,
          destroyed: block.destroyed,
          impactPoint: msg.impactPoint,
          rune: msg.rune,
          attackerId: currentPlayer.id,
        });
        return;
      }

      if (type === 'block:spawn') {
        const bp = msg.block as DestructibleBlueprint | undefined;
        if (!bp || !bp.id) return;
        if (currentRoom.blocks.has(bp.id) || currentRoom.blocks.size > 160) return;
        currentRoom.blocks.set(bp.id, bp);
        broadcast(currentRoom, { type: 'block:spawn', block: bp }, currentPlayer.id);
        return;
      }

      if (type === 'powerup:claim') {
        const puId = String(msg.id ?? '');
        const pu = currentRoom.powerups.get(puId);
        if (!pu || !pu.active || !currentPlayer.alive) return;
        pu.active = false;
        currentRoom.powerups.delete(puId);

        if (pu.kind === 'aegis') {
          currentPlayer.shield = Math.min(50, currentPlayer.shield + 40);
          currentPlayer.hp = Math.min(currentPlayer.maxHp, currentPlayer.hp + 25);
        }
        broadcast(currentRoom, {
          type: 'powerup:claimed',
          id: puId,
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          kind: pu.kind,
          hp: currentPlayer.hp,
          shield: currentPlayer.shield,
        });
        return;
      }

      if (type === 'player:hit') {
        const targetId = String(msg.targetId ?? '');
        const dmg = Math.max(0, Math.min(95, Number(msg.damage ?? 0)));
        const lifeSteal = Math.max(0, Math.min(20, Number(msg.lifeSteal ?? 0)));
        const target = currentRoom.players.get(targetId);
        if (!target || !target.alive || target.hp <= 0 || currentRoom.roundOver) return;

        // Friendly-fire protection in 2v2 Teams mode
        if (
          currentRoom.lanMode === 'teams' &&
          target.team === currentPlayer.team &&
          target.id !== currentPlayer.id
        ) {
          return;
        }

        let rem = dmg;
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, rem);
          target.shield -= absorbed;
          rem -= absorbed;
        }
        if (currentPlayer.id !== target.id && dmg > 0) {
          currentPlayer.damageDealt += dmg;
          currentPlayer.shotsHit += 1;
        }
        target.hp = Math.max(0, target.hp - rem);
        if (target.hp <= 0) {
          target.alive = false;
          if (currentPlayer.id !== target.id) {
            currentPlayer.kills += 1;
          }
        }

        let healerHp: number | undefined;
        if (lifeSteal > 0 && currentPlayer.alive && currentPlayer.id !== target.id) {
          currentPlayer.hp = Math.min(currentPlayer.maxHp, currentPlayer.hp + lifeSteal);
          healerHp = currentPlayer.hp;
        }

        broadcast(currentRoom, {
          type: 'player:hp',
          targetId: target.id,
          attackerId: currentPlayer.id,
          hp: target.hp,
          shield: target.shield,
          alive: target.alive,
          damage: dmg,
          spellName: msg.spellName,
          knockback: msg.knockback,
          healerId: healerHp !== undefined ? currentPlayer.id : undefined,
          healerHp,
        });

        if (!target.alive) {
          checkRoundVictory(currentRoom, target);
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
        if (currentRoom.hostId === currentPlayer.id) {
          const nextHost = Array.from(currentRoom.players.values())[0];
          currentRoom.hostId = nextHost ? nextHost.id : '';
          currentRoom.hostName = nextHost ? nextHost.name : currentRoom.hostName;
        }
        broadcast(currentRoom, {
          type: 'player:left',
          id: currentPlayer.id,
          hostId: currentRoom.hostId,
        });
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
          arenaId: sanitizeArenaId(parsed.arenaId),
          lanMode: sanitizeLanMode(parsed.lanMode),
          eventsEnabled: parsed.eventsEnabled !== false,
          players: Math.max(0, Math.min(MAX_PLAYERS, Number(parsed.players ?? 1))),
          maxPlayers: Math.max(2, Math.min(MAX_PLAYERS, Number(parsed.maxPlayers ?? MAX_PLAYERS))),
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
            arenaId: r.arenaId,
            lanMode: r.lanMode,
            eventsEnabled: r.eventsEnabled,
            ip: primaryIp,
            port: PORT,
            players: r.players.size,
            maxPlayers: MAX_PLAYERS,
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
