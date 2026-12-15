import { useEffect, useState } from 'react';
import { USE_API } from '../api/config';
import * as api from '../api/services';

const KEY = 'lumumba-country'; // only the country code is kept, never the coordinates

/** The visitor's country code (ISO, e.g. "GH") from the browser location; null if not allowed or unknown. */
function detectCountry() {
  const saved = localStorage.getItem(KEY);
  if (saved) return Promise.resolve(saved);
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const q = `latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=en`;
          const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${q}`);
          const code = (await r.json()).countryCode || null;
          if (code) localStorage.setItem(KEY, code);
          resolve(code);
        } catch {
          resolve(null);
        }
      },
      () => resolve(null),
      { timeout: 8000, maximumAge: 86400000 }
    );
  });
}

/**
 * The sumduma logo of the user's country: the country saved on their account (GET /auth/account countryId, matched with
 * GET /countries), else the one from the browser location, else the first country's logo.
 */
export default function useCountryLogo() {
  const [logo, setLogo] = useState(null);
  useEffect(() => {
    if (!USE_API) return;
    let alive = true;
    (async () => {
      try {
        const list = (await api.countries()).filter((c) => c.logoUrl);
        if (!list.length || !alive) return;
        setLogo({ name: list[0].name, src: list[0].logoUrl }); // default first, so there is no gap while we look
        const account = await api.getAccount().catch(() => null); // not signed in: no account
        let hit = account?.countryId != null ? list.find((c) => String(c.id) === String(account.countryId)) : null;
        if (!hit) {
          const code = await detectCountry();
          hit = list.find((c) => c.isoCode === code);
        }
        if (alive && hit) setLogo({ name: hit.name, src: hit.logoUrl });
      } catch {
        /* no logo then; the two other logos still show */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return logo;
}
