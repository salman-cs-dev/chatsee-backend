
const mongoose = require("mongoose");
const Message = require("./Message");

const SENDER_FIELDS = "name profile_image";
const REPLY_FIELDS = "text type sender";

const createMessage = async (data) => {
    return Message.create(data);
};

const getMessagesForConversation = async (conversationId, userId, { before, limit = 30 } = {}) => {
    const query = {
        conversation: conversationId,
        deletedFor: { $ne: userId }
    };

    if (before) {
        query.createdAt = { $lt: new Date(before) };
    }

    const messages = await Message.find(query)
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate("sender", SENDER_FIELDS)
        .populate({ path: "replyTo", select: REPLY_FIELDS });

    return messages.reverse();
};

const getMessageById = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;

    return Message.findById(id);
};

const markConversationRead = async (conversationId, userId) => {
    return Message.updateMany(
        { conversation: conversationId, sender: { $ne: userId }, status: { $ne: "read" } },
        { status: "read" }
    );
};

const countUnread = async (conversationId, userId) => {
    return Message.countDocuments({
        conversation: conversationId,
        sender: { $ne: userId },
        status: { $ne: "read" },
        deletedFor: { $ne: userId }
    });
};

const editMessage = async (messageId, userId, text) => {
    return Message.findOneAndUpdate(
        { _id: messageId, sender: userId, deletedForEveryone: false },
        { text, edited: true },
        { new: true }
    );
};

const deleteForMe = async (messageId, userId) => {
    return Message.findByIdAndUpdate(
        messageId,
        { $addToSet: { deletedFor: userId } },
        { new: true }
    );
};

const deleteForEveryone = async (messageId, userId) => {
    return Message.findOneAndUpdate(
        { _id: messageId, sender: userId },
        { deletedForEveryone: true, text: "", mediaUrls: [] },
        { new: true }
    );
};

const toggleStar = async (messageId, userId) => {
    const message = await Message.findById(messageId);
    if (!message) return null;

    const alreadyStarred = message.starredBy.some((id) => id.toString() === userId.toString());

    if (alreadyStarred) {
        message.starredBy.pull(userId);
    } else {
        message.starredBy.push(userId);
    }

    await message.save();
    return message;
};

const togglePin = async (messageId) => {
    const message = await Message.findById(messageId);
    if (!message) return null;

    message.pinned = !message.pinned;
    await message.save();
    return message;
};

module.exports = {
    createMessage,
    getMessagesForConversation,
    getMessageById,
    markConversationRead,
    countUnread,
    editMessage,
    deleteForMe,
    deleteForEveryone,
    toggleStar,
    togglePin
};