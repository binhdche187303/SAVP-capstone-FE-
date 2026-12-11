import SchoolFooter from '../../../components/common/SchoolFooter';
import { Activity, Archive, Award, BarChart2, Calendar, ChevronDown, ClipboardCheck, Clock, Car, FileBarChart, FileText, Flame, Home, MapPin, PlusCircle, Menu, UserCheck, X, LayoutGrid } from 'lucide-react';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { logout, getCurrentUser } from '../../../service/authService';
import logo from '../../../assets/images/logo.png';
import BiometricReminderModal from '../../../components/biometric/BiometricReminderModal';
import FaceMenuItem, { FaceAlertDot, useFaceStatus } from '../../../components/biometric/FaceMenuItem';
import UserAvatar from '../../../components/common/UserAvatar';
import ChangePasswordModal from '../../../components/auth/ChangePasswordModal';
import NotificationBell from '../../../components/common/NotificationBell';
import { buildDynamicNavigation, filterStaticNavigation } from '../../../utils/buildDynamicNavigation';
import { MEETING_BOOKING_ENABLED, MEETING_FEATURES_ENABLED, MEETING_APPROVALS_ENABLED } from '../../../config/featureFlags';
import { getLeaderRoleLabel, isSchoolLeader } from '../../../utils/calendarRoleLabel';
import Tr from '../../../i18n/Tr';
import LanguageSwitcher from '../../../i18n/LanguageSwitcher';


import { BRAND_SHORT, BRAND_TAGLINE } from '../../../constants/brand';
const chunkArray = (arr, size) => {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
};

const STATIC_NAVIGATION_ITEMS = [
    {
        label: 'Trang chủ',
        to: '/manager',
        end: true,
        icon: Home,
    },
    {
        label: 'Báo cáo',
        isDropdown: true,
        icon: BarChart2,
        children: [
            { label: 'Trung tâm báo cáo', to: '/manager/reports', icon: FileBarChart },
            { label: 'Chuyên cần phòng ban', to: '/manager/meeting-attendance', icon: Activity },
            { label: 'Tỷ lệ đúng giờ', to: '/manager/attendance-analytics', icon: Clock },
            { label: 'Lưu lượng & Heatmap', to: '/manager/zone-traffic', icon: Flame },
        ],
    },
    {
        label: 'Cuộc họp',
        isDropdown: true,
        icon: Calendar,
        children: [
            {
                label: 'Lịch cá nhân',
                to: '/manager/schedule',
                icon: Calendar,
                requiredPermission: 'schedule.read.self',
            },
            // Ẩn khi MEETING_BOOKING_ENABLED=false — lịch họp đăng ký trên VPĐT, SAVP chỉ hiển thị + điểm danh.
            ...(MEETING_BOOKING_ENABLED && MEETING_FEATURES_ENABLED ? [{
                label: 'Đăng ký họp',
                to: '/manager/book',
                icon: PlusCircle,
            }] : []),
            ...(MEETING_APPROVALS_ENABLED ? [{
                // Cùng nhãn + cùng quyền (meeting_request.approve, khai ở screenRegistry) với Cán bộ / Giảng viên.
                label: 'Duyệt lịch họp',
                to: '/manager/meeting-approvals',
                icon: ClipboardCheck,
            }] : []),
            ...(MEETING_FEATURES_ENABLED ? [{
                label: 'Kho biên bản',
                to: '/manager/minutes',
                icon: Archive,
            }, {
                label: 'Tài liệu họp',
                to: '/manager/recordings',
                icon: FileText,
            }] : []),,
            { label: 'Lịch sử cuộc họp', to: '/manager/meeting-history', icon: Calendar, requiredPermission: 'schedule.read.self' },
            { label: 'Điểm chuyên cần cuộc họp', to: '/manager/attendance-points', icon: Award }
        ],
    },
    {
        label: 'Tiện ích',
        isDropdown: true,
        icon: LayoutGrid,
        children: [
            { label: 'Thống kê cá nhân', to: '/manager/personal-statistics', icon: BarChart2 },
            { label: 'Lịch sử di chuyển', to: '/manager/user-journey', icon: MapPin },
            { label: 'Khách của tôi', to: '/manager/my-visitors', icon: UserCheck },
        ],
    },

];

const ManagerLayout = () => {
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
    const [openDropdown, setOpenDropdown] = useState(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [currentUser, setCurrentUser] = useState(null);
    const profileMenuRef = useRef(null);
    const navRef = useRef(null);
    const navigate = useNavigate();
    const { pathname } = useLocation();

    // BGH không thuộc đơn vị nào ⇒ không có yêu cầu họp để phê duyệt (P.HC duyệt lịch trường).
    const hideForLeader = (items) => (isSchoolLeader(currentUser) && !currentUser?.departmentId
        ? items.map((it) => (it.children
            ? { ...it, children: it.children.filter((ch) => ch.to !== '/manager/meeting-approvals') }
            : it))
        : items);
    const navigationItems = [...hideForLeader(filterStaticNavigation(STATIC_NAVIGATION_ITEMS)), ...buildDynamicNavigation('manager')];

    // Load user info from localStorage
    useEffect(() => {
        try {
            const userStr = localStorage.getItem('user');
            if (userStr) {
                setCurrentUser(JSON.parse(userStr));
            }
        } catch {
            // silent
        }

        // Refresh effective permissions from server so newly granted/revoked
        // permissions reflect in the navbar without requiring re-login.
        getCurrentUser().then(res => {
            if (Array.isArray(res?.data?.permissions)) {
                const userStr = localStorage.getItem('user');
                const user = userStr ? JSON.parse(userStr) : {};
                const updatedUser = {
                    ...user,
                    permissions: res.data.permissions,
                    departmentId: res.data.departmentId ?? null,
                    isUnitClerk: !!res.data.isUnitClerk,
                    leadershipTitle: res.data.leadershipTitle ?? null,
                };
                localStorage.setItem('user', JSON.stringify(updatedUser));
                setCurrentUser(updatedUser);
            }
        }).catch(() => {
            // silent - keep existing cached permissions if refresh fails
        });
    }, []);

    // Close profile menu on outside click
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
                setIsProfileMenuOpen(false);
            }
            if (navRef.current && !navRef.current.contains(event.target)) {
                setOpenDropdown(null);
            }
            if (event.target.closest('.mobile-menu-overlay')) {
                setIsMobileMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = useCallback(async () => {
        try {
            await logout();
        } catch {
            // silent
        } finally {
            navigate('/login', { replace: true });
        }
    }, [navigate]);

    const handleProfile = useCallback(() => {
        setIsProfileMenuOpen(false);
        navigate('/manager/profile');
    }, [navigate]);

    const handleMyVehicles = useCallback(() => {
        setIsProfileMenuOpen(false);
        navigate('/manager/my-vehicles');
    }, [navigate]);

    const faceInfo = useFaceStatus();
    const handleFaceRegister = useCallback(() => {
        setIsProfileMenuOpen(false);
        navigate('/manager/face-register');
    }, [navigate]);

    const handleChangePassword = useCallback(() => {
        setIsProfileMenuOpen(false);
        setIsChangePasswordOpen(true);
    }, []);

    const displayName = currentUser?.fullName || 'Trưởng phòng';
    const displayRole = getLeaderRoleLabel(currentUser) || currentUser?.positionTitle || 'Trưởng đơn vị';

    return (
        <div className="min-h-screen flex flex-col bg-cloud-mist overflow-x-clip">
            {/* ========== NAVBAR ========== */}
            <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-sm border-b border-platinum-tint">
                <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 h-16 px-6 lg:px-12">
                    {/* Left: Logo + Nav */}
                    <div className="flex items-center gap-6">
                        {/* Logo */}
                        <NavLink
                            to="/manager"
                            className="flex items-center gap-2 no-underline"
                            aria-label="VISMA IVA home"
                        >
                            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white flex items-center justify-center shrink-0">
                                <img src={logo} alt="VISMA IVA Logo" className="w-full h-full object-contain scale-[1.15] sm:scale-[1.3]" />
                            </div>
                            <span className="text-midnight-indigo font-bold text-xl tracking-tight whitespace-nowrap hidden sm:block leading-tight">
                                {BRAND_SHORT}
                                <span className="hidden lg:block text-[11px] font-semibold text-slate-500 tracking-normal leading-tight">{BRAND_TAGLINE}</span>
                            </span>
                        </NavLink>

                        <nav
                            ref={navRef}
                            aria-label="Primary navigation"
                            className="hidden min-[1440px]:flex items-center gap-0.5"
                        >
                            {navigationItems.map((item) => (
                                item.isDropdown ? (
                                    <div
                                        key={item.label}
                                        className="relative"
                                        onMouseEnter={() => setOpenDropdown(item.label)}
                                        onMouseLeave={() => setOpenDropdown(null)}
                                    >
                                        <button
                                            onClick={() => setOpenDropdown(openDropdown === item.label ? null : item.label)}
                                            aria-expanded={openDropdown === item.label}
                                            className={`px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 hover:text-midnight-indigo hover:bg-cloud-mist whitespace-nowrap flex items-center gap-1.5 ${item.children.some(child => pathname === child.to || pathname.startsWith(`${child.to}/`)) ? 'text-action-blue bg-blue-50 font-bold' : 'text-slate-blue'}`}
                                        >
                                            {item.icon && <item.icon className="hidden 2xl:block w-4 h-4 text-slate-400" />}
                                            <span><Tr>{item.label}</Tr></span>
                                            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openDropdown === item.label ? 'rotate-180 text-midnight-indigo' : 'text-slate-400'}`} />
                                        </button>

                                        {openDropdown === item.label && (
                                            <div className="absolute top-full left-0 pt-1 z-50 min-w-max">
                                                <div className="bg-white border border-platinum-tint/80 rounded-2xl shadow-xl p-2.5 flex gap-4 items-stretch animate-in fade-in slide-in-from-top-1 duration-150">
                                                    {chunkArray(item.children, item.children.length <= 5 ? 5 : Math.ceil(item.children.length / 2)).map((chunk, chunkIdx) => (
                                                        <div key={chunkIdx} className="flex gap-4 items-stretch">
                                                            {chunkIdx > 0 && (
                                                                <div className="w-px bg-platinum-tint/60 self-stretch my-1" aria-hidden="true" />
                                                            )}
                                                            <div className="flex flex-col gap-1 min-w-[170px]">
                                                                {chunk.map(child => (
                                                                    <NavLink
                                                                        key={child.label}
                                                                        to={child.to}
                                                                        end={child.end || false}
                                                                        onClick={() => setOpenDropdown(null)}
                                                                        className={({ isActive }) =>
                                                                            `flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all no-underline ${isActive
                                                                                ? 'text-action-blue bg-blue-50/70 font-bold'
                                                                                : 'text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist/60'
                                                                            }`
                                                                        }
                                                                    >
                                                                        {child.icon && <child.icon className="w-4 h-4 flex-shrink-0 text-slate-400" />}
                                                                        <span className="truncate"><Tr>{child.label}</Tr></span>
                                                                    </NavLink>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <NavLink
                                        key={item.label}
                                        to={item.to}
                                        end={item.end || false}
                                        className={({ isActive }) =>
                                            `px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 no-underline whitespace-nowrap flex items-center gap-1.5 ${isActive
                                                ? 'text-action-blue bg-blue-50 font-bold'
                                                : 'text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist'
                                            }`
                                        }
                                    >
                                        {item.icon && <item.icon className="hidden 2xl:block w-4 h-4 text-slate-400" />}
                                        <span><Tr>{item.label}</Tr></span>
                                    </NavLink>
                                )
                            ))}
                        </nav>
                    </div>

                    {/* Right: Notification + Profile */}
                    <div className="flex items-center gap-4 shrink-0">
                        {/* Notification bell */}
                        <LanguageSwitcher />
                        <NotificationBell basePath="/manager" />

                        {/* Divider */}
                        <div className="hidden sm:block w-px h-6 bg-platinum-tint" aria-hidden="true" />

                        {/* Profile dropdown */}
                        <div className="relative" ref={profileMenuRef}>
                            <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={isProfileMenuOpen}
                                aria-label="Open user menu"
                                onClick={() => setIsProfileMenuOpen((prev) => !prev)}
                                className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-cloud-mist transition-colors duration-200"
                            >
                                <div className="hidden sm:flex flex-col items-end min-w-0 max-w-[180px]">
                                    <span className="text-sm font-semibold text-midnight-indigo leading-tight truncate max-w-full" title={displayName}>
                                        {displayName}
                                    </span>
                                    <span className="text-xs text-slate-blue leading-tight">
                                        <Tr>{displayRole}</Tr>
                                    </span>
                                </div>

                                <span className="relative shrink-0">
                                    <UserAvatar
                                        user={currentUser}
                                        name={displayName}
                                        className="w-9 h-9 rounded-full font-bold text-sm ring-2 ring-action-blue/20"
                                    />
                                    <FaceAlertDot faceInfo={faceInfo} />
                                </span>

                                <svg
                                    className={`w-4 h-4 text-slate-blue transition-transform duration-200 ${isProfileMenuOpen ? 'rotate-180' : ''
                                        }`}
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            {isProfileMenuOpen && (
                                <div
                                    role="menu"
                                    aria-label="User menu"
                                    className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-outline-gray bg-white shadow-sm-2 overflow-hidden animate-fade-in"
                                >
                                    <div className="px-4 py-3 border-b border-outline-gray bg-cloud-mist">
                                        <p className="text-sm font-semibold text-midnight-indigo truncate">{displayName}</p>
                                        <p className="text-xs text-slate-blue truncate">{currentUser?.email || 'manager@smrmpts.com'}</p>
                                    </div>

                                    <div className="py-1">
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={handleProfile}
                                            className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist transition-colors duration-150"
                                        >
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                                <circle cx="12" cy="7" r="4" />
                                            </svg>
                                            <Tr>Hồ sơ cá nhân</Tr>
                                        </button>

                                        <FaceMenuItem faceInfo={faceInfo} onClick={handleFaceRegister} />

                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={handleMyVehicles}
                                            className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist transition-colors duration-150"
                                        >
                                            <Car className="w-4 h-4" />
                                            Xe của tôi
                                        </button>


                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={handleChangePassword}
                                            className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist transition-colors duration-150"
                                        >
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                            </svg>
                                            <Tr>Đổi mật khẩu</Tr>
                                        </button>

                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={handleLogout}
                                            className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors duration-150"
                                        >
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                                <polyline points="16,17 21,12 16,7" />
                                                <line x1="21" y1="12" x2="9" y2="12" />
                                            </svg>
                                            <Tr>Đăng xuất</Tr>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Hamburger Menu Toggle (Mobile) */}
                        <button
                            type="button"
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                            aria-label={isMobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
                            aria-expanded={isMobileMenuOpen}
                            aria-controls="manager-mobile-menu"
                            className="min-[1440px]:hidden flex items-center justify-center p-2 rounded-lg text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist transition-colors bg-transparent border-0"
                        >
                            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                        </button>
                    </div>
                </div>
            </header>

            {/* ========== MOBILE MENU DRAWER ========== */}
            <div id="manager-mobile-menu" className={`min-[1440px]:hidden fixed inset-0 z-40 overflow-hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                {/* Overlay backdrop */}
                <div 
                    className="absolute inset-0 bg-midnight-indigo/20 backdrop-blur-sm mobile-menu-overlay" 
                    aria-hidden="true" 
                    onClick={() => setIsMobileMenuOpen(false)}
                />
                
                {/* Drawer panel */}
                <div className={`absolute top-16 right-0 bottom-0 w-64 bg-white shadow-xl transition-transform duration-300 ease-in-out transform ${isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'} overflow-y-auto`}>
                    <div className="p-4 flex flex-col gap-2">
                        {navigationItems.map((item) => (
                            <div key={item.label}>
                                {item.isDropdown ? (
                                    <div className="flex flex-col gap-1">
                                        <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                            <Tr>{item.label}</Tr>
                                        </div>
                                        {item.children.map(child => (
                                            <NavLink
                                                key={child.label}
                                                to={child.to}
                                                end={child.end || false}
                                                onClick={() => setIsMobileMenuOpen(false)}
                                                className={({ isActive }) =>
                                                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors no-underline ${
                                                        isActive ? 'text-action-blue bg-blue-50/70 font-bold' : 'text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist'
                                                    }`
                                                }
                                            >
                                                {child.icon && <child.icon className="w-4 h-4 text-slate-400" />}
                                                <span><Tr>{child.label}</Tr></span>
                                            </NavLink>
                                        ))}
                                    </div>
                                ) : (
                                    <NavLink
                                        to={item.to}
                                        end={item.end || false}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                        className={({ isActive }) =>
                                            `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors no-underline ${
                                                isActive ? 'text-action-blue bg-blue-50 font-bold' : 'text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist'
                                            }`
                                        }
                                    >
                                        {item.icon && <item.icon className="w-4 h-4 text-slate-400" />}
                                        <span><Tr>{item.label}</Tr></span>
                                    </NavLink>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ========== MAIN CONTENT ========== */}
            <main data-page-frame="contained" className="flex-1 w-full min-w-0 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 py-4 sm:py-6">
                <Outlet />
                <BiometricReminderModal />
                <ChangePasswordModal isOpen={isChangePasswordOpen} onClose={() => setIsChangePasswordOpen(false)} />
            </main>

            {/* ========== FOOTER ========== */}
            <SchoolFooter />
        </div>
    );
};

export default ManagerLayout;
