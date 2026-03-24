// API Configuration
// Change USE_MOCK to false when backend is ready
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'; // default: true (mock mode)
export const USE_REAL_AUTH = import.meta.env.VITE_USE_REAL_AUTH !== 'false';
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
