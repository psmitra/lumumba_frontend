// Base URL of the Lulumba API, including the version, e.g. http://localhost:3000/api/v1
// Leave VITE_API_URL empty to keep running on the built-in demo data.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const USE_API = !!API_URL;

// While the API does not serve its feeds to signed-out visitors, show sample posts to guests instead of an empty
// "sign in" card. Set VITE_GUEST_PREVIEW=true to turn it on. Liking, commenting, sharing etc. still ask them to sign in.
export const GUEST_PREVIEW = USE_API && import.meta.env.VITE_GUEST_PREVIEW === 'true';

