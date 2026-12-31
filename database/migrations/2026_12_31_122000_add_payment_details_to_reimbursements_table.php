<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reimbursements', function (Blueprint $table) {
            $table->string('payment_reference', 100)->nullable()->after('paid_at');
            $table->text('payment_note')->nullable()->after('payment_reference');
            $table->foreignId('payment_proof_id')->nullable()->after('payment_note')->constrained('attachments')->nullOnDelete();
            $table->foreignId('paid_by_id')->nullable()->after('payment_proof_id')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('reimbursements', function (Blueprint $table) {
            $table->dropConstrainedForeignId('paid_by_id');
            $table->dropConstrainedForeignId('payment_proof_id');
            $table->dropColumn(['payment_reference', 'payment_note']);
        });
    }
};
