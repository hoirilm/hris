import { Head, router, usePage } from '@inertiajs/react';
import {
    CalendarDays,
    CheckSquare,
    Clock,
    Clock4,
    Fingerprint,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ApprovalsPanel } from './approvals-panel';
import { ClockPanel } from './clock-panel';
import { FingerprintPanel } from './fingerprint-panel';
import { LeavePanel } from './leave-panel';
import { OvertimePanel } from './overtime-panel';
import { RecapPanel } from './recap-panel';
import type {
    AttendanceRow,
    BranchEmployeeOption,
    BranchOption,
    DelegateOption,
    EmployeeProfile,
    HolidayRow,
    ImportBatchRow,
    LeaveBalanceRow,
    LeaveRequestRow,
    LeaveTypeOption,
    OvertimeRequestRow,
} from './types';

type Props = {
    activeTab: string;
    today: string;
    serverNow: string;
    month: string;
    employeeProfile: EmployeeProfile | null;
    todayRecord: AttendanceRow | null;
    myHistory: AttendanceRow[];
    myLeaveBalances: LeaveBalanceRow[];
    myLeaveRequests: LeaveRequestRow[];
    myOvertimeRequests: OvertimeRequestRow[];
    leaveTypes: LeaveTypeOption[];
    delegateOptions: DelegateOption[];
    pendingLeaves: LeaveRequestRow[];
    pendingOvertimes: OvertimeRequestRow[];
    recapFilters: { date: string; branch_id: string; needs_review: boolean };
    recapSummary: {
        total_active: number;
        present: number;
        late: number;
        wfa: number;
        leave_sick: number;
        needs_review: number;
    };
    recapRecords: AttendanceRow[];
    branches: BranchOption[];
    branchEmployees: BranchEmployeeOption[];
    holidays: HolidayRow[];
    imports: ImportBatchRow[];
};

export default function KehadiranIndex(props: Props) {
    const { auth } = usePage().props;
    const perms = auth?.user?.permissions;

    const approvalCount =
        props.pendingLeaves.length + props.pendingOvertimes.length;

    const tabs = [
        { id: 'absen', label: 'Absen Saya', icon: Clock },
        { id: 'cuti', label: 'Cuti & Izin', icon: CalendarDays },
        { id: 'lembur', label: 'Lembur', icon: Clock4 },
        ...(perms?.approve_team
            ? [
                  {
                      id: 'persetujuan',
                      label: 'Persetujuan',
                      icon: CheckSquare,
                      badge: approvalCount,
                  },
              ]
            : []),
        ...(perms?.manage_attendance
            ? [
                  {
                      id: 'rekap',
                      label: 'Rekap Cabang',
                      icon: Users,
                      badge: props.recapSummary.needs_review,
                  },
                  {
                      id: 'fingerprint',
                      label: 'Impor Fingerprint',
                      icon: Fingerprint,
                  },
              ]
            : []),
    ];

    const switchTab = (tabId: string) => {
        router.get(
            '/kehadiran',
            { tab: tabId },
            { preserveState: true, preserveScroll: true },
        );
    };

    return (
        <>
            <Head title="Kehadiran" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                        Kehadiran
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Absensi hybrid WFO/WFA, cuti & izin, lembur, serta
                        cadangan impor CSV mesin fingerprint.
                    </p>
                </div>

                {/* Soft pill tab navigation */}
                <div
                    className="inline-flex w-full gap-1 overflow-x-auto rounded-2xl border border-border/80 bg-card p-1.5 shadow-xs sm:w-fit"
                    role="tablist"
                    aria-label="Menu Kehadiran"
                >
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = props.activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => switchTab(tab.id)}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all ${
                                    active
                                        ? 'bg-primary text-primary-foreground shadow-sm'
                                        : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                                }`}
                            >
                                <Icon className="size-4" />
                                {tab.label}
                                {typeof tab.badge === 'number' &&
                                    tab.badge > 0 && (
                                        <Badge
                                            variant={
                                                active ? 'secondary' : 'warning'
                                            }
                                            className="h-5 min-w-5 px-1.5 text-[11px]"
                                        >
                                            {tab.badge}
                                        </Badge>
                                    )}
                            </button>
                        );
                    })}
                </div>

                {props.activeTab === 'absen' && (
                    <ClockPanel
                        employeeProfile={props.employeeProfile}
                        todayRecord={props.todayRecord}
                        myHistory={props.myHistory}
                        serverNow={props.serverNow}
                        month={props.month}
                    />
                )}

                {props.activeTab === 'cuti' && (
                    <LeavePanel
                        employeeProfile={props.employeeProfile}
                        leaveBalances={props.myLeaveBalances}
                        leaveTypes={props.leaveTypes}
                        delegateOptions={props.delegateOptions}
                        myRequests={props.myLeaveRequests}
                    />
                )}

                {props.activeTab === 'lembur' && (
                    <OvertimePanel
                        employeeProfile={props.employeeProfile}
                        today={props.today}
                        myRequests={props.myOvertimeRequests}
                    />
                )}

                {props.activeTab === 'persetujuan' && perms?.approve_team && (
                    <ApprovalsPanel
                        pendingLeaves={props.pendingLeaves}
                        pendingOvertimes={props.pendingOvertimes}
                    />
                )}

                {props.activeTab === 'rekap' && perms?.manage_attendance && (
                    <RecapPanel
                        filters={props.recapFilters}
                        summary={props.recapSummary}
                        records={props.recapRecords}
                        branches={props.branches}
                        branchEmployees={props.branchEmployees}
                        holidays={props.holidays}
                        canManageHolidays={Boolean(perms?.manage_holidays)}
                    />
                )}

                {props.activeTab === 'fingerprint' &&
                    perms?.manage_attendance && (
                        <FingerprintPanel
                            branches={props.branches}
                            imports={props.imports}
                        />
                    )}
            </div>
        </>
    );
}

KehadiranIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Kehadiran', href: '/kehadiran' },
    ],
};
