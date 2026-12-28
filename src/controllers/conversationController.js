
const conversationModel = require("../models/conversationModel");
const messageModel = require("../models/messageModel");
const userModel = require("../models/userModel");
const { getUserById } = require("../models/authModel");
const { getIO } = require("../socket");
const { notifyUser } = require("../utils/notify");

// Shapes a populated conversation doc into what a chat list needs: the
// *other* participant (the list is inherently viewer-relative — each side
// sees the other person), a last-message preview, and an unread count.
const toConversationSummary = async (conversation, userId) => {
    const other = conversation.participants.find(
        (p) => p._id.toString() !== userId.toString()
    );

    const unreadCount = await messageModel.countUnread(conversation._id, userId);

    const lastMessage = conversation.lastMessage && !conversation.lastMessage.deletedForEveryone
        ? {
            text: conversation.lastMessage.text,
            type: conversation.lastMessage.type,
            senderId: conversation.lastMessage.sender,
            createdAt: conversation.lastMessage.createdAt
        }
        : null;

    return {
        id: conversation._id,
        user: other && {
            id: other._id,
            name: other.name,
            email: other.email,
            phone: other.phone,
            address: other.address,
            avatar: other.profile_image
        },
        lastMessage,
        unreadCount,
        updatedAt: conversation.updatedAt
    };
};

const listConversations = async (req, res) => {
    try {
        const userId = req.user.id;
        const conversations = await conversationModel.getUserConversations(userId);

        const summaries = await Promise.all(
            conversations
                .filter((c) => c.participants.length === 2)
                .map((c) => toConversationSummary(c, userId))
        );

        res.status(200).json({ success: true, conversations: summaries });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const startConversation = async (req, res) => {
    try {
        const userId = req.user.id;
        const { participantId } = req.body;

        if (!participantId) {
            return res.status(400).json({ success: false, message: "participantId is required" });
        }

        if (participantId === userId) {
            return res.status(400).json({
                success: false,
                message: "You can't start a conversation with yourself"
            });
        }

        const participant = await getUserById(participantId);

        if (!participant) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const conversation = await conversationModel.getOrCreateConversation(userId, participantId);
        const summary = await toConversationSummary(conversation, userId);

        const io = getIO();
        if (io) {
            const summaryForParticipant = await toConversationSummary(conversation, participantId);
            io.to(participantId).emit("conversation:new", { conversation: summaryForParticipant });
        }

        res.status(200).json({ success: true, conversation: summary });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const listArchivedConversations = async (req, res) => {
    try {
        const userId = req.user.id;
        const conversations = await conversationModel.getArchivedConversations(userId);

        const summaries = await Promise.all(
            conversations
                .filter((c) => c.participants.length === 2)
                .map((c) => toConversationSummary(c, userId))
        );

        res.status(200).json({ success: true, conversations: summaries });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const archiveConversation = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        const conversation = await conversationModel.getConversationById(id);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        if (!conversationModel.isParticipant(conversation, userId)) {
            return res.status(403).json({ success: false, message: "You are not part of this conversation" });
        }

        const updated = await conversationModel.archiveConversationForUser(id, userId);
        const summary = await toConversationSummary(updated, userId);

        res.status(200).json({ success: true, conversation: summary });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const unarchiveConversation = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        const conversation = await conversationModel.getConversationById(id);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        if (!conversationModel.isParticipant(conversation, userId)) {
            return res.status(403).json({ success: false, message: "You are not part of this conversation" });
        }

        const updated = await conversationModel.unarchiveConversationForUser(id, userId);
        const summary = await toConversationSummary(updated, userId);

        res.status(200).json({ success: true, conversation: summary });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const reportConversation = async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        const conversation = await conversationModel.getConversationById(id);

        if (!conversation) {
            return res.status(404).json({ success: false, message: "Conversation not found" });
        }

        if (!conversationModel.isParticipant(conversation, userId)) {
            return res.status(403).json({ success: false, message: "You are not part of this conversation" });
        }

        const otherParticipantId = conversation.participants.find(
            (p) => p.toString() !== userId.toString()
        );

        if (!otherParticipantId) {
            return res.status(400).json({ success: false, message: "There's no one else in this conversation" });
        }

        await userModel.reportUser(otherParticipantId, userId);

        // The reporter stays silent (no self-confirmation) — only the
        // reported user is notified, so they know their account was flagged.
        await notifyUser(otherParticipantId, {
            type: "report",
            title: "You have been reported",
            message: `${req.user.name || "A user"} reported you. Please review our community guidelines.`
        });

        res.status(200).json({ success: true, message: "User reported" });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

module.exports = {
    listConversations,
    startConversation,
    listArchivedConversations,
    archiveConversation,
    unarchiveConversation,
    reportConversation
};