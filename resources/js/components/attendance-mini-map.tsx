import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Building2, ExternalLink, LocateFixed } from 'lucide-react';
import { useEffect, useRef } from 'react';

type MiniMapProps = {
    office: {
        name: string;
        code?: string | null;
        lat: number;
        lng: number;
        radiusMeters: number;
    } | null;
    userCoords: {
        lat: number;
        lng: number;
        accuracy?: number | null;
    } | null;
    outOfRadius: boolean;
    distanceMeters: number | null;
    workMode: 'wfo' | 'wfa';
};

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function createOfficeIcon(): L.DivIcon {
    return L.divIcon({
        className: '',
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0f766e;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">K</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
    });
}

function createUserIcon(outOfRadius: boolean): L.DivIcon {
    const color = outOfRadius ? '#d97706' : '#10b981';
    const ring = outOfRadius ? 'rgba(217,119,6,0.28)' : 'rgba(16,185,129,0.28)';
    return L.divIcon({
        className: '',
        html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:${ring};"></span>
            <span style="width:12px;height:12px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(15,23,42,0.4);"></span>
        </div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
    });
}

export function AttendanceMiniMap({
    office,
    userCoords,
    outOfRadius,
    distanceMeters,
    workMode,
}: MiniMapProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const overlayRef = useRef<L.LayerGroup | null>(null);

    // Initialize map once when container mounts
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const initLat = userCoords?.lat ?? office?.lat ?? -6.224912;
        const initLng = userCoords?.lng ?? office?.lng ?? 106.808721;

        const map = L.map(containerRef.current, {
            center: [initLat, initLng],
            zoom: 16,
            zoomControl: true,
            attributionControl: false,
            scrollWheelZoom: false,
        });

        L.tileLayer(OSM_TILE_URL, {
            maxZoom: 19,
        }).addTo(map);

        const overlay = L.layerGroup().addTo(map);

        mapRef.current = map;
        overlayRef.current = overlay;

        // Ensure correct tile sizing inside animated/flex containers
        window.setTimeout(() => map.invalidateSize(), 120);

        return () => {
            map.remove();
            mapRef.current = null;
            overlayRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Redraw markers, geofence circle, connecting line, and fit bounds
    useEffect(() => {
        const map = mapRef.current;
        const overlay = overlayRef.current;
        if (!map || !overlay) return;

        overlay.clearLayers();

        const points: L.LatLngExpression[] = [];

        if (office && workMode === 'wfo') {
            const fenceColor = outOfRadius ? '#f59e0b' : '#0d9488';
            L.circle([office.lat, office.lng], {
                radius: Math.max(10, office.radiusMeters),
                color: fenceColor,
                weight: 1.75,
                fillColor: fenceColor,
                fillOpacity: 0.14,
            }).addTo(overlay);

            L.marker([office.lat, office.lng], {
                icon: createOfficeIcon(),
            })
                .bindTooltip(
                    `${office.name} (radius ${office.radiusMeters} m)`,
                    { direction: 'top', offset: [0, -10] },
                )
                .addTo(overlay);

            points.push([office.lat, office.lng]);
        } else if (office && workMode === 'wfa') {
            // Subtle office reference pin in WFA mode
            L.marker([office.lat, office.lng], {
                icon: createOfficeIcon(),
                opacity: 0.75,
            })
                .bindTooltip(office.name, {
                    direction: 'top',
                    offset: [0, -10],
                })
                .addTo(overlay);
        }

        if (userCoords) {
            if (userCoords.accuracy && userCoords.accuracy > 5) {
                L.circle([userCoords.lat, userCoords.lng], {
                    radius: Math.min(userCoords.accuracy, 500),
                    color: outOfRadius ? '#f59e0b' : '#10b981',
                    weight: 1,
                    opacity: 0.45,
                    fillColor: outOfRadius ? '#f59e0b' : '#10b981',
                    fillOpacity: 0.1,
                }).addTo(overlay);
            }

            L.marker([userCoords.lat, userCoords.lng], {
                icon: createUserIcon(outOfRadius && workMode === 'wfo'),
            })
                .bindTooltip('Lokasi Anda', {
                    direction: 'top',
                    offset: [0, -10],
                })
                .addTo(overlay);

            points.push([userCoords.lat, userCoords.lng]);

            if (office && workMode === 'wfo' && outOfRadius) {
                L.polyline(
                    [
                        [office.lat, office.lng],
                        [userCoords.lat, userCoords.lng],
                    ],
                    {
                        color: '#f59e0b',
                        weight: 2,
                        dashArray: '5, 6',
                        opacity: 0.85,
                    },
                ).addTo(overlay);
            }
        }

        if (points.length === 2) {
            const bounds = L.latLngBounds(points);
            map.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
        } else if (points.length === 1) {
            map.setView(points[0], 16);
        }

        map.invalidateSize();
    }, [office, userCoords, outOfRadius, workMode]);

    const focusOffice = () => {
        if (!mapRef.current || !office) return;
        mapRef.current.setView([office.lat, office.lng], 17);
    };

    const focusUser = () => {
        if (!mapRef.current || !userCoords) return;
        mapRef.current.setView([userCoords.lat, userCoords.lng], 17);
    };

    const gmapsUrl = userCoords
        ? `https://www.google.com/maps?q=${userCoords.lat},${userCoords.lng}`
        : office
          ? `https://www.google.com/maps?q=${office.lat},${office.lng}`
          : null;

    if (!office && !userCoords) {
        return null;
    }

    return (
        <div className="space-y-1.5">
            <div className="relative overflow-hidden rounded-xl border bg-muted/40">
                <div
                    ref={containerRef}
                    className="hris-mini-map z-0 h-44 w-full"
                    aria-label="Peta mini lokasi absensi"
                />
                {/* Quick focus buttons */}
                <div className="pointer-events-auto absolute right-2 bottom-2 z-[400] flex items-center gap-1">
                    {office && (
                        <button
                            type="button"
                            onClick={focusOffice}
                            className="inline-flex items-center gap-1 rounded-md border bg-card/92 px-2 py-1 text-[10.5px] font-medium text-foreground shadow-sm backdrop-blur transition-colors hover:bg-card"
                            title="Fokus ke lokasi kantor"
                        >
                            <Building2 className="size-3 text-teal-600 dark:text-teal-400" />
                            Kantor
                        </button>
                    )}
                    {userCoords && (
                        <button
                            type="button"
                            onClick={focusUser}
                            className="inline-flex items-center gap-1 rounded-md border bg-card/92 px-2 py-1 text-[10.5px] font-medium text-foreground shadow-sm backdrop-blur transition-colors hover:bg-card"
                            title="Fokus ke posisi Anda"
                        >
                            <LocateFixed
                                className={`size-3 ${outOfRadius && workMode === 'wfo' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                            />
                            Saya
                        </button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-3">
                    {office && (
                        <span className="inline-flex items-center gap-1">
                            <span className="inline-block size-2 rounded-full bg-teal-600" />
                            {office.name}
                            {workMode === 'wfo'
                                ? ` (${office.radiusMeters} m)`
                                : ''}
                        </span>
                    )}
                    {userCoords && (
                        <span className="inline-flex items-center gap-1">
                            <span
                                className={`inline-block size-2 rounded-full ${
                                    outOfRadius && workMode === 'wfo'
                                        ? 'bg-amber-500'
                                        : 'bg-emerald-500'
                                }`}
                            />
                            Posisi Anda
                            {distanceMeters !== null && workMode === 'wfo'
                                ? ` (${distanceMeters.toLocaleString('id-ID')} m)`
                                : ''}
                        </span>
                    )}
                </div>
                {gmapsUrl && (
                    <a
                        href={gmapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                        Google Maps
                        <ExternalLink className="size-2.5" />
                    </a>
                )}
            </div>
        </div>
    );
}
