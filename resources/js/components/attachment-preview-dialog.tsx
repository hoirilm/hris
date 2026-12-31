import { Download, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

export type AttachmentPreviewTarget = {
    title: string;
    url: string;
    downloadUrl?: string | null;
    mime?: string | null;
    name?: string | null;
};

export function AttachmentPreviewDialog({
    preview,
    onClose,
}: {
    preview: AttachmentPreviewTarget | null;
    onClose: () => void;
}) {
    const isPdf = preview?.mime === 'application/pdf';
    const iframeSrc =
        preview && isPdf
            ? `${preview.url}${preview.url.includes('#') ? '' : '#navpanes=0&view=FitH'}`
            : preview?.url;

    return (
        <Dialog open={preview !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className={
                    isPdf ? 'w-[95vw] sm:max-w-5xl' : 'w-[95vw] sm:max-w-xl'
                }
            >
                <DialogHeader>
                    <DialogTitle>
                        {preview?.title ?? 'Pratinjau Lampiran'}
                    </DialogTitle>
                    {preview?.name && (
                        <DialogDescription>{preview.name}</DialogDescription>
                    )}
                </DialogHeader>
                {preview &&
                    (isPdf ? (
                        <div className="space-y-2">
                            <iframe
                                src={iframeSrc}
                                title={preview.title}
                                className="h-[75vh] w-full rounded-lg border bg-background"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Jika pratinjau PDF tidak tampil di browser Anda,
                                gunakan tombol &quot;Buka di Tab Baru&quot; atau
                                &quot;Unduh File&quot;.
                            </p>
                        </div>
                    ) : (
                        <img
                            src={preview.url}
                            alt={preview.title}
                            className="max-h-[70vh] w-full rounded-lg border object-contain"
                        />
                    ))}
                {(isPdf || preview?.downloadUrl) && (
                    <DialogFooter className="flex-wrap gap-2">
                        {isPdf && preview?.url && (
                            <Button asChild variant="outline" size="sm">
                                <a
                                    href={preview.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <ExternalLink className="size-3.5" />
                                    Buka di Tab Baru
                                </a>
                            </Button>
                        )}
                        {preview?.downloadUrl && (
                            <Button asChild variant="outline" size="sm">
                                <a href={preview.downloadUrl}>
                                    <Download className="size-3.5" />
                                    Unduh File
                                </a>
                            </Button>
                        )}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}
