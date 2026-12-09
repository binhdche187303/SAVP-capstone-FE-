import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ManagerHomePage from './homePage';
import * as api from '../../service/managerServices';
import { getCurrentUser } from '../../service/authService';
import { getManagerSummary } from '../../service/campusService';

jest.mock('../../service/managerServices', () => ({
    getPendingMeetingRequests: jest.fn(), approveMeetingRequest: jest.fn(), rejectMeetingRequest: jest.fn(),
    getManagerOverview: jest.fn(), getManagerRoomAnalytics: jest.fn(), getManagerAttendanceAnalytics: jest.fn(),
    getManagerMeetingsCountByPeriod: jest.fn(), getManagerMeetingStatusBreakdown: jest.fn(),
    getManagerAverageMeetingDuration: jest.fn(), getManagerMeetingCancelRate: jest.fn(), getManagerNoShowStats: jest.fn(),
    exportMeetingActivity: jest.fn(), getDepartmentById: jest.fn(),
}));
jest.mock('../../service/authService', () => ({ getCurrentUser: jest.fn() }));
jest.mock('../../service/campusService', () => ({ getManagerSummary: jest.fn().mockResolvedValue({ success: true, data: {} }) }));
jest.mock('../../service/reportCenterService', () => ({ completeReportExport: jest.fn() }));
jest.mock('../../utils/socket', () => ({ subscribeToMeetingRequestUpdates: () => () => {} }));
jest.mock('../../components/common/DashboardBanner', () => () => null);
jest.mock('../employee/EmployeeTodayOverview', () => () => <p>Tổng quan cá nhân</p>);
jest.mock('../../components/report/ExportModeDialog', () => () => null);
jest.mock('recharts', () => ({ ...jest.requireActual('recharts'), ResponsiveContainer: () => null }));

const analytics = [
    api.getManagerOverview, api.getManagerRoomAnalytics, api.getManagerAttendanceAnalytics,
    api.getManagerMeetingsCountByPeriod, api.getManagerMeetingStatusBreakdown,
    api.getManagerAverageMeetingDuration, api.getManagerMeetingCancelRate, api.getManagerNoShowStats,
];

beforeEach(() => {
    jest.clearAllMocks();
    // Đơn vị trong hồ sơ có thể khác đơn vị được phân công quản lý.
    const user = { id: 'manager-1', departmentId: 'employment-department', roles: ['MANAGER'] };
    localStorage.setItem('user', JSON.stringify(user));
    getCurrentUser.mockResolvedValue({ success: true, data: user });
    getManagerSummary.mockResolvedValue({ success: true, data: {} });
    api.getDepartmentById.mockResolvedValue({ success: true, data: { departmentName: 'Đơn vị công tác' } });
    api.getPendingMeetingRequests.mockResolvedValue({ success: true, data: [] });
    analytics.forEach(fn => fn.mockResolvedValue({ success: true, data: {} }));
    api.getManagerOverview.mockResolvedValue({ success: true, data: { meetingCount: 12, utilizationRate: 50, onTimeRate: 90, noShowRate: 0 } });
});
afterEach(() => localStorage.removeItem('user'));

async function openAnalytics() {
    render(<MemoryRouter initialEntries={['/manager']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ManagerHomePage /></MemoryRouter>);
    await waitFor(() => expect(api.getDepartmentById).toHaveBeenCalled());
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Báo cáo & Thống kê' }));
    });
    await waitFor(() => expect(api.getManagerNoShowStats).toHaveBeenCalled());
}

test('tab analytics uses server-assigned management scope instead of the employment department', async () => {
    await openAnalytics();
    expect(await screen.findByText('12 cuộc')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Toàn bộ đơn vị được phân công quản lý')).toBeInTheDocument();
    for (const fn of analytics) {
        for (const [params, options] of fn.mock.calls) {
            expect(params).not.toHaveProperty('departmentId');
            expect(params).not.toHaveProperty('departmentIds');
            expect(params.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(params.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(options).toEqual({ skipToast: true });
        }
    }
    expect(api.getManagerRoomAnalytics).toHaveBeenCalledWith(expect.objectContaining({ preset: 'custom' }), expect.anything());
});

test('failed requests display one inline error, hide misleading zero stats, and support retry', async () => {
    analytics.forEach(fn => fn.mockRejectedValue({ error: { message: 'Không có quyền xem thống kê.' } }));
    await openAnalytics();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không có quyền xem thống kê.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByText('0 cuộc')).not.toBeInTheDocument();
    analytics.forEach(fn => fn.mockResolvedValue({ success: true, data: {} }));
    api.getManagerOverview.mockResolvedValue({ success: true, data: { meetingCount: 12 } });
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    });
    expect(await screen.findByText('12 cuộc')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
