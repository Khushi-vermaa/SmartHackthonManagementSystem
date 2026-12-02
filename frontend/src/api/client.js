import axios from 'axios';

// Every call goes through /api. The JWT lives in an httpOnly cookie, so no token handling is needed here.
const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const body = err.response?.data;
    err.userMessage = body?.message || 'Could not reach the server. Check your connection and try again.';
    err.fieldErrors = body?.errors || null;
    err.code = body?.code;
    return Promise.reject(err);
  },
);

// Helpers return the response body: { success, data, meta? }.
export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
export const post = (url, data, config) => api.post(url, data, config).then((r) => r.data);
export const patch = (url, data) => api.patch(url, data).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);
export default api;
