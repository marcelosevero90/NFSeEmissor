'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Navigation, MapPin, Loader2 } from 'lucide-react';

export function buildCustomerAddressString(c: {
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
} | null | undefined): string {
  if (!c) return '';
  const parts: string[] = [];
  if (c.logradouro) {
    parts.push(`${c.logradouro}${c.numero ? `, ${c.numero}` : ''}`);
  }
  if (c.bairro) parts.push(c.bairro);
  const cityUf = [c.cidade, c.uf].filter(Boolean).join(' - ');
  if (cityUf) parts.push(cityUf);
  return parts.join(', ');
}

export function buildNavigationUrls(
  address?: string | null,
  latitude?: number | null,
  longitude?: number | null
) {
  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const query = hasCoords ? `${latitude},${longitude}` : (address ?? '').trim();
  const encoded = encodeURIComponent(query);

  return {
    googleMaps: `https://www.google.com/maps/search/?api=1&query=${encoded}`,
    googleRoute: `https://www.google.com/maps/dir/?api=1&destination=${encoded}`,
    waze: hasCoords
      ? `https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`
      : `https://waze.com/ul?q=${encoded}&navigate=yes`,
    osm: hasCoords
      ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`
      : `https://www.openstreetmap.org/search?query=${encoded}`,
  };
}

export function FreeMapViewer({
  address,
  latitude,
  longitude,
  height = 220,
}: {
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  height?: number;
}) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    typeof latitude === 'number' && typeof longitude === 'number'
      ? { lat: latitude, lng: longitude }
      : null
  );
  const [resolving, setResolving] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      setCoords({ lat: latitude, lng: longitude });
      setNotFound(false);
      return;
    }
    const addr = (address ?? '').trim();
    if (!addr || addr.length < 3) {
      setCoords(null);
      return;
    }
    let cancelled = false;
    setResolving(true);
    setNotFound(false);
    fetch(`/api/lookup/geocode?q=${encodeURIComponent(addr)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const first = d.results?.[0];
        if (first && Number.isFinite(first.lat) && Number.isFinite(first.lng)) {
          setCoords({ lat: first.lat, lng: first.lng });
        } else {
          setCoords(null);
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });
    return () => {
      cancelled = true;
    };
  }, [address, latitude, longitude]);

  const urls = buildNavigationUrls(address, coords?.lat ?? latitude, coords?.lng ?? longitude);

  const deltaLat = 0.004;
  const deltaLng = 0.006;
  const embedSrc = coords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords.lng - deltaLng}%2C${coords.lat - deltaLat}%2C${coords.lng + deltaLng}%2C${coords.lat + deltaLat}&layer=mapnik&marker=${coords.lat}%2C${coords.lng}`
    : null;

  return (
    <div className="rounded-lg border border-[#dcd7cb] bg-[#faf9f5] overflow-hidden space-y-0">
      {embedSrc ? (
        <iframe
          title="Mapa de localização (OpenStreetMap)"
          src={embedSrc}
          className="w-full border-0 block bg-[#eae7de]"
          style={{ height }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div
          className="flex items-center justify-center gap-2 text-xs text-[#525866] px-4 text-center"
          style={{ height: Math.min(height, 110) }}
        >
          {resolving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#0f6e56]" aria-hidden="true" />
              Localizando endereço no mapa gratuito...
            </>
          ) : notFound ? (
            <>
              <MapPin className="w-4 h-4 text-[#9a5b00]" aria-hidden="true" />
              Não encontramos o pino exato no OpenStreetMap. Use os botões de rota abaixo para abrir no Google Maps ou Waze.
            </>
          ) : (
            'Informe um endereço para visualizar no mapa.'
          )}
        </div>
      )}

      <div className="p-2.5 bg-white border-t border-[#e4e1d8] flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[#6e7582] truncate max-w-[260px]">
          {address || (coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'Localização')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          <a
            href={urls.googleRoute}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] hover:bg-[#d8efe7]"
          >
            <Navigation className="w-3 h-3" aria-hidden="true" />
            Google Maps (Rota)
          </a>
          <a
            href={urls.waze}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#eef4fb] text-[#1d4ed8] border border-[#c8dcf6]"
          >
            Waze
          </a>
          <a
            href={urls.osm}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#525866] border border-[#dcd7cb] hover:bg-[#f1efe8]"
          >
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
            Mapa
          </a>
        </div>
      </div>
    </div>
  );
}
