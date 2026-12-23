import { useState, useEffect, useCallback, useMemo } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import {
    RiHome4Line,
    RiSettings3Line, RiShieldLine, RiSettings2Line, RiPaletteLine,
    RiCpuLine, RiHardDriveLine, RiMapLine, RiUserUnfollowLine,
    RiLoginBoxLine, RiCameraLine, RiCarLine, RiMapPinLine, RiRouteLine,
    RiAlertLine, RiEqualizerLine, RiShieldUserLine,
    RiFileTextLine, RiMenuLine, RiFileListLine, RiFireLine, RiLayoutMasonryLine, RiFilmLine,
    RiBarChartBoxLine, RiFileChartLine,
    RiUserReceivedLine, RiContactsBookLine,
    RiCalendarScheduleLine, RiMailSendLine, RiHistoryLine, RiPieChartLine, RiTimeLine, RiGroupLine, RiBuilding2Line,
    RiLayout4Line, RiOrganizationChart, RiVideoChatLine, RiBriefcaseLine, RiCalendarCheckLine,
    RiFingerprintLine, RiLineChartLine, RiUserFollowLine, RiTeamLine, RiAwardLine, RiGraduationCapLine,
    RiBroadcastLine, RiBodyScanLine
} from 'react-icons/ri';

import { logout, getCurrentUser } from '../../../service/authService';
import logo from '../../../assets/images/logo.png';
import BiometricReminderModal from '../../../components/biometric/BiometricReminderModal';
import ChangePasswordModal from '../../../components/auth/ChangePasswordModal';
import { buildDynamicNavigation, filterStaticNavigation } from '../../../utils/buildDynamicNavigation';
import SystemAdminSidebar from './SystemAdminSidebar';
import AppFooter from '../../../components/common/AppFooter';
import { useUiConfig } from '../../../context/UiConfigContext';

import { BRAND_SHORT, BRAND_TAGLINE } from '../../../constants/brand';
const STATIC_NAVIGATION_ITEMS = [
    {
        label: 'Bảng điều khiển',
        to: '/system-admin',
        end: true,
        icon: RiHome4Line,
    },
    {
        label: 'Cuộc họp đang diễn ra',
        to: '/system-admin/live-meetings',
        icon: RiBroadcastLine,
    },
    {
        label: 'Máy điểm danh',
        to: '/system-admin/attendance-kiosks',
        icon: RiBodyScanLine,
    },
    {
        label: 'Hệ thống',
        isDropdown: true,
        icon: RiSettings3Line,
        children: [
            { label: 'Tài khoản & Vai trò',   to: '/system-admin/users',              icon: RiShieldUserLine },
            { label: 'Vai trò & Phân quyền',  to: '/system-admin/roles-permissions', icon: RiShieldLine },
            { label: 'Cấu hình hệ thống',     to: '/system-admin/settings',           icon: RiSettings2Line },
            { label: 'Cấu hình giao diện',    to: '/system-admin/ui-settings',        icon: RiPaletteLine },
            { label: 'Nhật ký hệ thống',      to: '/system-admin/audit-logs',         icon: RiFileListLine },
        ],
    },
    {
        label: 'Hạ tầng',
        isDropdown: true,
        icon: RiCpuLine,
        children: [
            { label: 'Thiết bị IoT',                  to: '/system-admin/devices',              icon: RiHardDriveLine },
            { label: 'Khu vực giám sát',              to: '/system-admin/zones',                icon: RiMapLine },
            { label: 'Nhóm camera',                   to: '/system-admin/camera-groups',        icon: RiGroupLine, requiredPermission: 'iot.camera_group.read' },
            { label: 'Xem camera trực tiếp',          to: '/system-admin/camera-live',          icon: RiCameraLine },
            { label: 'Xem lại camera',                to: '/system-admin/camera-playback',      icon: RiHistoryLine },
            { label: 'Sơ đồ lắp đặt camera',          to: '/system-admin/camera-layout',        icon: RiLayoutMasonryLine },
            { label: 'Sơ đồ camera 3D',               to: '/system-admin/camera-map-3d',        icon: RiBuilding2Line },
            { label: 'Ghi hình & lưu trữ',            to: '/system-admin/camera-recording',     icon: RiFilmLine },
        ],
    },
    {
        label: 'Tổ chức',
        isDropdown: true,
        icon: RiOrganizationChart,
        children: [
            { label: 'Quản lý phòng',                     to: '/system-admin/rooms',                icon: RiVideoChatLine },
            { label: 'Phòng ban',                     to: '/system-admin/departments',          icon: RiBriefcaseLine },
            // Tạm ẩn (22/12): trang Vai trò lịch họp — route vẫn giữ, bỏ comment để hiện lại.
            // { label: 'Vai trò lịch họp',              to: '/system-admin/calendar-roles',       icon: RiCalendarCheckLine },
            { label: 'Danh sách định danh',           to: '/system-admin/biometric-submissions', icon: RiFingerprintLine },
        ],
    },
    {
        label: 'Ra vào',
        isDropdown: true,
        icon: RiLoginBoxLine,
        children: [
            { label: 'Kiểm soát ra vào cổng',         to: '/system-admin/anpr-management',      icon: RiCameraLine },
            { label: 'Nhật ký ra/vào phòng',          to: '/system-admin/room-access-logs',     icon: RiLoginBoxLine },
            { label: 'Đăng ký phương tiện',           to: '/system-admin/vehicle-registrations',icon: RiFileTextLine },
            { label: 'Danh sách biển số giám sát',    to: '/system-admin/vehicle-control-list', icon: RiCarLine },
            { label: 'Quản lý khách',                 to: '/system-admin/visitors', end: true,  icon: RiContactsBookLine },
            { label: 'Lịch sử khách',                 to: '/system-admin/visitors/history',     icon: RiHistoryLine },
            { label: 'Thống kê khách',                to: '/system-admin/visitors/stats',       icon: RiPieChartLine },
        ],
    },
    {
        label: 'An ninh',
        isDropdown: true,
        icon: RiShieldUserLine,
        children: [
            { label: 'Cảnh báo an ninh',              to: '/system-admin/security-alerts',      icon: RiAlertLine },
            { label: 'Quy tắc cảnh báo',              to: '/system-admin/alert-rules',          icon: RiEqualizerLine },
            { label: 'Người lạ',                      to: '/system-admin/strangers',            icon: RiUserUnfollowLine },
            { label: 'Danh sách người giám sát',      to: '/system-admin/person-control-list',  icon: RiShieldUserLine },
            { label: 'Hiện diện khuôn viên',          to: '/system-admin/gate-presence',        icon: RiTimeLine },
            { label: 'Lịch sử di chuyển',             to: '/system-admin/user-journey',         icon: RiMapPinLine },
            { label: 'Truy vết theo camera / khu vực', to: '/system-admin/camera-trace',        icon: RiRouteLine, requiredPermission: 'zones.gate_log.read' },
        ],
    },
    {
        label: 'Phân tích',
        isDropdown: true,
        icon: RiLineChartLine,
        children: [
            { label: 'Hiệu suất phòng họp',           to: '/system-admin/room-analytics',       icon: RiPieChartLine },
            { label: 'Lưu lượng & Heatmap',           to: '/system-admin/zone-traffic',         icon: RiFireLine },
        ],
    },
    {
        label: 'Chuyên cần',
        isDropdown: true,
        icon: RiUserFollowLine,
        children: [
            { label: 'Tỷ lệ đúng giờ',                to: '/system-admin/attendance-analytics', icon: RiTimeLine },
            { label: 'Chuyên cần phòng ban',          to: '/system-admin/meeting-attendance',   icon: RiTeamLine },
            { label: 'Điểm chuyên cần cuộc họp',      to: '/system-admin/attendance-points',    icon: RiAwardLine },
            { label: 'Chuyên cần lớp học',            to: '/system-admin/class-attendance',     icon: RiGraduationCapLine },
            { label: 'Cấu hình điểm danh',            to: '/system-admin/attendance-config',    icon: RiEqualizerLine },
        ],
    },
    {
        label: 'Báo cáo',
        isDropdown: true,
        icon: RiBarChartBoxLine,
        children: [
            { label: 'Trung tâm báo cáo',             to: '/system-admin/reports',              icon: RiFileChartLine },
            { label: 'Lịch gửi báo cáo',              to: '/system-admin/report-schedules', end: true, icon: RiCalendarScheduleLine },
            { label: 'Lịch sử gửi',                   to: '/system-admin/report-schedules/runs', icon: RiMailSendLine },
            { label: 'Mẫu báo cáo',                   to: '/system-admin/report-templates',     icon: RiLayout4Line },
        ],
    },
];

const SystemAdminLayout = () => {
    const { uiConfig } = useUiConfig();
    const [isSidebarMini, setIsSidebarMini]               = useState(() => !!uiConfig?.header?.sidebarDefaultCollapsed);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen]   = useState(false);
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
    const [currentUser, setCurrentUser]                   = useState(null);

    useEffect(() => {
        setIsSidebarMini(!!uiConfig?.header?.sidebarDefaultCollapsed);
    }, [uiConfig?.header?.sidebarDefaultCollapsed]);

    const effectiveLogo = uiConfig?.branding?.logoUrl || logo;
    const brandName = uiConfig?.branding?.systemName || BRAND_SHORT;
    const brandTagline = uiConfig?.branding?.tagline || BRAND_TAGLINE;

    const navigate = useNavigate();

    const navigationItems = useMemo(
        () => [...filterStaticNavigation(STATIC_NAVIGATION_ITEMS), ...buildDynamicNavigation('system-admin')],
        // Tính lại khi /auth/me trả quyền mới (setCurrentUser) — trước đây [] nên menu giữ quyền cũ.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [currentUser],
    );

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
        navigate('/system-admin/profile');
    }, [navigate]);

    const handleChangePassword = useCallback(() => {
        setIsChangePasswordOpen(true);
    }, []);

    const displayName = currentUser?.fullName || 'Quản trị viên';

    return (
        <div className="flex h-screen overflow-hidden bg-cloud-mist">

            {/* ══ SIDEBAR ══ */}
            <SystemAdminSidebar
                navigationItems={navigationItems}
                isMini={isSidebarMini}
                onToggle={() => setIsSidebarMini(v => !v)}
                isMobileOpen={isMobileSidebarOpen}
                onMobileClose={() => setIsMobileSidebarOpen(false)}
                logo={effectiveLogo}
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
                        <img src={effectiveLogo} alt={brandName} className="w-8 h-8 object-contain" />
                        <span className="font-bold text-midnight-indigo tracking-tight whitespace-nowrap leading-tight">{brandName}<span className="block text-[11px] font-semibold text-slate-500 tracking-normal leading-tight">{brandTagline}</span></span>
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
                <main className="flex-1 min-w-0 overflow-y-auto flex flex-col">
                    <div data-page-frame="wide" className="p-4 md:p-6 flex-1">
                        <Outlet />
                    </div>
                    <AppFooter />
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

export default SystemAdminLayout;
