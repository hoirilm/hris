import { Head, router, usePage } from '@inertiajs/react';
import {
    CalendarDays,
    CheckSquare,
    Clock,
    Clock4,
    Fingerprint,
    Users,
} from 'lucide-react';
import { GroupedTabBar, type TabGroup } from '@/components/grouped-tab-bar';
import { ApprovalsPanel } from './approvals-panel';
import { ApprovedLeavesCard } from './approved-leaves-card';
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
    MonthOption,
    NotClockedInEmployee,
    OvertimeRequestRow,
    PersonalAttendanceSummary,
} from './types';

type Props = {
    activeTab: string;
    today: string;
    serverNow: string;
    month: string;
    employeeProfile: EmployeeProfile | null;
    todayRecord: AttendanceRow | null;
    myHistory: AttendanceRow[];
    mySummary: PersonalAttendanceSummary;
    availableMonths: MonthOption[];
    leaveHolidayDates: string[];
    myLeaveBalances: LeaveBalanceRow[];
    myLeaveRequests: LeaveRequestRow[];
    myOvertimeRequests: OvertimeRequestRow[];
    leaveTypes: LeaveTypeOption[];
    delegateOptions: DelegateOption[];
    pendingLeaves: LeaveRequestRow[];
    pendingOvertimes: OvertimeRequestRow[];
    approvedLeaves?: LeaveRequestRow[];
    approvalBadgeCount?: number;
    recapFilters: {
        date: string;
        branch_id: string;
        needs_review: boolean;
        search: string;
        status: string;
    };
    recapSummary: {
        total_active: number;
        present: number;
        late: number;
        wfa: number;
        leave_sick: number;
        absent: number;
        not_clocked_in: number;
        needs_review: number;
    };
    recapRecords: AttendanceRow[];
    notClockedInEmployees: NotClockedInEmployee[];
    branches: BranchOption[];
    branchEmployees: BranchEmployeeOption[];
    holidays: HolidayRow[];
    imports: ImportBatchRow[];
};

export default function KehadiranIndex(props: Props) {
    const { auth } = usePage().props;
    const perms = auth?.user?.permissions;

    const approvalCount =
        props.approvalBadgeCount ??
        props.pendingLeaves.length + props.pendingOvertimes.length;

    const tabGroups: TabGroup[] = [
        {
            id: 'personal',
            label: 'Saya',
            tone: 'personal',
            items: [
                { id: 'absen', label: 'Absen Saya', icon: Clock },
                { id: 'cuti', label: 'Cuti & Izin', icon: CalendarDays },
                { id: 'lembur', label: 'Lembur', icon: Clock4 },
            ],
        },
        {
            id: 'management',
            label: 'Tim & HR',
            tone: 'management',
            items: [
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
            ],
        },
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
            <div className="flex flex-1 flex-col gap-5">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                        <Clock className="size-5 shrink-0 text-primary" />
                        Kehadiran
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Absensi hybrid WFO/WFA, cuti & izin, lembur, serta
                        cadangan impor CSV mesin fingerprint.
                    </p>
                </div>

                <GroupedTabBar
                    groups={tabGroups}
                    activeTab={props.activeTab}
                    onSelect={switchTab}
                    ariaLabel="Menu Kehadiran"
                />

                {props.activeTab === 'absen' && (
                    <ClockPanel
                        employeeProfile={props.employeeProfile}
                        todayRecord={props.todayRecord}
                        myHistory={props.myHistory}
                        mySummary={props.mySummary}
                        availableMonths={props.availableMonths}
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
                        holidayDates={props.leaveHolidayDates}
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
                    <div className="flex flex-col gap-5">
                        <ApprovalsPanel
                            pendingLeaves={props.pendingLeaves}
                            pendingOvertimes={props.pendingOvertimes}
                        />
                        {perms?.manage_attendance && (
                            <ApprovedLeavesCard
                                approvedLeaves={props.approvedLeaves ?? []}
                            />
                        )}
                    </div>
                )}

                {props.activeTab === 'rekap' && perms?.manage_attendance && (
                    <RecapPanel
                        today={props.today}
                        availableMonths={props.availableMonths}
                        filters={props.recapFilters}
                        summary={props.recapSummary}
                        records={props.recapRecords}
                        notClockedInEmployees={props.notClockedInEmployees}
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
