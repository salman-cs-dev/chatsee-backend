
const Notification = require("./Notification");

const createNotification = async ({ user, type, title, message }) => {
    return Notification.create({ user, type, title, message });
};

const getUserNotifications = async (userId) => {
    return Notification.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(100);
};

const getUnreadCount = async (userId) => {
    return Notification.countDocuments({ user: userId, read: false });
};

const markAllRead = async (userId) => {
    return Notification.updateMany({ user: userId, read: false }, { read: true });
};

module.exports = {
    createNotification,
    getUserNotifications,
    getUnreadCount,
    markAllRead
};
