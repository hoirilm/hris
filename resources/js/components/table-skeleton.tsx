import { Skeleton } from '@/components/ui/skeleton';

export function TableSkeleton({
    rows = 5,
    columns = 6,
}: {
    rows?: number;
    columns?: number;
}) {
    return (
        <>
            {Array.from({ length: rows }).map((_, ri) => (
                <tr key={ri}>
                    {Array.from({ length: columns }).map((__, ci) => (
                        <td key={ci} className="px-4 py-3.5">
                            <Skeleton
                                className={`h-4 rounded-md ${ci === 0 ? 'w-36' : 'w-20'}`}
                            />
                        </td>
                    ))}
                </tr>
            ))}
        </>
    );
}
