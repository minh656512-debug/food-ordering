import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { menuApi } from '../../api/menuApi';
import { useAuth } from '../../hooks/useAuth';

const getStoredAvatar = (user) => {
  if (!user) return '';
  const key = `userAvatar_${user.accountId || user.username}`;
  return localStorage.getItem(key) || '';
};

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => getStoredAvatar(user));
  const [cartCount, setCartCount] = useState(0);
  const [badgeGlow, setBadgeGlow] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
      setCartCount(0);
      return;
    }
    menuApi
      .getCart()
      .then((res) => {
        const items = res.data?.items || [];
        const total = items.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
        setCartCount(total);
      })
      .catch(() => {});
  }, [user, location.pathname]);

  useEffect(() => {
    const handleCartHit = () => {
      setCartCount((c) => c + 1);
      setBadgeGlow(true);
      setTimeout(() => setBadgeGlow(false), 600);
    };
    window.addEventListener('chibi-cart-hit', handleCartHit);
    return () => window.removeEventListener('chibi-cart-hit', handleCartHit);
  }, []);

  useEffect(() => {
    setAvatarUrl(getStoredAvatar(user));
  }, [user]);

  useEffect(() => {
    const handleAvatarChange = () => setAvatarUrl(getStoredAvatar(user));
    window.addEventListener('avatar-updated', handleAvatarChange);
    return () => window.removeEventListener('avatar-updated', handleAvatarChange);
  }, [user]);

  // Đóng menu khi chuyển trang hoặc click ra ngoài / nhấn Escape
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const displayName = user?.fullName || user?.username || 'Tài khoản';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2 font-semibold text-lg text-slate-900 tracking-tight">
          <img src="/logo.png" alt="FoodOrderVN" className="w-8 h-8 object-cover rounded-full" />
          <span>
            FoodOrder<span className="text-orange-600">VN</span>
          </span>
        </Link>

        <nav className="flex items-center gap-5 text-sm font-medium">
          <Link to="/" className="text-slate-600 hover:text-slate-900 transition-colors">
            Trang chủ
          </Link>
          <Link to="/search" className="text-slate-600 hover:text-slate-900 transition-colors">
            Tìm món
          </Link>
          <Link
            to="/cart"
            id="cart-icon-target"
            className="relative text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5 px-2 py-1 rounded-xl"
          >
            <svg className="w-4 h-4 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <span>Giỏ hàng</span>
            {cartCount > 0 && (
              <span
                className={`ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center transition-all duration-300 ${
                  badgeGlow
                    ? 'bg-orange-500 text-white scale-125 shadow-[0_0_12px_rgba(249,115,22,0.85)]'
                    : 'bg-orange-600 text-white'
                }`}
              >
                {cartCount}
              </span>
            )}
          </Link>
          <Link to="/orders" className="text-slate-600 hover:text-slate-900 transition-colors">
            Đơn hàng
          </Link>

          {user?.role === 'SELLER' && (
            <Link to="/seller/orders" className="text-orange-600 hover:text-orange-700 transition-colors">
              Quản lý quán
            </Link>
          )}

          {user?.role === 'ADMIN' && (
            <Link to="/admin/transactions" className="text-orange-600 hover:text-orange-700 transition-colors">
              Quản trị hệ thống
            </Link>
          )}

          {user ? (
            <div className="relative pl-4 border-l border-slate-200" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-slate-300 bg-slate-100 text-slate-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-6 h-6 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-orange-50 text-orange-700 border border-orange-200/70 flex items-center justify-center text-[11px] font-semibold">
                    {initials || 'U'}
                  </span>
                )}
                <span className="hidden sm:inline text-slate-800 max-w-[120px] truncate">
                  {displayName}
                </span>
                <svg className="w-4 h-4 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>

              {/* Menu cấp 2 của Setting */}
              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-slate-200 shadow-lg py-1.5 z-50"
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900 truncate">{displayName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {user.role === 'ADMIN' ? 'Quản trị viên' : user.role === 'SELLER' ? 'Chủ cửa hàng' : 'Khách hàng'}
                    </div>
                  </div>

                  <div className="py-1">
                    {/* Mục 1: Profile */}
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <svg className="w-4 h-4 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>Profile</span>
                    </Link>

                    {/* Mục 2: Đơn hàng / Quản lý theo vai trò */}
                    <Link
                      to={
                        user.role === 'ADMIN'
                          ? '/admin/transactions'
                          : user.role === 'SELLER'
                            ? '/seller/orders'
                            : '/orders'
                      }
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <svg className="w-4 h-4 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                        <rect x="9" y="3" width="6" height="4" rx="1" />
                        <path d="M9 12h6M9 16h4" />
                      </svg>
                      <span>
                        {user.role === 'ADMIN'
                          ? 'Bảng quản trị'
                          : user.role === 'SELLER'
                            ? 'Quản lý đơn hàng'
                            : 'Đơn hàng của tôi'}
                      </span>
                    </Link>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    {/* Mục 3: Đăng xuất */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left"
                    >
                      <svg className="w-4 h-4 text-rose-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
              <Link
                to="/login"
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-medium hover:bg-orange-700 transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
