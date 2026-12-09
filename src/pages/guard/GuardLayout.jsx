import SchoolFooter from '../../components/common/SchoolFooter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, BellRing, LayoutGrid, Monitor, Search, Car, ChevronDown, History, KeyRound, Map as MapIcon, LogOut, Menu, Shield, ShieldAlert, User, UserCheck, UserRound, Video, X } from 'lucide-react';
import logo from '../../assets/images/logo.png';
import UserAvatar from '../../components/common/UserAvatar';
import NotificationBell from '../../components/common/NotificationBell';
import ChangePasswordModal from '../../components/auth/ChangePasswordModal';
import BiometricReminderModal from '../../components/biometric/BiometricReminderModal';
import FaceMenuItem, { FaceAlertDot, useFaceStatus } from '../../components/biometric/FaceMenuItem';
import { getCurrentUser, logout } from '../../service/authService';
import { filterStaticNavigation } from '../../utils/buildDynamicNavigation';
import Tr from '../../i18n/Tr';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';

import { BRAND_SHORT, BRAND_TAGLINE } from '../../constants/brand';
// Gom nhóm để thanh menu không tràn sang khu chuông/tài khoản (5 mục cấp 1 thay vì 8).
const NAV_ITEMS = [
    { to: '/guard', label: 'Trực cổng', icon: Shield, end: true },
    {
        isDropdown: true, label: 'Camera', icon: Video,
        children: [
            { to: '/guard/live', label: 'Xem trực tiếp', icon: Video },
            { to: '/guard/playback', label: 'Xem lại', icon: History },
            { to: '/guard/camera-layout', label: 'Sơ đồ camera', icon: MapIcon },
        ],
    },
    {
        isDropdown: true, label: 'Cảnh báo', icon: BellRing,
        children: [
            { to: '/guard/security-alerts', label: 'Cảnh báo an ninh', icon: ShieldAlert },
            { to: '/guard/visitor-alerts', label: 'Cảnh báo khách', icon: UserRound },
        ],
    },
    {
        isDropdown: true, label: 'Ra vào', icon: Car,
        children: [
            { to: '/guard/anpr', label: 'Xe vào ra', icon: Car },
            { to: '/guard/unknown-vehicles', label: 'Xe lạ', icon: AlertTriangle },
            { to: '/guard/visitors/desk', label: 'Khách tại cổng', icon: UserCheck },
        ],
    },
    {
        isDropdown: true, label: 'Tiện ích', icon: LayoutGrid,
        children: [
            { to: '/guard/user-journey', label: 'Tra cứu người', icon: Search },
            { to: '/guard/equipments', label: 'Báo hỏng thiết bị', icon: Monitor },
        ],
    },
];

const topLinkCls = (active) => `h-9 px-3.5 rounded-xl text-sm font-semibold no-underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${active ? 'bg-blue-50 text-action-blue' : 'text-slate-blue hover:bg-cloud-mist hover:text-midnight-indigo'}`;

const NavDropdown = ({ item }) => {
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const active = item.children.some(c => pathname === c.to || pathname.startsWith(`${c.to}/`));
    useEffect(() => { setOpen(false); }, [pathname]);
    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
    }, [open]);
    return (
        <div className="relative" ref={ref} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
            <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(v => !v)} className={topLinkCls(active)}>
                <Tr>{item.label}</Tr>
                <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div role="menu" className="absolute left-0 top-full z-50 pt-2">
                    <div className="min-w-[200px] rounded-xl border border-outline-gray bg-white shadow-sm-2 py-1 animate-fade-in">
                        {item.children.map(({ to, label, icon: Icon }) => (
                            <NavLink key={to} to={to} role="menuitem"
                                className={({ isActive }) => `flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold no-underline ${isActive ? 'bg-blue-50 text-action-blue' : 'text-midnight-indigo hover:bg-cloud-mist'}`}>
                                <Icon className="w-4 h-4" /> <Tr>{label}</Tr>
                            </NavLink>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};


const GuardLayout = () => {
    const navigate = useNavigate();
    const [currentUser, setCurrentUser] = useState(null);
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const profileMenuRef = useRef(null);

    useEffect(() => {
        try {
            const stored = localStorage.getItem('user');
            if (stored) setCurrentUser(JSON.parse(stored));
        } catch {}
        getCurrentUser().then(res => {
            if (res?.data) {
                const stored = localStorage.getItem('user');
                const user = stored ? JSON.parse(stored) : {};
                const updated = { ...user, ...res.data };
                localStorage.setItem('user', JSON.stringify(updated));
                setCurrentUser(updated);
            }
        }).catch(() => {});
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
                setIsProfileMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = useCallback(async () => {
        try { await logout(); } catch {}
        navigate('/login', { replace: true });
    }, [navigate]);

    const faceInfo = useFaceStatus();
    const displayName = currentUser?.fullName || currentUser?.full_name || 'Nhân viên bảo vệ';
    return (
        <div className="min-h-screen bg-cloud-mist flex flex-col">
            <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-sm border-b border-platinum-tint">
                <div className="max-w-[1440px] mx-auto h-16 px-6 lg:px-12 flex items-center justify-between gap-4">
                    {/* Giống header role teacher: logo, menu chữ không icon, khu vực tài khoản căn phải. */}
                    <div className="flex shrink-0 items-center min-w-0">
                        <NavLink to="/guard" className="flex items-center gap-2 no-underline shrink-0">
                            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white flex items-center justify-center shrink-0">
                                <img src={logo} alt="VISMA IVA" className="w-full h-full object-contain scale-[1.15] sm:scale-[1.3]" />
                            </div>
                            <span className="text-midnight-indigo font-bold text-lg tracking-tight whitespace-nowrap hidden xl:block leading-tight">{BRAND_SHORT}<span className="block text-[11px] font-semibold text-slate-500 tracking-normal leading-tight">{BRAND_TAGLINE}</span></span>
                        </NavLink>
                    </div>
                    <nav aria-label="Điều hướng chính" className="hidden xl:flex flex-1 justify-center items-center gap-1 flex-nowrap min-w-0">
                        {filterStaticNavigation(NAV_ITEMS).map((item) => (item.isDropdown
                            ? <NavDropdown key={item.label} item={item} />
                            : (
                                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => topLinkCls(isActive)}>
                                    <Tr>{item.label}</Tr>
                                </NavLink>
                            )))}
                    </nav>
                    <div className="flex shrink-0 items-center justify-end gap-2 lg:gap-3">
                        <LanguageSwitcher />
                        <NotificationBell basePath="/guard" fallbackIcon={Bell} />
                        <span aria-hidden="true" className="hidden sm:block h-7 w-px bg-platinum-tint" />
                        <div className="relative" ref={profileMenuRef}>
                            <button type="button" onClick={() => setIsProfileMenuOpen(v => !v)} className="flex items-center gap-3 px-2 py-1 rounded-xl hover:bg-cloud-mist">
                                <div className="text-right hidden sm:block max-w-[150px] lg:max-w-[200px]">
                                    <p className="text-sm font-semibold text-midnight-indigo leading-tight truncate">{displayName}</p>
                                    <p className="text-xs text-slate-blue leading-tight">Bảo vệ</p>
                                </div>
                                <span className="relative shrink-0">
                                    <UserAvatar user={currentUser} name={displayName} className="w-9 h-9 rounded-full font-bold text-sm ring-2 ring-action-blue/20" />
                                    <FaceAlertDot faceInfo={faceInfo} />
                                </span>
                                <ChevronDown className={`w-4 h-4 text-slate-blue transition-transform ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
                            </button>
                            {isProfileMenuOpen && (
                                <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-outline-gray bg-white shadow-sm-2 overflow-hidden animate-fade-in">
                                    <div className="px-4 py-3 border-b border-outline-gray bg-cloud-mist">
                                        <p className="text-sm font-semibold text-midnight-indigo truncate">{displayName}</p>
                                        <p className="text-xs text-slate-blue truncate">{currentUser?.email || 'guard@uel.edu.vn'}</p>
                                    </div>
                                    <div className="py-1">
                                        <button type="button" onClick={() => { setIsProfileMenuOpen(false); navigate('/guard/profile'); }} className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist">
                                            <User className="w-4 h-4" /> <Tr>Hồ sơ cá nhân</Tr>
                                        </button>
                                        <FaceMenuItem faceInfo={faceInfo} onClick={() => { setIsProfileMenuOpen(false); navigate('/guard/face-register'); }} />
                                        <button type="button" onClick={() => { setIsProfileMenuOpen(false); navigate('/guard/my-vehicles'); }} className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist">
                                            <Car className="w-4 h-4" /> Xe của tôi
                                        </button>
                                        <button type="button" onClick={() => { setIsProfileMenuOpen(false); setIsChangePasswordOpen(true); }} className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-midnight-indigo hover:bg-cloud-mist">
                                            <KeyRound className="w-4 h-4" /> <Tr>Đổi mật khẩu</Tr>
                                        </button>
                                        <button type="button" onClick={handleLogout} className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50">
                                            <LogOut className="w-4 h-4" /> <Tr>Đăng xuất</Tr>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                        {/* Màn nhỏ hơn xl (1280px): thanh menu ẩn, mở điều hướng bằng ngăn kéo. */}
                        <button type="button" onClick={() => setIsMobileMenuOpen(v => !v)} aria-label={isMobileMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={isMobileMenuOpen}
                            className="xl:hidden flex items-center justify-center p-2 rounded-lg text-slate-blue hover:text-midnight-indigo hover:bg-cloud-mist">
                            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                        </button>
                    </div>
                </div>
            </header>
            <div className={`xl:hidden fixed inset-0 z-40 transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                <div className="absolute inset-0 bg-midnight-indigo/20 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
                <nav aria-label="Điều hướng chính" className={`absolute top-16 right-0 bottom-0 w-64 bg-white shadow-xl transition-transform duration-300 ease-in-out transform ${isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'} overflow-y-auto`}>
                    <div className="p-4 flex flex-col gap-1">
                        {filterStaticNavigation(NAV_ITEMS).flatMap((item) => (item.isDropdown
                            ? [{ heading: item.label }, ...item.children]
                            : [item])).map((entry) => (entry.heading
                            ? <p key={`h-${entry.heading}`} className="px-3 pt-3 pb-1 text-xs font-bold uppercase tracking-wide text-slate-blue/70">{entry.heading}</p>
                            : (
                                <NavLink
                                    key={entry.to}
                                    to={entry.to}
                                    end={entry.end}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    className={({ isActive }) => `px-3 py-2.5 rounded-xl text-sm no-underline flex items-center gap-2 ${isActive ? 'bg-blue-50 text-action-blue font-bold' : 'text-slate-blue font-semibold hover:bg-cloud-mist hover:text-midnight-indigo'}`}
                                >
                                    <entry.icon className="w-4 h-4" />
                                    <Tr>{entry.label}</Tr>
                                </NavLink>
                            )))}
                    </div>
                </nav>
            </div>
            <main data-page-frame="contained" className="flex-1 w-full min-w-0 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 py-4 sm:py-6">
                <Outlet />
                <ChangePasswordModal isOpen={isChangePasswordOpen} onClose={() => setIsChangePasswordOpen(false)} />
                <BiometricReminderModal />
            </main>
            <SchoolFooter />
        </div>
    );
};

export default GuardLayout;
