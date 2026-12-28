
const express = require("express")
const router = express.Router()

const authController = require('../controllers/authController')
const { authLimiter } = require("../middlewares/rateLimitMiddleware");

router.use(authLimiter);

router.post("/register", authController.register);
router.post("/verify-otp", authController.verifyOTP);
router.post("/login", authController.login);
router.post("/forgot-password", authController.forgotPassword);
router.post("/verify-password-reset-otp", authController.verifyPasswordResetOTP);
router.post("/reset-password", authController.resetPassword);
router.post("/logout", authController.logout);

module.exports = router
