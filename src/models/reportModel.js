
const Report = require("./Report");

const createReport = async ({ reporter, reportedUser, reportedMessage, category, reason }) => {
    return Report.create({ reporter, reportedUser, reportedMessage, category, reason });
};

module.exports = {
    createReport
};
