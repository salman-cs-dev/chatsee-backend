
const jwt = require("jsonwebtoken")
const authModel = require("../models/authModel")

const verifyToken = async (req, res, next) => {

    const authHeader = req.headers.authorization;

    if(!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success : false,
            message : "Invalid Token! Access Denied"
        })
    }

    const token = authHeader.split(" ")[1];
    let decoded;

    try {

        decoded = jwt.verify(token, process.env.JWT_SECRET);
        
    } catch (error) {

        return res.status(401).json({
            success: false,
            message : "Your session expired. Please login again"
        })
        
    }

    if (
        typeof decoded !== "object" ||
        decoded === null ||
        !decoded.id ||
        !Number.isInteger(decoded.tokenVersion)
    ) {
        return res.status(401).json({
            success: false,
            message: "Your session expired. Please login again"
        });
    }

    try {
        const user = await authModel.getTokenVersionById(decoded.id);

        if (!user || decoded.tokenVersion !== user.token_version) {
            return res.status(401).json({
                success: false,
                message: "Your session expired. Please login again"
            });
        }

        req.user = decoded;
        return next();
    } catch (error) {
        console.error("Token validation failed:", error);
        return res.status(503).json({
            success: false,
            message: "Authentication service unavailable."
        });
    }

}

module.exports = {
    verifyToken 
}