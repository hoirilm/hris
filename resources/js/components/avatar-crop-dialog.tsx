import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';

type Props = {
    open: boolean;
    file: File | null;
    onCancel: () => void;
    onConfirm: (croppedFile: File, previewUrl: string) => void;
};

const VIEWPORT_SIZE = 280; // visible 1:1 crop frame in px
const OUTPUT_SIZE = 512; // exported square avatar resolution

export function AvatarCropDialog({ open, file, onCancel, onConfirm }: Props) {
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [naturalSize, setNaturalSize] = useState<{
        w: number;
        h: number;
    } | null>(null);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [exporting, setExporting] = useState(false);

    const imgRef = useRef<HTMLImageElement | null>(null);
    const dragRef = useRef<{
        startX: number;
        startY: number;
        originX: number;
        originY: number;
    } | null>(null);

    useEffect(() => {
        if (!file || !open) {
            setImageUrl(null);
            setNaturalSize(null);
            setZoom(1);
            setOffset({ x: 0, y: 0 });
            return;
        }
        const url = URL.createObjectURL(file);
        setImageUrl(url);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        return () => URL.revokeObjectURL(url);
    }, [file, open]);

    // Scale needed so the shortest image side fills the 1:1 viewport at zoom = 1
    const baseScale = naturalSize
        ? Math.max(VIEWPORT_SIZE / naturalSize.w, VIEWPORT_SIZE / naturalSize.h)
        : 1;
    const totalScale = baseScale * zoom;

    const clampOffset = useCallback(
        (x: number, y: number, z: number) => {
            if (!naturalSize) return { x: 0, y: 0 };
            const scale =
                Math.max(
                    VIEWPORT_SIZE / naturalSize.w,
                    VIEWPORT_SIZE / naturalSize.h,
                ) * z;
            const maxX = Math.max(0, (naturalSize.w * scale - VIEWPORT_SIZE) / 2);
            const maxY = Math.max(0, (naturalSize.h * scale - VIEWPORT_SIZE) / 2);
            return {
                x: Math.min(maxX, Math.max(-maxX, x)),
                y: Math.min(maxY, Math.max(-maxY, y)),
            };
        },
        [naturalSize],
    );

    const handleZoomChange = (nextZoom: number) => {
        const clamped = Math.min(3, Math.max(1, nextZoom));
        setZoom(clamped);
        setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!naturalSize) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            originX: offset.x,
            originY: offset.y,
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        setOffset(
            clampOffset(
                dragRef.current.originX + dx,
                dragRef.current.originY + dy,
                zoom,
            ),
        );
    };

    const handlePointerUp = () => {
        dragRef.current = null;
    };

    const handleConfirm = async () => {
        const img = imgRef.current;
        if (!img || !naturalSize || !file) return;

        setExporting(true);
        try {
            const canvas = document.createElement('canvas');
            canvas.width = OUTPUT_SIZE;
            canvas.height = OUTPUT_SIZE;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const dispW = naturalSize.w * totalScale;
            const dispH = naturalSize.h * totalScale;
            const left = (VIEWPORT_SIZE - dispW) / 2 + offset.x;
            const top = (VIEWPORT_SIZE - dispH) / 2 + offset.y;

            const sx = Math.max(0, -left / totalScale);
            const sy = Math.max(0, -top / totalScale);
            const sSize = VIEWPORT_SIZE / totalScale;

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
            ctx.drawImage(
                img,
                sx,
                sy,
                Math.min(naturalSize.w - sx, sSize),
                Math.min(naturalSize.h - sy, sSize),
                0,
                0,
                OUTPUT_SIZE,
                OUTPUT_SIZE,
            );

            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, 'image/webp', 0.9),
            );
            const fallbackBlob =
                blob ??
                (await new Promise<Blob | null>((resolve) =>
                    canvas.toBlob(resolve, 'image/jpeg', 0.9),
                ));
            if (!fallbackBlob) return;

            const ext = fallbackBlob.type === 'image/webp' ? 'webp' : 'jpg';
            const croppedFile = new File([fallbackBlob], `avatar.${ext}`, {
                type: fallbackBlob.type,
            });
            const previewUrl = URL.createObjectURL(fallbackBlob);
            onConfirm(croppedFile, previewUrl);
        } finally {
            setExporting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Potong Foto Profil (1×1)</DialogTitle>
                    <DialogDescription>
                        Geser foto untuk mengatur posisi wajah di tengah bingkai
                        persegi, lalu atur zoom bila perlu.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col items-center gap-4 py-2">
                    <div
                        className="relative overflow-hidden rounded-xl border border-border bg-muted select-none touch-none cursor-grab active:cursor-grabbing"
                        style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                    >
                        {imageUrl && (
                            <img
                                ref={imgRef}
                                src={imageUrl}
                                alt="Pratinjau potong foto"
                                draggable={false}
                                onLoad={(e) => {
                                    const el = e.currentTarget;
                                    setNaturalSize({
                                        w: el.naturalWidth,
                                        h: el.naturalHeight,
                                    });
                                    setZoom(1);
                                    setOffset({ x: 0, y: 0 });
                                }}
                                style={
                                    naturalSize
                                        ? {
                                              width: naturalSize.w * totalScale,
                                              height: naturalSize.h * totalScale,
                                              transform: `translate(${(VIEWPORT_SIZE - naturalSize.w * totalScale) / 2 + offset.x}px, ${(VIEWPORT_SIZE - naturalSize.h * totalScale) / 2 + offset.y}px)`,
                                          }
                                        : { opacity: 0 }
                                }
                                className="pointer-events-none absolute top-0 left-0 max-w-none"
                            />
                        )}

                        {/* Circular avatar preview ring + subtle rule-of-thirds guides */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-full ring-[999px] ring-slate-950/45"
                        />
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-full border border-white/80"
                        />
                    </div>

                    <div className="flex w-full max-w-[280px] items-center gap-2.5">
                        <ZoomOut className="size-4 shrink-0 text-muted-foreground" />
                        <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.05}
                            value={zoom}
                            onChange={(e) =>
                                handleZoomChange(Number(e.target.value))
                            }
                            aria-label="Zoom foto"
                            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
                        />
                        <ZoomIn className="size-4 shrink-0 text-muted-foreground" />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            title="Reset posisi & zoom"
                            aria-label="Reset posisi dan zoom"
                            onClick={() => {
                                setZoom(1);
                                setOffset({ x: 0, y: 0 });
                            }}
                        >
                            <RotateCcw className="size-3.5" />
                        </Button>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onCancel}
                        disabled={exporting}
                    >
                        Batal
                    </Button>
                    <Button
                        type="button"
                        onClick={handleConfirm}
                        disabled={!naturalSize || exporting}
                    >
                        {exporting && <Spinner />}
                        Gunakan Foto Ini
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
