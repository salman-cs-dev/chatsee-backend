
const multer = require("multer");

const storage = multer.memoryStorage();

const imageFileFilter = (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
        return cb(new Error("Only image files are allowed"));
    }
    cb(null, true);
};

const uploadProfileImage = multer({
    storage,
    fileFilter: imageFileFilter,
    limits: { fileSize: 2 * 1024 * 1024 }
}).single("image");

const handleProfileImageUpload = (req, res, next) => {
    uploadProfileImage(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            return res.status(400).json({
                success: false,
                message: error.code === "LIMIT_FILE_SIZE"
                    ? "Image must be smaller than 2MB"
                    : error.message
            });
        }

        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        next();
    });
};

const audioFileFilter = (req, file, cb) => {
    if (!file.mimetype.startsWith("audio/")) {
        return cb(new Error("Only audio files are allowed"));
    }
    cb(null, true);
};

const uploadVoiceMessage = multer({
    storage,
    fileFilter: audioFileFilter,
    limits: { fileSize: 10 * 1024 * 1024 }
}).single("audio");

const handleVoiceMessageUpload = (req, res, next) => {
    uploadVoiceMessage(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            return res.status(400).json({
                success: false,
                message: error.code === "LIMIT_FILE_SIZE"
                    ? "Voice message must be smaller than 10MB"
                    : error.message
            });
        }

        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        next();
    });
};

module.exports = {
    handleProfileImageUpload,
    handleVoiceMessageUpload
};
