import { useNavigate } from 'react-router-dom';
import { menuApi } from '../api/menuApi';
import { ROLES } from '../utils/constants';
import { triggerChibiFlyToCart } from '../utils/chibiCartAnimation';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

// Thêm món vào giỏ: bắt đăng nhập, chỉ khách hàng mới có giỏ hàng
export function useAddToCart() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  return async (dish, eventOrEl) => {
    if (!user) {
      toast.info('Vui lòng đăng nhập để thêm món vào giỏ');
      navigate('/login');
      return;
    }
    if (user.role !== ROLES.CUSTOMER) {
      toast.error('Chỉ tài khoản khách hàng mới dùng được giỏ hàng');
      return;
    }
    triggerChibiFlyToCart(eventOrEl, dish);
    try {
      const res = await menuApi.addToCart({ dishId: dish.id, quantity: 1 });
      window.dispatchEvent(new Event('cart-updated'));
      toast.success(res.message || 'Đã thêm vào giỏ hàng');
    } catch (err) {
      toast.error(err?.message || 'Không thể thêm vào giỏ hàng');
    }
  };
}

// Đặt hàng ngay: thêm món vào giỏ và chuyển thẳng sang trang thanh toán (/checkout)
export function useOrderNow() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  return async (dish) => {
    if (!user) {
      toast.info('Vui lòng đăng nhập để đặt hàng');
      navigate('/login');
      return;
    }
    if (user.role !== ROLES.CUSTOMER) {
      toast.error('Chỉ tài khoản khách hàng mới có thể đặt hàng');
      return;
    }
    try {
      await menuApi.addToCart({ dishId: dish.id, quantity: 1 });
      navigate('/checkout');
    } catch (err) {
      toast.error(err?.message || 'Không thể đặt hàng ngay lúc này');
    }
  };
}
