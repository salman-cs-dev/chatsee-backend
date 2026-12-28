const jwt = require("jsonwebtoken");

const generateToken = (user) => {

    return jwt.sign(

        {
            id: user._id,
            name: user.name,
            email: user.email,
            tokenVersion: user.token_version ?? 0
        },

        process.env.JWT_SECRET,

        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m"
        }

    );

};

module.exports = generateToken;