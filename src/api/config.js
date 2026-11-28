// Base URL of the Lulumba API, including the version, e.g. http://localhost:3000/api/v1
// Leave VITE_API_URL empty to keep running on the built-in demo data.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const USE_API = !!API_URL;
