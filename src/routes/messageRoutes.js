

const express = require("express")
const router = express.Router()

const { verifyToken } = require("../middlewares/verifyToken")
const messageController = require("../controllers/messageController")
const { apiLimiter } = require("../middlewares/rateLimitMiddleware")
const { handleVoiceMessageUpload } = require("../middlewares/uploadMiddleware")

router.use(apiLimiter)
router.use(verifyToken)

router.get("/:conversationId", messageController.getMessages)
router.post("/:conversationId", messageController.sendMessage)
router.post("/:conversationId/voice", handleVoiceMessageUpload, messageController.uploadVoiceMessage)
router.patch("/:conversationId/read", messageController.markRead)

router.patch("/message/:messageId", messageController.editMessage)
router.delete("/message/:messageId/me", messageController.deleteForMe)
router.delete("/message/:messageId/everyone", messageController.deleteForEveryone)
router.patch("/message/:messageId/star", messageController.toggleStar)
router.patch("/message/:messageId/pin", messageController.togglePin)
router.post("/message/:messageId/report", messageController.reportMessage)

module.exports = router