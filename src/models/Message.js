
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            required: true
        },
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        type: {
            type: String,
            enum: ["text", "image", "audio", "call"],
            default: "text"
        },
        text: {
            type: String,
            trim: true,
            default: ""
        },
        mediaUrls: {
            type: [String],
            default: []
        },
        duration: {
            type: String,
            default: null
        },
        // Only set when type === "call" — a log entry for a WebRTC call,
        // authored as the caller so the chat thread reads "you called" /
        // "they called" the same way a real call log would.
        callType: {
            type: String,
            enum: ["audio", "video", null],
            default: null
        },
        callStatus: {
            type: String,
            enum: ["missed", "declined", "completed", null],
            default: null
        },
        callDuration: {
            type: Number,
            default: 0
        },
        replyTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Message",
            default: null
        },
        status: {
            type: String,
            enum: ["sent", "delivered", "read"],
            default: "sent"
        },
        edited: {
            type: Boolean,
            default: false
        },
        pinned: {
            type: Boolean,
            default: false
        },
        starredBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        deletedForEveryone: {
            type: Boolean,
            default: false
        },
        deletedFor: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ]
    },
    { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: 1 });

module.exports = mongoose.model("Message", messageSchema);