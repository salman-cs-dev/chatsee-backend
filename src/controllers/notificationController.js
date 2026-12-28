
const notificationModel = require("../models/notificationModel");

const toNotificationDTO = (notification) => ({
    id: notification._id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    read: notification.read,
    createdAt: notification.createdAt
});

const listNotifications = async (req, res) => {
    try {
        const userId = req.user.id;

        const [notifications, unreadCount] = await Promise.all([
            notificationModel.getUserNotifications(userId),
            notificationModel.getUnreadCount(userId)
        ]);

        res.status(200).json({
            success: true,
            notifications: notifications.map(toNotificationDTO),
            unreadCount
        });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

const markAllNotificationsRead = async (req, res) => {
    try {
        const userId = req.user.id;
        await notificationModel.markAllRead(userId);

        res.status(200).json({ success: true });
    } catch (error) {
        console.log(error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
};

module.exports = {
    listNotifications,
    markAllNotificationsRead
};
