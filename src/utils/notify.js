
const notificationModel = require("../models/notificationModel");
const { getIO } = require("../socket");

// Single entry point for creating a notification and pushing it live —
// every trigger (login, password change, report, unusual activity) calls
// this instead of duplicating the "persist + emit" pair itself.
const notifyUser = async (userId, { type, title, message }) => {
    const notification = await notificationModel.createNotification({ user: userId, type, title, message });

    const io = getIO();
    if (io) {
        io.to(String(userId)).emit("notification:new", {
            notification: {
                id: notification._id,
                type: notification.type,
                title: notification.title,
                message: notification.message,
                read: notification.read,
                createdAt: notification.createdAt
            }
        });
    }

    return notification;
};

module.exports = { notifyUser };
