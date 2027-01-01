import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const ROUTE_LABELS = {
  '/': 'MENU PRINCIPAL',
  '/como-jogar': 'COMO JOGAR',
  '/definicoes': 'DEFINIÇÕES',
  '/jogo': 'ARENA — NÍVEL 1',
  '/ranking': 'RANKING',
};

// Sliding banner transition from right to left when changing routes
export default function RouteTransition() {
  const location = useLocation();
  const isFirstRender = useRef(true);
  const [bannerText, setBannerText] = useState('');
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const label = ROUTE_LABELS[location.pathname] || location.pathname.replace('/', '').toUpperCase();
    setBannerText(label);
    setActive(false);

    const rafId = requestAnimationFrame(() => {
      setActive(true);
    });

    const timeoutId = setTimeout(() => {
      setActive(false);
    }, 650);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
    };
  }, [location.pathname]);

  if (!active && !bannerText) return null;

  return (
    <div className={`route-transition ${active ? 'route-transition--active' : ''}`} aria-hidden="true">
      <div className="route-transition__wipe" />
      <div className="route-transition__label">{bannerText}</div>
    </div>
  );
}