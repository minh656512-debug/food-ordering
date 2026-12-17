import { z } from "zod";
import {
    REFUND_REASON_CODES,
    REFUND_RECEIVE_METHOD,
    REFUND_STATUS
} from "../../common/constants/refundStatus.js";
import { optionalText, requiredText } from "../../common/utils/validationFields.js";
import { assertDateRange, DATE_RANGE_MESSAGE, dateRangeShape, paginationShape } from "./order.schema.js";

// Người bán từ chối đơn: bắt buộc nhập lý do
export const rejectOrderSchema = z.object(
    { reason: requiredText("Lý do từ chối", 255) },
    { error: "Vui lòng nhập lý do từ chối" }
);

export const adminRefundOrderSchema = z
    .object({ reason: z.string().trim().max(255).optional() })
    .default({});

const FORBIDDEN_SENSITIVE_KEYS = new Set([
    "otp",
    "pin",
    "password",
    "bankPassword",
    "loginPassword",
    "cvv",
    "cvc"
]);

const uploadImageUrlSchema = z
    .string()
    .trim()
    .max(500, "Đường dẫn ảnh tối đa 500 ký tự")
    .refine(
        (val) =>
            /^\/uploads\/refunds\/[a-zA-Z0-9._-]+$/.test(val) ||
            /^https?:\/\/.+/.test(val),
        "Đường dẫn ảnh không hợp lệ"
    );

const refundItemInputSchema = z.object({
    dishId: z.coerce.number().int().min(1, "Mã món ăn không hợp lệ"),
    shopId: z.coerce.number().int().min(1).optional(),
    quantity: z.coerce.number().int().min(1, "Số lượng hoàn tối thiểu là 1").optional(),
    amount: z.coerce.number().int().min(1).optional()
});

const baseRefundRequestObject = z.object({
    orderId: z.coerce.number().int().min(1, "Mã đơn hàng không hợp lệ").optional(),
    shopId: z.coerce.number().int().min(1, "Mã cửa hàng không hợp lệ").optional(),
    requestedAmount: z.coerce
        .number({ error: "Số tiền yêu cầu hoàn là bắt buộc" })
        .int("Số tiền yêu cầu hoàn phải là số nguyên VNĐ")
        .min(1, "Số tiền yêu cầu hoàn phải lớn hơn 0")
        .optional(),
    refundScope: z.enum(["FULL", "PARTIAL"]).optional(),
    refundItems: z.array(refundItemInputSchema).max(50).optional(),
    reasonCode: z.enum(REFUND_REASON_CODES, {
        error: "Vui lòng chọn lý do hoàn tiền hợp lệ"
    }),
    description: z
        .string()
        .trim()
        .max(1000, "Mô tả chi tiết tối đa 1000 ký tự")
        .nullish()
        .transform((v) => v || ""),
    evidenceImages: z.array(uploadImageUrlSchema).max(5, "Tối đa 5 ảnh minh chứng").default([]),
    receiveMethod: z.enum(Object.values(REFUND_RECEIVE_METHOD), {
        error: "Vui lòng chọn phương thức nhận tiền hoàn (tài khoản ngân hàng hoặc ảnh QR)"
    }),
    bankName: optionalText("Tên ngân hàng", 120),
    bankAccountNumber: z
        .string()
        .trim()
        .max(50, "Số tài khoản tối đa 50 ký tự")
        .nullish()
        .transform((v) => (v ? v.replace(/\s+/g, "") : null)),
    bankAccountHolder: optionalText("Tên chủ tài khoản", 120),
    receiveQrImage: uploadImageUrlSchema.nullish().transform((v) => v || null)
});

export const createRefundRequestSchema = baseRefundRequestObject
    .passthrough()
    .superRefine((data, ctx) => {
        for (const key of Object.keys(data)) {
            if (FORBIDDEN_SENSITIVE_KEYS.has(key) && data[key] !== undefined && data[key] !== null && data[key] !== "") {
                ctx.addIssue({
                    code: "custom",
                    path: [key],
                    message: "Hệ thống không thu thập mật khẩu ngân hàng, mã OTP hoặc mã PIN"
                });
            }
        }

        if (data.reasonCode === "OTHER" && (!data.description || data.description.trim().length < 5)) {
            ctx.addIssue({
                code: "custom",
                path: ["description"],
                message: "Vui lòng nhập mô tả chi tiết (tối thiểu 5 ký tự) khi chọn Lý do khác"
            });
        }

        if (data.receiveMethod === REFUND_RECEIVE_METHOD.BANK_ACCOUNT) {
            if (!data.bankName) {
                ctx.addIssue({
                    code: "custom",
                    path: ["bankName"],
                    message: "Vui lòng nhập tên ngân hàng nhận tiền"
                });
            }
            if (!data.bankAccountNumber || !/^[A-Za-z0-9]{4,34}$/.test(data.bankAccountNumber)) {
                ctx.addIssue({
                    code: "custom",
                    path: ["bankAccountNumber"],
                    message: "Số tài khoản ngân hàng không hợp lệ (4-34 ký tự chữ/số)"
                });
            }
            if (!data.bankAccountHolder || data.bankAccountHolder.length < 2) {
                ctx.addIssue({
                    code: "custom",
                    path: ["bankAccountHolder"],
                    message: "Vui lòng nhập tên chủ tài khoản"
                });
            }
        }

        if (data.receiveMethod === REFUND_RECEIVE_METHOD.BANK_QR && !data.receiveQrImage) {
            ctx.addIssue({
                code: "custom",
                path: ["receiveQrImage"],
                message: "Vui lòng tải lên ảnh QR nhận tiền ngân hàng"
            });
        }
    });

export const cancelRefundSchema = z
    .object({
        note: optionalText("Ghi chú hủy yêu cầu", 500)
    })
    .default({});

export const storeApproveRefundSchema = z
    .object({
        note: optionalText("Phản hồi cửa hàng", 500)
    })
    .default({});

export const storeRejectRefundSchema = z.object(
    {
        reason: z
            .string({ error: "Lý do từ chối là bắt buộc" })
            .trim()
            .min(5, "Lý do từ chối tối thiểu 5 ký tự")
            .max(500, "Lý do từ chối tối đa 500 ký tự")
    },
    { error: "Vui lòng nhập lý do từ chối" }
);

export const storeSubmitTransferSchema = z.object(
    {
        transferredAmount: z.coerce
            .number({ error: "Số tiền thực tế đã chuyển là bắt buộc" })
            .int("Số tiền đã chuyển phải là số nguyên VNĐ")
            .min(1, "Số tiền đã chuyển phải lớn hơn 0"),
        transferBankName: requiredText("Ngân hàng chuyển tiền", 120),
        transferTransactionCode: requiredText("Mã giao dịch", 120),
        transferredAt: z
            .string({ error: "Thời gian chuyển khoản là bắt buộc" })
            .trim()
            .min(1, "Thời gian chuyển khoản không được để trống")
            .refine((val) => !Number.isNaN(new Date(val).getTime()), "Thời gian chuyển khoản không hợp lệ"),
        transferReceiptImage: uploadImageUrlSchema,
        transferNote: optionalText("Ghi chú chuyển khoản", 500)
    },
    { error: "Thông tin xác nhận chuyển tiền không hợp lệ" }
);

export const adminVerifyRefundSchema = z
    .object({
        note: optionalText("Ghi chú xác minh của Admin", 500)
    })
    .default({});

export const adminRequestEvidenceSchema = z.object(
    {
        note: z
            .string({ error: "Nội dung cần bổ sung là bắt buộc" })
            .trim()
            .min(5, "Nội dung yêu cầu bổ sung tối thiểu 5 ký tự")
            .max(500, "Nội dung yêu cầu bổ sung tối đa 500 ký tự")
    },
    { error: "Vui lòng nhập nội dung cần bổ sung" }
);

export const adminRejectRefundSchema = z.object(
    {
        reason: z
            .string({ error: "Lý do từ chối xác minh là bắt buộc" })
            .trim()
            .min(5, "Lý do từ chối tối thiểu 5 ký tự")
            .max(500, "Lý do từ chối tối đa 500 ký tự")
    },
    { error: "Vui lòng nhập lý do từ chối xác minh" }
);

export const listRefundsQuerySchema = z
    .object({
        ...paginationShape,
        ...dateRangeShape,
        status: z.enum(Object.values(REFUND_STATUS)).optional(),
        search: z.string().trim().max(100).optional(),
        shopId: z.coerce.number().int().min(1).optional(),
        orderId: z.coerce.number().int().min(1).optional()
    })
    .refine(assertDateRange, { message: DATE_RANGE_MESSAGE, path: ["from"] });
