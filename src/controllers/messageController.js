
const conversationModel = require("../models/conversationModel");
const messageModel = require("../models/messageModel");
const reportModel = require("../models/reportModel");
const cloudinary = require("../config/cloudinary");
const { getIO, isUserOnline } = require("../socket");

const REPORT_CATEGORIES = ["harassment", "hate_speech", "spam", "nudity", "violence", "other"];

// Neutral DTO — carries the real senderId rather than a viewer-relative
// "me"/"them" label, since the same object is broadcast over the socket to
// both participants at once. Whoever consumes it compares senderId against
// their own id.
const toMessageDTO = (message) => {
    const senderId = (message.sender && message.sender._id) || message.sender;
    const isReplyPopulated = typeof message.populated === "function" && message.populated("replyTo");

    return {
        id: message._id,
        conversationId: message.conversation,
        senderId,
        type: message.type,
        text: message.deletedForEveryone ? "" : message.text,
        mediaUrls: message.deletedForEveryone ? [] : message.mediaUrls,
        duration: message.duration,
        status: message.status,
        edited: message.edited,
        pinned: message.pinned,
        deleted: message.deletedForEveryone,
        starredBy: (message.starredBy || []).map((id) => id.toString()),
        replyTo: isReplyPopulated && message.replyTo
            ? {
                id: message.replyTo._id,
                text: message.replyTo.text,
                type: message.replyTo.type,
                senderId: message.replyTo.sender
            }
            : null,
        createdAt: message.createdAt
    };
};

// Loads the conversation for a message-list/send request and 404s (rather
// than 500ing on a cast error) if the id is malformed, missing, or the
// caller isn't one of its two participants.
const assertConversationAccess = async (conversationId, userId) => {
    const conversation = await conversationModel.getConversationById(conversationId);
    if (!conversation) return null;
    if (!conversationModel.isParticipant(conversation, userId)) return null;
    return conversation;
};

// Same idea for single-message actions (edit/delete/star/pin) — resolves
// the message's conversation and checks participancy, so a user can't act
// on a message from a conversation they're not part of just by guessing an id.
const assertMessageAccess = async (messageId, userId) => {
    const message = await messageModel.getMessageById(messageId);
    if (!message) return null;

    const conversation = await conversationModel.getConversationById(message.conversation);
    if (!conversation || !conversationModel.isParticipant(conversation, userId)) return null;

    return message;
};

const otherParticipantId = (conversation, userId) => {
    const other = conversation.participants.find((p) => p.toString() !== userId.toString());
    return other ? other.toString() : null;
};

const getMessages = async (req, res) => {
    try {
        const userId = req.user.id;
        const { conversationId } = req.params;
        const { before, limit } = req.query;

        const conversation = await assertConversationAccess(conversationId, userId);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        const messages = await messageModel.getMessagesForConversation(conversationId, userId, {
            before,
            limit: limit ? Number(limit) : undefined
        });

        res.status(200).json({ success: true, messages: messages.map(toMessageDTO) });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const sendMessage = async (req, res) => {
    try {
        const userId = req.user.id;
        const { conversationId } = req.params;
        const { text, type = "text", mediaUrls, duration, replyTo } = req.body;

        const conversation = await assertConversationAccess(conversationId, userId);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        const trimmedText = typeof text === "string" ? text.trim() : "";

        if (type === "text" && !trimmedText) {
            return res.status(400).json({ success: false, message: "Message text is required" });
        }

        const recipientId = otherParticipantId(conversation, userId);

        const message = await messageModel.createMessage({
            conversation: conversationId,
            sender: userId,
            type,
            text: trimmedText,
            mediaUrls: Array.isArray(mediaUrls) ? mediaUrls : [],
            duration: duration ?? null,
            replyTo: replyTo || null,
            // The recipient is already connected, so this message reaches
            // them immediately — mirrors the single/double-tick behavior
            // users expect instead of always starting at "sent".
            status: recipientId && isUserOnline(recipientId) ? "delivered" : "sent"
        });

        await conversationModel.touchConversation(conversationId, message._id);

        await message.populate([
            { path: "sender", select: "name profile_image" },
            { path: "replyTo", select: "text type sender" }
        ]);

        const dto = toMessageDTO(message);

        const io = getIO();
        if (io) {
            io.to(`conversation:${conversationId}`)
                .to(userId)
                .to(recipientId || userId)
                .emit("message:new", { message: dto });
        }

        res.status(201).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

// Voice messages arrive as a recorded audio file (not a JSON body like
// sendMessage) — this uploads it to Cloudinary, then creates + broadcasts
// the resulting message the same way sendMessage does.
const uploadVoiceMessage = async (req, res) => {
    try {
        const userId = req.user.id;
        const { conversationId } = req.params;
        const { duration, replyTo } = req.body;

        if (!req.file) {
            return res.status(400).json({ success: false, message: "No audio file provided" });
        }

        const conversation = await assertConversationAccess(conversationId, userId);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        const uploadResult = await new Promise((resolve, reject) => {
            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    folder: "chatapp/voice_messages",
                    resource_type: "video" // Cloudinary has no dedicated "audio" type — audio is handled under "video".
                },
                (error, result) => {
                    if (error) return reject(error);
                    resolve(result);
                }
            );

            uploadStream.end(req.file.buffer);
        });

        const recipientId = otherParticipantId(conversation, userId);

        const message = await messageModel.createMessage({
            conversation: conversationId,
            sender: userId,
            type: "audio",
            mediaUrls: [uploadResult.secure_url],
            duration: typeof duration === "string" && duration ? duration : "0:00",
            replyTo: replyTo || null,
            status: recipientId && isUserOnline(recipientId) ? "delivered" : "sent"
        });

        await conversationModel.touchConversation(conversationId, message._id);

        await message.populate([
            { path: "sender", select: "name profile_image" },
            { path: "replyTo", select: "text type sender" }
        ]);

        const dto = toMessageDTO(message);

        const io = getIO();
        if (io) {
            io.to(`conversation:${conversationId}`)
                .to(userId)
                .to(recipientId || userId)
                .emit("message:new", { message: dto });
        }

        res.status(201).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const markRead = async (req, res) => {
    try {
        const userId = req.user.id;
        const { conversationId } = req.params;

        const conversation = await assertConversationAccess(conversationId, userId);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        await messageModel.markConversationRead(conversationId, userId);

        const io = getIO();
        if (io) {
            io.to(`conversation:${conversationId}`).emit("message:read", { conversationId, readBy: userId });
        }

        res.status(200).json({ success: true });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const editMessage = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;
        const { text } = req.body;

        const trimmedText = typeof text === "string" ? text.trim() : "";

        if (!trimmedText) {
            return res.status(400).json({ success: false, message: "Message text is required" });
        }

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        if (existing.sender.toString() !== userId.toString()) {
            return res.status(403).json({ success: false, message: "You can only edit your own messages" });
        }

        const message = await messageModel.editMessage(messageId, userId, trimmedText);
        const dto = toMessageDTO(message);

        const io = getIO();
        if (io) {
            io.to(`conversation:${message.conversation}`).emit("message:edited", { message: dto });
        }

        res.status(200).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const deleteForMe = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        await messageModel.deleteForMe(messageId, userId);

        // Private to the acting user — only nudge their other devices, never
        // the other participant, who should still see the message.
        const io = getIO();
        if (io) {
            io.to(userId).emit("message:deleted-for-me", { messageId, conversationId: existing.conversation });
        }

        res.status(200).json({ success: true });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const deleteForEveryone = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        if (existing.sender.toString() !== userId.toString()) {
            return res.status(403).json({ success: false, message: "You can only delete your own messages" });
        }

        const message = await messageModel.deleteForEveryone(messageId, userId);
        const dto = toMessageDTO(message);

        const io = getIO();
        if (io) {
            io.to(`conversation:${message.conversation}`).emit("message:deleted", { message: dto });
        }

        res.status(200).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const toggleStar = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        const message = await messageModel.toggleStar(messageId, userId);

        // Starring is per-user, so only echo it back to the acting user's
        // own other devices — it isn't a shared conversation event.
        const dto = toMessageDTO(message);
        const io = getIO();
        if (io) {
            io.to(userId).emit("message:starred", { message: dto });
        }

        res.status(200).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const togglePin = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        const message = await messageModel.togglePin(messageId);
        const dto = toMessageDTO(message);

        const io = getIO();
        if (io) {
            io.to(`conversation:${message.conversation}`).emit("message:pinned", { message: dto });
        }

        res.status(200).json({ success: true, message: dto });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const reportMessage = async (req, res) => {
    try {
        const userId = req.user.id;
        const { messageId } = req.params;
        const { category, reason } = req.body;

        if (!REPORT_CATEGORIES.includes(category)) {
            return res.status(400).json({ success: false, message: "Invalid report category" });
        }

        const existing = await assertMessageAccess(messageId, userId);

        if (!existing) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        await reportModel.createReport({
            reporter: userId,
            reportedUser: existing.sender,
            reportedMessage: existing._id,
            category,
            reason: typeof reason === "string" ? reason.trim() : ""
        });

        res.status(201).json({ success: true, message: "Message reported. Our moderation team will review it." });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

module.exports = {
    getMessages,
    sendMessage,
    uploadVoiceMessage,
    markRead,
    editMessage,
    deleteForMe,
    deleteForEveryone,
    toggleStar,
    togglePin,
    reportMessage
};