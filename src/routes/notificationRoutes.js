

const express = require("express")
const router = express.Router()

const { verifyToken } = require("../middlewares/verifyToken")
const notificationController = require("../controllers/notificationController")
const { apiLimiter } = require("../middlewares/rateLimitMiddleware")

router.use(apiLimiter)
router.use(verifyToken)

router.get("/", notificationController.listNotifications)
router.patch("/read-all", notificationController.markAllNotificationsRead)

module.exports = router
