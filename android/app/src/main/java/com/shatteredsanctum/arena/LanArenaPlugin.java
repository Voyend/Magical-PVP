package com.shatteredsanctum.arena;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Capacitor Native Plugin for Offline 4-Player Wi-Fi PvP & Native Android Haptics:
 * - Hosts an embedded LocalArenaServer on TCP port 38420 and broadcasts UDP discovery beacons on port 41234.
 * - Listens for UDP beacons from other hosts on the same Wi-Fi network / hotspot (zero internet required).
 * - Triggers native Android tactile haptic feedback patterns for combat feel.
 */
@CapacitorPlugin(name = "LanArena")
public class LanArenaPlugin extends Plugin {
    private static final int UDP_DISCOVERY_PORT = 41234;
    private static final int DEFAULT_WS_PORT = 38420;
    private static final String BEACON_MAGIC = "SANCTUM_LAN_V1";
    private static final long HOST_TTL_MS = 5500L;
    private static final int MAX_TRACKED_HOSTS = 32;
    private static final Pattern IPV4_PATTERN =
        Pattern.compile("^((25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(25[0-5]|2[0-4]\\d|[01]?\\d\\d?)$");

    private static class DiscoveredHost {
        final String key;
        String ip;
        int port;
        String hostName;
        String roomCode;
        String arenaId;
        String lanMode;
        boolean eventsEnabled;
        int players;
        int maxPlayers;
        int roundNumber;
        long lastSeenMs;

        DiscoveredHost(String key) {
            this.key = key;
        }

        JSObject toJSObject() {
            JSObject obj = new JSObject();
            obj.put("id", key);
            obj.put("ip", ip);
            obj.put("port", port);
            obj.put("hostName", hostName);
            obj.put("roomCode", roomCode);
            obj.put("arenaId", arenaId);
            obj.put("lanMode", lanMode);
            obj.put("eventsEnabled", eventsEnabled);
            obj.put("players", players);
            obj.put("maxPlayers", maxPlayers);
            obj.put("roundNumber", roundNumber);
            obj.put("lastSeenMs", lastSeenMs);
            return obj;
        }
    }

    private final LocalArenaServer arenaServer = new LocalArenaServer();
    private final Map<String, DiscoveredHost> discoveredHosts = new ConcurrentHashMap<>();

    private volatile boolean broadcasting = false;
    private Thread broadcastThread;

    private volatile boolean discovering = false;
    private DatagramSocket discoverySocket;
    private Thread discoveryThread;

    private WifiManager.MulticastLock multicastLock;

    @PluginMethod
    public void getLocalIp(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ip", resolveLocalWifiIp());
        call.resolve(ret);
    }

    @PluginMethod
    public void startHosting(PluginCall call) {
        String hostName = call.getString("hostName", "Archmage");
        String roomCode = call.getString("roomCode", "");
        String arenaId = call.getString("arenaId", "sanctum");
        String lanMode = call.getString("lanMode", "ffa");
        boolean eventsEnabled = Boolean.TRUE.equals(call.getBoolean("eventsEnabled", true));
        int preferredPort = call.getInt("port", DEFAULT_WS_PORT);

        try {
            int boundPort = arenaServer.start(
                preferredPort,
                hostName,
                roomCode,
                arenaId,
                lanMode,
                eventsEnabled,
                (code, name, count, round) -> {
                    // Beacon thread reads live values from arenaServer automatically
                }
            );
            String localIp = resolveLocalWifiIp();
            startUdpBroadcastLoop();

            JSObject ret = new JSObject();
            ret.put("ip", localIp);
            ret.put("port", boundPort);
            ret.put("roomCode", arenaServer.getRoomCode());
            ret.put("wsUrl", "ws://127.0.0.1:" + boundPort + "/ws");
            ret.put("shareUrl", "http://" + localIp + ":" + boundPort);
            call.resolve(ret);
        } catch (IOException e) {
            call.reject("Failed to start local Wi-Fi arena server: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stopHosting(PluginCall call) {
        stopHostingInternal();
        call.resolve();
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        startDiscoveryInternal();
        JSObject ret = new JSObject();
        ret.put("localIp", resolveLocalWifiIp());
        ret.put("hosts", buildHostsArray());
        call.resolve(ret);
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        stopDiscoveryInternal();
        call.resolve();
    }

    @PluginMethod
    public void getDiscoveredHosts(PluginCall call) {
        pruneStaleHosts();
        JSObject ret = new JSObject();
        ret.put("localIp", resolveLocalWifiIp());
        ret.put("hosts", buildHostsArray());
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    @PluginMethod
    public void vibrate(PluginCall call) {
        String pattern = call.getString("pattern", "cast");
        try {
            Context ctx = getContext();
            if (ctx != null) {
                Vibrator vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
                if (vib != null && vib.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        if ("parry".equals(pattern)) {
                            vib.vibrate(VibrationEffect.createWaveform(new long[] { 0, 24, 30, 42 }, new int[] { 0, 210, 0, 255 }, -1));
                        } else if ("damage".equals(pattern)) {
                            vib.vibrate(VibrationEffect.createWaveform(new long[] { 0, 34, 24, 34 }, new int[] { 0, 220, 0, 180 }, -1));
                        } else if ("pickup".equals(pattern)) {
                            vib.vibrate(VibrationEffect.createWaveform(new long[] { 0, 18, 22, 26 }, new int[] { 0, 150, 0, 220 }, -1));
                        } else if ("quake".equals(pattern)) {
                            vib.vibrate(VibrationEffect.createWaveform(new long[] { 0, 45, 32, 50 }, new int[] { 0, 190, 0, 230 }, -1));
                        } else if ("hit".equals(pattern)) {
                            vib.vibrate(VibrationEffect.createOneShot(24, 200));
                        } else {
                            vib.vibrate(VibrationEffect.createOneShot(15, 140));
                        }
                    } else {
                        long ms = "parry".equals(pattern) ? 55 : "damage".equals(pattern) ? 45 : "quake".equals(pattern) ? 65 : 18;
                        vib.vibrate(ms);
                    }
                }
            }
        } catch (Exception ignored) {
            // ignore on devices without vibration permission/hardware
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        stopHostingInternal();
        stopDiscoveryInternal();
        releaseMulticastLock();
        super.handleOnDestroy();
    }

    private synchronized void startUdpBroadcastLoop() {
        stopUdpBroadcastLoop();
        broadcasting = true;
        broadcastThread = new Thread(() -> {
            DatagramSocket sock = null;
            try {
                sock = new DatagramSocket();
                sock.setBroadcast(true);
                while (broadcasting && arenaServer.isRunning()) {
                    String ip = resolveLocalWifiIp();
                    int port = arenaServer.getPort();
                    if (port > 0) {
                        JSONObject beacon = new JSONObject();
                        beacon.put("magic", BEACON_MAGIC);
                        beacon.put("hostName", arenaServer.getHostName());
                        beacon.put("roomCode", arenaServer.getRoomCode());
                        beacon.put("arenaId", arenaServer.getArenaId());
                        beacon.put("lanMode", arenaServer.getLanMode());
                        beacon.put("eventsEnabled", arenaServer.isEventsEnabled());
                        beacon.put("ip", ip);
                        beacon.put("port", port);
                        beacon.put("players", Math.max(1, arenaServer.getPlayerCount()));
                        beacon.put("maxPlayers", LocalArenaServer.MAX_PLAYERS);
                        beacon.put("roundNumber", arenaServer.getRoundNumber());

                        byte[] data = beacon.toString().getBytes(StandardCharsets.UTF_8);
                        List<InetAddress> targets = collectBroadcastAddresses();
                        for (InetAddress target : targets) {
                            try {
                                DatagramPacket pkt = new DatagramPacket(data, data.length, target, UDP_DISCOVERY_PORT);
                                sock.send(pkt);
                            } catch (IOException ignored) {
                                // interface may not allow broadcast
                            }
                        }
                    }
                    try {
                        Thread.sleep(900L);
                    } catch (InterruptedException ie) {
                        break;
                    }
                }
            } catch (Exception ignored) {
                // ignore
            } finally {
                if (sock != null) {
                    sock.close();
                }
            }
        }, "SanctumUdpAnnouncer");
        broadcastThread.setDaemon(true);
        broadcastThread.start();
    }

    private synchronized void stopUdpBroadcastLoop() {
        broadcasting = false;
        if (broadcastThread != null) {
            broadcastThread.interrupt();
            broadcastThread = null;
        }
    }

    private synchronized void stopHostingInternal() {
        stopUdpBroadcastLoop();
        arenaServer.stop();
    }

    private synchronized void startDiscoveryInternal() {
        if (discovering) return;
        discovering = true;
        acquireMulticastLock();

        discoveryThread = new Thread(() -> {
            try {
                DatagramSocket sock = new DatagramSocket(null);
                sock.setReuseAddress(true);
                sock.setBroadcast(true);
                sock.bind(new InetSocketAddress(UDP_DISCOVERY_PORT));
                sock.setSoTimeout(1500);
                discoverySocket = sock;

                byte[] buf = new byte[1024];
                while (discovering) {
                    DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                    try {
                        sock.receive(pkt);
                        handleBeaconPacket(pkt);
                    } catch (SocketTimeoutException timeout) {
                        if (pruneStaleHosts()) {
                            emitHostsUpdated();
                        }
                    }
                }
            } catch (Exception ignored) {
                // socket closed or port unavailable
            } finally {
                DatagramSocket s = discoverySocket;
                discoverySocket = null;
                if (s != null) {
                    s.close();
                }
                discovering = false;
            }
        }, "SanctumUdpDiscovery");
        discoveryThread.setDaemon(true);
        discoveryThread.start();
    }

    private synchronized void stopDiscoveryInternal() {
        discovering = false;
        if (discoverySocket != null) {
            discoverySocket.close();
            discoverySocket = null;
        }
        if (discoveryThread != null) {
            discoveryThread.interrupt();
            discoveryThread = null;
        }
        discoveredHosts.clear();
        releaseMulticastLock();
    }

    private void handleBeaconPacket(DatagramPacket pkt) {
        int len = Math.min(pkt.getLength(), 1024);
        if (len <= 0) return;

        String raw = new String(pkt.getData(), pkt.getOffset(), len, StandardCharsets.UTF_8);
        try {
            JSONObject obj = new JSONObject(raw);
            if (!BEACON_MAGIC.equals(obj.optString("magic", ""))) {
                return;
            }

            String senderIp = pkt.getAddress() != null ? pkt.getAddress().getHostAddress() : "";
            String announcedIp = obj.optString("ip", "").trim();
            String ip = isValidPrivateOrLanIpv4(senderIp) ? senderIp
                : (isValidPrivateOrLanIpv4(announcedIp) ? announcedIp : "");
            if (ip.isEmpty()) return;

            int port = obj.optInt("port", 0);
            if (port < 1024 || port > 65535) return;

            if (arenaServer.isRunning() && port == arenaServer.getPort()) {
                String myIp = resolveLocalWifiIp();
                if (ip.equals(myIp) || "127.0.0.1".equals(ip)) {
                    return;
                }
            }

            String hostName = obj.optString("hostName", "Archmage").trim().replaceAll("[\\r\\n\\t]", "");
            if (hostName.length() > 18) hostName = hostName.substring(0, 18);
            if (hostName.isEmpty()) hostName = "Archmage";

            String roomCode = obj.optString("roomCode", "").trim().toUpperCase(Locale.US).replaceAll("[^A-Z0-9]", "");
            if (roomCode.length() > 6) roomCode = roomCode.substring(0, 6);

            String arena = obj.optString("arenaId", "sanctum");
            if (!"foundry".equals(arena) && !"glacier".equals(arena)) arena = "sanctum";
            String mode = "teams".equals(obj.optString("lanMode", "ffa")) ? "teams" : "ffa";
            boolean events = obj.optBoolean("eventsEnabled", true);

            int players = Math.max(0, Math.min(LocalArenaServer.MAX_PLAYERS, obj.optInt("players", 1)));
            int maxPlayers = Math.max(2, Math.min(LocalArenaServer.MAX_PLAYERS, obj.optInt("maxPlayers", LocalArenaServer.MAX_PLAYERS)));
            int roundNumber = Math.max(1, Math.min(99, obj.optInt("roundNumber", 1)));

            String key = ip + ":" + port + ":" + roomCode;
            if (!discoveredHosts.containsKey(key) && discoveredHosts.size() >= MAX_TRACKED_HOSTS) {
                return;
            }

            DiscoveredHost host = discoveredHosts.get(key);
            if (host == null) {
                host = new DiscoveredHost(key);
                discoveredHosts.put(key, host);
            }
            host.ip = ip;
            host.port = port;
            host.hostName = hostName;
            host.roomCode = roomCode;
            host.arenaId = arena;
            host.lanMode = mode;
            host.eventsEnabled = events;
            host.players = players;
            host.maxPlayers = maxPlayers;
            host.roundNumber = roundNumber;
            host.lastSeenMs = System.currentTimeMillis();

            pruneStaleHosts();
            emitHostsUpdated();
        } catch (Exception ignored) {
            // ignore malformed packets
        }
    }

    private boolean pruneStaleHosts() {
        long now = System.currentTimeMillis();
        boolean removed = false;
        Iterator<Map.Entry<String, DiscoveredHost>> it = discoveredHosts.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<String, DiscoveredHost> entry = it.next();
            if (now - entry.getValue().lastSeenMs > HOST_TTL_MS) {
                it.remove();
                removed = true;
            }
        }
        return removed;
    }

    private JSArray buildHostsArray() {
        JSArray arr = new JSArray();
        for (DiscoveredHost h : discoveredHosts.values()) {
            arr.put(h.toJSObject());
        }
        return arr;
    }

    private void emitHostsUpdated() {
        JSObject payload = new JSObject();
        payload.put("localIp", resolveLocalWifiIp());
        payload.put("hosts", buildHostsArray());
        notifyListeners("hostsUpdated", payload);
    }

    private void acquireMulticastLock() {
        try {
            if (multicastLock == null && getContext() != null) {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    multicastLock = wm.createMulticastLock("ShatteredSanctumLanUdp");
                    multicastLock.setReferenceCounted(false);
                }
            }
            if (multicastLock != null && !multicastLock.isHeld()) {
                multicastLock.acquire();
            }
        } catch (Exception ignored) {
            // ignore
        }
    }

    private void releaseMulticastLock() {
        try {
            if (multicastLock != null && multicastLock.isHeld()) {
                multicastLock.release();
            }
        } catch (Exception ignored) {
            // ignore
        }
    }

    private static boolean isValidPrivateOrLanIpv4(String ip) {
        if (ip == null || ip.isEmpty()) return false;
        if ("0.0.0.0".equals(ip) || "127.0.0.1".equals(ip)) return false;
        return IPV4_PATTERN.matcher(ip).matches();
    }

    private static String resolveLocalWifiIp() {
        String fallback = "127.0.0.1";
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) return fallback;
            for (NetworkInterface nif : Collections.list(ifaces)) {
                if (nif.isLoopback() || !nif.isUp()) continue;
                String name = nif.getName() != null ? nif.getName().toLowerCase(Locale.US) : "";
                boolean isWifiOrAp =
                    name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("eth");
                for (InetAddress addr : Collections.list(nif.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip == null) continue;
                        if (isWifiOrAp) {
                            return ip;
                        }
                        if ("127.0.0.1".equals(fallback)) {
                            fallback = ip;
                        }
                    }
                }
            }
        } catch (SocketException ignored) {
            // ignore
        }
        return fallback;
    }

    private static List<InetAddress> collectBroadcastAddresses() {
        List<InetAddress> result = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces != null) {
                for (NetworkInterface nif : Collections.list(ifaces)) {
                    if (nif.isLoopback() || !nif.isUp()) continue;
                    for (InterfaceAddress ia : nif.getInterfaceAddresses()) {
                        InetAddress bcast = ia.getBroadcast();
                        if (bcast != null && bcast instanceof Inet4Address && !result.contains(bcast)) {
                            result.add(bcast);
                        }
                    }
                }
            }
        } catch (SocketException ignored) {
            // ignore
        }
        try {
            InetAddress globalBcast = InetAddress.getByName("255.255.255.255");
            if (!result.contains(globalBcast)) {
                result.add(globalBcast);
            }
        } catch (Exception ignored) {
            // ignore
        }
        return result;
    }
}
