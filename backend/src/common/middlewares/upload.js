import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import AppError from "../utils/AppError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REFUND_UPLOAD_DIR = path.resolve(__dirname, "../../../uploads/refunds");
export const MEDIA_UPLOAD_DIR = path.resolve(__dirname, "../../../uploads/media");
fs.mkdirSync(REFUND_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const createDiskStorage = (dir, prefix) =>
    multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, dir),
        filename: (_req, file, cb) => {
            const ext = path.extname(file.originalname || "").toLowerCase();
            const safeExt = ALLOWED_EXT.has(ext) ? ext : ".jpg";
            cb(null, `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`);
        }
    });

const imageFileFilter = (_req, file, cb) => {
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
};

export const refundImageUpload = multer({
    storage: createDiskStorage(REFUND_UPLOAD_DIR, "ref"),
    limits: { files: 5, fileSize: MAX_FILE_SIZE },
    fileFilter: imageFileFilter
});

export const mediaImageUpload = multer({
    storage: createDiskStorage(MEDIA_UPLOAD_DIR, "media"),
    limits: { files: 1, fileSize: MAX_FILE_SIZE },
    fileFilter: imageFileFilter
});

export const hasMagicBytes = (buf) => {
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

const DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

const EXT_BY_MIME = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
};

export const saveBase64Image = (dataUrl, prefix = "media") => {
    if (typeof dataUrl !== "string") {
        throw new AppError(400, "INVALID_IMAGE_DATA", "Dữ liệu ảnh không hợp lệ");
    }
    const match = dataUrl.trim().match(DATA_URL_REGEX);
    if (!match) {
        throw new AppError(
            400,
            "INVALID_IMAGE_TYPE",
            "Chỉ chấp nhận ảnh định dạng JPG, PNG hoặc WEBP (base64)"
        );
    }
    const mime = match[1].toLowerCase();
    const base64Body = match[2].replace(/\s+/g, "");
    const buffer = Buffer.from(base64Body, "base64");
    if (!buffer.length || buffer.length > MAX_FILE_SIZE) {
        throw new AppError(400, "INVALID_IMAGE_SIZE", "Dung lượng ảnh phải từ 1 byte đến 5MB");
    }
    if (!hasMagicBytes(buffer)) {
        throw new AppError(
            400,
            "INVALID_IMAGE_CONTENT",
            "Nội dung tệp không phải ảnh JPG, PNG hoặc WEBP hợp lệ"
        );
    }
    const ext = EXT_BY_MIME[mime] || ".jpg";
    const safePrefix = String(prefix || "media").replace(/[^a-z0-9_-]/gi, "").slice(0, 20) || "media";
    const filename = `${safePrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    fs.writeFileSync(path.join(MEDIA_UPLOAD_DIR, filename), buffer);
    return `/uploads/media/${filename}`;
};
