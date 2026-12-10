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

/** The sumduma country logo for the visitor's country; the first country's logo when the country is not in the API list. */
export default function useCountryLogo() {
  const [logo, setLogo] = useState(null);
  useEffect(() => {
    if (!USE_API) return;
    let alive = true;
    (async () => {
      try {
        const list = await api.countries();
        if (!list.length || !alive) return;
        setLogo({ name: list[0].name, src: list[0].logoUrl }); // default first, so there is no gap while we look
        const code = await detectCountry();
        const hit = list.find((c) => c.isoCode === code);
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
