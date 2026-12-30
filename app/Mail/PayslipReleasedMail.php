<?php

namespace App\Mail;

use App\Models\PayrollItem;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PayslipReleasedMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public function __construct(public readonly PayrollItem $payrollItem) {}

    public function envelope(): Envelope
    {
        $label = $this->payrollItem->payrollRun?->label ?? $this->payrollItem->payrollRun?->period_key ?? 'Payroll';

        return new Envelope(
            subject: "Slip Gaji Telah Diterbitkan — {$label}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'mail.payslip-released',
            with: [
                'item' => $this->payrollItem,
                'run' => $this->payrollItem->payrollRun,
                'employee' => $this->payrollItem->employee,
                'slipUrl' => route('payroll.slip.show', $this->payrollItem->public_id),
            ],
        );
    }
}
