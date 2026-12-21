import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ChefHat,
  Home,
  UtensilsCrossed,
  Store,
  Tag,
  ClipboardList,
  ShoppingCart,
  User,
  LogOut,
  ChevronDown,
  Menu,
  X,
  LayoutDashboard,
  Star,
} from 'lucide-react';
import { USE_MOCK } from '../../api/axiosClient';
import { menuApi } from '../../api/menuApi';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { resetScrollToTop } from '../common/ScrollToTop';

const getStoredAvatar = (user) => {
  if (!user) return '';
  if (!USE_MOCK) return resolveAssetUrl(user.avatar || '');
  const key = `userAvatar_${user.accountId || user.username}`;
  return localStorage.getItem(key) || resolveAssetUrl(user.avatar || '');
};

export default function Header({ floating = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => getStoredAvatar(user));
  const [cartCount, setCartCount] = useState(0);
  const [badgePop, setBadgePop] = useState(false);
  const dropdownRef = useRef(null);

  const refreshCartCount = React.useCallback(() => {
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
  }, [user]);

  useEffect(() => {
    refreshCartCount();
  }, [refreshCartCount, location.pathname]);

  useRealtimeRefresh(['cart', 'orders'], refreshCartCount, {
    enabled: Boolean(user && user.role === 'CUSTOMER'),
  });

  useEffect(() => {
    const handleCartHit = () => {
      setCartCount((c) => c + 1);
      setBadgePop(true);
      setTimeout(() => setBadgePop(false), 400);
    };
    const handleCartSync = (e) => {
      const nextCount = Number(e?.detail?.count);
      if (!Number.isNaN(nextCount) && nextCount >= 0) {
        setCartCount(nextCount);
        if (e?.detail?.pulse) {
          setBadgePop(true);
          setTimeout(() => setBadgePop(false), 400);
        }
      }
    };
    window.addEventListener('chibi-cart-hit', handleCartHit);
    window.addEventListener('cart-sync', handleCartSync);
    return () => {
      window.removeEventListener('chibi-cart-hit', handleCartHit);
      window.removeEventListener('cart-sync', handleCartSync);
    };
  }, []);

  useEffect(() => {
    setAvatarUrl(getStoredAvatar(user));
  }, [user]);

  useEffect(() => {
    const handleAvatarChange = () => setAvatarUrl(getStoredAvatar(user));
    window.addEventListener('avatar-updated', handleAvatarChange);
    return () => window.removeEventListener('avatar-updated', handleAvatarChange);
  }, [user]);

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setMobileOpen(false);
      }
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

  const isNavActive = (path, hash = '') => {
    if (hash) return location.pathname === '/' && location.hash === hash;
    if (path === '/') return location.pathname === '/' && !location.hash;
    return location.pathname.startsWith(path);
  };

  const navItems = [
    { to: '/', label: 'Trang chủ', Icon: Home, active: isNavActive('/') },
    { to: '/search', label: 'Thực đơn', Icon: UtensilsCrossed, active: isNavActive('/search') },
    { to: '/restaurants', label: 'Nhà hàng', Icon: Store, active: isNavActive('/restaurants') },
    { to: '/promotions', label: 'Ưu đãi', Icon: Tag, active: isNavActive('/promotions') },
    { to: '/orders', label: 'Đơn hàng', Icon: ClipboardList, active: isNavActive('/orders') },
  ];

  const handleNavClick = (item, e) => {
    if (item.to.startsWith('/#')) {
      const targetId = item.to.slice(2);
      if (location.pathname === '/') {
        e.preventDefault();
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    resetScrollToTop();
  };

  return (
    <header className={`${floating ? 'fixed top-3 inset-x-0' : 'sticky top-3'} z-40 px-4 sm:px-6`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-5 h-16 rounded-2xl lg:rounded-full bg-white/95 backdrop-blur-md border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] flex items-center justify-between gap-3">
        {/* Brand logo */}
        <Link
          to="/"
          onClick={resetScrollToTop}
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-xl pr-1"
        >
          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ChefHat className="w-5 h-5" strokeWidth={2} />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            foodOrder <span className="text-[#0EA5E9]">VN</span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={(e) => handleNavClick(item, e)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${
                  item.active
                    ? 'bg-[#0B74E5] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#0B74E5] hover:bg-sky-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {user?.role === 'SELLER' && (
            <Link
              to="/seller/orders"
              onClick={resetScrollToTop}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />
              <span>Quản lý quán</span>
            </Link>
          )}

          {user?.role === 'ADMIN' && (
            <Link
              to="/admin/statistics"
              onClick={resetScrollToTop}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium text-[#0284C7] bg-sky-50 hover:bg-sky-100 transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />
              <span>Quản trị</span>
            </Link>
          )}
        </nav>

        {/* Right utilities */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <Link
            to="/cart"
            id="cart-icon-target"
            onClick={resetScrollToTop}
            aria-label="Giỏ hàng"
            title="Giỏ hàng"
            className={`relative w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
              isNavActive('/cart')
                ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                : 'border-sky-100 bg-sky-50/60 text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-[#0B74E5]'
            }`}
          >
            <ShoppingCart className="w-[18px] h-[18px]" strokeWidth={1.85} />
            {cartCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-semibold tabular-nums flex items-center justify-center transition-transform duration-200 bg-[#F97316] text-white shadow-sm ${
                  badgePop ? 'scale-115' : 'scale-100'
                }`}
              >
                {cartCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border text-sm font-medium transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-[#0B74E5] bg-sky-50 text-slate-900'
                    : 'border-sky-100 bg-white hover:border-sky-200 hover:bg-sky-50/60 text-slate-700'
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-7 h-7 rounded-full object-cover border border-sky-200"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center text-xs font-semibold">
                    {initials || 'U'}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate text-xs font-medium text-slate-800">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.8} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-sky-100 bg-white shadow-[0_14px_34px_rgba(14,165,233,0.14)] py-1.5 z-50"
                >
                  <div className="px-4 py-2.5 border-b border-sky-50">
                    <div className="text-xs font-semibold text-slate-900 truncate">{displayName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {user.role === 'ADMIN'
                        ? 'Quản trị viên'
                        : user.role === 'SELLER'
                          ? 'Chủ cửa hàng'
                          : 'Khách hàng'}
                    </div>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        resetScrollToTop();
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-[#0B74E5] transition-colors"
                    >
                      <User className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
                      <span>Tài khoản của tôi</span>
                    </Link>

                    <Link
                      to={
                        user.role === 'ADMIN'
                          ? '/admin/statistics'
                          : user.role === 'SELLER'
                            ? '/seller/orders'
                            : '/orders'
                      }
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        resetScrollToTop();
                      }}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-[#0B74E5] transition-colors"
                    >
                      <ClipboardList className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
                      <span>
                        {user.role === 'ADMIN'
                          ? 'Bảng quản trị'
                          : user.role === 'SELLER'
                            ? 'Quản lý đơn hàng'
                            : 'Đơn hàng của tôi'}
                      </span>
                    </Link>
                    {user.role === 'CUSTOMER' && (
                      <Link
                        to="/my-reviews"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          resetScrollToTop();
                        }}
                        className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-[#0B74E5] transition-colors"
                      >
                        <Star className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
                        <span>Đánh giá của tôi</span>
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-sky-50 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" strokeWidth={1.75} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                onClick={resetScrollToTop}
                className="px-3.5 py-2 rounded-full text-xs font-medium text-slate-700 hover:text-[#0B74E5] hover:bg-sky-50 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                onClick={resetScrollToTop}
                className="px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors shadow-sm"
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="lg:hidden w-10 h-10 rounded-full border border-sky-100 bg-sky-50/60 text-slate-700 hover:text-[#0B74E5] flex items-center justify-center cursor-pointer transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="lg:hidden max-w-7xl mx-auto mt-2 rounded-2xl bg-white border border-sky-100 shadow-[0_12px_28px_rgba(14,165,233,0.12)] p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={(e) => {
                  handleNavClick(item, e);
                  setMobileOpen(false);
                }}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  item.active
                    ? 'bg-[#0B74E5] text-white'
                    : 'text-slate-700 hover:bg-sky-50 hover:text-[#0B74E5]'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {user?.role === 'SELLER' && (
            <Link
              to="/seller/orders"
              onClick={() => {
                resetScrollToTop();
                setMobileOpen(false);
              }}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#0284C7] bg-sky-50"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Quản lý quán</span>
            </Link>
          )}

          {user?.role === 'ADMIN' && (
            <Link
              to="/admin/statistics"
              onClick={() => {
                resetScrollToTop();
                setMobileOpen(false);
              }}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#0284C7] bg-sky-50"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Quản trị hệ thống</span>
            </Link>
          )}

          {!user && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-sky-100">
              <Link
                to="/login"
                onClick={() => {
                  resetScrollToTop();
                  setMobileOpen(false);
                }}
                className="py-2 text-center rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 hover:bg-sky-50"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                onClick={() => {
                  resetScrollToTop();
                  setMobileOpen(false);
                }}
                className="py-2 text-center rounded-xl bg-[#0B74E5] text-white text-xs font-semibold hover:bg-[#0284C7]"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
