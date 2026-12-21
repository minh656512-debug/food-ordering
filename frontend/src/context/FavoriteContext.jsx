import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  favoriteApi,
  getCustomerScopeKey,
  normalizeDishIds,
  readLocalFavoriteIds,
  sortDishesWithFavorites,
  writeLocalFavoriteIds,
} from '../api/favoriteApi';
import { useToast } from '../hooks/useToast';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import { ROLES } from '../utils/constants';

export const FavoriteContext = createContext(null);

export function FavoriteProvider({ user, children }) {
  const navigate = useNavigate();
  const toast = useToast();

  const isCustomer = Boolean(user && user.role === ROLES.CUSTOMER);
  const scopeKey = getCustomerScopeKey(user);

  const [favoriteDishIds, setFavoriteDishIds] = useState(() =>
    isCustomer ? readLocalFavoriteIds(user) : []
  );
  const [loading, setLoading] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [lastSyncedAction, setLastSyncedAction] = useState(null);

  const favoriteIdsRef = useRef(favoriteDishIds);
  const pendingDishIdsRef = useRef(new Set());
  const mutationSeqRef = useRef(0);
  const scopeKeyRef = useRef(scopeKey);
  const userRef = useRef(user);

  favoriteIdsRef.current = favoriteDishIds;
  scopeKeyRef.current = scopeKey;
  userRef.current = user;

  // Khi đổi tài khoản (hoặc đăng xuất), nạp ngay danh sách yêu thích riêng của tài khoản đó
  useEffect(() => {
    let cancelled = false;
    pendingDishIdsRef.current.clear();

    if (!isCustomer || !scopeKey) {
      favoriteIdsRef.current = [];
      setFavoriteDishIds([]);
      setLoading(false);
      return undefined;
    }

    const localIds = readLocalFavoriteIds(user);
    favoriteIdsRef.current = localIds;
    setFavoriteDishIds(localIds);

    const loadSeq = mutationSeqRef.current;
    setLoading(true);

    favoriteApi
      .getMyFavorites(user)
      .then((res) => {
        if (cancelled || scopeKeyRef.current !== scopeKey) return;
        if (mutationSeqRef.current !== loadSeq) return;
        const serverIds = normalizeDishIds(res?.data?.dishIds);
        favoriteIdsRef.current = serverIds;
        setFavoriteDishIds(serverIds);
      })
      .catch(() => {
        // Giữ dữ liệu cục bộ nếu API lỗi tạm thời
      })
      .finally(() => {
        if (!cancelled && scopeKeyRef.current === scopeKey) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer, scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đồng bộ giữa các tab trình duyệt cho cùng tài khoản khách hàng
  useEffect(() => {
    if (!isCustomer || !scopeKey) return undefined;
    const handleStorage = (e) => {
      if (e.key !== scopeKey) return;
      const synced = readLocalFavoriteIds(userRef.current);
      favoriteIdsRef.current = synced;
      setFavoriteDishIds(synced);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [isCustomer, scopeKey]);

  // Đồng bộ danh sách yêu thích từ các thiết bị khác qua SSE
  useRealtimeRefresh(
    ['favorites'],
    async () => {
      const activeUser = userRef.current;
      const activeScope = scopeKeyRef.current;
      if (!activeUser || activeUser.role !== ROLES.CUSTOMER || !activeScope) return;
      const startSeq = mutationSeqRef.current;
      const res = await favoriteApi.getMyFavorites(activeUser);
      if (scopeKeyRef.current !== activeScope || mutationSeqRef.current !== startSeq) return;
      const serverIds = normalizeDishIds(res?.data?.dishIds);
      favoriteIdsRef.current = serverIds;
      setFavoriteDishIds(serverIds);
      writeLocalFavoriteIds(activeUser, serverIds);
    },
    { enabled: Boolean(isCustomer && scopeKey) }
  );

  const favoriteSet = useMemo(() => new Set(favoriteDishIds), [favoriteDishIds]);

  const isFavorite = useCallback(
    (dishId) => {
      const id = Number(dishId);
      return Number.isInteger(id) && id > 0 && favoriteSet.has(id);
    },
    [favoriteSet]
  );

  const sortDishes = useCallback(
    (dishes = []) => sortDishesWithFavorites(dishes, favoriteDishIds),
    [favoriteDishIds]
  );

  const toggleFavorite = useCallback(
    async (dish) => {
      const activeUser = userRef.current;
      if (!activeUser) {
        toast?.info?.('Vui lòng đăng nhập tài khoản khách hàng để yêu thích món ăn');
        navigate('/login');
        return { ok: false, reason: 'UNAUTHENTICATED' };
      }

      if (activeUser.role !== ROLES.CUSTOMER) {
        toast?.info?.('Tính năng yêu thích món ăn chỉ áp dụng cho tài khoản khách hàng');
        return { ok: false, reason: 'FORBIDDEN_ROLE' };
      }

      const dishId = Number(dish?.id ?? dish?.MaMonAn ?? dish);
      if (!Number.isInteger(dishId) || dishId < 1) {
        return { ok: false, reason: 'INVALID_DISH' };
      }

      if (pendingDishIdsRef.current.has(dishId)) {
        return { ok: false, reason: 'IN_FLIGHT' };
      }

      pendingDishIdsRef.current.add(dishId);
      const activeScopeKey = scopeKeyRef.current;
      const mySeq = ++mutationSeqRef.current;
      const prevIds = favoriteIdsRef.current;
      const wasLiked = prevIds.includes(dishId);

      // Món mới thả tim được đưa ngay lên đầu mảng (index 0)
      const optimisticNext = wasLiked
        ? prevIds.filter((id) => id !== dishId)
        : [dishId, ...prevIds.filter((id) => id !== dishId)];

      favoriteIdsRef.current = optimisticNext;
      setFavoriteDishIds(optimisticNext);
      writeLocalFavoriteIds(activeUser, optimisticNext);

      const dishName = dish?.name || dish?.TenMonAn || 'món ăn';
      if (wasLiked) {
        toast?.info?.(`Đã bỏ yêu thích "${dishName}"`);
      } else {
        toast?.success?.(`Đã thêm "${dishName}" vào yêu thích và đưa lên đầu danh sách`);
      }

      try {
        const res = await favoriteApi.toggleFavorite(dishId, activeUser, optimisticNext);
        if (scopeKeyRef.current !== activeScopeKey) {
          return { ok: false, reason: 'ACCOUNT_CHANGED' };
        }

        if (mySeq === mutationSeqRef.current && Array.isArray(res?.data?.dishIds)) {
          const syncedIds = normalizeDishIds(res.data.dishIds);
          favoriteIdsRef.current = syncedIds;
          setFavoriteDishIds(syncedIds);
          writeLocalFavoriteIds(activeUser, syncedIds);
        }

        const nowLiked = Boolean(res?.data?.isFavorite ?? !wasLiked);
        setLastSyncedAction({
          type: nowLiked ? 'added' : 'removed',
          dishId,
          seq: mySeq,
        });
        setSyncVersion((v) => v + 1);

        return { ok: true, isFavorite: nowLiked };
      } catch (err) {
        if (scopeKeyRef.current === activeScopeKey && mySeq === mutationSeqRef.current) {
          favoriteIdsRef.current = prevIds;
          setFavoriteDishIds(prevIds);
          writeLocalFavoriteIds(activeUser, prevIds);
        }
        toast?.error?.(err?.message || 'Không thể cập nhật món ăn yêu thích');
        return { ok: false, reason: 'ERROR', error: err };
      } finally {
        pendingDishIdsRef.current.delete(dishId);
      }
    },
    [navigate, toast]
  );

  const value = useMemo(
    () => ({
      favoriteDishIds,
      favoriteSet,
      favoriteCount: favoriteDishIds.length,
      isCustomer,
      loading,
      syncVersion,
      lastSyncedAction,
      isFavorite,
      toggleFavorite,
      sortDishes,
    }),
    [
      favoriteDishIds,
      favoriteSet,
      isCustomer,
      loading,
      syncVersion,
      lastSyncedAction,
      isFavorite,
      toggleFavorite,
      sortDishes,
    ]
  );

  return <FavoriteContext.Provider value={value}>{children}</FavoriteContext.Provider>;
}
