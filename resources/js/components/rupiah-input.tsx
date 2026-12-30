import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type RupiahInputProps = Omit<
    React.ComponentProps<'input'>,
    'type' | 'value' | 'onChange' | 'inputMode'
> & {
    value: string | number | null | undefined;
    onValueChange: (rawDigits: string) => void;
};

const formatDigits = (raw: string): string => {
    if (!raw) return '';
    return raw.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const normalizeDigits = (input: string): string => {
    const digits = input.replace(/\D/g, '');
    if (!digits) return '';
    // Strip leading zeros while keeping a single "0" if user types zero
    return digits.replace(/^0+(?=\d)/, '');
};

export function RupiahInput({
    value,
    onValueChange,
    className,
    placeholder = '0',
    ...props
}: RupiahInputProps) {
    const rawValue =
        value === null || value === undefined
            ? ''
            : normalizeDigits(String(value));

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        onValueChange(normalizeDigits(e.target.value));
    };

    return (
        <div className="relative">
            <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-muted-foreground select-none"
            >
                Rp
            </span>
            <Input
                {...props}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={formatDigits(rawValue)}
                onChange={handleChange}
                placeholder={placeholder}
                className={cn('pl-9 tabular-nums', className)}
            />
        </div>
    );
}
