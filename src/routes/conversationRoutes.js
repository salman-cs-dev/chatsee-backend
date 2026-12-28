

const express = require("express")
const router = express.Router()

const { verifyToken } = require("../middlewares/verifyToken")
const conversationController = require("../controllers/conversationController")
const { apiLimiter } = require("../middlewares/rateLimitMiddleware")

router.use(apiLimiter)
router.use(verifyToken)

router.get("/", conversationController.listConversations)
router.post("/", conversationController.startConversation)
router.get("/archived", conversationController.listArchivedConversations)
router.patch("/:id/archive", conversationController.archiveConversation)
router.patch("/:id/unarchive", conversationController.unarchiveConversation)
router.patch("/:id/report", conversationController.reportConversation)

module.exports = router