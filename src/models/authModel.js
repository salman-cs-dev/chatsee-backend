const mongoose = require("mongoose");
const User = require("./User");

const getUserByEmail = async (email) => {
    if (typeof email !== "string" || !email.trim()) return null;

    return User.findOne({ email: email.trim().toLowerCase() });
};

const createUser = async (userData) => {

    const {
        name,
        email,
        password,
        verificationOTP,
        verificationOTPExpiry
    } = userData;

    const user = await User.create({
        name,
        email: email.trim().toLowerCase(),
        password,
        user_verification_otp: verificationOTP,
        user_verification_otp_expiry: verificationOTPExpiry
    });

    return user;
};

const getUserByVerificationOTP = async (email, otp) => {
    if (typeof email !== "string" || typeof otp !== "string") return null;

    return User.findOne({
        email: email.trim().toLowerCase(),
        user_verification_otp: otp
    });
};

const verifyUser = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        {
            is_user_verified: true,
            user_verification_otp: null,
            user_verification_otp_expiry: null
        }
    );
};

const setPasswordResetOTP = async (email, otp, expiry) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        {
            password_reset_otp: otp,
            password_reset_otp_expiry: expiry
        }
    );
};

const getUserByPasswordResetOTP = async (email, otp) => {
    if (typeof email !== "string" || typeof otp !== "string") return null;

    return User.findOne({
        email: email.trim().toLowerCase(),
        password_reset_otp: otp
    });
};

const clearPasswordResetOTP = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        {
            password_reset_otp: null,
            password_reset_otp_expiry: null
        }
    );
};

const updatePassword = async (email, hashedPassword) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        {
            password: hashedPassword,
            password_reset_otp: null,
            password_reset_otp_expiry: null,
            $inc: { token_version: 1 }
        }
    );
};

const getUserById = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;

    return User.findById(id);
};

const getTokenVersionById = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;

    return User.findById(id, "token_version");
};

const incrementTokenVersion = async (id) => {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;

    return User.findByIdAndUpdate(id, { $inc: { token_version: 1 } }, { new: true });
};

const getArchivePasswordHash = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOne(
        { email: email.trim().toLowerCase() },
        "archive_password archive_password_fail_count"
    );
};

const setArchivePassword = async (email, hashedPassword) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        { archive_password: hashedPassword },
        { new: true }
    );
};

const incrementArchiveFailCount = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        { $inc: { archive_password_fail_count: 1 } },
        { new: true }
    );
};

const resetArchiveFailCount = async (email) => {
    if (typeof email !== "string") return null;

    return User.findOneAndUpdate(
        { email: email.trim().toLowerCase() },
        { archive_password_fail_count: 0 }
    );
};

const recordKnownDevice = async (userId, device) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;

    return User.findByIdAndUpdate(
        userId,
        { $push: { known_devices: { $each: [device], $slice: -20 } } },
        { new: true }
    );
};

const incrementLoginFailCount = async (userId) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;

    return User.findByIdAndUpdate(
        userId,
        { $inc: { login_fail_count: 1 } },
        { new: true }
    );
};

const resetLoginFailCount = async (userId) => {
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;

    return User.findByIdAndUpdate(userId, { login_fail_count: 0 });
};


module.exports = {
    getUserByEmail,
    getUserById,
    getTokenVersionById,
    setPasswordResetOTP,
    getUserByPasswordResetOTP,
    clearPasswordResetOTP,
    getUserByVerificationOTP,
    createUser,
    verifyUser,
    updatePassword,
    incrementTokenVersion,
    getArchivePasswordHash,
    setArchivePassword,
    incrementArchiveFailCount,
    resetArchiveFailCount,
    recordKnownDevice,
    incrementLoginFailCount,
    resetLoginFailCount,
};
