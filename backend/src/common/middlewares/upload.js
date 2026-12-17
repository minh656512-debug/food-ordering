import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import AppError from "../utils/AppError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REFUND_UPLOAD_DIR = path.resolve(__dirname, "../../../uploads/refunds");
fs.mkdirSync(REFUND_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, REFUND_UPLOAD_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        const safeExt = ALLOWED_EXT.has(ext) ? ext : ".jpg";
        cb(null, `ref_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`);
    }
});

export const refundImageUpload = multer({
    storage,
    limits: { files: 5, fileSize: MAX_FILE_SIZE },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        if (!ALLOWED_MIME.has(file.mimetype) || (ext && !ALLOWED_EXT.has(ext))) {
            return cb(
                new AppError(
                    400,
                    "INVALID_IMAGE_TYPE",
                    "Chỉ chấp nhận ảnh định dạng JPG, PNG hoặc WEBP (tối đa 5MB)"
                )
            );
        }
        cb(null, true);
    }
});

const hasMagicBytes = (buf) => {
    if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
    ) {
        return true;
    }
    // WEBP: RIFF....WEBP
    if (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return true;
    }
    return false;
};

const cleanupFiles = (files = []) => {
    for (const file of files) {
        if (file?.path && fs.existsSync(file.path)) {
            try {
                fs.unlinkSync(file.path);
            } catch {
                // ignore
            }
        }
    }
};

// Kiểm tra nội dung thực của ảnh (magic bytes) để chặn file giả mạo MIME/extension
export const validateUploadedImages = (req, _res, next) => {
    const files = req.files || (req.file ? [req.file] : []);
    if (files.length === 0) return next();

    try {
        for (const file of files) {
            if (!file?.path || !fs.existsSync(file.path)) {
                cleanupFiles(files);
                return next(new AppError(400, "INVALID_IMAGE_CONTENT", "Tệp ảnh tải lên không hợp lệ"));
            }
            const stat = fs.statSync(file.path);
            if (!stat.size || stat.size > MAX_FILE_SIZE) {
                cleanupFiles(files);
                return next(
                    new AppError(400, "INVALID_IMAGE_SIZE", "Dung lượng ảnh phải từ 1 byte đến 5MB")
                );
            }
            const fd = fs.openSync(file.path, "r");
            const header = Buffer.alloc(16);
            try {
                fs.readSync(fd, header, 0, 16, 0);
            } finally {
                fs.closeSync(fd);
            }
            if (!hasMagicBytes(header)) {
                cleanupFiles(files);
                return next(
                    new AppError(
                        400,
                        "INVALID_IMAGE_CONTENT",
                        "Nội dung tệp không phải ảnh JPG, PNG hoặc WEBP hợp lệ"
                    )
                );
            }
        }
        return next();
    } catch (err) {
        cleanupFiles(files);
        return next(err);
    }
};
