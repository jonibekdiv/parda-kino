// Axios: access token faqat xotirada turadi (localStorage emas - XSS'dan xavfsizroq),
// muddati tugasa refresh cookie orqali bir marta yangilanadi.
import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true });

let accessToken = null;
let refreshing = null;
let onSession = () => {};

export const setToken = (token) => { accessToken = token; };
export const onSessionChange = (fn) => { onSession = fn; };

/** Bir vaqtda bitta refresh so'rovi (token har safar almashtiriladi) */
export function refreshSession() {
  refreshing ??= axios.post('/api/auth/refresh', null, { withCredentials: true })
    .then(({ data }) => {
      accessToken = data.accessToken ?? null;
      onSession(data.user);
      return data.user;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  if (response?.status === 401 && accessToken && !config.retried && !config.url.startsWith('/auth/')) {
    config.retried = true;
    if (await refreshSession()) return api(config);
  }
  return Promise.reject(error);
});

export const get = (url, params) => api.get(url, { params }).then((r) => r.data);

/** Wikimedia posterining kichikroq nusxasi (boshqa manzillar o'zgarmaydi) */
export const thumb = (url, width = 330) => url.replace(/(wikimedia\.org\/.*\/thumb\/.*\/)\d+px-/, `$1${width}px-`);
