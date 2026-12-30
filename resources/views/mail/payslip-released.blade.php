<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Slip Gaji Diterbitkan</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.5; max-width: 560px; margin: 0 auto; padding: 24px;">
    <h2 style="margin: 0 0 8px; font-size: 18px;">Slip Gaji Anda Sudah Terbit</h2>
    <p style="margin: 0 0 16px; color: #475569; font-size: 14px;">
        Halo {{ $employee?->full_name }},
    </p>
    <p style="margin: 0 0 16px; font-size: 14px;">
        Payroll <strong>{{ $run?->label }}</strong> telah dibayarkan pada tanggal
        <strong>{{ $run?->pay_date?->translatedFormat('d M Y') }}</strong>.
    </p>
    <div style="border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; background: #f8fafc; margin-bottom: 20px;">
        <div style="font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">Gaji Bersih (Take Home Pay)</div>
        <div style="font-size: 22px; font-weight: 700; color: #0f172a; margin-top: 2px;">
            Rp {{ number_format($item->take_home_pay, 0, ',', '.') }}
        </div>
    </div>
    <p style="margin: 0 0 20px;">
        <a href="{{ $slipUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-size: 13px; font-weight: 600;">
            Buka &amp; Cetak Slip Gaji
        </a>
    </p>
    <p style="margin: 0; font-size: 12px; color: #64748b;">
        Email ini bersifat rahasia dan dikirim otomatis oleh sistem HRIS.
    </p>
</body>
</html>
