import AppError from "../../common/utils/AppError.js";
import * as customerMapper from "./customer.mapper.js";
import * as customerRepository from "./customer.repository.js";
import { calculateLoyaltyPoints } from "./loyalty.rules.js";
import { assertContactAvailable } from "./profile.service.js";

const findCustomerOrFail = async (accountId) => {
    const customer = await customerRepository.findByAccountId(accountId);
    if (!customer) {
        throw new AppError(404, "CUSTOMER_NOT_FOUND", "Không tìm thấy hồ sơ khách hàng");
    }
    return customer;
};

export const getProfile = async (accountId) =>
    customerMapper.toCustomerResponse(await findCustomerOrFail(accountId));

export const updateProfile = async (accountId, data) => {
    const customer = await findCustomerOrFail(accountId);
    await assertContactAvailable(customerRepository, data, customer.id);

    const updated = await customerRepository.update(customer.id, data);
    return customerMapper.toCustomerResponse(updated);
};

// Cộng điểm tích lũy khi đơn hoàn tất. BE3 gọi hàm này TRONG transaction chuyển đơn sang COMPLETED:
//   await awardLoyaltyPoints(order.customerId, order.totalAmount, tx);
// "Chỉ cộng một lần mỗi đơn" được đảm bảo ở phía gọi: đơn chỉ chuyển DELIVERING -> COMPLETED
// được một lần (updateStatusIf), nên hàm này cũng chỉ chạy một lần cho mỗi đơn.
// Trả về số điểm đã cộng (0 nếu đơn dưới 10.000 đồng).
export const awardLoyaltyPoints = async (customerId, totalAmount, db) => {
    const points = calculateLoyaltyPoints(totalAmount);
    if (points > 0) {
        await customerRepository.addLoyaltyPoints(customerId, points, db);
    }
    return points;
};
