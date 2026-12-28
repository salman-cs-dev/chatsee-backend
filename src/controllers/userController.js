
const bcrypt = require("bcrypt");
const userModel = require("../models/userModel.js")
const cloudinary = require("../config/cloudinary.js");
const { notifyUser } = require("../utils/notify.js");

const {
    getUserByEmail,
    incrementTokenVersion,
    getArchivePasswordHash,
    setArchivePassword: saveArchivePassword,
    incrementArchiveFailCount,
    resetArchiveFailCount,
} = require("../models/authModel.js");

const PHONE_REGEX = /^[+]?[\d\s().-]{7,20}$/;
const ARCHIVE_PASSWORD_REGEX = /^\d{6}$/;
const ARCHIVE_FAIL_THRESHOLD = 3;

const userProfile = async (req, res) => {

    try {
        const email = req.user.email;
        const user = await userModel.getUserData(email);

        if (!user) {
            return res.status(404).json({

                success: false,
                message: "User not found"

            })

        }

        res.status(200).json({

            success: true,
            user

        });

    } catch (error) {

        console.log(error);

        res.status(500).json({

            success: false,
            message: "Server Error"

        });

    }

};

const searchUser = async (req, res) => {

    try {
        const { email } = req.query;

        if (typeof email !== "string" || !email.trim()) {
            return res.status(400).json({
                success: false,
                message: "Email is required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (normalizedEmail === req.user.email.trim().toLowerCase()) {
            return res.status(200).json({
                success: true,
                user: null
            });
        }

        const user = await userModel.searchUserByEmail(normalizedEmail);

        res.status(200).json({

            success: true,
            user

        });

    } catch (error) {

        console.log(error);

        res.status(500).json({

            success: false,
            message: "Server Error"

        });

    }

};

const updateProfile = async (req, res) => {

    try {
        const email = req.user.email;
        const { name, phone, address } = req.body;

        const updates = {};

        if (name !== undefined) {
            const trimmedName = String(name).trim();

            if (!trimmedName) {
                return res.status(400).json({
                    success: false,
                    message: "Name cannot be empty"
                });
            }

            updates.name = trimmedName;
        }

        if (phone !== undefined) {
            const trimmedPhone = String(phone).trim();

            if (trimmedPhone && !PHONE_REGEX.test(trimmedPhone)) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid phone number"
                });
            }

            updates.phone = trimmedPhone || null;
        }

        if (address !== undefined) {
            updates.address = String(address).trim() || null;
        }

        const user = await userModel.updateUserProfile(email, updates);

        if (!user) {
            return res.status(404).json({

                success: false,
                message: "User not found"

            });

        }

        res.status(200).json({

            success: true,
            user

        });

    } catch (error) {

        console.log(error);

        res.status(500).json({

            success: false,
            message: "Server Error"

        });

    }

};

const uploadProfileImage = async (req, res) => {

    try {
        const email = req.user.email;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "No image file provided"
            });
        }

        const existingUser = await userModel.getUserData(email);

        if (!existingUser) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const uploadResult = await new Promise((resolve, reject) => {
            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    folder: "chatapp/profile_images",
                    resource_type: "image"
                },
                (error, result) => {
                    if (error) return reject(error);
                    resolve(result);
                }
            );

            uploadStream.end(req.file.buffer);
        });

        const user = await userModel.updateUserProfileImage(email, {
            url: uploadResult.secure_url,
            publicId: uploadResult.public_id
        });

        if (existingUser.profile_image_public_id) {
            cloudinary.uploader
                .destroy(existingUser.profile_image_public_id)
                .catch((error) => console.log(error));
        }

        res.status(200).json({

            success: true,
            user

        });

    } catch (error) {

        console.log(error);

        res.status(500).json({

            success: false,
            message: "Server Error"

        });

    }

};

const getArchiveLockStatus = async (req, res) => {

    try {
        const email = req.user.email;
        const user = await getArchivePasswordHash(email);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.status(200).json({
            success: true,
            hasPassword: Boolean(user.archive_password)
        });

    } catch (error) {

        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });

    }

};

const setArchivePassword = async (req, res) => {

    try {
        const email = req.user.email;
        const { password } = req.body;

        if (typeof password !== "string" || !ARCHIVE_PASSWORD_REGEX.test(password)) {
            return res.status(400).json({
                success: false,
                message: "Password must be exactly 6 digits"
            });
        }

        const existing = await getArchivePasswordHash(email);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        if (existing.archive_password) {
            return res.status(409).json({
                success: false,
                message: "Archive password is already set"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        await saveArchivePassword(email, hashedPassword);

        await notifyUser(req.user.id, {
            type: "password_change",
            title: "Archive password set",
            message: "You set a 6-digit password to protect your archived chats."
        });

        res.status(200).json({
            success: true,
            message: "Archive password set"
        });

    } catch (error) {

        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });

    }

};

const verifyArchivePassword = async (req, res) => {

    try {
        const email = req.user.email;
        const { password } = req.body;

        if (typeof password !== "string" || !ARCHIVE_PASSWORD_REGEX.test(password)) {
            return res.status(400).json({
                success: false,
                message: "Password must be exactly 6 digits"
            });
        }

        const existing = await getArchivePasswordHash(email);

        if (!existing || !existing.archive_password) {
            return res.status(400).json({
                success: false,
                message: "Set an archive password first"
            });
        }

        const isMatch = await bcrypt.compare(password, existing.archive_password);

        if (!isMatch) {
            const updated = await incrementArchiveFailCount(email);

            if (updated && updated.archive_password_fail_count === ARCHIVE_FAIL_THRESHOLD) {
                await notifyUser(req.user.id, {
                    type: "unusual_activity",
                    title: "Unusual activity on archived chats",
                    message: `We noticed ${ARCHIVE_FAIL_THRESHOLD} failed attempts to unlock your archived chats.`
                });
            }

            return res.status(401).json({
                success: false,
                message: "Incorrect password"
            });
        }

        if (existing.archive_password_fail_count > 0) {
            await resetArchiveFailCount(email);
        }

        res.status(200).json({
            success: true,
            message: "Password verified"
        });

    } catch (error) {

        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });

    }

};

module.exports = {
    userProfile,
    searchUser,
    updateProfile,
    uploadProfileImage,
    getArchiveLockStatus,
    setArchivePassword,
    verifyArchivePassword
}