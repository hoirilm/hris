import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    BarChart3,
    Building2,
    CheckSquare,
    FolderOpen,
    Laptop,
    ListChecks,
    Megaphone,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import {
    GroupedTabBar,
    type TabGroup,
} from '@/components/grouped-tab-bar';
import { Button } from '@/components/ui/button';
import { AnnouncementsPanel } from './announcements-panel';
import { AssetsPanel } from './assets-panel';
import { FilesPanel } from './files-panel';
import { OnboardingPanel } from './onboarding-panel';
import { PollsPanel } from './polls-panel';
import { ReprimandsPanel } from './reprimands-panel';
import { TasksPanel } from './tasks-panel';
import type {
    AnnouncementRow,
    CompanyAssetRow,
    CompanyFileRow,
    CompanyOptions,
    OnboardingGroup,
    OnboardingTemplateRow,
    PollRow,
    ReprimandRow,
    TaskRow,
} from './types';

type TabKey =
    | 'pengumuman'
    | 'dokumen'
    | 'polling'
    | 'tugas'
    | 'onboarding'
    | 'aset'
    | 'sp';

type Props = {
    activeTab: TabKey;
    announcements: AnnouncementRow[];
    companyFiles: CompanyFileRow[];
    polls: PollRow[];
    tasks: TaskRow[];
    onboardingTemplates: OnboardingTemplateRow[];
    onboardingGroups: OnboardingGroup[];
    assets: CompanyAssetRow[];
    reprimands: ReprimandRow[];
    options: CompanyOptions;
    abilities: {
        manage_company: boolean;
        manage_assets: boolean;
        manage_tasks: boolean;
        view_audit_logs: boolean;
    };
    badges: {
        unread_announcements: number;
        open_tasks: number;
        active_polls: number;
        pending_onboarding: number;
        active_reprimands: number;
    };
};

export default function PerusahaanIndex({
    activeTab,
    announcements,
    companyFiles,
    polls,
    tasks,
    onboardingTemplates,
    onboardingGroups,
    assets,
    reprimands,
    options,
    abilities,
    badges,
}: Props) {
    const [tab, setTab] = useState<TabKey>(activeTab);

    const handleTab = (next: string) => {
        const key = next as TabKey;
        setTab(key);
        router.get(
            '/perusahaan',
            { tab: key },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const groups: TabGroup[] = [
        {
            id: 'komunikasi',
            label: 'Komunikasi',
            items: [
                {
                    id: 'pengumuman',
                    label: 'Pengumuman',
                    icon: Megaphone,
                    badge: badges.unread_announcements,
                },
                { id: 'dokumen', label: 'Dokumen', icon: FolderOpen },
                {
                    id: 'polling',
                    label: 'Polling',
                    icon: BarChart3,
                    badge: badges.active_polls,
                },
            ],
        },
        {
            id: 'operasional',
            label: 'Operasional',
            items: [
                {
                    id: 'tugas',
                    label: 'Tugas',
                    icon: CheckSquare,
                    badge: badges.open_tasks,
                },
                {
                    id: 'onboarding',
                    label: 'Onboarding',
                    icon: ListChecks,
                    badge: badges.pending_onboarding,
                },
                { id: 'aset', label: 'Aset', icon: Laptop },
                {
                    id: 'sp',
                    label: 'SP & Teguran',
                    icon: AlertTriangle,
                    badge: badges.active_reprimands,
                },
            ],
        },
    ];

    return (
        <>
            <Head title="Perusahaan" />
            <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
                            <Building2 className="size-5 shrink-0 text-primary" />
                            Perusahaan
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Pusat komunikasi internal, dokumen SOP, inventaris
                            aset, onboarding, dan kepatuhan.
                        </p>
                    </div>
                    {abilities.view_audit_logs && (
                        <Button variant="outline" size="sm" asChild>
                            <Link href="/pengaturan/audit-log">
                                <ShieldCheck className="size-4" />
                                Audit Log Aktivitas
                            </Link>
                        </Button>
                    )}
                </div>

                <GroupedTabBar
                    groups={groups}
                    activeTab={tab}
                    onSelect={handleTab}
                    ariaLabel="Menu Perusahaan"
                />

                <div>
                    {tab === 'pengumuman' && (
                        <AnnouncementsPanel
                            items={announcements}
                            options={options}
                            canManage={abilities.manage_company}
                        />
                    )}
                    {tab === 'dokumen' && (
                        <FilesPanel
                            items={companyFiles}
                            options={options}
                            canManage={abilities.manage_company}
                        />
                    )}
                    {tab === 'polling' && (
                        <PollsPanel
                            items={polls}
                            options={options}
                            canManage={abilities.manage_company}
                        />
                    )}
                    {tab === 'tugas' && (
                        <TasksPanel
                            items={tasks}
                            options={options}
                            canCreate={abilities.manage_tasks}
                        />
                    )}
                    {tab === 'onboarding' && (
                        <OnboardingPanel
                            templates={onboardingTemplates}
                            groups={onboardingGroups}
                            options={options}
                            canManage={abilities.manage_company}
                        />
                    )}
                    {tab === 'aset' && (
                        <AssetsPanel
                            items={assets}
                            options={options}
                            canManage={abilities.manage_assets}
                        />
                    )}
                    {tab === 'sp' && (
                        <ReprimandsPanel
                            items={reprimands}
                            options={options}
                            canManage={abilities.manage_company}
                        />
                    )}
                </div>
            </div>
        </>
    );
}

PerusahaanIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Perusahaan', href: '/perusahaan' },
    ],
};
