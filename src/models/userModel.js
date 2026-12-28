

const mongoose = require("mongoose");
const User = require("./User");



const getUserData = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOne(
        { email: email.trim().toLowerCase() },
        "name email phone address profile_image profile_image_public_id"
    );
};

const searchUserByEmail = async (email) => {
    if (typeof email !== "string" || !email.trim()) return null;

    return User.findOne(
        { email: email.trim().toLowerCase() },
        "name email profile_image"
    );
};

const updateUserProfile = async (email, updates) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        updates,
        { new: true, runValidators: true, projection: "name email phone address profile_image profile_image_public_id" }
    );
};

const updateUserProfileImage = async (email, { url, publicId }) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        { profile_image: url, profile_image_public_id: publicId },
        { new: true, runValidators: true, projection: "name email phone address profile_image profile_image_public_id" }
    );
};

const reportUser = async (targetUserId, reporterId) => {
    return User.findByIdAndUpdate(
        targetUserId,
        { $addToSet: { reportedBy: reporterId } },
        { new: true }
    );
};

// Looked up by id (not email) — used by the call-signaling layer to attach
// a caller's name/avatar to an "incoming call" push without exposing the
// rest of their profile.
const getUserBasicInfo = async (userId) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;

    return User.findById(userId, "name profile_image");
};

module.exports = {
    getUserData,
    searchUserByEmail,
    updateUserProfile,
    updateUserProfileImage,
    reportUser,
    getUserBasicInfo
}