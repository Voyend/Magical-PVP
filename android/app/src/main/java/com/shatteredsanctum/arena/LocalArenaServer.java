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
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JDK embedded RFC 6455 WebSocket Arena Server for 100% offline local Wi-Fi PvP.
 * Implements the exact room, physics-block, combat, parry, and round protocol used by SanctumEngine.
 */
public class LocalArenaServer {
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int ROUNDS_TO_WIN = 3;
    private static final int MAX_CLIENTS = 8;
    private static final int MAX_HTTP_HEADER_BYTES = 8192;
    private static final int MAX_FRAME_PAYLOAD_BYTES = 65536;
    private static final double INNER_DAIS_RADIUS = 8.5;
    private static final double OUTER_RING_INNER = 17.5;
    private static final double[][] SPAWN_POINTS = {
        { 0.0, 18.5, 0.0 },
        { 0.0, -18.5, Math.PI }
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

    private static class RoomPlayer {
        final String id;
        final String name;
        final int slotIndex;
        final ClientSession session;
        double x;
        double y;
        double z;
        double yaw;
        double pitch;
        double hp = 100;
        final double maxHp = 100;
        boolean warding = false;
        double charging = 0;
        String activeRune = "ignis";
        int roundsWon = 0;

        RoomPlayer(String id, String name, int slotIndex, ClientSession session) {
            this.id = id;
            this.name = name;
            this.slotIndex = slotIndex;
            this.session = session;
            this.x = SPAWN_POINTS[slotIndex][0];
            this.y = 0.52;
            this.z = SPAWN_POINTS[slotIndex][1];
            this.yaw = SPAWN_POINTS[slotIndex][2];
            this.pitch = 0;
        }

        JSONObject toJson() throws JSONException {
            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("name", name);
            obj.put("slotIndex", slotIndex);
            obj.put("x", x);
            obj.put("y", y);
            obj.put("z", z);
            obj.put("yaw", yaw);
            obj.put("pitch", pitch);
            obj.put("hp", hp);
            obj.put("maxHp", maxHp);
            obj.put("warding", warding);
            obj.put("charging", charging);
            obj.put("activeRune", activeRune);
            obj.put("roundsWon", roundsWon);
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
                        break; // close frame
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
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> roundResetFuture;
    private final Random random = new Random();

    private String roomCode;
    private String hostName;
    private int roundNumber = 1;
    private RoomStateListener stateListener;

    public int start(int preferredPort, String hostName, String roomCode, RoomStateListener listener) throws IOException {
        stop();
        this.hostName = sanitizeName(hostName);
        this.roomCode = sanitizeRoomCode(roomCode);
        this.stateListener = listener;
        this.roundNumber = 1;

        synchronized (roomLock) {
            players.clear();
            blocks.clear();
            for (DestructibleBlock b : createInitialArenaBlocks()) {
                blocks.put(b.id, b);
            }
        }

        ServerSocket ss = new ServerSocket();
        ss.setReuseAddress(true);
        try {
            ss.bind(new InetSocketAddress("0.0.0.0", preferredPort));
        } catch (IOException e) {
            // Fallback to ephemeral port if preferred port is busy
            ss.bind(new InetSocketAddress("0.0.0.0", 0));
        }
        this.serverSocket = ss;
        this.boundPort = ss.getLocalPort();
        this.running = true;

        acceptThread = new Thread(this::acceptLoop, "SanctumLocalWsAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();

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
            players.clear();
            blocks.clear();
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
                    if (players.size() >= 2) {
                        sendError(session, "Sanctum room \"" + roomCode + "\" is full (2/2).");
                        return;
                    }
                } else {
                    // Host connects to own local server
                    this.hostName = playerName;
                    if (players.size() >= 2) {
                        sendError(session, "Room is full (2/2).");
                        return;
                    }
                }

                // Remove existing player on same session if re-joining
                if (session.player != null) {
                    players.remove(session.player.id);
                    session.player = null;
                }

                boolean slot0Taken = false;
                for (RoomPlayer p : players.values()) {
                    if (p.slotIndex == 0) {
                        slot0Taken = true;
                        break;
                    }
                }
                int slotIndex = slot0Taken ? 1 : 0;
                String playerId = "wiz_" + Integer.toString(100000 + random.nextInt(899999), 36);
                RoomPlayer newPlayer = new RoomPlayer(playerId, playerName, slotIndex, session);
                players.put(playerId, newPlayer);
                session.player = newPlayer;

                try {
                    JSONObject joined = new JSONObject();
                    joined.put("type", "room:joined");
                    joined.put("code", roomCode);
                    joined.put("selfId", playerId);
                    joined.put("slotIndex", slotIndex);
                    joined.put("roundNumber", roundNumber);
                    joined.put("players", serializePlayersLocked());
                    joined.put("blocks", serializeBlocksLocked());
                    session.sendText(joined.toString());

                    JSONObject announce = new JSONObject();
                    announce.put("type", "player:joined");
                    announce.put("player", newPlayer.toJson());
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

            if ("player:state".equals(type)) {
                current.x = finiteOr(msg.optDouble("x", current.x), current.x);
                current.y = finiteOr(msg.optDouble("y", current.y), current.y);
                current.z = finiteOr(msg.optDouble("z", current.z), current.z);
                current.yaw = finiteOr(msg.optDouble("yaw", current.yaw), current.yaw);
                current.pitch = finiteOr(msg.optDouble("pitch", current.pitch), current.pitch);
                current.warding = msg.optBoolean("warding", false);
                current.charging = finiteOr(msg.optDouble("charging", 0), 0);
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
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "spell:cast");
                    outMsg.put("ownerId", current.id);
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

            if ("spell:parry".equals(type)) {
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "spell:parry");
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

            if ("block:damage".equals(type)) {
                String blockId = msg.optString("blockId", "");
                double dmg = clamp(msg.optDouble("damage", 0), 0, 250);
                DestructibleBlock block = blocks.get(blockId);
                if (block == null || block.destroyed) return;
                block.hp = Math.max(0, block.hp - dmg);
                if (block.hp <= 0) {
                    block.destroyed = true;
                }
                try {
                    JSONObject outMsg = new JSONObject();
                    outMsg.put("type", "block:update");
                    outMsg.put("blockId", block.id);
                    outMsg.put("hp", block.hp);
                    outMsg.put("destroyed", block.destroyed);
                    outMsg.put("impactPoint", msg.opt("impactPoint"));
                    outMsg.put("rune", msg.opt("rune"));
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
                    bp.optString("kind", "conjured"),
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

            if ("player:hit".equals(type)) {
                String targetId = msg.optString("targetId", "");
                double dmg = clamp(msg.optDouble("damage", 0), 0, 90);
                RoomPlayer target = players.get(targetId);
                if (target == null || target.hp <= 0) return;

                target.hp = Math.max(0, target.hp - dmg);
                try {
                    JSONObject hpMsg = new JSONObject();
                    hpMsg.put("type", "player:hp");
                    hpMsg.put("targetId", target.id);
                    hpMsg.put("attackerId", current.id);
                    hpMsg.put("hp", target.hp);
                    hpMsg.put("damage", dmg);
                    hpMsg.put("spellName", msg.opt("spellName"));
                    hpMsg.put("knockback", msg.opt("knockback"));
                    broadcastLocked(hpMsg.toString(), null);
                } catch (JSONException ignored) {
                    // ignore
                }

                if (target.hp <= 0) {
                    RoomPlayer winner = !current.id.equals(target.id) ? current : null;
                    if (winner == null) {
                        for (RoomPlayer p : players.values()) {
                            if (!p.id.equals(target.id)) {
                                winner = p;
                                break;
                            }
                        }
                    }
                    if (winner != null) {
                        winner.roundsWon += 1;
                    }
                    final boolean matchOver = winner != null && winner.roundsWon >= ROUNDS_TO_WIN;
                    try {
                        JSONArray scores = new JSONArray();
                        for (RoomPlayer p : players.values()) {
                            JSONObject s = new JSONObject();
                            s.put("id", p.id);
                            s.put("roundsWon", p.roundsWon);
                            scores.put(s);
                        }
                        JSONObject overMsg = new JSONObject();
                        overMsg.put("type", "round:over");
                        overMsg.put("winnerId", winner != null ? winner.id : JSONObject.NULL);
                        overMsg.put("loserId", target.id);
                        overMsg.put("matchOver", matchOver);
                        overMsg.put("scores", scores);
                        broadcastLocked(overMsg.toString(), null);
                    } catch (JSONException ignored) {
                        // ignore
                    }

                    if (roundResetFuture != null) {
                        roundResetFuture.cancel(false);
                    }
                    long delayMs = matchOver ? 5500L : 3200L;
                    roundResetFuture = scheduler.schedule(() -> {
                        if (running) {
                            resetRound(matchOver);
                        }
                    }, delayMs, TimeUnit.MILLISECONDS);
                }
                return;
            }

            if ("room:rematch".equals(type)) {
                resetRoundLocked(true);
                notifyState();
            }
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
        if (resetScores) {
            roundNumber = 1;
        } else {
            roundNumber += 1;
        }
        blocks.clear();
        for (DestructibleBlock b : createInitialArenaBlocks()) {
            blocks.put(b.id, b);
        }
        for (RoomPlayer p : players.values()) {
            double[] sp = SPAWN_POINTS[p.slotIndex];
            p.x = sp[0];
            p.y = 0.52;
            p.z = sp[1];
            p.yaw = sp[2];
            p.pitch = 0;
            p.hp = p.maxHp;
            p.warding = false;
            p.charging = 0;
            if (resetScores) {
                p.roundsWon = 0;
            }
        }
        try {
            JSONObject startMsg = new JSONObject();
            startMsg.put("type", "round:start");
            startMsg.put("roundNumber", roundNumber);
            startMsg.put("players", serializePlayersLocked());
            startMsg.put("blocks", serializeBlocksLocked());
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
                try {
                    JSONObject leftMsg = new JSONObject();
                    leftMsg.put("type", "player:left");
                    leftMsg.put("id", p.id);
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

    private JSONArray serializePlayersLocked() throws JSONException {
        JSONArray arr = new JSONArray();
        for (RoomPlayer p : players.values()) {
            arr.put(p.toJson());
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

    private static double groundHeightAt(double x, double z) {
        double dist = Math.hypot(x, z);
        if (dist < INNER_DAIS_RADIUS - 0.8) {
            return 0.32;
        }
        if (dist < INNER_DAIS_RADIUS + 0.6) {
            double t = (dist - (INNER_DAIS_RADIUS - 0.8)) / 1.4;
            return 0.32 * (1.0 - t * t * (3.0 - 2.0 * t));
        }
        if (dist > OUTER_RING_INNER + 0.9) {
            return 0.52;
        }
        if (dist > OUTER_RING_INNER - 0.5) {
            double t = (dist - (OUTER_RING_INNER - 0.5)) / 1.4;
            return 0.52 * (t * t * (3.0 - 2.0 * t));
        }
        return 0.0;
    }

    private static List<DestructibleBlock> createInitialArenaBlocks() {
        List<DestructibleBlock> list = new ArrayList<>(36);

        // 1. Six ancient fluted columns (3 stacked segments each = 18 blocks)
        double pillarRingRadius = 11.8;
        for (int i = 0; i < 6; i++) {
            double angle = (i * Math.PI) / 3.0 + Math.PI / 6.0;
            double px = Math.cos(angle) * pillarRingRadius;
            double pz = Math.sin(angle) * pillarRingRadius;
            double baseY = groundHeightAt(px, pz);
            double segH = 1.9;
            for (int s = 0; s < 3; s++) {
                list.add(new DestructibleBlock(
                    "pillar-" + i + "-" + s,
                    "pillar",
                    px, baseY + s * segH, pz,
                    1.85, segH, 1.85, angle,
                    90, 90, false
                ));
            }
        }

        // 2. Six carved stone cover walls (2 stacked segments each = 12 blocks)
        double[][] walls = {
            { -6.2, 12.2, 0.25 },
            { 6.2, 12.2, -0.25 },
            { -6.2, -12.2, -0.25 },
            { 6.2, -12.2, 0.25 },
            { -13.5, 0.0, Math.PI / 2.0 },
            { 13.5, 0.0, Math.PI / 2.0 }
        };
        for (int idx = 0; idx < walls.length; idx++) {
            double wx = walls[idx][0];
            double wz = walls[idx][1];
            double rotY = walls[idx][2];
            double baseY = groundHeightAt(wx, wz);
            for (int s = 0; s < 2; s++) {
                list.add(new DestructibleBlock(
                    "wall-" + idx + "-" + s,
                    "wall",
                    wx, baseY + s * 1.45, wz,
                    3.4, 1.45, 1.0, rotY,
                    75, 75, false
                ));
            }
        }

        // 3. Four glowing Mana Obelisks
        double[][] obelisks = {
            { -15.5, 9.0 },
            { 15.5, 9.0 },
            { -15.5, -9.0 },
            { 15.5, -9.0 }
        };
        for (int idx = 0; idx < obelisks.length; idx++) {
            double ox = obelisks[idx][0];
            double oz = obelisks[idx][1];
            double baseY = groundHeightAt(ox, oz);
            list.add(new DestructibleBlock(
                "obelisk-" + idx,
                "obelisk",
                ox, baseY, oz,
                1.45, 3.8, 1.45, Math.PI / 4.0,
                65, 65, false
            ));
        }

        // 4. Two central dais parapets
        double[][] parapets = {
            { 0.0, 5.4, 0.0 },
            { 0.0, -5.4, 0.0 }
        };
        for (int idx = 0; idx < parapets.length; idx++) {
            double px = parapets[idx][0];
            double pz = parapets[idx][1];
            double baseY = groundHeightAt(px, pz);
            list.add(new DestructibleBlock(
                "parapet-" + idx,
                "parapet",
                px, baseY, pz,
                4.4, 1.35, 0.95, parapets[idx][2],
                85, 85, false
            ));
        }

        return list;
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
