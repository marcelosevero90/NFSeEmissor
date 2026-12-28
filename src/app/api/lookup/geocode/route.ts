import { NextResponse } from 'next/server';
import { getAuthContext, getStaffContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export interface GeocodeResultItem {
  displayName: string;
  lat: number;
  lng: number;
}

export async function GET(req: Request) {
  const [auth, staff] = await Promise.all([
    getAuthContext().catch(() => null),
    getStaffContext().catch(() => null),
  ]);
  if (!auth && !staff) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') ?? '').trim();
  const latStr = (searchParams.get('lat') ?? '').trim();
  const lngStr = (searchParams.get('lng') ?? '').trim();

  const headers = {
    'User-Agent': 'SeloNFS/1.0 (https://selonfs-seven.vercel.app)',
    'Accept-Language': 'pt-BR,pt;q=0.9',
  };

  try {
    if (latStr && lngStr) {
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return NextResponse.json({ error: 'Coordenadas inválidas.' }, { status: 400 });
      }
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`,
        { headers, signal: AbortSignal.timeout(8000), cache: 'no-store' }
      );
      if (!res.ok) {
        return NextResponse.json({ results: [] });
      }
      const data = (await res.json()) as { display_name?: string; lat?: string; lon?: string };
      const results: GeocodeResultItem[] = data.display_name
        ? [
            {
              displayName: data.display_name,
              lat: Number(data.lat ?? lat),
              lng: Number(data.lon ?? lng),
            },
          ]
        : [];
      return NextResponse.json({ results });
    }

    if (q.length < 3) {
      return NextResponse.json({ results: [] });
    }

    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=br&addressdetails=1&q=${encodeURIComponent(q)}`,
      { headers, signal: AbortSignal.timeout(8000), cache: 'no-store' }
    );
    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }
    const raw = (await res.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    const results: GeocodeResultItem[] = raw
      .map((item) => ({
        displayName: String(item.display_name ?? '').trim(),
        lat: Number(item.lat),
        lng: Number(item.lon),
      }))
      .filter((r) => r.displayName && Number.isFinite(r.lat) && Number.isFinite(r.lng));

    return NextResponse.json({ results });
  } catch (err) {
    console.error('Erro em GET /api/lookup/geocode:', err);
    return NextResponse.json({ results: [], error: 'Serviço de mapas indisponível no momento.' });
  }
}
