import axiosClient, { USE_MOCK } from './axiosClient.js';

export const uploadApi = {
  async uploadImageFile(file, prefix = 'media') {
    if (!file) return '';
    if (USE_MOCK) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      });
    }
    const formData = new FormData();
    formData.append('image', file);
    if (prefix) formData.append('prefix', prefix);
    const res = await axiosClient.post('/uploads/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res?.data?.url || '';
  },

  async uploadImageDataUrl(dataUrl, prefix = 'media') {
    if (!dataUrl || typeof dataUrl !== 'string') return '';
    if (USE_MOCK || !dataUrl.startsWith('data:')) {
      return dataUrl;
    }
    const res = await axiosClient.post('/uploads/base64', { dataUrl, prefix });
    return res?.data?.url || '';
  },
};
