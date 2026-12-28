'use client';

import { useState } from 'react';
import { MapPin, Search, Crosshair, Loader2, X } from 'lucide-react';
import { FreeMapViewer } from './FreeMapViewer';

interface Suggestion {
  displayName: string;
  lat: number;
  lng: number;
}

export function LocationPicker({
  value,
  latitude,
  longitude,
  customerAddress,
  onChange,
  label = 'Local do atendimento (se diferente do cadastro)',
}: {
  value: string;
  latitude: number | null;
  longitude: number | null;
  customerAddress?: string;
  onChange: (next: { address: string; latitude: number | null; longitude: number | null }) => void;
  label?: string;
}) {
  const [searching, setSearching] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [msg, setMsg] = useState('');

  async function handleSearch() {
    const query = value.trim() || customerAddress?.trim() || '';
    if (query.length < 3) {
      setMsg('Digite ao menos 3 caracteres (rua, bairro ou cidade) para buscar no mapa.');
      return;
    }
    setMsg('');
    setSearching(true);
    try {
      const res = await fetch(`/api/lookup/geocode?q=${encodeURIComponent(query)}`);
      const d = await res.json();
      const list = (d.results ?? []) as Suggestion[];
      setSuggestions(list);
      if (list.length === 0) {
        setMsg('Nenhum endereço encontrado. Tente incluir cidade e UF.');
      }
    } catch {
      setMsg('Falha ao consultar o mapa gratuito.');
    } finally {
      setSearching(false);
    }
  }

  function handleGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMsg('GPS não disponível neste navegador.');
      return;
    }
    setMsg('');
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const res = await fetch(`/api/lookup/geocode?lat=${lat}&lng=${lng}`);
          const d = await res.json();
          const first = d.results?.[0] as Suggestion | undefined;
          onChange({
            address: first?.displayName || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            latitude: lat,
            longitude: lng,
          });
          setSuggestions([]);
        } catch {
          onChange({
            address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            latitude: lat,
            longitude: lng,
          });
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        setMsg('Permissão de localização negada no aparelho.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="field-label mb-0 inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
          {label}
        </label>
        {customerAddress && (
          <button
            type="button"
            onClick={() => {
              onChange({ address: customerAddress, latitude: null, longitude: null });
              setSuggestions([]);
              setMsg('');
            }}
            className="text-[11px] font-semibold text-[#0f6e56] hover:underline cursor-pointer"
          >
            Usar endereço do cliente
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={value}
          onChange={(e) =>
            onChange({ address: e.target.value, latitude: null, longitude: null })
          }
          placeholder="Ex: Rua das Flores, 120, Centro, Mondaí - SC"
          className="input-field text-xs flex-1"
        />
        <div className="flex gap-1.5 shrink-0">
          <button
            type="button"
            disabled={searching}
            onClick={handleSearch}
            className="btn-secondary min-h-[40px] px-2.5 text-xs"
          >
            {searching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Buscar mapa
          </button>
          <button
            type="button"
            disabled={gpsLoading}
            onClick={handleGps}
            title="Usar minha localização GPS atual"
            className="btn-secondary min-h-[40px] px-2.5 text-xs"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            GPS
          </button>
          {(value || latitude !== null) && (
            <button
              type="button"
              onClick={() => {
                onChange({ address: '', latitude: null, longitude: null });
                setSuggestions([]);
                setMsg('');
              }}
              aria-label="Limpar localização"
              className="btn-secondary min-h-[40px] px-2 text-xs text-[#6e7582]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {msg && <p className="text-[11px] text-[#9a5b00]">{msg}</p>}

      {suggestions.length > 0 && (
        <ul className="rounded-lg border border-[#d5d0c5] bg-white divide-y divide-[#eeebe3] max-h-44 overflow-y-auto">
          {suggestions.map((s) => (
            <li key={`${s.lat},${s.lng}`}>
              <button
                type="button"
                onClick={() => {
                  onChange({ address: s.displayName, latitude: s.lat, longitude: s.lng });
                  setSuggestions([]);
                  setMsg('');
                }}
                className="w-full text-left px-3 py-2 text-xs text-[#14181f] hover:bg-[#ecf6f2] cursor-pointer flex items-start gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{s.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {typeof latitude === 'number' && typeof longitude === 'number' && (
        <FreeMapViewer address={value} latitude={latitude} longitude={longitude} height={170} />
      )}
    </div>
  );
}
