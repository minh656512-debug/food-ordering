import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { menuApi } from '../../api/menuApi';
import { useAuth } from '../../hooks/useAuth';

const getStoredAvatar = (user) => {
  if (!user) return '';
  const key = `userAvatar_${user.accountId || user.username}`;
  return localStorage.getItem(key) || '';
};

// Cấu hình màu sắc cho thanh điều hướng nổi (Floating Glass Navbar) thích ứng theo từng tông background
const NAV_THEMES = {
  // Trang chủ & Tìm món: nền nhà hàng cổ điển tối ấm (gỗ trầm & ánh đèn vàng)
  classic: {
    bar: 'bg-[#241914]/78 backdrop-blur-md border-amber-300/35 shadow-[0_12px_32px_rgba(0,0,0,0.45)]',
    brandText: 'text-white',
    brandAccent: 'text-amber-400',
    logoRing: 'ring-1 ring-amber-300/65',
    link: 'text-amber-50/90 hover:text-amber-300',
    linkActive: 'text-amber-300 font-semibold',
    cartIcon: 'text-amber-300',
    cartBtnIdle: 'border-amber-200/35 bg-white/10 hover:bg-white/15 hover:border-amber-300/65 text-amber-300',
    cartBtnActive: 'border-amber-300/85 bg-amber-500/20 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.3)]',
    roleLink: 'text-amber-300 hover:text-amber-200',
    divider: 'border-amber-200/20',
    settingIdle: 'border-amber-200/35 bg-white/10 hover:bg-white/15 text-amber-50',
    settingOpen: 'border-amber-300/80 bg-amber-950/65 text-white',
    avatarBorder: 'border-amber-300/60',
    initials: 'bg-amber-100 text-amber-950',
    nameText: 'text-white',
    gearIcon: 'text-amber-300',
    dropdown: 'bg-[#241914]/95 backdrop-blur-md border-amber-300/35 text-amber-50',
    dropdownBorder: 'border-amber-200/15',
    dropdownTitle: 'text-white',
    dropdownSub: 'text-amber-200/70',
    dropdownItem: 'text-amber-50/90 hover:bg-white/10 hover:text-amber-200',
    dropdownIcon: 'text-amber-300',
    logoutItem: 'text-rose-300 hover:bg-rose-500/15',
    logoutIcon: 'text-rose-400',
    loginBtn: 'border-amber-200/35 bg-white/10 text-amber-50 hover:bg-white/20',
    registerBtn: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:from-amber-400 hover:to-orange-500'
  },
  // Trang Giỏ hàng: nền tháp cổ vàng trắng ánh nắng (kính mờ vàng kim ấm sang trọng)
  gold: {
    bar: 'bg-[#261c11]/72 backdrop-blur-md border-amber-200/45 shadow-[0_12px_34px_rgba(32,20,6,0.42)]',
    brandText: 'text-white',
    brandAccent: 'text-amber-300',
    logoRing: 'ring-1 ring-amber-200/75',
    link: 'text-amber-50/90 hover:text-amber-200',
    linkActive: 'text-amber-300 font-semibold',
    cartIcon: 'text-amber-300',
    cartBtnIdle: 'border-amber-200/45 bg-white/12 hover:bg-white/20 hover:border-amber-300/80 text-amber-200',
    cartBtnActive: 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.45)]',
    roleLink: 'text-amber-200 hover:text-amber-100',
    divider: 'border-amber-200/25',
    settingIdle: 'border-amber-200/40 bg-white/12 hover:bg-white/20 text-amber-50',
    settingOpen: 'border-amber-300/90 bg-amber-950/70 text-white',
    avatarBorder: 'border-amber-200/70',
    initials: 'bg-amber-100 text-amber-950',
    nameText: 'text-white',
    gearIcon: 'text-amber-300',
    dropdown: 'bg-[#261c11]/95 backdrop-blur-md border-amber-200/40 text-amber-50',
    dropdownBorder: 'border-amber-200/15',
    dropdownTitle: 'text-white',
    dropdownSub: 'text-amber-200/75',
    dropdownItem: 'text-amber-50/90 hover:bg-white/10 hover:text-amber-200',
    dropdownIcon: 'text-amber-300',
    logoutItem: 'text-rose-300 hover:bg-rose-500/15',
    logoutIcon: 'text-rose-400',
    loginBtn: 'border-amber-200/40 bg-white/12 text-amber-50 hover:bg-white/20',
    registerBtn: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:from-amber-400 hover:to-orange-500'
  },
  // Trang Thanh toán: nền 3D tháp cổ hoàng hôn & hoa anh đào (tím hồng hoàng hôn)
  sakura: {
    bar: 'bg-[#241426]/72 backdrop-blur-md border-pink-300/35 shadow-[0_12px_32px_rgba(15,10,28,0.5)]',
    brandText: 'text-white',
    brandAccent: 'text-orange-400',
    logoRing: 'ring-1 ring-pink-300/65',
    link: 'text-pink-50/90 hover:text-pink-300',
    linkActive: 'text-orange-300 font-semibold',
    cartIcon: 'text-pink-300',
    cartBtnIdle: 'border-pink-200/35 bg-white/10 hover:bg-white/15 hover:border-pink-300/70 text-pink-200',
    cartBtnActive: 'border-orange-300/85 bg-orange-500/20 text-orange-200 shadow-[0_0_16px_rgba(249,115,22,0.35)]',
    roleLink: 'text-orange-300 hover:text-orange-200',
    divider: 'border-pink-200/20',
    settingIdle: 'border-pink-200/35 bg-white/10 hover:bg-white/15 text-pink-50',
    settingOpen: 'border-pink-300/80 bg-pink-950/60 text-white',
    avatarBorder: 'border-pink-300/60',
    initials: 'bg-pink-100 text-pink-950',
    nameText: 'text-white',
    gearIcon: 'text-pink-300',
    dropdown: 'bg-[#241426]/95 backdrop-blur-md border-pink-300/35 text-pink-50',
    dropdownBorder: 'border-pink-200/15',
    dropdownTitle: 'text-white',
    dropdownSub: 'text-pink-200/70',
    dropdownItem: 'text-pink-50/90 hover:bg-white/10 hover:text-pink-200',
    dropdownIcon: 'text-pink-300',
    logoutItem: 'text-rose-300 hover:bg-rose-500/15',
    logoutIcon: 'text-rose-400',
    loginBtn: 'border-pink-200/35 bg-white/10 text-pink-50 hover:bg-white/20',
    registerBtn: 'bg-gradient-to-r from-orange-500 to-pink-500 text-white hover:from-orange-400 hover:to-pink-400'
  },
  // Trang Đăng nhập / Đăng ký: nền trắng & cam rực rỡ món ăn Việt
  auth: {
    bar: 'bg-white/75 backdrop-blur-md border-orange-400/45 shadow-[0_12px_32px_rgba(234,88,12,0.14)]',
    brandText: 'text-slate-900',
    brandAccent: 'text-orange-600',
    logoRing: 'ring-1 ring-orange-400/60',
    link: 'text-slate-700 hover:text-orange-600',
    linkActive: 'text-orange-600 font-semibold',
    cartIcon: 'text-orange-600',
    cartBtnIdle: 'border-orange-300/60 bg-white/70 hover:bg-orange-50/90 hover:border-orange-400 text-orange-600',
    cartBtnActive: 'border-orange-500 bg-orange-50 text-orange-700 shadow-[0_0_12px_rgba(234,88,12,0.2)]',
    roleLink: 'text-orange-600 hover:text-orange-700',
    divider: 'border-orange-200/70',
    settingIdle: 'border-orange-300/60 bg-white/70 hover:bg-orange-50/80 text-slate-800',
    settingOpen: 'border-orange-500 bg-orange-50 text-slate-900',
    avatarBorder: 'border-orange-300',
    initials: 'bg-orange-100 text-orange-800 border border-orange-200',
    nameText: 'text-slate-900',
    gearIcon: 'text-orange-600',
    dropdown: 'bg-white/95 backdrop-blur-md border-orange-200 text-slate-900',
    dropdownBorder: 'border-orange-100',
    dropdownTitle: 'text-slate-900',
    dropdownSub: 'text-slate-500',
    dropdownItem: 'text-slate-700 hover:bg-orange-50/70 hover:text-orange-700',
    dropdownIcon: 'text-orange-500',
    logoutItem: 'text-rose-600 hover:bg-rose-50',
    logoutIcon: 'text-rose-500',
    loginBtn: 'border-orange-300 bg-white/80 text-slate-800 hover:bg-orange-50',
    registerBtn: 'bg-gradient-to-r from-orange-500 to-orange-600 text-white hover:from-orange-600 hover:to-orange-700'
  },
  // Trang Đăng ký: kính mờ trong suốt đồng điệu màu kem nắng & vàng cam của điện tiên cảnh
  sanctuary: {
    bar: 'bg-[#faebd7]/48 backdrop-blur-md border-amber-800/25 shadow-[0_10px_30px_rgba(92,45,12,0.14)] ring-1 ring-white/45',
    brandText: 'text-[#241409]',
    brandAccent: 'text-[#c2410c]',
    logoRing: 'ring-1 ring-amber-700/45',
    link: 'text-[#3f2514] hover:text-[#c2410c]',
    linkActive: 'text-[#c2410c] font-semibold',
    cartIcon: 'text-[#c2410c]',
    cartBtnIdle: 'border-amber-900/25 bg-[#fff8ef]/40 hover:bg-[#fff8ef]/70 hover:border-[#c2410c]/60 text-[#9a3412]',
    cartBtnActive: 'border-[#c2410c] bg-[#fff8ef]/75 text-[#9a3412]',
    roleLink: 'text-[#c2410c] hover:text-[#9a3412]',
    divider: 'border-amber-900/20',
    settingIdle: 'border-amber-900/25 bg-[#fff8ef]/40 hover:bg-[#fff8ef]/70 text-[#241409]',
    settingOpen: 'border-[#c2410c] bg-[#fff8ef]/75 text-[#241409]',
    avatarBorder: 'border-amber-700/40',
    initials: 'bg-amber-200/80 text-[#3b200e] border border-amber-700/25',
    nameText: 'text-[#241409]',
    gearIcon: 'text-[#9a3412]',
    dropdown: 'bg-[#fdf3e7]/92 backdrop-blur-xl border-amber-800/25 text-[#241409]',
    dropdownBorder: 'border-amber-900/15',
    dropdownTitle: 'text-[#241409]',
    dropdownSub: 'text-[#6e472b]',
    dropdownItem: 'text-[#3f2514] hover:bg-amber-900/10 hover:text-[#c2410c]',
    dropdownIcon: 'text-[#c2410c]',
    logoutItem: 'text-rose-700 hover:bg-rose-500/10',
    logoutIcon: 'text-rose-600',
    loginBtn: 'border-amber-900/25 bg-[#fff8ef]/40 text-[#241409] hover:bg-[#fff8ef]/75',
    registerBtn: 'bg-[#EA580C] text-white hover:bg-orange-700 shadow-xs'
  },
  // Các trang sáng còn lại (Đơn hàng, Chi tiết món, Hồ sơ): kính mờ trắng tinh gọn
  light: {
    bar: 'bg-white/80 backdrop-blur-md border-slate-200/90 shadow-[0_10px_30px_rgba(15,23,42,0.08)] ring-1 ring-orange-500/10',
    brandText: 'text-slate-900',
    brandAccent: 'text-orange-600',
    logoRing: 'ring-1 ring-orange-300/60',
    link: 'text-slate-600 hover:text-orange-600',
    linkActive: 'text-orange-600 font-semibold',
    cartIcon: 'text-orange-500',
    cartBtnIdle: 'border-slate-200 bg-slate-50/85 hover:bg-orange-50/80 hover:border-orange-300 text-orange-600',
    cartBtnActive: 'border-orange-400 bg-orange-50 text-orange-600 shadow-[0_0_12px_rgba(249,115,22,0.18)]',
    roleLink: 'text-orange-600 hover:text-orange-700',
    divider: 'border-slate-200',
    settingIdle: 'border-slate-200 bg-slate-50/80 hover:bg-orange-50/60 hover:border-orange-300/70 text-slate-700',
    settingOpen: 'border-orange-400 bg-orange-50/70 text-slate-900',
    avatarBorder: 'border-slate-200',
    initials: 'bg-orange-50 text-orange-700 border border-orange-200/80',
    nameText: 'text-slate-800',
    gearIcon: 'text-slate-500',
    dropdown: 'bg-white/95 backdrop-blur-md border-slate-200 text-slate-900',
    dropdownBorder: 'border-slate-100',
    dropdownTitle: 'text-slate-900',
    dropdownSub: 'text-slate-500',
    dropdownItem: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900',
    dropdownIcon: 'text-slate-500',
    logoutItem: 'text-rose-600 hover:bg-rose-50',
    logoutIcon: 'text-rose-500',
    loginBtn: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    registerBtn: 'bg-gradient-to-r from-orange-500 to-orange-600 text-white hover:from-orange-600 hover:to-orange-700'
  }
};

export default function Header({ theme = 'light', overlay = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => getStoredAvatar(user));
  const [cartCount, setCartCount] = useState(0);
  const [badgeGlow, setBadgeGlow] = useState(false);
  const dropdownRef = useRef(null);

  const t = NAV_THEMES[theme] || NAV_THEMES.light;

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
    const handleCartSync = (e) => {
      const nextCount = Number(e?.detail?.count);
      if (!Number.isNaN(nextCount) && nextCount >= 0) {
        setCartCount(nextCount);
        if (e?.detail?.pulse) {
          setBadgeGlow(true);
          setTimeout(() => setBadgeGlow(false), 550);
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

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const navLinkCls = (path) =>
    `transition-colors ${isActive(path) ? t.linkActive : t.link}`;

  // overlay=true (fixed top-3 inset-x-0) giúp nền full-bleed của /checkout, /login, /register tràn lên sau thanh nổi
  const wrapperClass = overlay
    ? 'fixed top-3 inset-x-0 z-40 px-4 pointer-events-none'
    : 'sticky top-3 z-40 px-4';

  return (
    <header className={wrapperClass}>
      <div
        className={`pointer-events-auto max-w-7xl mx-auto px-5 h-16 rounded-2xl border flex items-center justify-between gap-4 transition-colors duration-300 ${t.bar}`}
      >
        <Link
          to="/"
          className={`flex items-center gap-2.5 font-semibold text-lg tracking-tight ${t.brandText}`}
        >
          <img
            src="/logo.png"
            alt="FoodOrderVN"
            className={`w-8 h-8 object-cover rounded-full ${t.logoRing}`}
          />
          <span>
            FoodOrder<span className={t.brandAccent}>VN</span>
          </span>
        </Link>

        <div className="flex items-center gap-4 sm:gap-5 text-sm font-medium">
          <nav className="flex items-center gap-4 sm:gap-5">
            <Link to="/" className={navLinkCls('/')}>
              Trang chủ
            </Link>
            <Link to="/search" className={navLinkCls('/search')}>
              Tìm món
            </Link>
            <Link to="/orders" className={navLinkCls('/orders')}>
              Đơn hàng
            </Link>

            {user?.role === 'SELLER' && (
              <Link to="/seller/orders" className={`transition-colors ${t.roleLink}`}>
                Quản lý quán
              </Link>
            )}

            {user?.role === 'ADMIN' && (
              <Link to="/admin/transactions" className={`transition-colors ${t.roleLink}`}>
                Quản trị hệ thống
              </Link>
            )}
          </nav>

          {/* Cụm tiện ích bên phải (Giỏ hàng chỉ gồm logo + Setting), tách biệt khỏi menu điều hướng */}
          <div className={`flex items-center gap-2.5 pl-4 border-l ${t.divider}`}>
            <Link
              to="/cart"
              id="cart-icon-target"
              aria-label="Giỏ hàng"
              title="Giỏ hàng"
              className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-all duration-200 ${
                isActive('/cart') ? t.cartBtnActive : t.cartBtnIdle
              }`}
            >
              <svg
                className="w-[18px] h-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              {cartCount > 0 && (
                <span
                  className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold tabular-nums flex items-center justify-center transition-all duration-300 ${
                    badgeGlow
                      ? 'bg-amber-400 text-slate-950 scale-125 shadow-[0_0_14px_rgba(251,191,36,0.9)]'
                      : 'bg-orange-500 text-white shadow-sm'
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
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                    menuOpen ? t.settingOpen : t.settingIdle
                  }`}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className={`w-6 h-6 rounded-full object-cover border ${t.avatarBorder}`}
                    />
                  ) : (
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold ${t.initials}`}
                    >
                      {initials || 'U'}
                    </span>
                  )}
                  <span className={`hidden sm:inline max-w-[120px] truncate ${t.nameText}`}>
                    {displayName}
                  </span>
                  <svg
                    className={`w-4 h-4 ${t.gearIcon}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>

                {/* Menu cấp 2 của Setting */}
                {menuOpen && (
                  <div
                    role="menu"
                    className={`absolute right-0 mt-2 w-56 rounded-2xl border shadow-xl py-1.5 z-50 ${t.dropdown}`}
                  >
                    <div className={`px-3.5 py-2.5 border-b ${t.dropdownBorder}`}>
                      <div className={`text-xs font-semibold truncate ${t.dropdownTitle}`}>
                        {displayName}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${t.dropdownSub}`}>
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
                        onClick={() => setMenuOpen(false)}
                        className={`flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors ${t.dropdownItem}`}
                      >
                        <svg
                          className={`w-4 h-4 shrink-0 ${t.dropdownIcon}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span>Profile</span>
                      </Link>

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
                        className={`flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors ${t.dropdownItem}`}
                      >
                        <svg
                          className={`w-4 h-4 shrink-0 ${t.dropdownIcon}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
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

                    <div className={`border-t pt-1 ${t.dropdownBorder}`}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer text-left ${t.logoutItem}`}
                      >
                        <svg
                          className={`w-4 h-4 shrink-0 ${t.logoutIcon}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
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
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${t.loginBtn}`}
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${t.registerBtn}`}
                >
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
