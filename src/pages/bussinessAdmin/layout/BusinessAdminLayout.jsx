import { useState, useEffect, useCallback, useMemo } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { logout, getCurrentUser } from '../../../service/authService';
import logo from '../../../assets/images/logo.png';
import BiometricReminderModal from '../../../components/biometric/BiometricReminderModal';
import ChangePasswordModal from '../../../components/auth/ChangePasswordModal';
import BusinessAdminSidebar from './BusinessAdminSidebar';
import { RiMenuLine } from 'react-icons/ri';
import { buildDynamicNavigation, filterStaticNavigation } from '../../../utils/buildDynamicNavigation';
import {
    Activity,
    LayoutTemplate,
    Home,
    Layers,
    Video,
    Users,
    Briefcase,
    BarChart2,
    PieChart,
    Clock,
    Fingerprint,
    Flame,
    Route,
    Radio,
    GraduationCap,
    FileBarChart,
    UserCheck,
    ClipboardList,
    CalendarClock,
    History,
    BarChart3,
    SlidersHorizontal,
    Award, CalendarCog,
    ScanFace
} from 'lucide-react';

import { BRAND_SHORT, BRAND_TAGLINE } from '../../../constants/brand';
const STATIC_NAVIGATION_ITEMS = [
    {
        label: 'Tổng quan',
        to: '/business-admin',
        end: true,
        icon: Home
    },
    {
        label: 'Cuộc họp đang diễn ra',
        to: '/business-admin/live-meetings',
        icon: Radio
    },
    {
        label: 'Máy điểm danh',
        to: '/business-admin/attendance-kiosks',
        icon: ScanFace
    },
    {
        label: 'Cơ sở vật chất',
        isDropdown: true,
        icon: Layers,
        children: [
            { label: 'Quản lý phòng', to: '/business-admin/rooms', icon: Video },
        ],
    },
    {
        label: 'Nhân sự',
        isDropdown: true,
        icon: Users,
        children: [
            { label: 'Người dùng', to: '/business-admin/users', icon: Users },
            { label: 'Phòng ban', to: '/business-admin/departments', icon: Briefcase },
            // Tạm ẩn (22/12): trang Vai trò lịch họp — route vẫn giữ, bỏ comment để hiện lại.
            // { label: 'Vai trò lịch họp', to: '/business-admin/calendar-roles', icon: CalendarCog },
            { label: 'Danh sách định danh', to: '/business-admin/biometric-submissions', icon: Fingerprint },
        ],
    },
    {
        label: 'Khách',
        isDropdown: true,
        icon: UserCheck,
        children: [
            { label: 'Quản lý khách', to: '/business-admin/visitors', end: true, icon: ClipboardList },
            { label: 'Lịch sử khách', to: '/business-admin/visitors/history', icon: History },
            { label: 'Thống kê khách', to: '/business-admin/visitors/stats', icon: BarChart3 },
        ],
    },
    {
        label: 'Phân tích',
        isDropdown: true,
        icon: PieChart,
        children: [
            { label: 'Hiệu suất phòng họp', to: '/business-admin/room-analytics', icon: PieChart },
            { label: 'Lưu lượng & Heatmap', to: '/business-admin/zone-traffic', icon: Flame },
            { label: 'Truy vết theo camera / khu vực', to: '/business-admin/camera-trace', icon: Route },
        ],
    },
    {
        label: 'Chuyên cần',
        isDropdown: true,
        icon: Activity,
        children: [
            { label: 'Tỷ lệ đúng giờ', to: '/business-admin/attendance-analytics', icon: Clock },
            { label: 'Chuyên cần phòng ban', to: '/business-admin/meeting-attendance', icon: Activity },
            { label: 'Điểm chuyên cần cuộc họp', to: '/business-admin/attendance-points', icon: Award },
            { label: 'Chuyên cần lớp học', to: '/business-admin/class-attendance', icon: GraduationCap },
            { label: 'Cấu hình điểm danh', to: '/business-admin/attendance-config', icon: SlidersHorizontal },
        ],
    },
    {
        label: 'Báo cáo',
        isDropdown: true,
        icon: BarChart2,
        children: [
            { label: 'Trung tâm báo cáo', to: '/business-admin/reports', icon: FileBarChart },
            { label: 'Lịch gửi báo cáo', to: '/business-admin/report-schedules', end: true, icon: CalendarClock },
            { label: 'Lịch sử gửi', to: '/business-admin/report-schedules/runs', icon: History },
            { label: 'Mẫu báo cáo', to: '/business-admin/report-templates', icon: LayoutTemplate },
        ],
    },
];

const BusinessAdminLayout = () => {
    const [isSidebarMini, setIsSidebarMini]               = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen]   = useState(false);
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
    const [currentUser, setCurrentUser]                   = useState(null);

    const navigate = useNavigate();
    // Lọc theo quyền qua config/screenRegistry.js; currentUser đổi khi /auth/me trả quyền mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const navigationItems = useMemo(() => [...filterStaticNavigation(STATIC_NAVIGATION_ITEMS), ...buildDynamicNavigation('bussiness-admin')], [currentUser]);

    // Load + refresh user
    useEffect(() => {
        try {
            const userStr = localStorage.getItem('user');
            if (userStr) setCurrentUser(JSON.parse(userStr));
        } catch { /* silent */ }

        getCurrentUser().then(res => {
            if (Array.isArray(res?.data?.permissions)) {
                const userStr = localStorage.getItem('user');
                const user    = userStr ? JSON.parse(userStr) : {};
                const updated = { ...user, permissions: res.data.permissions };
                localStorage.setItem('user', JSON.stringify(updated));
                setCurrentUser(updated);
            }
        }).catch(() => {});
    }, []);

    const handleLogout = useCallback(async () => {
        try { await logout(); } catch { /* silent */ } finally {
            navigate('/login', { replace: true });
        }
    }, [navigate]);

    const handleProfile = useCallback(() => {
        navigate('/business-admin/profile');
    }, [navigate]);

    const handleChangePassword = useCallback(() => {
        setIsChangePasswordOpen(true);
    }, []);

    const displayName = currentUser?.fullName || 'Quản trị viên';

    return (
        <div className="flex h-screen overflow-hidden bg-cloud-mist">

            {/* ══ SIDEBAR ══ */}
            <BusinessAdminSidebar
                navigationItems={navigationItems}
                isMini={isSidebarMini}
                onToggle={() => setIsSidebarMini(v => !v)}
                isMobileOpen={isMobileSidebarOpen}
                onMobileClose={() => setIsMobileSidebarOpen(false)}
                logo={logo}
                currentUser={currentUser}
                displayName={displayName}
                onProfile={handleProfile}
                onChangePassword={handleChangePassword}
                onLogout={handleLogout}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* ══ MOBILE TOPBAR ══ */}
                <header className="lg:hidden flex items-center justify-between bg-white border-b border-platinum-tint px-4 py-3 shrink-0">
                    <div className="flex items-center gap-2">
                        <img src={logo} alt="Logo" className="w-8 h-8 object-contain" />
                        <span className="font-bold text-midnight-indigo tracking-tight whitespace-nowrap leading-tight">{BRAND_SHORT}<span className="block text-[11px] font-semibold text-slate-500 tracking-normal leading-tight">{BRAND_TAGLINE}</span></span>
                    </div>
                    <button 
                        onClick={() => setIsMobileSidebarOpen(true)} 
                        className="p-2 -mr-2 text-slate-blue hover:text-midnight-indigo rounded-lg hover:bg-cloud-mist transition-colors"
                        aria-label="Mở menu"
                    >
                        <RiMenuLine className="w-6 h-6" />
                    </button>
                </header>

                {/* ══ MAIN AREA ══ */}
                <main className="flex-1 min-w-0 overflow-y-auto">
                    <div data-page-frame="wide" className="p-4 md:p-6">
                        <Outlet />
                    </div>
                    <BiometricReminderModal />
                    <ChangePasswordModal
                        isOpen={isChangePasswordOpen}
                        onClose={() => setIsChangePasswordOpen(false)}
                    />
                </main>
            </div>
        </div>
    );
};

export default BusinessAdminLayout;
