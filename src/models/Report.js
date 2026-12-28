
const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
    {
        reporter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        reportedUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        reportedMessage: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Message",
            default: null
        },
        category: {
            type: String,
            enum: ["harassment", "hate_speech", "spam", "nudity", "violence", "other"],
            required: true
        },
        reason: {
            type: String,
            trim: true,
            default: ""
        },
        status: {
            type: String,
            enum: ["pending", "ignored", "removed", "warned"],
            default: "pending"
        },
        resolvedBy: {
            type: String,
            default: null
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Report", reportSchema);
