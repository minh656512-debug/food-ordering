import AppError from "../utils/AppError.js";
import { fail } from "../utils/apiResponse.js";

// Route không tồn tại -> 404 theo định dạng chung.
export const notFoundHandler = (req, res) => {
    console.warn(`[404 NOT FOUND] ${req.method} ${req.originalUrl}`);
    res.status(404).json(fail(`Không tìm thấy ${req.method} ${req.originalUrl}`, "NOT_FOUND"));
};

// Nơi duy nhất biến mọi lỗi thành response. Phải đăng ký CUỐI CÙNG trong app.js.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
    // Lỗi nghiệp vụ / lỗi validate do mình chủ động ném
    if (err instanceof AppError) {
        return res.status(err.status).json(fail(err.message, err.errorCode, err.errors));
    }

    // Lỗi upload Multer (vượt dung lượng, vượt số lượng tệp...)
    if (err?.name === "MulterError") {
        const message =
            err.code === "LIMIT_FILE_SIZE"
                ? "Dung lượng mỗi ảnh tối đa 5MB"
                : err.code === "LIMIT_FILE_COUNT"
                  ? "Chỉ được tải tối đa 5 ảnh mỗi lần"
                  : "Tệp tải lên không hợp lệ";
        return res.status(400).json(fail(message, "UPLOAD_ERROR"));
    }

    // JSON gửi lên sai cú pháp (do express.json ném)
    if (err.type === "entity.parse.failed") {
        return res.status(400).json(fail("Dữ liệu JSON không hợp lệ", "INVALID_JSON"));
    }

    // Vi phạm UNIQUE trong database (hai request trùng nhau chạy cùng lúc)
    if (err.code === "P2002") {
        return res.status(409).json(fail("Dữ liệu đã tồn tại", "DUPLICATE_ENTRY"));
    }

    // Vi phạm khóa ngoại (xóa bản ghi đang được tham chiếu)
    if (err.code === "P2003") {
        return res
            .status(409)
            .json(
                fail("Dữ liệu đang được sử dụng ở nơi khác, không thể xóa", "FOREIGN_KEY_CONSTRAINT")
            );
    }

    // Không tìm thấy bản ghi cần cập nhật / xóa
    if (err.code === "P2025") {
        return res.status(404).json(fail("Không tìm thấy dữ liệu yêu cầu", "NOT_FOUND"));
    }

    // Lỗi không lường trước: ghi log để dev xem, không lộ chi tiết cho client
    console.error(err);
    return res.status(500).json(fail("Lỗi máy chủ, vui lòng thử lại sau", "INTERNAL_ERROR"));
};
