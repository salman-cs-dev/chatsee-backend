
const express = require("express")
const morgan = require("morgan")
const cors = require("cors")
const helmet = require("helmet")
const compression = require("compression")

const authRoutes = require("./routes/authRoutes")
const userRoutes = require("./routes/userRoutes")
const conversationRoutes = require("./routes/conversationRoutes")
const messageRoutes = require("./routes/messageRoutes")
const notificationRoutes = require("./routes/notificationRoutes")

const app = express()

// Behind a reverse proxy (Render/Heroku/Nginx) so express-rate-limit and
// req.ip see the real client IP from X-Forwarded-For instead of the proxy's.
app.set("trust proxy", 1)

app.use(helmet())
app.use(morgan("dev"))
app.use(cors({
    origin: true,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
}))
app.use(compression())
app.use(express.json({ limit: "1mb" }))

app.use("/api/v1/auth", authRoutes)
app.use("/api/v1/users", userRoutes)
app.use("/api/v1/conversations", conversationRoutes)
app.use("/api/v1/messages", messageRoutes)
app.use("/api/v1/notifications", notificationRoutes)

app.get("/", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "ChatSee Backend is running"
    })
})

app.get("/api/v1/health", (req, res) => {
    return res.status(200).json({
        status: "Backend is in Good Condition",
        uptime: process.uptime()
    })
})

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route Not Found!."
    })
})

module.exports = app