


const express = require("express")
const router = express.Router()

const {verifyToken} = require("../middlewares/verifyToken")
const userController = require('../controllers/userController')
const { apiLimiter } = require("../middlewares/rateLimitMiddleware");
const { handleProfileImageUpload } = require("../middlewares/uploadMiddleware");

router.use(apiLimiter);

router.get("/profile", verifyToken, userController.userProfile);
router.patch("/profile", verifyToken, userController.updateProfile);
router.patch("/profile/image", verifyToken, handleProfileImageUpload, userController.uploadProfileImage);
router.get("/search", verifyToken, userController.searchUser);
router.get("/archive-password/status", verifyToken, userController.getArchiveLockStatus);
router.post("/archive-password", verifyToken, userController.setArchivePassword);
router.post("/archive-password/verify", verifyToken, userController.verifyArchivePassword);


module.exports = router