import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
    ChevronDown,
    ChevronUp,
    LocateFixed,
    MapPin,
    Search,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

type SearchResult = {
    display_name: string;
    lat: string;
    lon: string;
};

type LocationPickerMapProps = {
    lat: string;
    lng: string;
    radiusMeters: number;
    onChange: (lat: string, lng: string) => void;
    onSelectAddress?: (displayName: string) => void;
};

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const DEFAULT_CENTER: [number, number] = [-6.224912, 106.808721];

function createPinIcon(): L.DivIcon {
    return L.divIcon({
        className: '',
        html: `<div style="width:30px;height:30px;border-radius:9999px;background:#0f766e;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:700;cursor:grab;">K</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
    });
}

function parseCoord(value: string): number | null {
    const normalized = value.replace(',', '.').trim();
    if (normalized === '') return null;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : null;
}

export function LocationPickerMap({
    lat,
    lng,
    radiusMeters,
    onChange,
    onSelectAddress,
}: LocationPickerMapProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const markerRef = useRef<L.Marker | null>(null);
    const circleRef = useRef<L.Circle | null>(null);

    const [query, setQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [results, setResults] = useState<SearchResult[]>([]);
    const [locating, setLocating] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [showManual, setShowManual] = useState(false);

    const parsedLat = parseCoord(lat);
    const parsedLng = parseCoord(lng);
    const hasCoords = parsedLat !== null && parsedLng !== null;

    // Initialize interactive map once
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const initial: [number, number] =
            parsedLat !== null && parsedLng !== null
                ? [parsedLat, parsedLng]
                : DEFAULT_CENTER;

        const map = L.map(containerRef.current, {
            center: initial,
            zoom: hasCoords ? 17 : 12,
            zoomControl: true,
            attributionControl: false,
            scrollWheelZoom: true,
        });

        L.tileLayer(OSM_TILE_URL, { maxZoom: 19 }).addTo(map);

        const circle = L.circle(initial, {
            radius: Math.max(20, radiusMeters || 150),
            color: '#0d9488',
            weight: 2,
            fillColor: '#0d9488',
            fillOpacity: 0.16,
        });

        const marker = L.marker(initial, {
            icon: createPinIcon(),
            draggable: true,
        });

        if (hasCoords) {
            circle.addTo(map);
            marker.addTo(map);
        }

        const commitPosition = (nextLat: number, nextLng: number) => {
            onChange(nextLat.toFixed(6), nextLng.toFixed(6));
        };

        marker.on('dragend', () => {
            const pos = marker.getLatLng();
            commitPosition(pos.lat, pos.lng);
        });

        map.on('click', (e: L.LeafletMouseEvent) => {
            commitPosition(e.latlng.lat, e.latlng.lng);
        });

        mapRef.current = map;
        markerRef.current = marker;
        circleRef.current = circle;

        window.setTimeout(() => map.invalidateSize(), 150);

        return () => {
            map.remove();
            mapRef.current = null;
            markerRef.current = null;
            circleRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync marker & circle when lat/lng/radius change
    useEffect(() => {
        const map = mapRef.current;
        const marker = markerRef.current;
        const circle = circleRef.current;
        if (!map || !marker || !circle) return;

        const safeRadius = Math.max(20, Math.min(5000, radiusMeters || 150));
        circle.setRadius(safeRadius);

        if (parsedLat !== null && parsedLng !== null) {
            const pos: [number, number] = [parsedLat, parsedLng];
            marker.setLatLng(pos);
            circle.setLatLng(pos);
            if (!map.hasLayer(marker)) marker.addTo(map);
            if (!map.hasLayer(circle)) circle.addTo(map);
            map.panTo(pos, { animate: true });
        }
    }, [parsedLat, parsedLng, radiusMeters]);

    const handleSearch = async () => {
        const trimmed = query.trim();
        if (trimmed.length < 2) return;
        setSearching(true);
        setGeoError(null);
        try {
            const res = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=id&q=${encodeURIComponent(trimmed)}`,
                { headers: { Accept: 'application/json' } },
            );
            if (!res.ok) throw new Error('Gagal mencari alamat');
            const data = (await res.json()) as SearchResult[];
            setResults(data);
            if (data.length === 0) {
                setGeoError(
                    'Lokasi tidak ditemukan. Coba kata kunci lebih spesifik atau klik langsung di peta.',
                );
            }
        } catch {
            setGeoError(
                'Pencarian alamat tidak tersedia. Anda tetap bisa klik langsung di peta.',
            );
        } finally {
            setSearching(false);
        }
    };

    const pickSearchResult = (item: SearchResult) => {
        const nextLat = Number(item.lat);
        const nextLng = Number(item.lon);
        onChange(nextLat.toFixed(6), nextLng.toFixed(6));
        setResults([]);
        setQuery('');
        setGeoError(null);
        if (mapRef.current) {
            mapRef.current.setView([nextLat, nextLng], 17);
        }
        onSelectAddress?.(item.display_name);
    };

    const useMyLocation = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGeoError('Browser Anda tidak mendukung GPS.');
            return;
        }
        setLocating(true);
        setGeoError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const nextLat = pos.coords.latitude;
                const nextLng = pos.coords.longitude;
                onChange(nextLat.toFixed(6), nextLng.toFixed(6));
                if (mapRef.current) {
                    mapRef.current.setView([nextLat, nextLng], 17);
                }
                setLocating(false);
            },
            () => {
                setGeoError('Gagal mengambil lokasi GPS perangkat.');
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };

    return (
        <div className="space-y-2.5">
            {/* Search bar + GPS button */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSearch();
                            }
                        }}
                        placeholder="Cari gedung, jalan, atau kota..."
                        className="h-9 pl-8 text-xs"
                    />
                </div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleSearch()}
                    disabled={searching || query.trim().length < 2}
                    className="h-9 shrink-0"
                >
                    {searching ? <Spinner /> : 'Cari'}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={useMyLocation}
                    disabled={locating}
                    className="h-9 shrink-0"
                    title="Gunakan lokasi GPS saat ini"
                >
                    {locating ? (
                        <Spinner />
                    ) : (
                        <LocateFixed className="size-3.5" />
                    )}
                    <span>Lokasi Saya</span>
                </Button>
            </div>

            {/* Search results dropdown */}
            {results.length > 0 && (
                <div className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card text-xs shadow-sm">
                    {results.map((r, i) => (
                        <button
                            key={`${r.lat}-${r.lon}-${i}`}
                            type="button"
                            onClick={() => pickSearchResult(r)}
                            className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/60"
                        >
                            <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
                            <span className="line-clamp-2">
                                {r.display_name}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* Map container */}
            <div className="relative overflow-hidden rounded-xl border bg-muted/40">
                <div
                    ref={containerRef}
                    className="hris-mini-map z-0 h-72 w-full cursor-crosshair md:h-80"
                    aria-label="Pilih titik lokasi kantor di peta"
                />
                <div className="pointer-events-none absolute top-2 right-2 z-[400] rounded-md border bg-card/90 px-2 py-1 text-[10.5px] font-medium text-foreground shadow-sm backdrop-blur">
                    Klik peta / geser pin <strong>K</strong>
                </div>
            </div>

            {geoError && <p className="text-xs text-destructive">{geoError}</p>}

            {/* Clean coordinate summary + optional manual override */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <MapPin className="size-3.5 text-teal-600 dark:text-teal-400" />
                    {hasCoords ? (
                        <span className="font-mono text-foreground">
                            {parsedLat?.toFixed(6)}, {parsedLng?.toFixed(6)}
                        </span>
                    ) : (
                        <span>Belum dipilih — klik titik lokasi di peta</span>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => setShowManual((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                    Input manual
                    {showManual ? (
                        <ChevronUp className="size-3" />
                    ) : (
                        <ChevronDown className="size-3" />
                    )}
                </button>
            </div>

            {showManual && (
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border bg-muted/20 p-2.5">
                    <div className="grid gap-1">
                        <Label className="text-[11px]">Latitude</Label>
                        <Input
                            type="text"
                            inputMode="decimal"
                            value={lat}
                            onChange={(e) =>
                                onChange(e.target.value.replace(',', '.'), lng)
                            }
                            placeholder="-6.224912"
                            className="h-8 font-mono text-xs"
                        />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[11px]">Longitude</Label>
                        <Input
                            type="text"
                            inputMode="decimal"
                            value={lng}
                            onChange={(e) =>
                                onChange(lat, e.target.value.replace(',', '.'))
                            }
                            placeholder="106.808721"
                            className="h-8 font-mono text-xs"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
