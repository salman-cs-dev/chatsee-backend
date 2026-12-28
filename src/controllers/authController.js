const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const authModel = require("../models/authModel");

const generateOTP = require("../utils/generateOTP");
const generateOTPExpiry = require("../utils/generateOTPExpiry");
const generateToken = require("../utils/generateToken");
const { notifyUser } = require("../utils/notify");
const { disconnectUserSockets } = require("../socket");

const {sendOTPEmail, sendPasswordResetOTPEmail} = require("../services/emailServices");

const LOGIN_FAIL_THRESHOLD = 5;

const register = async (req, res) => {

    try {

        const { name, email, password } = req.body;

        const existingUser = await authModel.getUserByEmail(email);

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "Email already registered."
            });

        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const otp = generateOTP();
        const otpExpiry = generateOTPExpiry();

        await authModel.createUser({
            name,
            email,
            password: hashedPassword,
            verificationOTP: otp,
            verificationOTPExpiry: otpExpiry
        });

        const verificationToken = jwt.sign(
            {
                userEmail: email
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "10m"
            }
        );
        await sendOTPEmail(email, name, otp);

        return res.status(201).json({
            success: true,
            message: "Registration successful. OTP sent to your email.",
            token: verificationToken

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};



const verifyOTP = async (req, res) => {

    try {

        const { otp, verificationToken } = req.body;

        const decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);

        const email = decoded.userEmail;

        const user = await authModel.getUserByVerificationOTP(email, otp);

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP or Email."
            });
        }

        if (new Date() > new Date(user.user_verification_otp_expiry)) {

            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please request a new OTP."
            });

        }

        await authModel.verifyUser(email);

        return res.status(200).json({

            success: true,
            message: "Email verified successfully."

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,
            message: "Internal Server Error"

        });

    }

};

const login = async (req, res) => {

    try {

        console.log("User IP addres:", req.ip)

        const { email, password } = req.body;

        const user = await authModel.getUserByEmail(email);

        if (!user) {

            return res.status(404).json({
                success: false,
                message: "Invalid email or password."
            });

        }

        if (!user.is_user_verified) {

            return res.status(401).json({
                success: false,
                message: "Please verify your email first."
            });

        }

        const isPasswordMatched = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordMatched) {

            const updatedUser = await authModel.incrementLoginFailCount(user._id);

            if (updatedUser && updatedUser.login_fail_count === LOGIN_FAIL_THRESHOLD) {
                await notifyUser(user._id, {
                    type: "unusual_activity",
                    title: "Unusual sign-in activity",
                    message: `We noticed ${LOGIN_FAIL_THRESHOLD} failed login attempts on your account. If this wasn't you, consider changing your password.`
                });
            }

            return res.status(401).json({
                success: false,
                message: "Invalid password."
            });

        }

        if (user.status === "suspended") {

            return res.status(403).json({
                success: false,
                message: user.statusReason
                    ? `Your account has been suspended. Reason: ${user.statusReason}`
                    : "Your account has been suspended. Please contact support for assistance."
            });

        }

        if (user.login_fail_count > 0) {
            await authModel.resetLoginFailCount(user._id);
        }

        const deviceSignature = crypto
            .createHash("sha256")
            .update(`${req.headers["user-agent"] || ""}|${req.ip}`)
            .digest("hex");

        const isKnownDevice = user.known_devices.some((d) => d.signature === deviceSignature);

        if (!isKnownDevice) {
            const hadNoDevicesYet = user.known_devices.length === 0;

            await authModel.recordKnownDevice(user._id, { signature: deviceSignature, ip: req.ip });

            if (!hadNoDevicesYet) {
                await notifyUser(user._id, {
                    type: "login",
                    title: "New login detected",
                    message: `Your account was accessed from a new device (IP ${req.ip}). If this wasn't you, change your password immediately.`
                });
            }
        }

        const token = generateToken(user);

        return res.status(200).json({

            success: true,
            message: "Login successful.",

            token,

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,
            message: "Internal Server Error"

        });

    }

};


const forgotPassword = async (req, res) => {

    try {

        const { email } = req.body;

        const user = await authModel.getUserByEmail(email);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Email not found."
            });
        }

        const otp = generateOTP();
        const expiry = generateOTPExpiry();

        await authModel.setPasswordResetOTP(email, otp, expiry);

        await sendPasswordResetOTPEmail(email, user.name, otp);

        return res.status(200).json({
            success: true,
            message: "Password reset OTP sent to your email."
        });

    } catch (error) {

        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

const verifyPasswordResetOTP = async (req, res) => {

    try {

        const { email, otp } = req.body;

        const user = await authModel.getUserByPasswordResetOTP(email, otp);

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP or Email."
            });
        }

        if (new Date() > new Date(user.password_reset_otp_expiry)) {

            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please request a new OTP."
            });
        }

        await authModel.clearPasswordResetOTP(email);

        const resetToken = jwt.sign(
            {
                userEmail: email,
                purpose: "password_reset"
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "10m"
            }
        );

        return res.status(200).json({
            success: true,
            message: "OTP verified successfully.",
            resetToken
        });

    } catch (error) {

        console.error(error);
        return res.status(500).json({

            success: false,
            message: "Internal Server Error"
        });

    }
};


const resetPassword = async (req, res) => {

    try {

        const { resetToken, newPassword } = req.body;

        if (!resetToken) {
            return res.status(401).json({
                success: false,
                message: "Missing reset token."
            });
        }

        let decoded;

        try {
            decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
        } catch (error) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired reset token."
            });
        }

        if (decoded.purpose !== "password_reset") {
            return res.status(401).json({
                success: false,
                message: "Invalid reset token."
            });
        }

        const email = decoded.userEmail;

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        const updatedUser = await authModel.updatePassword(email, hashedPassword);

        if (updatedUser) {
            disconnectUserSockets(updatedUser._id);
            await notifyUser(updatedUser._id, {
                type: "password_change",
                title: "Password changed",
                message: "Your account password was changed. If you didn't do this, contact support immediately."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Password reset successful."
        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};

const logout = async (req, res) => {

    return res.status(200).json({
        success: true,
        message: "Logged out successfully."
    });
};

module.exports = {
    register,
    verifyOTP,
    login,
    forgotPassword,
    verifyPasswordResetOTP,
    resetPassword,
    logout
};