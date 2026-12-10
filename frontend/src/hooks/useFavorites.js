import { useContext } from 'react';
import { FavoriteContext } from '../context/FavoriteContext';

const NOOP_FAVORITES = {
  favoriteDishIds: [],
  favoriteSet: new Set(),
  favoriteCount: 0,
  isCustomer: false,
  loading: false,
  syncVersion: 0,
  lastSyncedAction: null,
  isFavorite: () => false,
  toggleFavorite: async () => ({ ok: false, reason: 'NO_PROVIDER' }),
  sortDishes: (dishes = []) => (Array.isArray(dishes) ? [...dishes] : []),
};

export function useFavorites() {
  return useContext(FavoriteContext) || NOOP_FAVORITES;
}
