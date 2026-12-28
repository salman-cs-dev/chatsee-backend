
const mongoose = require("mongoose");
const Conversation = require("./Conversation");

const PARTICIPANT_FIELDS = "name email phone address profile_image";
const LAST_MESSAGE_FIELDS = "text type status sender createdAt deletedForEveryone";

// 1:1 conversations only — finds the conversation containing exactly these
// two participants, or creates it if this is the first time they're chatting.
const getOrCreateConversation = async (userIdA, userIdB) => {
    let conversation = await Conversation.findOne({
        participants: { $all: [userIdA, userIdB], $size: 2 }
    });

    if (!conversation) {
        conversation = await Conversation.create({ participants: [userIdA, userIdB] });
    }

    await conversation.populate([
        { path: "participants", select: PARTICIPANT_FIELDS },
        { path: "lastMessage", select: LAST_MESSAGE_FIELDS }
    ]);

    return conversation;
};

const getUserConversations = async (userId) => {
    return Conversation.find({ participants: userId, archivedBy: { $ne: userId } })
        .sort({ updatedAt: -1 })
        .populate("participants", PARTICIPANT_FIELDS)
        .populate({ path: "lastMessage", select: LAST_MESSAGE_FIELDS });
};

const getArchivedConversations = async (userId) => {
    return Conversation.find({ participants: userId, archivedBy: userId })
        .sort({ updatedAt: -1 })
        .populate("participants", PARTICIPANT_FIELDS)
        .populate({ path: "lastMessage", select: LAST_MESSAGE_FIELDS });
};

const getConversationById = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;

    return Conversation.findById(id);
};

const isParticipant = (conversation, userId) => {
    return conversation.participants.some((p) => p.toString() === userId.toString());
};

const touchConversation = async (conversationId, messageId) => {
    return Conversation.findByIdAndUpdate(conversationId, { lastMessage: messageId }, { new: true });
};

const archiveConversationForUser = async (conversationId, userId) => {
    const conversation = await Conversation.findByIdAndUpdate(
        conversationId,
        { $addToSet: { archivedBy: userId } },
        { new: true }
    );

    if (!conversation) return null;

    await conversation.populate([
        { path: "participants", select: PARTICIPANT_FIELDS },
        { path: "lastMessage", select: LAST_MESSAGE_FIELDS }
    ]);

    return conversation;
};

const unarchiveConversationForUser = async (conversationId, userId) => {
    const conversation = await Conversation.findByIdAndUpdate(
        conversationId,
        { $pull: { archivedBy: userId } },
        { new: true }
    );

    if (!conversation) return null;

    await conversation.populate([
        { path: "participants", select: PARTICIPANT_FIELDS },
        { path: "lastMessage", select: LAST_MESSAGE_FIELDS }
    ]);

    return conversation;
};

module.exports = {
    getOrCreateConversation,
    getUserConversations,
    getArchivedConversations,
    getConversationById,
    isParticipant,
    touchConversation,
    archiveConversationForUser,
    unarchiveConversationForUser
};