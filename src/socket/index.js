
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const conversationModel = require("../models/conversationModel");
const messageModel = require("../models/messageModel");
const userModel = require("../models/userModel");
const authModel = require("../models/authModel");

// Set once initSocket() runs from index.js; controllers pull it back out
// via getIO() so REST handlers can push realtime events after they persist
// a change, without index.js and the controllers needing to require each
// other directly.
let io = null;

// userId -> Set of socket ids. A user can have the app open in more than
// one tab/device, so presence is only "offline" once every socket closes.
const onlineUsers = new Map();

// WebRTC call signaling state — kept in memory, same as onlineUsers, since
// a call is only ever meaningful to currently-connected sockets.
// callId -> { callId, callerId, calleeId, conversationId, callType, status, startedAt, ringTimeout }
const activeCalls = new Map();
// userId -> callId, so a second invite can be refused as "busy" and a
// disconnect can find (and end) whatever call that user was on.
const userActiveCall = new Map();

const RING_TIMEOUT_MS = 45000;

// Minimal DTO for a "call" type message — mirrors messageController's
// toMessageDTO shape closely enough for the frontend's shared message
// mapper, but skips populate() since call log entries never have replyTo/
// starredBy/edited state to show.
const toCallMessageDTO = (message) => ({
    id: message._id,
    conversationId: message.conversation,
    senderId: message.sender,
    type: "call",
    text: "",
    mediaUrls: [],
    duration: null,
    callType: message.callType,
    callStatus: message.callStatus,
    callDuration: message.callDuration,
    status: message.status,
    edited: false,
    pinned: false,
    deleted: false,
    starredBy: [],
    replyTo: null,
    createdAt: message.createdAt
});

// Persists a call's outcome as a chat message (so it shows up in the thread
// like "Missed video call" / "Voice call · 3:12") and pushes it the same
// way messageController's sendMessage does. Authored as the caller, since
// that's whose "call" it conceptually was.
const logCallMessage = async ({ conversationId, callerId, calleeId, callType, callStatus, callDuration = 0 }) => {
    try {
        const message = await messageModel.createMessage({
            conversation: conversationId,
            sender: callerId,
            type: "call",
            callType,
            callStatus,
            callDuration,
            status: "delivered"
        });

        await conversationModel.touchConversation(conversationId, message._id);

        if (io) {
            io.to(`conversation:${conversationId}`)
                .to(callerId)
                .to(calleeId)
                .emit("message:new", { message: toCallMessageDTO(message) });
        }
    } catch (error) {
        console.log("Failed to log call message:", error);
    }
};

// Tears down a call's in-memory state. Doesn't emit anything itself — the
// caller decides what (if anything) to tell the two participants.
const clearCall = (call) => {
    if (call.status === "ringing") clearTimeout(call.ringTimeout);
    activeCalls.delete(call.callId);
    if (userActiveCall.get(call.callerId) === call.callId) userActiveCall.delete(call.callerId);
    if (userActiveCall.get(call.calleeId) === call.callId) userActiveCall.delete(call.calleeId);
};

const initSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: true
        }
    });

    // Every socket must present the same JWT used for REST auth (sent as
    // `auth.token` on the client's io() call) — no anonymous sockets.
    io.use(async (socket, next) => {
        let decoded;

        const token = socket.handshake.auth?.token;

        if (!token) {
            return next(new Error("Unauthorized"));
        }

        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return next(new Error("Unauthorized"));
        }

        if (
            typeof decoded !== "object" ||
            decoded === null ||
            !decoded.id ||
            !Number.isInteger(decoded.tokenVersion)
        ) {
            return next(new Error("Unauthorized"));
        }

        try {
            const user = await authModel.getTokenVersionById(decoded.id);

            if (!user || decoded.tokenVersion !== user.token_version) {
                return next(new Error("Unauthorized"));
            }

            socket.userId = String(decoded.id);
            return next();
        } catch (error) {
            console.error("Socket authentication failed:", error);
            return next(new Error("Authentication unavailable"));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.userId;

        // A personal room so we can push events at a user (new message,
        // conversation appearing, an incoming call) whether or not they
        // currently have that conversation open.
        socket.join(userId);

        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
        }
        onlineUsers.get(userId).add(socket.id);

        if (onlineUsers.get(userId).size === 1) {
            io.emit("presence:update", { userId, online: true });
        }

        // Broadcasts only cover *changes* from here on — a client that just
        // connected has missed every "online" broadcast for users who were
        // already online, so hand it a full snapshot to seed from.
        socket.emit("presence:snapshot", { onlineUserIds: Array.from(onlineUsers.keys()) });

        socket.on("conversation:join", async (conversationId) => {
            if (!conversationId) return;

            try {
                const conversation = await conversationModel.getConversationById(conversationId);

                if (conversation && conversationModel.isParticipant(conversation, userId)) {
                    socket.join(`conversation:${conversationId}`);
                }
            } catch (error) {
                console.error("Conversation room authorization failed:", error);
            }
        });

        socket.on("conversation:leave", (conversationId) => {
            if (conversationId) socket.leave(`conversation:${conversationId}`);
        });

        socket.on("typing:start", ({ conversationId } = {}) => {
            if (!conversationId) return;
            const room = `conversation:${conversationId}`;
            if (!socket.rooms.has(room)) return;
            socket.to(room).emit("typing:start", { conversationId, userId });
        });

        socket.on("typing:stop", ({ conversationId } = {}) => {
            if (!conversationId) return;
            const room = `conversation:${conversationId}`;
            if (!socket.rooms.has(room)) return;
            socket.to(room).emit("typing:stop", { conversationId, userId });
        });

        // --- WebRTC call signaling -----------------------------------
        // Server never touches SDP/ICE contents — it only validates that
        // both sides belong to the conversation, tracks ringing/active
        // state so a second call can be refused as "busy", and relays
        // offer/answer/candidate payloads between the two participants'
        // personal rooms.

        socket.on("call:invite", async ({ callId, conversationId, calleeId, callType } = {}) => {
            if (!callId || !conversationId || !calleeId || !["audio", "video"].includes(callType)) return;
            if (String(calleeId) === String(userId)) return;

            if (userActiveCall.has(userId) || userActiveCall.has(String(calleeId))) {
                socket.emit("call:unavailable", { callId, reason: "busy" });
                return;
            }

            const conversation = await conversationModel.getConversationById(conversationId);
            if (
                !conversation ||
                !conversationModel.isParticipant(conversation, userId) ||
                !conversationModel.isParticipant(conversation, calleeId)
            ) {
                socket.emit("call:unavailable", { callId, reason: "invalid" });
                return;
            }

            if (!onlineUsers.has(String(calleeId))) {
                socket.emit("call:unavailable", { callId, reason: "offline" });
                return;
            }

            const caller = await userModel.getUserBasicInfo(userId);

            const call = {
                callId,
                callerId: String(userId),
                calleeId: String(calleeId),
                conversationId,
                callType,
                status: "ringing"
            };

            call.ringTimeout = setTimeout(() => {
                clearCall(call);
                io.to(call.callerId).to(call.calleeId).emit("call:ended", { callId, reason: "timeout" });
                logCallMessage({ ...call, callStatus: "missed" });
            }, RING_TIMEOUT_MS);

            activeCalls.set(callId, call);
            userActiveCall.set(call.callerId, callId);
            userActiveCall.set(call.calleeId, callId);

            io.to(call.calleeId).emit("call:incoming", {
                callId,
                conversationId,
                callType,
                caller: {
                    id: call.callerId,
                    name: caller?.name ?? "Unknown",
                    avatar: caller?.profile_image ?? ""
                }
            });
        });

        socket.on("call:accept", ({ callId } = {}) => {
            const call = activeCalls.get(callId);
            if (!call || call.calleeId !== String(userId) || call.status !== "ringing") return;

            clearTimeout(call.ringTimeout);
            call.status = "active";
            call.startedAt = Date.now();

            io.to(call.callerId).emit("call:accepted", { callId });
            // Other devices/tabs of the callee that were also ringing
            // should drop the incoming-call UI now that one has answered.
            socket.to(call.calleeId).emit("call:closed", { callId });
        });

        socket.on("call:reject", ({ callId } = {}) => {
            const call = activeCalls.get(callId);
            if (!call || call.calleeId !== String(userId) || call.status !== "ringing") return;

            clearCall(call);
            io.to(call.callerId).emit("call:rejected", { callId });
            logCallMessage({ ...call, callStatus: "declined" });
        });

        socket.on("call:end", ({ callId } = {}) => {
            const call = activeCalls.get(callId);
            if (!call) return;
            if (call.callerId !== String(userId) && call.calleeId !== String(userId)) return;

            const wasActive = call.status === "active";
            const duration = wasActive ? Math.max(0, Math.round((Date.now() - call.startedAt) / 1000)) : 0;
            const otherId = call.callerId === String(userId) ? call.calleeId : call.callerId;

            clearCall(call);
            io.to(otherId).emit("call:ended", { callId, reason: "hangup" });
            logCallMessage({ ...call, callStatus: wasActive ? "completed" : "missed", callDuration: duration });
        });

        socket.on("call:offer", ({ callId, sdp } = {}) => {
            const call = activeCalls.get(callId);
            if (!call || call.callerId !== String(userId) || !sdp) return;
            io.to(call.calleeId).emit("call:offer", { callId, sdp });
        });

        socket.on("call:answer", ({ callId, sdp } = {}) => {
            const call = activeCalls.get(callId);
            if (!call || call.calleeId !== String(userId) || !sdp) return;
            io.to(call.callerId).emit("call:answer", { callId, sdp });
        });

        socket.on("call:ice-candidate", ({ callId, candidate } = {}) => {
            const call = activeCalls.get(callId);
            if (!call || candidate == null) return;
            if (call.callerId !== String(userId) && call.calleeId !== String(userId)) return;

            const otherId = call.callerId === String(userId) ? call.calleeId : call.callerId;
            io.to(otherId).emit("call:ice-candidate", { callId, candidate });
        });

        socket.on("disconnect", () => {
            const sockets = onlineUsers.get(userId);
            if (!sockets) return;

            sockets.delete(socket.id);

            if (sockets.size === 0) {
                onlineUsers.delete(userId);
                io.emit("presence:update", { userId, online: false });

                const callId = userActiveCall.get(userId);
                const call = callId ? activeCalls.get(callId) : null;
                if (call) {
                    const wasActive = call.status === "active";
                    const duration = wasActive ? Math.max(0, Math.round((Date.now() - call.startedAt) / 1000)) : 0;
                    const otherId = call.callerId === userId ? call.calleeId : call.callerId;

                    clearCall(call);
                    io.to(otherId).emit("call:ended", { callId, reason: "disconnected" });
                    logCallMessage({ ...call, callStatus: wasActive ? "completed" : "missed", callDuration: duration });
                }
            }
        });
    });

    return io;
};

const getIO = () => io;

const isUserOnline = (userId) => onlineUsers.has(String(userId));

const disconnectUserSockets = (userId) => {
    if (io) io.in(String(userId)).disconnectSockets(true);
};

module.exports = {
    initSocket,
    getIO,
    isUserOnline,
    disconnectUserSockets
};
