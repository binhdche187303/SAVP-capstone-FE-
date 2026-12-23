import LoadingState from '../components/common/LoadingState';
import { Navigate } from 'react-router-dom';
import React, { Suspense } from 'react';
import Login from '../pages/auth/login/login';
import ForgotPassword from '../pages/auth/forgotpassword/forgotpassword';
import SsoCallback from '../pages/auth/sso/SsoCallback';
import MfaVerify from '../pages/auth/mfa/MfaVerify';
import VerifyOTP from '../pages/auth/forgotpassword/vertifyOTP';
import { ChangePass } from '../pages/auth/forgotpassword/changePass';
import Error403 from '../pages/Error/403';
import Error404 from '../pages/Error/404';
import Error500 from '../pages/Error/500';
import ProtectedRoute from './ProtectedRoute';
import RoomUsageAnalytics from '../pages/shared/RoomUsageAnalytics';
import ZoneTrafficAnalytics from '../pages/shared/ZoneTrafficAnalytics';
import EmployeeOnTimeAnalytics from '../pages/shared/EmployeeOnTimeAnalytics';
import MeetingAttendanceAdmin from '../pages/shared/MeetingAttendanceAdmin';
import LearningLayout from '../pages/classroom/LearningLayout';
import ClassAttendanceDashboard from '../pages/classroom/ClassAttendanceDashboard';
import TeacherHome from '../pages/classroom/TeacherHome';
import TeacherSchedule from '../pages/classroom/TeacherSchedule';
import StudentClassDashboard from '../pages/classroom/StudentClassDashboard';
import StudentHome from '../pages/classroom/StudentHome';
import StudentSchedule from '../pages/classroom/StudentSchedule';
import ClassAttendanceAnalytics from '../pages/classroom/ClassAttendanceAnalytics';
import GuardLayout from '../pages/guard/GuardLayout';
import GuardDashboard from '../pages/guard/GuardDashboard';
import GuardLive from '../pages/guard/GuardLive';
import GuardPlayback from '../pages/guard/GuardPlayback';
import VisitorAlerts from '../pages/guard/VisitorAlerts';

// SystemAdmin Layout + Pages
import SystemAdminLayout from '../pages/systemAdmin/layout/SystemAdminLayout';
import DashBoard from '../pages/systemAdmin/dashBoard';
import DeviceManagement from '../pages/systemAdmin/DeviceManagement';
import CameraGroups from '../pages/systemAdmin/CameraGroups';
import CameraLayout from '../pages/systemAdmin/CameraLayout';
import CameraTwin from '../pages/systemAdmin/CameraTwin';
import CameraRecording from '../pages/systemAdmin/CameraRecording';
import ZoneManagement from '../pages/systemAdmin/ZoneManagement';
import RolePermissionManagement from '../pages/systemAdmin/RolePermissionManagement';
import SystemSettings from '../pages/systemAdmin/SystemSettings';
import UiAppearanceSettings from '../pages/systemAdmin/UiAppearanceSettings';
import MeetingLinkRedirect from '../pages/shared/MeetingLinkRedirect';
import Profile from '../pages/shared/Profile';
import Notifications from '../pages/systemAdmin/Notifications';
import ANPRManagement from '../pages/bussinessAdmin/ANPRManagement'; // SystemAdmin can also use this
import MyVehicles from '../pages/shared/MyVehicles';
import SecurityAlerts from '../pages/systemAdmin/SecurityAlerts';
import AlertRules from '../pages/systemAdmin/AlertRules';
import VehicleControlList from '../pages/systemAdmin/VehicleControlList';
import PersonControlList from '../pages/systemAdmin/PersonControlList';
import Strangers from '../pages/systemAdmin/Strangers';
import VehicleRegistrations from '../pages/systemAdmin/VehicleRegistrations';
import RoomAccessLogs from '../pages/systemAdmin/RoomAccessLogs';
import GatePresenceManagement from '../pages/systemAdmin/GatePresenceManagement';
import UserJourney from '../pages/shared/UserJourney';
import CameraTrace from '../pages/shared/CameraTrace';
import AuditLogs from '../pages/systemAdmin/AuditLogs';
// BusinessAdmin Layout + Pages
import BusinessAdminLayout from '../pages/bussinessAdmin/layout/BusinessAdminLayout';
import BusinessDashboard from '../pages/bussinessAdmin/dashBoard';
import BusinessUserManagement from '../pages/bussinessAdmin/UserManagement';
import BusinessDepartmentManagement from '../pages/bussinessAdmin/DepartmentManagement';
import BusinessRoomManagement from '../pages/bussinessAdmin/RoomManagement';

// Manager Layout + Pages
import ManagerLayout from '../pages/manager/layout/ManagerLayout';
import ManagerHomePage from '../pages/manager/homePage';
import ManagerMeetingApprovals from '../pages/manager/MeetingApprovals';
import ManagerMeetingAttendance from '../pages/manager/MeetingAttendance';
import BiometricSubmissionsReview from '../pages/bussinessAdmin/BiometricSubmissionsReview';
import AttendanceViolationConfig from '../pages/bussinessAdmin/AttendanceViolationConfig';
import CalendarRolesConfig from '../pages/bussinessAdmin/CalendarRolesConfig';

// Employee Layout + Pages
import EmployeeLayout from '../pages/employee/layout/EmployeeLayout';
import EmployeeHomePage from '../pages/employee/homePage';
import BookMeeting from '../pages/employee/BookMeeting';
import PersonalCalendar from '../pages/employee/PersonalCalendar';
import FaceRegistration from '../pages/shared/FaceRegistration';
import MyMeetingHistoryDetail from '../pages/shared/MyMeetingHistoryDetail';
import MyMeetingHistory from '../pages/shared/MyMeetingHistory';
import MeetingDetailRoute from '../pages/employee/MeetingDetailRoute';
import LiveMeetingPage from '../pages/shared/LiveMeetingPage';
import ActiveLiveMeetings from '../pages/bussinessAdmin/ActiveLiveMeetings';
import AttendanceKiosks from '../pages/bussinessAdmin/AttendanceKiosks';
import EmployeeRecordings from '../pages/employee/Recordings';
import InMeetingRoom from '../pages/shared/InMeetingRoom';
import AttendancePenaltyReport from '../pages/shared/AttendancePenaltyReport';
import LegalAndSupport from '../pages/public/LegalAndSupport';
import LiveLinkPage from '../pages/public/LiveLinkPage';
import KioskPage from '../pages/public/KioskPage';
import GuestJoin from '../pages/guest/GuestJoin';
import GuestMeeting from '../pages/guest/GuestMeeting';
import VisitorGate from '../pages/public/VisitorGate';
import { VISITOR_MOCK_ENABLED, TEACHER_MEETING_FEATURES_ENABLED, MEETING_FEATURES_ENABLED, MEETING_APPROVALS_ENABLED } from '../config/featureFlags';
import VisitorStatus from '../pages/public/VisitorStatus';
import VisitorStats from '../pages/shared/visitors/VisitorStats';
import VisitorHistory from '../pages/shared/visitors/VisitorHistory';
import MyVisitors from '../pages/shared/visitors/MyVisitors';
import ReportRuns from '../pages/shared/reports/ReportRuns';
import ReportSchedules from '../pages/shared/reports/ReportSchedules';
import VisitorDesk from '../pages/shared/visitors/VisitorDesk';
import VisitorManagement from '../pages/shared/visitors/VisitorManagement';
import VisitorRegister from '../pages/public/VisitorRegister';
import ReportCenter from '../pages/shared/reports/ReportCenter';
import ReportViewer from '../pages/shared/reports/ReportViewer';
import ReportTemplates from '../pages/shared/reports/ReportTemplates';
import ReportTemplateEditor from '../pages/shared/reports/ReportTemplateEditor';

// Lazy-loaded to break circular dependency with minutesServices import chain
const DocumentArchive = React.lazy(() => import('../pages/bussinessAdmin/DocumentArchive'));

export const router = [
    // ========== Auth Routes (public) ==========
    {
        path: '/login',
        element: <Login />
    },
    {
        path: '/',
        element: <Login />
    },
    {
        // Link chung cho VPĐT (reportUrl) → trang họp theo vai trò
        path: '/meetings/:id',
        element: <MeetingLinkRedirect />
    },
    {
        path: '/forgot-password',
        element: <ForgotPassword />
    },
    {
        // Đăng nhập một lần UEL — BE chuyển về đây kèm ?ticket= hoặc ?error=
        path: '/sso/callback',
        element: <SsoCallback />
    },
    {
        path: '/login/mfa',
        element: <MfaVerify />
    },
    {
        path: '/verify-otp',
        element: <VerifyOTP />
    },
    {
        path: '/change-password',
        element: <ChangePass />
    },
    {
        // Link chia sẻ trang live cuộc họp (đăng nhập hoặc nhập mật khẩu, hết hạn khi họp xong)
        path: '/live/:token',
        element: <LiveLinkPage />
    },
    {
        // Màn hình máy điểm danh đặt tại phòng họp (link bí mật, không cần đăng nhập)
        path: '/kiosk/:token',
        element: <KioskPage />
    },
    {
        path: '/guest/join/:token',
        element: <GuestJoin />
    },
    {
        path: '/guest/meeting/:meetingId',
        element: <GuestMeeting />
    },
    // Màn "Cổng" là bản mô phỏng camera (gọi /dev/mock-visitor-scan): bản production nối BE thật thì ẩn.
    ...(process.env.NODE_ENV === 'production' && !VISITOR_MOCK_ENABLED
        ? []
        : [{
            path: '/visitor/gate',
            element: <VisitorGate />
        }]),
    {
        path: '/visitor/status',
        element: <VisitorStatus />
    },
    {
        path: '/visitor/status/:code',
        element: <VisitorStatus />
    },
    {
        path: '/visitor/register',
        element: <VisitorRegister />
    },
    // ========== SystemAdmin Routes (protected) ==========
    {
        path: '/system-admin',
        element: (
            <ProtectedRoute allowedRoles={['SYSTEM_ADMIN', 'ADMIN']}>
                <SystemAdminLayout />
            </ProtectedRoute>
        ),
        children: [
            {
                index: true,
                element: <DashBoard />
            },
            {
                path: 'devices',
                element: <DeviceManagement />
            },
            {
                path: 'camera-layout',
                element: <CameraLayout />
            },
            {
                // Xem camera trực tiếp / xem lại — dùng chung màn hình của bảo vệ.
                path: 'camera-live',
                element: <GuardLive />
            },
            {
                path: 'camera-playback',
                element: <GuardPlayback />
            },
            {
                path: 'camera-map-3d',
                element: <CameraTwin />
            },
            {
                path: 'camera-groups',
                element: <CameraGroups />
            },
            {
                path: 'camera-recording',
                element: <CameraRecording />
            },
            {
                path: 'zones',
                element: <ZoneManagement />
            },
            {
                path: 'zone-traffic',
                element: <ZoneTrafficAnalytics />
            },
            // SysAdmin có đủ tính năng nghiệp vụ — dùng lại màn của BizAdmin.
            { path: 'rooms', element: <BusinessRoomManagement /> },
            { path: 'departments', element: <BusinessDepartmentManagement /> },
            { path: 'calendar-roles', element: <CalendarRolesConfig /> },
            { path: 'biometric-submissions', element: <BiometricSubmissionsReview /> },
            { path: 'room-analytics', element: <RoomUsageAnalytics /> },
            { path: 'attendance-analytics', element: <EmployeeOnTimeAnalytics /> },
            { path: 'meeting-attendance', element: <MeetingAttendanceAdmin /> },
            { path: 'attendance-points', element: <AttendancePenaltyReport /> },
            { path: 'meeting/:id', element: <MeetingDetailRoute /> },
            { path: 'meeting/:id/live', element: <LiveMeetingPage /> },
            { path: 'class-attendance', element: <ClassAttendanceAnalytics /> },
            { path: 'attendance-config', element: <AttendanceViolationConfig /> },
            {
                // Gộp vào sơ đồ camera 3D — giữ đường dẫn cũ cho bookmark.
                path: 'campus-map',
                element: <Navigate to="/system-admin/camera-map-3d" replace />
            },
            {
                // Phân quyền 2 tầng: SYSTEM_ADMIN cấp/gỡ mọi role (kể cả role quản trị).
                path: 'users',
                element: <BusinessUserManagement mode="system-admin" />
            },
            {
                path: 'roles-permissions',
                element: <RolePermissionManagement />
            },
            {
                // Đã gộp vào Vai trò & Phân quyền (tab Ma trận) — giữ link cũ.
                path: 'permission-matrix',
                element: <Navigate to="/system-admin/roles-permissions?view=matrix" replace />
            },
            {
                path: 'settings',
                element: <SystemSettings />
            },
            {
                path: 'ui-settings',
                element: <UiAppearanceSettings />
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'notifications',
                element: <Notifications />
            },
            {
                path: 'security-alerts',
                element: <SecurityAlerts />
            },
            {
                path: 'alert-rules',
                element: <AlertRules />
            },
            {
                path: 'anpr-management',
                element: <ANPRManagement />
            },
            {
                path: 'gate-presence',
                element: <GatePresenceManagement />
            },
            {
                path: 'vehicle-control-list',
                element: <VehicleControlList />
            },
            {
                path: 'person-control-list',
                element: <PersonControlList />
            },
            {
                path: 'strangers',
                element: <Strangers />
            },
            {
                path: 'vehicle-registrations',
                element: <VehicleRegistrations />
            },
            {
                path: 'room-access-logs',
                element: <RoomAccessLogs />
            },
            {
                path: 'user-journey',
                element: <UserJourney />
            },
            {
                path: 'camera-trace',
                element: <CameraTrace />
            },
            {
                path: 'audit-logs',
                element: <AuditLogs />
            },
            {
                path: 'reports/:type',
                element: <ReportViewer />
            },
            {
                path: 'reports',
                element: <ReportCenter />
            },
            {
                path: 'visitors',
                element: <VisitorManagement />
            },
            {
                path: 'visitors/desk',
                element: <Navigate to="/system-admin/visitors" replace />
            },
            {
                path: 'report-schedules',
                element: <ReportSchedules />
            },
            {
                path: 'report-schedules/runs',
                element: <ReportRuns />
            },
            {
                path: 'report-templates',
                element: <ReportTemplates />
            },
            {
                path: 'report-templates/:id',
                element: <ReportTemplateEditor />
            },
            {
                path: 'visitors/history',
                element: <VisitorHistory />
            },
            {
                path: 'visitors/stats',
                element: <VisitorStats />
            },
            {
                path: 'legal',
                element: <LegalAndSupport />
            }
        ]
    },

    // ========== BusinessAdmin Routes (protected) ==========
    {
        path: '/business-admin',
        element: (
            <ProtectedRoute allowedRoles={['BUSINESS_ADMIN']}>
                <BusinessAdminLayout />
            </ProtectedRoute>
        ),
        children: [
            {
                path: 'attendance-points',
                element: <AttendancePenaltyReport />
            },
            {
                index: true,
                element: <BusinessDashboard />
            },
            {
                path: 'users',
                element: <BusinessUserManagement />
            },
            {
                path: 'departments',
                element: <BusinessDepartmentManagement />
            },
            {
                path: 'rooms',
                element: <BusinessRoomManagement />
            },
            {
                path: 'biometric-submissions',
                element: <BiometricSubmissionsReview />
            },
            {
                path: 'attendance-config',
                element: <AttendanceViolationConfig />
            },
            {
                path: 'calendar-roles',
                element: <CalendarRolesConfig />
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'notifications',
                element: <Notifications />
            },
            {
                path: 'live-meetings',
                element: <ActiveLiveMeetings />
            },
            {
                path: 'attendance-kiosks',
                element: <AttendanceKiosks />
            },
            {
                path: 'in-meeting/:id',
                element: <InMeetingRoom />
            },
            {
                path: 'meeting/:id',
                element: <MeetingDetailRoute />
            },
            {
                path: 'meeting/:id/live',
                element: <LiveMeetingPage />
            },
            {
                path: 'room-analytics',
                element: <RoomUsageAnalytics />
            },
            {
                path: 'zone-traffic',
                element: <ZoneTrafficAnalytics />
            },
            {
                path: 'camera-trace',
                element: <CameraTrace />
            },
            {
                path: 'camera-map-3d',
                element: <CameraTwin />
            },
            {
                // Bản đồ 2D cũ đã thay bằng sơ đồ camera 3D — giữ đường dẫn cũ cho bookmark.
                path: 'campus-map',
                element: <Navigate to="/business-admin/camera-map-3d" replace />
            },
            {
                path: 'attendance-analytics',
                element: <EmployeeOnTimeAnalytics />
            },
            {
                path: 'meeting-attendance',
                element: <MeetingAttendanceAdmin />
            },
            {
                path: 'class-attendance',
                element: <ClassAttendanceAnalytics />
            },
            {
                path: 'reports/:type',
                element: <ReportViewer />
            },
            {
                path: 'reports',
                element: <ReportCenter />
            },
            {
                path: 'visitors',
                element: <VisitorManagement />
            },
            {
                path: 'visitors/desk',
                element: <Navigate to="/business-admin/visitors" replace />
            },
            {
                path: 'report-schedules',
                element: <ReportSchedules />
            },
            {
                path: 'report-schedules/runs',
                element: <ReportRuns />
            },
            {
                path: 'report-templates',
                element: <ReportTemplates />
            },
            {
                path: 'report-templates/:id',
                element: <ReportTemplateEditor />
            },
            {
                path: 'visitors/history',
                element: <VisitorHistory />
            },
            {
                path: 'visitors/stats',
                element: <VisitorStats />
            },
            {
                path: 'legal',
                element: <LegalAndSupport />
            }
        ]
    },

    // ========== Manager Routes (protected) ==========
    {
        path: '/manager',
        element: (
            <ProtectedRoute allowedRoles={['MANAGER']}>
                <ManagerLayout />
            </ProtectedRoute>
        ),
        children: [
            { path: 'meeting-history', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistory /></ProtectedRoute> },
            { path: 'meeting-history/:id', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistoryDetail /></ProtectedRoute> },
            {
                path: 'attendance-points',
                element: <AttendancePenaltyReport />
            },
            {
                path: 'personal-statistics',
                element: <EmployeeHomePage view="analytics" />
            },
            {
                index: true,
                element: <ManagerHomePage />
            },
            {
                path: 'book',
                element: MEETING_FEATURES_ENABLED ? <BookMeeting /> : <Navigate to="/manager" replace />
            },
            {
                path: 'schedule',
                element: (
                    <ProtectedRoute requiredPermission="schedule.read.self">
                        <PersonalCalendar />
                    </ProtectedRoute>
                )
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'face-register',
                element: <FaceRegistration />
            },
            {
                path: 'meeting/:id',
                element: <MeetingDetailRoute />
            },
            {
                path: 'meeting/:id/live',
                element: <LiveMeetingPage />
            },
            {
                path: 'in-meeting/:id',
                element: <InMeetingRoom />
            },
            {
                path: 'meeting-approvals',
                element: <Navigate to="/manager" replace />
            },
            {
                path: 'meeting-attendance',
                element: <ManagerMeetingAttendance />
            },
            {
                path: 'notifications',
                element: <Notifications />
            },
            {
                path: 'recordings',
                element: MEETING_FEATURES_ENABLED ? <EmployeeRecordings /> : <Navigate to="/manager" replace />
            },
            {
                path: 'rooms',
                element: <BusinessRoomManagement readOnly />
            },
            {
                path: 'minutes',
                element: MEETING_FEATURES_ENABLED
                    ? <Suspense fallback={<LoadingState />}><DocumentArchive scope="self" /></Suspense>
                    : <Navigate to="/manager" replace />
            },
            {
                path: 'user-journey',
                element: <UserJourney />
            },
            {
                path: 'attendance-analytics',
                element: <EmployeeOnTimeAnalytics />
            },
            {
                path: 'zone-traffic',
                element: <ZoneTrafficAnalytics />
            },
            {
                path: 'my-vehicles',
                element: <MyVehicles />
            },
            {
                path: 'reports/:type',
                element: <ReportViewer />
            },
            {
                path: 'reports',
                element: <ReportCenter />
            },
            {
                path: 'my-visitors',
                element: <MyVisitors />
            },
            {
                path: 'legal',
                element: <LegalAndSupport />
            }
        ]
    },

    // ========== Guard Routes (protected) ==========
    {
        path: '/guard',
        element: (
            <ProtectedRoute allowedRoles={['GUARD']}>
                <GuardLayout />
            </ProtectedRoute>
        ),
        children: [
            {
                index: true,
                element: <GuardDashboard />
            },
            {
                path: 'live',
                element: <GuardLive />
            },
            {
                path: 'camera-layout',
                element: <CameraLayout readOnly />
            },
            {
                path: 'playback',
                element: <GuardPlayback />
            },
            {
                path: 'security-alerts',
                element: <SecurityAlerts />
            },
            {
                path: 'visitor-alerts',
                element: <VisitorAlerts />
            },
            {
                path: 'anpr',
                element: <ANPRManagement guardMode />
            },
            {
                path: 'unknown-vehicles',
                element: <ANPRManagement guardMode guardView="unknown" key="guard-unknown" />
            },
            {
                path: 'visitors/desk',
                element: <VisitorDesk />
            },
            {
                path: 'face-register',
                element: <FaceRegistration />
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'my-vehicles',
                element: <MyVehicles />
            },
            {
                path: 'notifications',
                element: <Notifications />
            }
        ]
    },

    // ========== Teacher Routes (protected) ==========
    {
        path: '/teacher',
        element: (
            <ProtectedRoute allowedRoles={['TEACHER']}>
                <LearningLayout role="teacher" />
            </ProtectedRoute>
        ),
        children: [
            { path: 'meeting-history', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistory /></ProtectedRoute> },
            { path: 'meeting-history/:id', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistoryDetail /></ProtectedRoute> },
            {
                index: true,
                element: <TeacherHome />
            },
            {
                path: 'attendance',
                element: <ClassAttendanceDashboard mode="teacher" />
            },
            {
                path: 'attendance-report',
                element: <ClassAttendanceAnalytics mode="teacher" />
            },
            {
                // Ghi hình buổi học không thuộc phạm vi hợp đồng — trang đã ẩn; link cũ về trang chủ giảng viên.
                path: 'recordings',
                element: <Navigate to="/teacher" replace />
            },
            {
                path: 'schedule',
                element: <TeacherSchedule />
            },
            {
                path: 'face-register',
                element: <FaceRegistration />
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'my-vehicles',
                element: <MyVehicles />
            },
            {
                path: 'notifications',
                element: <Notifications />
            },
            // Giảng viên dùng chung các trang cuộc họp / khách với Nhân viên
            {
                path: 'book',
                element: TEACHER_MEETING_FEATURES_ENABLED ? <BookMeeting /> : <Navigate to="/teacher" replace />
            },
            {
                path: 'my-schedule',
                element: (
                    <ProtectedRoute requiredPermission="schedule.read.self">
                        <PersonalCalendar />
                    </ProtectedRoute>
                )
            },
            {
                path: 'in-meeting/:id',
                element: <InMeetingRoom />
            },
            {
                path: 'meeting/:id',
                element: <MeetingDetailRoute />
            },
            {
                path: 'meeting/:id/live',
                element: <LiveMeetingPage />
            },
            {
                path: 'minutes',
                element: TEACHER_MEETING_FEATURES_ENABLED
                    ? <Suspense fallback={<LoadingState />}><DocumentArchive scope="self" /></Suspense>
                    : <Navigate to="/teacher" replace />
            },
            {
                path: 'meeting-approvals',
                element: <Navigate to="/teacher" replace />
            },
            {
                path: 'attendance-points',
                element: <AttendancePenaltyReport />
            },
            {
                path: 'personal-statistics',
                element: <EmployeeHomePage view="analytics" />
            },
            {
                path: 'user-journey',
                element: <UserJourney />
            },
            {
                path: 'meeting-documents',
                element: TEACHER_MEETING_FEATURES_ENABLED ? <EmployeeRecordings /> : <Navigate to="/teacher" replace />
            },
            {
                path: 'my-visitors',
                element: <MyVisitors />
            }
        ]
    },

    // ========== Student Routes (protected) ==========
    {
        path: '/student',
        element: (
            <ProtectedRoute allowedRoles={['STUDENT']}>
                <LearningLayout role="student" />
            </ProtectedRoute>
        ),
        children: [
            {
                index: true,
                element: <StudentHome />
            },
            {
                path: 'attendance',
                element: <StudentClassDashboard />
            },
            {
                path: 'schedule',
                element: <StudentSchedule />
            },
            {
                path: 'face-register',
                element: <FaceRegistration />
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'my-vehicles',
                element: <MyVehicles />
            },
            {
                path: 'notifications',
                element: <Notifications />
            }
        ]
    },

    // ========== Employee Routes (protected) ==========
    {
        path: '/employee',
        element: (
            <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                <EmployeeLayout />
            </ProtectedRoute>
        ),
        children: [
            { path: 'meeting-history', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistory /></ProtectedRoute> },
            { path: 'meeting-history/:id', element: <ProtectedRoute requiredPermission="schedule.read.self"><MyMeetingHistoryDetail /></ProtectedRoute> },
            {
                path: 'attendance-points',
                element: <AttendancePenaltyReport />
            },
            {
                index: true,
                element: <EmployeeHomePage />
            },
            {
                path: 'personal-statistics',
                element: <EmployeeHomePage view="analytics" />
            },
            {
                path: 'book',
                element: MEETING_FEATURES_ENABLED ? <BookMeeting /> : <Navigate to="/employee" replace />
            },
            {
                // Văn thư đơn vị duyệt lịch (quyền cấp theo cờ is_unit_clerk)
                path: 'meeting-approvals',
                element: <Navigate to="/employee" replace />
            },
            {
                path: 'schedule',
                element: (
                    <ProtectedRoute requiredPermission="schedule.read.self">
                        <PersonalCalendar />
                    </ProtectedRoute>
                )
            },
            {
                path: 'profile',
                element: <Profile />
            },
            {
                path: 'face-register',
                element: <FaceRegistration />
            },
            {
                path: 'meeting/:id',
                element: <MeetingDetailRoute />
            },
            {
                path: 'meeting/:id/live',
                element: <LiveMeetingPage />
            },
            {
                path: 'in-meeting/:id',
                element: <InMeetingRoom />
            },
            {
                path: 'notifications',
                element: <Notifications />
            },
            {
                path: 'recordings',
                element: MEETING_FEATURES_ENABLED ? <EmployeeRecordings /> : <Navigate to="/employee" replace />
            },
            {
                path: 'rooms',
                element: <BusinessRoomManagement readOnly />
            },
            {
                path: 'minutes',
                element: MEETING_FEATURES_ENABLED
                    ? <Suspense fallback={<LoadingState />}><DocumentArchive scope="self" /></Suspense>
                    : <Navigate to="/employee" replace />
            },
            {
                path: 'user-journey',
                element: <UserJourney />
            },
            {
                path: 'my-vehicles',
                element: <MyVehicles />
            },
            {
                path: 'my-visitors',
                element: <MyVisitors />
            },
            {
                path: 'legal',
                element: <LegalAndSupport />
            }
        ]
    },

    // ========== Error Routes ==========
    {
        path: '/403',
        element: <Error403 />
    },
    {
        path: '/404',
        element: <Error404 />
    },
    {
        path: '/500',
        element: <Error500 />
    },
    {
        path: '*',
        element: <Error404 />
    }
];
