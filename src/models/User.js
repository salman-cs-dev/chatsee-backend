
const mongoose = require("mongoose")

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true
        },
        password: {
            type: String,
            required: function () {
                return !this.googleId;
            }
        },
        phone: {
            type: String,
            trim: true,
            default: null
        },
        address: {
            type: String,
            trim: true,
            default: null
        },
        profile_image: {
            type: String,
            default: null
        },
        profile_image_public_id: {
            type: String,
            default: null
        },
        is_user_verified: {
            type: Boolean,
            default: false
        },
        user_verification_otp: {
            type: String,
            default: null
        },
        user_verification_otp_expiry: {
            type: Date,
            default: null
        },
        password_reset_otp: {
            type: String,
            default: null
        },
        password_reset_otp_expiry: {
            type: Date,
            default: null
        },
        token_version: {
            type: Number,
            default: 0
        },
        archive_password: {
            type: String,
            default: null
        },
        archive_password_fail_count: {
            type: Number,
            default: 0
        },
        login_fail_count: {
            type: Number,
            default: 0
        },
        known_devices: [
            {
                signature: { type: String, required: true },
                ip: { type: String, default: null },
                createdAt: { type: Date, default: Date.now }
            }
        ],
        reportedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        status: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },
        statusReason: {
            type: String,
            default: null
        },
        moderatedBy: {
            type: String,
            default: null
        },
        moderatedAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("User", userSchema)
