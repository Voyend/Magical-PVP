package com.shatteredsanctum.arena;

import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JDK embedded RFC 6455 WebSocket Arena Server for 100% offline local Wi-Fi PvP (up to 4 players).
 * Supports FFA & 2v2 Teams, 3 selectable destructible arenas, server-authoritative random arena events,
 * and 3D power-up relics — matching server.ts identically.
 */
public class LocalArenaServer {
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int ROUNDS_TO_WIN = 3;
    public static final int MAX_PLAYERS = 4;
    private static final int MAX_CLIENTS = 12;
    private static final int MAX_HTTP_HEADER_BYTES = 8192;
    private static final int MAX_FRAME_PAYLOAD_BYTES = 65536;
    private static final double INNER_DAIS_RADIUS = 8.5;
    private static final double OUTER_RING_INNER = 17.5;
    private static final String[] POWERUP_KINDS = { "overdrive", "aegis", "aether", "zephyr" };
    private static final String[] EVENT_KINDS = { "low_gravity", "meteor_storm", "mana_overcharge", "sanctum_quake" };

    private static final double[][] SPAWN_POINTS = {
        { 0.0, 18.8, 0.0 },
        { 0.0, -18.8, Math.PI },
        { -18.8, 0.0, -Math.PI / 2.0 },
        { 18.8, 0.0, Math.PI / 2.0 }
    };

    public interface RoomStateListener {
        void onRoomStateChanged(String roomCode, String hostName, int playerCount, int roundNumber);
    }

    private static class DestructibleBlock {
        final String id;
        final String kind;
        final double x;
        final double y;
        final double z;
        final double width;
        final double height;
        final double depth;
        final double rotY;
        final double maxHp;
        double hp;
        boolean destroyed;

        DestructibleBlock(
            String id,
            String kind,
            double x,
            double y,
            double z,
            double width,
            double height,
            double depth,
            double rotY,
            double maxHp,
            double hp,
            boolean destroyed
        ) {
            this.id = id;
            this.kind = kind;
            this.x = x;
            this.y = y;
            this.z = z;
            this.width = width;
            this.height = height;
            this.depth = depth;
            this.rotY = rotY;
            this.maxHp = maxHp;
            this.hp = hp;
            this.destroyed = destroyed;
        }

        JSONObject toJson() throws JSONException {
            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("kind", kind);
            obj.put("x", x);
            obj.put("y", y);
            obj.put("z", z);
            obj.put("width", width);
            obj.put("height", height);
            obj.put("depth", depth);
            obj.put("rotY", rotY);
            obj.put("maxHp", maxHp);
            obj.put("hp", hp);
            obj.put("destroyed", destroyed);
            return obj;
        }
    }

    private static class PowerUpItem {
        final String id;
        final String kind;
        final double x;
        final double y;
        final double z;
        boolean active = true;

        PowerUpItem(String id, String kind, double x, double y, double z) {
            this.id = id;
            this.kind = kind;
            this.x = x;
            this.y = y;
            this.z = z;
        }

        JSONObject toJson() throws JSONException {
            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("kind", kind);
            obj.put("x", x);
            obj.put("y", y);
            obj.put("z", z);
            obj.put("active", active);
            return obj;
        }
    }

    private static class RoomPlayer {
        final String id;
        final String name;
        final int slotIndex;
        int team;
        final ClientSession session;
        double x;
        double y;
        double z;
        double yaw;
        double pitch;
        double hp = 100;
        final double maxHp = 100;
        double shield = 0;
        boolean alive = true;
        boolean warding = false;
        double charging = 0;
        String activeRune = "ignis";
        int roundsWon = 0;
        int kills = 0;
        int shotsFired = 0;
        int shotsHit = 0;
        int blocksDestroyed = 0;
        int parries = 0;
        double damageDealt = 0;

        RoomPlayer(String id, String name, int slotIndex, String arenaId, ClientSession session) {
            this.id = id;
            this.name = name;
            this.slotIndex = slotIndex;
            this.team = slotIndex % 2;
            this.session = session;
            double[] sp = SPAWN_POINTS[slotIndex % SPAWN_POINTS.length];
            this.x = sp[0];
            this.y = groundHeightAt(sp[0], sp[1], arenaId);
            this.z = sp[1];
            this.yaw = sp[2];
            this.pitch = 0;
        }

        JSONObject toJson(String hostId) throws JSONException {
            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("name", name);
            obj.put("slotIndex", slotIndex);
            obj.put("team", team);
            obj.put("x", x);
            obj.put("y", y);
            obj.put("z", z);
            obj.put("yaw", yaw);
            obj.put("pitch", pitch);
            obj.put("hp", hp);
            obj.put("maxHp", maxHp);
            obj.put("shield", shield);
            obj.put("alive", alive);
            obj.put("warding", warding);
            obj.put("charging", charging);
            obj.put("activeRune", activeRune);
            obj.put("roundsWon", roundsWon);
            obj.put("kills", kills);
            obj.put("shotsFired", shotsFired);
            obj.put("shotsHit", shotsHit);
            obj.put("blocksDestroyed", blocksDestroyed);
            obj.put("parries", parries);
            obj.put("damageDealt", Math.round(damageDealt));
            obj.put("isHost", id.equals(hostId));
            return obj;
        }
    }

    private final class ClientSession implements Runnable {
        private final Socket socket;
        private final Object writeLock = new Object();
        private OutputStream out;
        private volatile boolean open = false;
        private RoomPlayer player;

        ClientSession(Socket socket) {
            this.socket = socket;
        }

        void sendText(String text) {
            if (!open) return;
            byte[] payload = text.getBytes(StandardCharsets.UTF_8);
            synchronized (writeLock) {
                if (!open || out == null) return;
                try {
                    writeFrame(out, 0x1, payload);
                } catch (IOException e) {
                    close();
                }
            }
        }

        void sendPong(byte[] payload) {
            if (!open) return;
            synchronized (writeLock) {
                if (!open || out == null) return;
                try {
                    writeFrame(out, 0xA, payload);
                } catch (IOException e) {
                    close();
                }
            }
        }

        void close() {
            open = false;
            try {
                socket.close();
            } catch (IOException ignored) {
                // ignore
            }
        }

        @Override
        public void run() {
            try {
                socket.setTcpNoDelay(true);
                socket.setSoTimeout(0);
                BufferedInputStream in = new BufferedInputStream(socket.getInputStream());
                out = socket.getOutputStream();

                if (!performHandshake(in, out)) {
                    close();
                    return;
                }
                open = true;

                while (running && open) {
                    int b0 = in.read();
                    if (b0 == -1) break;
                    int b1 = in.read();
                    if (b1 == -1) break;

                    int opcode = b0 & 0x0F;
                    boolean masked = (b1 & 0x80) != 0;
                    long payloadLen = b1 & 0x7F;

                    if (payloadLen == 126) {
                        int h = in.read();
                        int l = in.read();
                        if (h == -1 || l == -1) break;
                        payloadLen = ((h & 0xFF) << 8) | (l & 0xFF);
                    } else if (payloadLen == 127) {
                        long len = 0;
                        for (int i = 0; i < 8; i++) {
                            int b = in.read();
                            if (b == -1) {
                                len = -1;
                                break;
                            }
                            len = (len << 8) | (b & 0xFF);
                        }
                        if (len < 0) break;
                        payloadLen = len;
                    }

                    if (payloadLen > MAX_FRAME_PAYLOAD_BYTES) {
                        break;
                    }

                    byte[] maskKey = new byte[4];
                    if (masked) {
                        readFully(in, maskKey, 0, 4);
                    }

                    byte[] payload = new byte[(int) payloadLen];
                    if (payloadLen > 0) {
                        readFully(in, payload, 0, (int) payloadLen);
                        if (masked) {
                            for (int i = 0; i < payload.length; i++) {
                                payload[i] = (byte) (payload[i] ^ maskKey[i & 3]);
                            }
                        }
                    }

                    if (opcode == 0x8) {
                        break;
                    } else if (opcode == 0x9) {
                        sendPong(payload);
                    } else if (opcode == 0x1) {
                        String msg = new String(payload, StandardCharsets.UTF_8);
                        handleClientMessage(this, msg);
                    }
                }
            } catch (IOException ignored) {
                // client disconnected
            } finally {
                open = false;
                sessions.remove(this);
                handleClientDisconnect(this);
                try {
                    socket.close();
                } catch (IOException ignored) {
                    // ignore
                }
            }
        }
    }

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private volatile boolean running = false;
    private int boundPort = 0;

    private final Object roomLock = new Object();
    private final Map<ClientSession, Boolean> sessions = new ConcurrentHashMap<>();
    private final Map<String, RoomPlayer> players = new LinkedHashMap<>();
    private final Map<String, DestructibleBlock> blocks = new LinkedHashMap<>();
    private final Map<String, PowerUpItem> powerups = new LinkedHashMap<>();
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> roundResetFuture;
    private ScheduledFuture<?> directorFuture;
    private final Random random = new Random();

    private String roomCode;
    private String hostId = "";
    private String hostName;
    private String arenaId = "sanctum";
    private String lanMode = "ffa";
    private boolean eventsEnabled = true;
    private int roundNumber = 1;
    private boolean roundOver = false;
    private final int[] teamRounds = new int[] { 0, 0 };

    private String activeEventKind = null;
    private int activeEventRemaining = 0;
    private int activeEventDuration = 0;
    private int nextPowerupSec = 9;
    private int nextEventSec = 26;
    private int meteorSubSec = 0;

    private RoomStateListener stateListener;

    public int start(
        int preferredPort,
        String hostName,
        String roomCode,
        String arenaId,
        String lanMode,
        boolean eventsEnabled,
        RoomStateListener listener
    ) throws IOException {
        stop();
        this.hostName = sanitizeName(hostName);
        this.roomCode = sanitizeRoomCode(roomCode);
        this.arenaId = sanitizeArenaId(arenaId);
        this.lanMode = sanitizeLanMode(lanMode);
        this.eventsEnabled = eventsEnabled;
        this.stateListener = listener;
        this.roundNumber = 1;
        this.roundOver = false;
        this.hostId = "";
        this.teamRounds[0] = 0;
        this.teamRounds[1] = 0;
        this.activeEventKind = null;
        this.activeEventRemaining = 0;
        this.activeEventDuration = 0;
        this.nextPowerupSec = 9;
        this.nextEventSec = 26;
        this.meteorSubSec = 0;

        synchronized (roomLock) {
            players.clear();
            powerups.clear();
            blocks.clear();
            for (DestructibleBlock b : createInitialArenaBlocks(this.arenaId)) {
                blocks.put(b.id, b);
            }
        }

        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        try {
            ss.bind(new InetSocketAddress("0.0.0.0", preferredPort));
        } catch (IOException e) {
            ss.bind(new InetSocketAddress("0.0.0.0", 0));
        }
        this.serverSocket = ss;
        this.boundPort = ss.getLocalPort();
        this.running = true;

        acceptThread = new Thread(this::acceptLoop, "SanctumLocalWsAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();

        directorFuture = scheduler.scheduleAtFixedRate(this::tickDirectorSafe, 1000L, 1000L, TimeUnit.MILLISECONDS);

        notifyState();
        return this.boundPort;
    }

    public void stop() {
        running = false;
        synchronized (roomLock) {
            if (roundResetFuture != null) {
                roundResetFuture.cancel(false);
                roundResetFuture = null;
            }
            if (directorFuture != null) {
                directorFuture.cancel(false);
                directorFuture = null;
            }
            players.clear();
            blocks.clear();
            powerups.clear();
            activeEventKind = null;
        }
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
                // ignore
            }
            serverSocket = null;
        }
        for (ClientSession s : sessions.keySet()) {
            s.close();
        }
        sessions.clear();
        boundPort = 0;
    }

    public int getPort() {
        return boundPort;
    }

    public String getRoomCode() {
        return roomCode;
    }

    public String getHostName() {
        return hostName;
    }

    public String getArenaId() {
        return arenaId;
    }

    public String getLanMode() {
        return lanMode;
    }

    public boolean isEventsEnabled() {
        return eventsEnabled;
    }

    public int getPlayerCount() {
        synchronized (roomLock) {
            return players.size();
        }
    }

    public int getRoundNumber() {
        synchronized (roomLock) {
            return roundNumber;
        }
    }

    public boolean isRunning() {
        return running;
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket client = serverSocket.accept();
                if (sessions.size() >= MAX_CLIENTS) {
                    try {
                        client.close();
                    } catch (IOException ignored) {
                        // ignore
                    }
                    continue;
                }
                ClientSession session = new ClientSession(client);
                sessions.put(session, Boolean.TRUE);
                Thread t = new Thread(session, "SanctumWsClient");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (!running) break;
            }
        }
    }

    private void notifyState() {
        RoomStateListener listener = this.stateListener;
        if (listener == null) return;
        int count;
        int round;
        String code;
        String host;
        synchronized (roomLock) {
            count = players.size();
            round = roundNumber;
            code = roomCode;
            host = hostName;
        }
        listener.onRoomStateChanged(code, host, count, round);
    }

    private void tickDirectorSafe() {
        if (!running) return;
        synchronized (roomLock) {
            if (!eventsEnabled || players.isEmpty() || roundOver) return;

            nextPowerupSec -= 1;
            if (nextPowerupSec <= 0) {
                nextPowerupSec = 17;
                int activeCount = 0;
                for (PowerUpItem pu : powerups.values()) {
                    if (pu.active) activeCount++;
                }
                if (activeCount < 2) {
                    spawnRelicLocked();
                }
            }

            if (activeEventKind != null) {
                activeEventRemaining -= 1;
                if ("meteor_storm".equals(activeEventKind)) {
                    meteorSubSec -= 1;
                    if (meteorSubSec <= 0) {
                        meteorSubSec = 2;
                        double ang = random.nextDouble() * Math.PI * 2.0;
                        double r = 3.0 + random.nextDouble() * 16.5;
                        final double mx = Math.cos(ang) * r;
                        final double mz = Math.sin(ang) * r;
                        final double my = groundHeightAt(mx, mz, arenaId);
                        final double radius = 3.8;
                        try {
                            JSONObject m = new JSONObject();
                            m.put("type", "event:meteor");
                            m.put("x", mx);
                            m.put("y", my);
                            m.put("z", mz);
                            m.put("radius", radius);
                            m.put("delaySec", 1.15);
                            broadcastLocked(m.toString(), null);
                        } catch (JSONException ignored) {
                            // ignore
                        }

                        scheduler.schedule(() -> applyMeteorImpact(mx, my, mz, radius), 1150L, TimeUnit.MILLISECONDS);
                    }
                }

                if (activeEventRemaining <= 0) {
                    String ended = activeEventKind;
                    activeEventKind = null;
                    nextEventSec = 28;
                    try {
                        JSONObject endMsg = new JSONObject();
                        endMsg.put("type", "event:end");
                        endMsg.put("kind", ended);
                        broadcastLocked(endMsg.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }
                }
            } else {
                nextEventSec -= 1;
                if (nextEventSec <= 0) {
                    String kind = EVENT_KINDS[random.nextInt(EVENT_KINDS.length)];
                    int duration = "low_gravity".equals(kind) ? 18
                        : "mana_overcharge".equals(kind) ? 16
                        : "meteor_storm".equals(kind) ? 15 : 10;
                    activeEventKind = kind;
                    activeEventRemaining = duration;
                    activeEventDuration = duration;
                    meteorSubSec = 1;
                    try {
                        JSONObject startMsg = new JSONObject();
                        startMsg.put("type", "event:start");
                        startMsg.put("kind", kind);
                        startMsg.put("duration", duration);
                        broadcastLocked(startMsg.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }

                    if ("sanctum_quake".equals(kind)) {
                        spawnRelicLocked();
                        spawnRelicLocked();
                        List<DestructibleBlock> intact = new ArrayList<>();
                        for (DestructibleBlock b : blocks.values()) {
                            if (!b.destroyed) intact.add(b);
                        }
                        int hits = Math.min(6, intact.size());
                        for (int k = 0; k < hits; k++) {
                            DestructibleBlock pick = intact.get(random.nextInt(intact.size()));
                            pick.hp = Math.max(0, pick.hp - 42);
                            if (pick.hp <= 0) pick.destroyed = true;
                            try {
                                JSONObject bu = new JSONObject();
                                bu.put("type", "block:update");
                                bu.put("blockId", pick.id);
                                bu.put("hp", pick.hp);
                                bu.put("destroyed", pick.destroyed);
                                bu.put("rune", "terra");
                                broadcastLocked(bu.toString(), null);
                            } catch (JSONException ignored) {
                                // ignore
                            }
                        }
                    }
                }
            }
        }
    }

    private void applyMeteorImpact(double mx, double my, double mz, double radius) {
        if (!running) return;
        synchronized (roomLock) {
            if (roundOver || players.isEmpty()) return;
            for (DestructibleBlock b : blocks.values()) {
                if (b.destroyed) continue;
                double dist = Math.hypot(b.x - mx, b.z - mz);
                if (dist <= radius + 1.4) {
                    b.hp = Math.max(0, b.hp - 55);
                    if (b.hp <= 0) b.destroyed = true;
                    try {
                        JSONObject bu = new JSONObject();
                        bu.put("type", "block:update");
                        bu.put("blockId", b.id);
                        bu.put("hp", b.hp);
                        bu.put("destroyed", b.destroyed);
                        bu.put("rune", "ignis");
                        broadcastLocked(bu.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }
                }
            }
            for (RoomPlayer p : players.values()) {
                if (!p.alive) continue;
                double dist = Math.hypot(p.x - mx, p.z - mz);
                if (dist <= radius + 0.5) {
                    double dmg = 26.0 * (1.0 - dist / (radius + 2.2));
                    if (p.warding) dmg *= 0.35;
                    double rem = dmg;
                    if (p.shield > 0) {
                        double absorbed = Math.min(p.shield, rem);
                        p.shield -= absorbed;
                        rem -= absorbed;
                    }
                    p.hp = Math.max(0, p.hp - rem);
                    if (p.hp <= 0) p.alive = false;
                    try {
                        JSONObject hpMsg = new JSONObject();
                        hpMsg.put("type", "player:hp");
                        hpMsg.put("targetId", p.id);
                        hpMsg.put("attackerId", "meteor");
                        hpMsg.put("hp", p.hp);
                        hpMsg.put("shield", p.shield);
                        hpMsg.put("alive", p.alive);
                        hpMsg.put("damage", dmg);
                        hpMsg.put("spellName", "Arcane Meteor");
                        JSONArray kb = new JSONArray();
                        kb.put((p.x - mx) * 1.4);
                        kb.put(5.2);
                        kb.put((p.z - mz) * 1.4);
                        hpMsg.put("knockback", kb);
                        broadcastLocked(hpMsg.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }
                    if (!p.alive) {
                        checkRoundVictoryLocked(p);
                    }
                }
            }
        }
    }

    private void spawnRelicLocked() {
        double[][] pads = getArenaRelicPads(arenaId);
        List<double[]> freePads = new ArrayList<>();
        for (double[] pad : pads) {
            boolean occupied = false;
            for (PowerUpItem pu : powerups.values()) {
                if (pu.active && Math.hypot(pu.x - pad[0], pu.z - pad[1]) < 0.8) {
                    occupied = true;
                    break;
                }
            }
            if (!occupied) freePads.add(pad);
        }
        if (freePads.isEmpty()) return;
        double[] chosen = freePads.get(random.nextInt(freePads.size()));
        String kind = POWERUP_KINDS[random.nextInt(POWERUP_KINDS.length)];
        String id = "pu_" + System.currentTimeMillis() + "_" + random.nextInt(999);
        PowerUpItem item = new PowerUpItem(
            id,
            kind,
            chosen[0],
            groundHeightAt(chosen[0], chosen[1], arenaId),
            chosen[1]
        );
        powerups.put(id, item);
        try {
            JSONObject msg = new JSONObject();
            msg.put("type", "powerup:spawn");
            msg.put("powerup", item.toJson());
            broadcastLocked(msg.toString(), null);
        } catch (JSONException ignored) {
            // ignore
        }
    }

    private void handleClientMessage(ClientSession session, String raw) {
        JSONObject msg;
        try {
            msg = new JSONObject(raw);
        } catch (JSONException e) {
            return;
        }

        String type = msg.optString("type", "");
        if ("ping".equals(type)) {
            try {
                JSONObject pong = new JSONObject();
                pong.put("type", "pong");
                pong.put("ts", msg.opt("ts"));
                session.sendText(pong.toString());
            } catch (JSONException ignored) {
                // ignore
            }
            return;
        }

        if ("room:host".equals(type) || "room:join".equals(type)) {
            String playerName = sanitizeName(msg.optString("name", "Archmage"));
            synchronized (roomLock) {
                if ("room:join".equals(type)) {
                    String requested = msg.optString("code", "").trim().toUpperCase(Locale.US);
                    if (!requested.isEmpty() && !requested.equals(roomCode)) {
                        sendError(session, "Sanctum room \"" + requested + "\" not found.");
                        return;
                    }
                    if (players.size() >= MAX_PLAYERS) {
                        sendError(session, "Sanctum room \"" + roomCode + "\" is full (" + MAX_PLAYERS + "/" + MAX_PLAYERS + ").");
                        return;
                    }
                } else {
                    this.hostName = playerName;
                    if (msg.has("arenaId")) {
                        this.arenaId = sanitizeArenaId(msg.optString("arenaId", this.arenaId));
                    }
                    if (msg.has("lanMode")) {
                        this.lanMode = sanitizeLanMode(msg.optString("lanMode", this.lanMode));
                    }
                    if (msg.has("eventsEnabled")) {
                        this.eventsEnabled = msg.optBoolean("eventsEnabled", true);
                    }
                    if (players.size() >= MAX_PLAYERS) {
                        sendError(session, "Room is full (" + MAX_PLAYERS + "/" + MAX_PLAYERS + ").");
                        return;
                    }
                }

                if (session.player != null) {
                    players.remove(session.player.id);
                    session.player = null;
                }

                Set<Integer> takenSlots = new HashSet<>();
                for (RoomPlayer p : players.values()) {
                    takenSlots.add(p.slotIndex);
                }
                int slotIndex = 0;
                for (int s = 0; s < MAX_PLAYERS; s++) {
                    if (!takenSlots.contains(s)) {
                        slotIndex = s;
                        break;
                    }
                }
                String playerId = "wiz_" + Integer.toString(100000 + random.nextInt(899999), 36);
                RoomPlayer newPlayer = new RoomPlayer(playerId, playerName, slotIndex, arenaId, session);
                if (hostId.isEmpty() || !players.containsKey(hostId)) {
                    hostId = playerId;
                    hostName = playerName;
                }
                players.put(playerId, newPlayer);
                session.player = newPlayer;

                try {
                    JSONObject joined = new JSONObject();
                    joined.put("type", "room:joined");
                    joined.put("code", roomCode);
                    joined.put("selfId", playerId);
                    joined.put("hostId", hostId);
                    joined.put("slotIndex", slotIndex);
                    joined.put("team", newPlayer.team);
                    joined.put("arenaId", arenaId);
                    joined.put("lanMode", lanMode);
                    joined.put("eventsEnabled", eventsEnabled);
                    joined.put("roundNumber", roundNumber);
                    joined.put("teamRounds", serializeTeamRounds());
                    joined.put("players", serializePlayersLocked());
                    joined.put("blocks", serializeBlocksLocked());
                    joined.put("powerups", serializePowerupsLocked());
                    if (activeEventKind != null) {
                        JSONObject ev = new JSONObject();
                        ev.put("kind", activeEventKind);
                        ev.put("remaining", activeEventRemaining);
                        ev.put("duration", activeEventDuration);
                        joined.put("activeEvent", ev);
                    }
                    session.sendText(joined.toString());

                    JSONObject announce = new JSONObject();
                    announce.put("type", "player:joined");
                    announce.put("player", newPlayer.toJson(hostId));
                    broadcastLocked(announce.toString(), playerId);
                } catch (JSONException ignored) {
                    // ignore
                }
            }
            notifyState();
            return;
        }

        synchronized (roomLock) {
            RoomPlayer current = session.player;
            if (current == null) return;

            if ("room:config".equals(type)) {
                if (!current.id.equals(hostId)) return;
                if (msg.has("arenaId")) {
                    arenaId = sanitizeArenaId(msg.optString("arenaId", arenaId));
                }
                if (msg.has("lanMode")) {
                    lanMode = sanitizeLanMode(msg.optString("lanMode", lanMode));
                }
                if (msg.has("eventsEnabled")) {
                    eventsEnabled = msg.optBoolean("eventsEnabled", eventsEnabled);
                }
                resetRoundLocked(true);
                notifyState();
                return;
            }

            if ("room:swap_team".equals(type)) {
                current.team = current.team == 0 ? 1 : 0;
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "player:team");
                    outMsg.put("id", current.id);
                    outMsg.put("team", current.team);
                    broadcastLocked(outMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("player:state".equals(type)) {
                current.x = clamp(finiteOr(msg.optDouble("x", current.x), current.x), -28, 28);
                current.y = clamp(finiteOr(msg.optDouble("y", current.y), current.y), -4, 24);
                current.z = clamp(finiteOr(msg.optDouble("z", current.z), current.z), -28, 28);
                current.yaw = finiteOr(msg.optDouble("yaw", current.yaw), current.yaw);
                current.pitch = finiteOr(msg.optDouble("pitch", current.pitch), current.pitch);
                current.warding = msg.optBoolean("warding", false);
                current.charging = clamp(finiteOr(msg.optDouble("charging", 0), 0), 0, 1);
                String rune = msg.optString("activeRune", "");
                if (!rune.isEmpty() && rune.length() <= 16) {
                    current.activeRune = rune;
                }
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "player:state");
                    outMsg.put("id", current.id);
                    outMsg.put("x", current.x);
                    outMsg.put("y", current.y);
                    outMsg.put("z", current.z);
                    outMsg.put("yaw", current.yaw);
                    outMsg.put("pitch", current.pitch);
                    outMsg.put("warding", current.warding);
                    outMsg.put("charging", current.charging);
                    outMsg.put("activeRune", current.activeRune);
                    broadcastLocked(outMsg.toString(), current.id);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("spell:cast".equals(type)) {
                current.shotsFired += 1;
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "spell:cast");
                    outMsg.put("ownerId", current.id);
                    outMsg.put("ownerTeam", current.team);
                    outMsg.put("spellId", msg.opt("spellId"));
                    outMsg.put("origin", msg.opt("origin"));
                    outMsg.put("velocity", msg.opt("velocity"));
                    outMsg.put("recipe", msg.opt("recipe"));
                    outMsg.put("charge", msg.opt("charge"));
                    broadcastLocked(outMsg.toString(), current.id);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("spell:nova".equals(type)) {
                current.shotsFired += 1;
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "spell:nova");
                    outMsg.put("ownerId", current.id);
                    outMsg.put("origin", msg.opt("origin"));
                    outMsg.put("radius", clamp(msg.optDouble("radius", 7.5), 2, 14));
                    outMsg.put("primaryHex", msg.optInt("primaryHex", 0xff642e));
                    outMsg.put("secondaryHex", msg.optInt("secondaryHex", 0xfacc15));
                    broadcastLocked(outMsg.toString(), current.id);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("spell:parry".equals(type)) {
                current.parries += 1;
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "spell:parry");
                    outMsg.put("ownerId", current.id);
                    outMsg.put("ownerTeam", current.team);
                    outMsg.put("parrierId", current.id);
                    outMsg.put("origin", msg.opt("origin"));
                    outMsg.put("velocity", msg.opt("velocity"));
                    outMsg.put("recipe", msg.opt("recipe"));
                    broadcastLocked(outMsg.toString(), current.id);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("skill:bulwark".equals(type)) {
                if (current.alive) {
                    current.shield = Math.min(50.0, current.shield + 22.0);
                    try {
                        JSONObject hpMsg = new JSONObject();
                        hpMsg.put("type", "player:hp");
                        hpMsg.put("targetId", current.id);
                        hpMsg.put("attackerId", current.id);
                        hpMsg.put("hp", current.hp);
                        hpMsg.put("shield", current.shield);
                        hpMsg.put("alive", current.alive);
                        hpMsg.put("damage", 0);
                        hpMsg.put("spellName", "Runic Bulwark");
                        broadcastLocked(hpMsg.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }
                }
                return;
            }

            if ("block:damage".equals(type)) {
                String blockId = msg.optString("blockId", "");
                double dmg = clamp(msg.optDouble("damage", 0), 0, 250);
                DestructibleBlock block = blocks.get(blockId);
                if (block == null || block.destroyed) return;
                block.hp = Math.max(0, block.hp - dmg);
                if (block.hp <= 0) {
                    block.destroyed = true;
                    current.blocksDestroyed += 1;
                }
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "block:update");
                    outMsg.put("blockId", block.id);
                    outMsg.put("hp", block.hp);
                    outMsg.put("destroyed", block.destroyed);
                    outMsg.put("impactPoint", msg.opt("impactPoint"));
                    outMsg.put("rune", msg.opt("rune"));
                    outMsg.put("attackerId", current.id);
                    broadcastLocked(outMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("block:spawn".equals(type)) {
                JSONObject bp = msg.optJSONObject("block");
                if (bp == null) return;
                String id = bp.optString("id", "");
                if (id.isEmpty() || blocks.containsKey(id) || blocks.size() > 160) return;
                DestructibleBlock created = new DestructibleBlock(
                    id,
                    bp.optString("kind", "bastion"),
                    finiteOr(bp.optDouble("x", 0), 0),
                    finiteOr(bp.optDouble("y", 0), 0),
                    finiteOr(bp.optDouble("z", 0), 0),
                    clamp(bp.optDouble("width", 1.5), 0.2, 10),
                    clamp(bp.optDouble("height", 1.5), 0.2, 10),
                    clamp(bp.optDouble("depth", 1.0), 0.2, 10),
                    finiteOr(bp.optDouble("rotY", 0), 0),
                    clamp(bp.optDouble("maxHp", 60), 1, 500),
                    clamp(bp.optDouble("hp", 60), 1, 500),
                    bp.optBoolean("destroyed", false)
                );
                blocks.put(id, created);
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "block:spawn");
                    outMsg.put("block", created.toJson());
                    broadcastLocked(outMsg.toString(), current.id);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("powerup:claim".equals(type)) {
                String puId = msg.optString("id", "");
                PowerUpItem pu = powerups.get(puId);
                if (pu == null || !pu.active || !current.alive) return;
                pu.active = false;
                powerups.remove(puId);
                if ("aegis".equals(pu.kind)) {
                    current.shield = Math.min(50.0, current.shield + 40.0);
                    current.hp = Math.min(current.maxHp, current.hp + 25.0);
                }
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "powerup:claimed");
                    outMsg.put("id", puId);
                    outMsg.put("playerId", current.id);
                    outMsg.put("playerName", current.name);
                    outMsg.put("kind", pu.kind);
                    outMsg.put("hp", current.hp);
                    outMsg.put("shield", current.shield);
                    broadcastLocked(outMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }
                return;
            }

            if ("player:hit".equals(type)) {
                String targetId = msg.optString("targetId", "");
                double dmg = clamp(msg.optDouble("damage", 0), 0, 95);
                double lifeSteal = clamp(msg.optDouble("lifeSteal", 0), 0, 20);
                RoomPlayer target = players.get(targetId);
                if (target == null || !target.alive || target.hp <= 0 || roundOver) return;

                if ("teams".equals(lanMode) && target.team == current.team && !target.id.equals(current.id)) {
                    return;
                }

                double rem = dmg;
                if (target.shield > 0) {
                    double absorbed = Math.min(target.shield, rem);
                    target.shield -= absorbed;
                    rem -= absorbed;
                }
                if (!current.id.equals(target.id) && dmg > 0) {
                    current.damageDealt += dmg;
                    current.shotsHit += 1;
                }
                target.hp = Math.max(0, target.hp - rem);
                if (target.hp <= 0) {
                    target.alive = false;
                    if (!current.id.equals(target.id)) {
                        current.kills += 1;
                    }
                }

                boolean healed = false;
                if (lifeSteal > 0 && current.alive && !current.id.equals(target.id)) {
                    current.hp = Math.min(current.maxHp, current.hp + lifeSteal);
                    healed = true;
                }

                try {
                    JSONObject hpMsg = new JSONObject();
                    hpMsg.put("type", "player:hp");
                    hpMsg.put("targetId", target.id);
                    hpMsg.put("attackerId", current.id);
                    hpMsg.put("hp", target.hp);
                    hpMsg.put("shield", target.shield);
                    hpMsg.put("alive", target.alive);
                    hpMsg.put("damage", dmg);
                    hpMsg.put("spellName", msg.opt("spellName"));
                    hpMsg.put("knockback", msg.opt("knockback"));
                    if (healed) {
                        hpMsg.put("healerId", current.id);
                        hpMsg.put("healerHp", current.hp);
                    }
                    broadcastLocked(hpMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }

                if (!target.alive) {
                    checkRoundVictoryLocked(target);
                }
                return;
            }

            if ("room:rematch".equals(type)) {
                resetRoundLocked(true);
                notifyState();
            }
        }
    }

    private void checkRoundVictoryLocked(RoomPlayer lastEliminated) {
        if (roundOver || players.size() < 2) return;

        List<RoomPlayer> aliveList = new ArrayList<>();
        boolean team0HasAny = false;
        boolean team1HasAny = false;
        boolean team0Alive = false;
        boolean team1Alive = false;
        for (RoomPlayer p : players.values()) {
            if (p.team == 0) team0HasAny = true;
            else team1HasAny = true;
            if (p.alive) {
                aliveList.add(p);
                if (p.team == 0) team0Alive = true;
                else team1Alive = true;
            }
        }

        boolean finished = false;
        String winnerId = null;
        Integer winnerTeam = null;
        String winnerLabel = "";
        boolean matchOver = false;

        if ("teams".equals(lanMode) && team0HasAny && team1HasAny) {
            if (!team0Alive || !team1Alive) {
                finished = true;
                if (team0Alive && !team1Alive) {
                    winnerTeam = 0;
                    teamRounds[0] += 1;
                    for (RoomPlayer p : players.values()) {
                        if (p.team == 0) p.roundsWon += 1;
                    }
                    winnerLabel = "Solar Vanguard";
                    matchOver = teamRounds[0] >= ROUNDS_TO_WIN;
                } else if (team1Alive && !team0Alive) {
                    winnerTeam = 1;
                    teamRounds[1] += 1;
                    for (RoomPlayer p : players.values()) {
                        if (p.team == 1) p.roundsWon += 1;
                    }
                    winnerLabel = "Astral Covenant";
                    matchOver = teamRounds[1] >= ROUNDS_TO_WIN;
                }
            }
        } else {
            if (aliveList.size() <= 1) {
                finished = true;
                RoomPlayer survivor = aliveList.isEmpty() ? null : aliveList.get(0);
                if (survivor != null) {
                    winnerId = survivor.id;
                    survivor.roundsWon += 1;
                    winnerLabel = survivor.name;
                    matchOver = survivor.roundsWon >= ROUNDS_TO_WIN;
                }
            }
        }

        if (!finished) return;

        roundOver = true;
        final boolean finalMatchOver = matchOver;
        try {
            JSONArray scores = new JSONArray();
            for (RoomPlayer p : players.values()) {
                JSONObject s = new JSONObject();
                s.put("id", p.id);
                s.put("name", p.name);
                s.put("slotIndex", p.slotIndex);
                s.put("team", p.team);
                s.put("roundsWon", p.roundsWon);
                s.put("kills", p.kills);
                s.put("shotsFired", p.shotsFired);
                s.put("shotsHit", p.shotsHit);
                s.put("blocksDestroyed", p.blocksDestroyed);
                s.put("parries", p.parries);
                s.put("damageDealt", Math.round(p.damageDealt));
                scores.put(s);
            }
            JSONObject overMsg = new JSONObject();
            overMsg.put("type", "round:over");
            overMsg.put("winnerId", winnerId != null ? winnerId : JSONObject.NULL);
            overMsg.put("winnerTeam", winnerTeam != null ? winnerTeam : JSONObject.NULL);
            overMsg.put("winnerLabel", winnerLabel);
            overMsg.put("loserId", lastEliminated.id);
            overMsg.put("matchOver", finalMatchOver);
            overMsg.put("teamRounds", serializeTeamRounds());
            overMsg.put("scores", scores);
            broadcastLocked(overMsg.toString(), null);
        } catch (JSONException ignored) {
            // ignore
        }

        if (roundResetFuture != null) {
            roundResetFuture.cancel(false);
            roundResetFuture = null;
        }
        // Keep Match Results open until a player triggers room:rematch
        if (!finalMatchOver) {
            roundResetFuture = scheduler.schedule(() -> {
                if (running) {
                    resetRound(false);
                }
            }, 3400L, TimeUnit.MILLISECONDS);
        }
    }

    private void resetRound(boolean resetScores) {
        synchronized (roomLock) {
            if (players.isEmpty()) return;
            resetRoundLocked(resetScores);
        }
        notifyState();
    }

    private void resetRoundLocked(boolean resetScores) {
        if (roundResetFuture != null) {
            roundResetFuture.cancel(false);
            roundResetFuture = null;
        }
        roundOver = false;
        activeEventKind = null;
        activeEventRemaining = 0;
        powerups.clear();
        nextPowerupSec = 8;
        nextEventSec = 26;
        meteorSubSec = 0;

        if (resetScores) {
            roundNumber = 1;
            teamRounds[0] = 0;
            teamRounds[1] = 0;
        } else {
            roundNumber += 1;
        }
        blocks.clear();
        for (DestructibleBlock b : createInitialArenaBlocks(arenaId)) {
            blocks.put(b.id, b);
        }
        for (RoomPlayer p : players.values()) {
            double[] sp = SPAWN_POINTS[p.slotIndex % SPAWN_POINTS.length];
            p.x = sp[0];
            p.y = groundHeightAt(sp[0], sp[1], arenaId);
            p.z = sp[1];
            p.yaw = sp[2];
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
        try {
            JSONObject startMsg = new JSONObject();
            startMsg.put("type", "round:start");
            startMsg.put("roundNumber", roundNumber);
            startMsg.put("arenaId", arenaId);
            startMsg.put("lanMode", lanMode);
            startMsg.put("eventsEnabled", eventsEnabled);
            startMsg.put("teamRounds", serializeTeamRounds());
            startMsg.put("players", serializePlayersLocked());
            startMsg.put("blocks", serializeBlocksLocked());
            startMsg.put("powerups", serializePowerupsLocked());
            broadcastLocked(startMsg.toString(), null);
        } catch (JSONException ignored) {
            // ignore
        }
    }

    private void handleClientDisconnect(ClientSession session) {
        boolean changed = false;
        synchronized (roomLock) {
            RoomPlayer p = session.player;
            if (p != null) {
                players.remove(p.id);
                session.player = null;
                changed = true;
                if (hostId.equals(p.id)) {
                    RoomPlayer next = players.isEmpty() ? null : players.values().iterator().next();
                    hostId = next != null ? next.id : "";
                    if (next != null) hostName = next.name;
                }
                try {
                    JSONObject leftMsg = new JSONObject();
                    leftMsg.put("type", "player:left");
                    leftMsg.put("id", p.id);
                    leftMsg.put("hostId", hostId);
                    broadcastLocked(leftMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }
            }
        }
        if (changed) {
            notifyState();
        }
    }

    private JSONArray serializeTeamRounds() {
        JSONArray arr = new JSONArray();
        arr.put(teamRounds[0]);
        arr.put(teamRounds[1]);
        return arr;
    }

    private JSONArray serializePlayersLocked() throws JSONException {
        JSONArray arr = new JSONArray();
        for (RoomPlayer p : players.values()) {
            arr.put(p.toJson(hostId));
        }
        return arr;
    }

    private JSONArray serializeBlocksLocked() throws JSONException {
        JSONArray arr = new JSONArray();
        for (DestructibleBlock b : blocks.values()) {
            arr.put(b.toJson());
        }
        return arr;
    }

    private JSONArray serializePowerupsLocked() throws JSONException {
        JSONArray arr = new JSONArray();
        for (PowerUpItem pu : powerups.values()) {
            if (pu.active) arr.put(pu.toJson());
        }
        return arr;
    }

    private void broadcastLocked(String text, String excludeId) {
        Iterator<RoomPlayer> it = players.values().iterator();
        while (it.hasNext()) {
            RoomPlayer p = it.next();
            if (excludeId != null && excludeId.equals(p.id)) continue;
            p.session.sendText(text);
        }
    }

    private void sendError(ClientSession session, String message) {
        try {
            JSONObject err = new JSONObject();
            err.put("type", "room:error");
            err.put("message", message);
            session.sendText(err.toString());
        } catch (JSONException ignored) {
            // ignore
        }
    }

    private static boolean performHandshake(InputStream in, OutputStream out) throws IOException {
        ByteArrayOutputStream headerBuf = new ByteArrayOutputStream();
        int matched = 0;
        while (headerBuf.size() < MAX_HTTP_HEADER_BYTES) {
            int b = in.read();
            if (b == -1) return false;
            headerBuf.write(b);
            if ((matched == 0 || matched == 2) && b == '\r') {
                matched++;
            } else if ((matched == 1 || matched == 3) && b == '\n') {
                matched++;
                if (matched == 4) break;
            } else {
                matched = (b == '\r') ? 1 : 0;
            }
        }
        if (matched != 4) return false;

        String headers = headerBuf.toString(StandardCharsets.UTF_8.name());
        String wsKey = null;
        for (String line : headers.split("\r\n")) {
            int colon = line.indexOf(':');
            if (colon > 0) {
                String name = line.substring(0, colon).trim();
                if ("Sec-WebSocket-Key".equalsIgnoreCase(name)) {
                    wsKey = line.substring(colon + 1).trim();
                    break;
                }
            }
        }
        if (wsKey == null || wsKey.isEmpty()) {
            String resp = "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK";
            out.write(resp.getBytes(StandardCharsets.UTF_8));
            out.flush();
            return false;
        }

        try {
            MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
            byte[] hash = sha1.digest((wsKey + WS_GUID).getBytes(StandardCharsets.UTF_8));
            String accept = Base64.encodeToString(hash, Base64.NO_WRAP);
            String response =
                "HTTP/1.1 101 Switching Protocols\r\n" +
                "Upgrade: websocket\r\n" +
                "Connection: Upgrade\r\n" +
                "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            out.write(response.getBytes(StandardCharsets.UTF_8));
            out.flush();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static void writeFrame(OutputStream out, int opcode, byte[] payload) throws IOException {
        int len = payload.length;
        out.write(0x80 | (opcode & 0x0F));
        if (len < 126) {
            out.write(len);
        } else if (len <= 65535) {
            out.write(126);
            out.write((len >> 8) & 0xFF);
            out.write(len & 0xFF);
        } else {
            out.write(127);
            out.write(0);
            out.write(0);
            out.write(0);
            out.write(0);
            out.write((len >> 24) & 0xFF);
            out.write((len >> 16) & 0xFF);
            out.write((len >> 8) & 0xFF);
            out.write(len & 0xFF);
        }
        out.write(payload);
        out.flush();
    }

    private static void readFully(InputStream in, byte[] buf, int off, int len) throws IOException {
        int total = 0;
        while (total < len) {
            int n = in.read(buf, off + total, len - total);
            if (n < 0) throw new EOFException();
            total += n;
        }
    }

    private static double groundHeightAt(double x, double z, String arenaId) {
        double dist = Math.hypot(x, z);
        if ("foundry".equals(arenaId)) {
            if (dist < 6.4) return 0.65;
            if (dist < 7.8) {
                double t = (dist - 6.4) / 1.4;
                double s = t * t * (3.0 - 2.0 * t);
                return 0.65 * (1.0 - s) + 0.22 * s;
            }
            if (dist > 17.8) return 0.72;
            if (dist > 16.4) {
                double t = (dist - 16.4) / 1.4;
                return 0.22 + 0.5 * (t * t * (3.0 - 2.0 * t));
            }
            if (Math.abs(x) < 3.4 || Math.abs(z) < 3.4) return 0.24;
            return 0.0;
        }
        if ("glacier".equals(arenaId)) {
            if (dist < 8.4) return 0.18;
            if (Math.abs(x) > 11.2 && Math.abs(x) < 17.6 && Math.abs(z) < 10.2) {
                double edgeX = Math.min(Math.abs(x) - 11.2, 17.6 - Math.abs(x));
                double edgeZ = 10.2 - Math.abs(z);
                double blend = Math.max(0.0, Math.min(1.0, Math.min(edgeX, edgeZ) / 1.4));
                return 0.78 * (blend * blend * (3.0 - 2.0 * blend));
            }
            if (dist > 18.2) return 0.44;
            if (dist > 16.8) {
                double t = (dist - 16.8) / 1.4;
                return 0.44 * (t * t * (3.0 - 2.0 * t));
            }
            return 0.0;
        }

        if (dist < INNER_DAIS_RADIUS - 0.8) return 0.32;
        if (dist < INNER_DAIS_RADIUS + 0.6) {
            double t = (dist - (INNER_DAIS_RADIUS - 0.8)) / 1.4;
            return 0.32 * (1.0 - t * t * (3.0 - 2.0 * t));
        }
        if (dist > OUTER_RING_INNER + 0.9) return 0.52;
        if (dist > OUTER_RING_INNER - 0.5) {
            double t = (dist - (OUTER_RING_INNER - 0.5)) / 1.4;
            return 0.52 * (t * t * (3.0 - 2.0 * t));
        }
        return 0.0;
    }

    private static double[][] getArenaRelicPads(String arenaId) {
        if ("foundry".equals(arenaId)) {
            return new double[][] { { 0, 0 }, { -11.5, -11.5 }, { 11.5, 11.5 }, { -11.5, 11.5 } };
        }
        if ("glacier".equals(arenaId)) {
            return new double[][] { { 0, 0 }, { -14.2, 0 }, { 14.2, 0 }, { 0, 11.5 } };
        }
        return new double[][] { { 0, 0 }, { -9.4, 0 }, { 9.4, 0 }, { 0, -10.5 } };
    }

    private static List<DestructibleBlock> createInitialArenaBlocks(String arenaId) {
        List<DestructibleBlock> list = new ArrayList<>(36);

        if ("foundry".equals(arenaId)) {
            double[][] corners = { { -9.5, 9.5 }, { 9.5, 9.5 }, { -9.5, -9.5 }, { 9.5, -9.5 } };
            for (int i = 0; i < corners.length; i++) {
                double px = corners[i][0];
                double pz = corners[i][1];
                double baseY = groundHeightAt(px, pz, arenaId);
                for (int s = 0; s < 3; s++) {
                    list.add(new DestructibleBlock("f-pillar-" + i + "-" + s, "pillar",
                        px, baseY + s * 2.05, pz, 2.1, 2.05, 2.1, Math.PI / 4.0, 105, 105, false));
                }
            }
            double[][] walls = {
                { -4.2, 13.0, 0.15 }, { 4.2, 13.0, -0.15 },
                { -4.2, -13.0, -0.15 }, { 4.2, -13.0, 0.15 },
                { -13.0, 4.2, Math.PI / 2.0 - 0.15 }, { -13.0, -4.2, Math.PI / 2.0 + 0.15 },
                { 13.0, 4.2, Math.PI / 2.0 + 0.15 }, { 13.0, -4.2, Math.PI / 2.0 - 0.15 }
            };
            for (int i = 0; i < walls.length; i++) {
                double baseY = groundHeightAt(walls[i][0], walls[i][1], arenaId);
                for (int s = 0; s < 2; s++) {
                    list.add(new DestructibleBlock("f-wall-" + i + "-" + s, "wall",
                        walls[i][0], baseY + s * 1.45, walls[i][1], 3.1, 1.45, 1.05, walls[i][2], 85, 85, false));
                }
            }
            double[][] obs = { { -15.2, 10.8 }, { 15.2, 10.8 }, { -15.2, -10.8 }, { 15.2, -10.8 } };
            for (int i = 0; i < obs.length; i++) {
                double baseY = groundHeightAt(obs[i][0], obs[i][1], arenaId);
                list.add(new DestructibleBlock("f-obelisk-" + i, "obelisk",
                    obs[i][0], baseY, obs[i][1], 1.5, 3.9, 1.5, Math.PI / 4.0, 70, 70, false));
            }
            double[][] paras = {
                { 0, 5.2, 0 }, { 0, -5.2, 0 }, { 5.2, 0, Math.PI / 2.0 }, { -5.2, 0, Math.PI / 2.0 }
            };
            for (int i = 0; i < paras.length; i++) {
                double baseY = groundHeightAt(paras[i][0], paras[i][1], arenaId);
                list.add(new DestructibleBlock("f-parapet-" + i, "parapet",
                    paras[i][0], baseY, paras[i][1], 3.4, 1.3, 0.95, paras[i][2], 90, 90, false));
            }
            return list;
        }

        if ("glacier".equals(arenaId)) {
            for (int i = 0; i < 8; i++) {
                double angle = (i * Math.PI) / 4.0 + Math.PI / 8.0;
                double px = Math.cos(angle) * 10.4;
                double pz = Math.sin(angle) * 10.4;
                double baseY = groundHeightAt(px, pz, arenaId);
                for (int s = 0; s < 2; s++) {
                    list.add(new DestructibleBlock("g-pillar-" + i + "-" + s, "pillar",
                        px, baseY + s * 2.15, pz, 1.65, 2.15, 1.65, angle, 72, 72, false));
                }
            }
            double[][] walls = {
                { -13.8, 5.8, Math.PI / 2.0 - 0.2 }, { -13.8, -5.8, Math.PI / 2.0 + 0.2 },
                { 13.8, 5.8, Math.PI / 2.0 + 0.2 }, { 13.8, -5.8, Math.PI / 2.0 - 0.2 }
            };
            for (int i = 0; i < walls.length; i++) {
                double baseY = groundHeightAt(walls[i][0], walls[i][1], arenaId);
                for (int s = 0; s < 2; s++) {
                    list.add(new DestructibleBlock("g-wall-" + i + "-" + s, "wall",
                        walls[i][0], baseY + s * 1.4, walls[i][1], 3.6, 1.4, 0.9, walls[i][2], 68, 68, false));
                }
            }
            double[][] obs = { { -11.8, 13.2 }, { 11.8, 13.2 }, { -11.8, -13.2 }, { 11.8, -13.2 } };
            for (int i = 0; i < obs.length; i++) {
                double baseY = groundHeightAt(obs[i][0], obs[i][1], arenaId);
                list.add(new DestructibleBlock("g-obelisk-" + i, "obelisk",
                    obs[i][0], baseY, obs[i][1], 1.45, 4.1, 1.45, Math.PI / 4.0, 60, 60, false));
            }
            double[][] paras = {
                { -4.4, 4.4, -Math.PI / 4.0 }, { 4.4, 4.4, Math.PI / 4.0 },
                { -4.4, -4.4, Math.PI / 4.0 }, { 4.4, -4.4, -Math.PI / 4.0 }
            };
            for (int i = 0; i < paras.length; i++) {
                double baseY = groundHeightAt(paras[i][0], paras[i][1], arenaId);
                list.add(new DestructibleBlock("g-parapet-" + i, "parapet",
                    paras[i][0], baseY, paras[i][1], 3.2, 1.3, 0.85, paras[i][2], 70, 70, false));
            }
            return list;
        }

        // Default: Sky Sanctum
        double pillarRingRadius = 11.8;
        for (int i = 0; i < 6; i++) {
            double angle = (i * Math.PI) / 3.0 + Math.PI / 6.0;
            double px = Math.cos(angle) * pillarRingRadius;
            double pz = Math.sin(angle) * pillarRingRadius;
            double baseY = groundHeightAt(px, pz, arenaId);
            double segH = 1.9;
            for (int s = 0; s < 3; s++) {
                list.add(new DestructibleBlock("pillar-" + i + "-" + s, "pillar",
                    px, baseY + s * segH, pz, 1.85, segH, 1.85, angle, 90, 90, false));
            }
        }
        double[][] walls = {
            { -6.2, 12.2, 0.25 }, { 6.2, 12.2, -0.25 },
            { -6.2, -12.2, -0.25 }, { 6.2, -12.2, 0.25 },
            { -13.5, 0.0, Math.PI / 2.0 }, { 13.5, 0.0, Math.PI / 2.0 }
        };
        for (int idx = 0; idx < walls.length; idx++) {
            double baseY = groundHeightAt(walls[idx][0], walls[idx][1], arenaId);
            for (int s = 0; s < 2; s++) {
                list.add(new DestructibleBlock("wall-" + idx + "-" + s, "wall",
                    walls[idx][0], baseY + s * 1.45, walls[idx][1], 3.4, 1.45, 1.0, walls[idx][2], 75, 75, false));
            }
        }
        double[][] obelisks = { { -15.5, 9.0 }, { 15.5, 9.0 }, { -15.5, -9.0 }, { 15.5, -9.0 } };
        for (int idx = 0; idx < obelisks.length; idx++) {
            double baseY = groundHeightAt(obelisks[idx][0], obelisks[idx][1], arenaId);
            list.add(new DestructibleBlock("obelisk-" + idx, "obelisk",
                obelisks[idx][0], baseY, obelisks[idx][1], 1.45, 3.8, 1.45, Math.PI / 4.0, 65, 65, false));
        }
        double[][] parapets = { { 0.0, 5.4, 0.0 }, { 0.0, -5.4, 0.0 } };
        for (int idx = 0; idx < parapets.length; idx++) {
            double baseY = groundHeightAt(parapets[idx][0], parapets[idx][1], arenaId);
            list.add(new DestructibleBlock("parapet-" + idx, "parapet",
                parapets[idx][0], baseY, parapets[idx][1], 4.4, 1.35, 0.95, parapets[idx][2], 85, 85, false));
        }
        return list;
    }

    private static String sanitizeArenaId(String raw) {
        if ("foundry".equals(raw) || "glacier".equals(raw) || "sanctum".equals(raw)) {
            return raw;
        }
        return "sanctum";
    }

    private static String sanitizeLanMode(String raw) {
        return "teams".equals(raw) ? "teams" : "ffa";
    }

    private static String sanitizeName(String raw) {
        if (raw == null) return "Archmage";
        String cleaned = raw.trim().replaceAll("[\\r\\n\\t]", "");
        if (cleaned.length() > 18) cleaned = cleaned.substring(0, 18);
        return cleaned.isEmpty() ? "Archmage" : cleaned;
    }

    private String sanitizeRoomCode(String raw) {
        if (raw != null) {
            String cleaned = raw.trim().toUpperCase(Locale.US).replaceAll("[^A-Z0-9]", "");
            if (cleaned.length() >= 4) return cleaned.substring(0, 4);
        }
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder(4);
        for (int i = 0; i < 4; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        return sb.toString();
    }

    private static double clamp(double v, double min, double max) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return min;
        return Math.max(min, Math.min(max, v));
    }

    private static double finiteOr(double v, double fallback) {
        return (Double.isNaN(v) || Double.isInfinite(v)) ? fallback : v;
    }
}
