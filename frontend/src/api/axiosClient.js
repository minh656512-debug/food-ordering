import axios from 'axios';
import { resolveApiBaseUrl } from '../utils/apiUrl';
import { REALTIME_CLIENT_ID } from '../utils/realtimeClient';

export const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'false') === 'true';

const axiosClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers['X-Realtime-Client-Id'] = REALTIME_CLIENT_ID;
  try {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (err) {
    // Ignore storage error
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response && error.response.status === 401) {
      try {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('currentUser');
      } catch (e) {}
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error.response?.data || error);
  }
);

export default axiosClient;
