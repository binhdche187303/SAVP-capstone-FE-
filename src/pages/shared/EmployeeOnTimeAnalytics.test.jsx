import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { downloadReport } from '../../utils/exportExcel';
import EmployeeOnTimeAnalytics from './EmployeeOnTimeAnalytics';
import { getAttendanceAnalytics, getAttendanceUserStats, getDepartments, getUsers } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    getAttendanceAnalytics: jest.fn(), getAttendanceUserStats: jest.fn(),
    getDepartments: jest.fn(), getUsers: jest.fn(),
}));
jest.mock('../../components/common/FilterBar', () => ({ __esModule: true, default: ({ children }) => <div>{children}</div> }));
jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('recharts', () => ({ ...jest.requireActual('recharts'), ResponsiveContainer: () => null }));

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('user', JSON.stringify({ roles: ['MANAGER'], departmentId: 'department-1' }));
    getDepartments.mockResolvedValue({ success: true, data: [] });
    getAttendanceAnalytics.mockResolvedValue({ success: true, data: {} });
    getAttendanceUserStats.mockResolvedValue({ success: true, data: { items: [], total: 0 } });
});
afterEach(() => localStorage.removeItem('user'));

test('custom selection supplies a complete date range to the dashboard and member list', async () => {
    render(<MemoryRouter initialEntries={['/manager/attendance-analytics']}><EmployeeOnTimeAnalytics /></MemoryRouter>);
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Tuần', exact: true }));
    await waitFor(() => expect(getAttendanceAnalytics).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'week' })));
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn', exact: true }));
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'custom', from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })));
    for (const api of [getAttendanceAnalytics, getAttendanceUserStats]) {
        const customCalls = api.mock.calls.filter(([params]) => params.preset === 'custom');
        expect(customCalls.length).toBeGreaterThan(0);
        customCalls.forEach(([params]) => {
            expect(params.from).toBeTruthy();
            expect(params.to).toBeTruthy();
            expect(params.from <= params.to).toBe(true);
        });
    }
});

test('missing or reversed dates do not trigger either analytics request', async () => {
    render(<MemoryRouter initialEntries={['/manager/attendance-analytics']}><EmployeeOnTimeAnalytics /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn', exact: true }));
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'custom' })));
    getAttendanceAnalytics.mockClear();
    getAttendanceUserStats.mockClear();
    const fromInput = screen.getByLabelText('Từ ngày');
    const toInput = screen.getByLabelText('Đến ngày');
    fireEvent.change(fromInput, { target: { value: '' } });
    expect(screen.getByText('Vui lòng chọn đủ từ ngày và đến ngày.')).toHaveAttribute('role', 'status');
    fireEvent.change(toInput, { target: { value: '2026-01-01' } });
    fireEvent.change(fromInput, { target: { value: '2026-02-01' } });
    expect(screen.getByText('Từ ngày phải trước hoặc bằng đến ngày.')).toHaveAttribute('role', 'status');
    expect(getAttendanceAnalytics).not.toHaveBeenCalled();
    expect(getAttendanceUserStats).not.toHaveBeenCalled();
    fireEvent.change(toInput, { target: { value: '2026-02-05' } });
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-02-01', to: '2026-02-05' })));
});

test('date fields stay visible for presets and editing a date selects custom', async () => {
    render(<MemoryRouter initialEntries={['/manager/attendance-analytics']}><EmployeeOnTimeAnalytics /></MemoryRouter>);
    const from = screen.getByLabelText('Từ ngày');
    const to = screen.getByLabelText('Đến ngày');
    expect(from.value).toMatch(/^\d{4}-\d{2}-01$/);
    expect(to.value).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ngày', exact: true }));
    expect(from.value).toBe(to.value);
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'day' })));
    fireEvent.change(from, { target: { value: '2026-01-01' } });
    expect(screen.getByRole('button', { name: 'Tùy chọn', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(getAttendanceUserStats).toHaveBeenLastCalledWith(expect.objectContaining({ preset: 'custom', from: '2026-01-01', to: to.value })));
});


test('employee lookup is scoped to staff in the displayed department and anchored below its input', async () => {
    getUsers.mockResolvedValue({ success: true, data: [{ id: 'staff-1', fullName: 'Nhân viên đúng đơn vị', email: 'staff@uel.edu.vn' }] });
    render(<MemoryRouter><EmployeeOnTimeAnalytics /></MemoryRouter>);
    const input = screen.getByLabelText('Tra cứu nhân sự đi muộn');
    fireEvent.focus(input);
    expect(getUsers).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Nhân' } });
    await waitFor(() => expect(getUsers).toHaveBeenCalledWith(expect.objectContaining({ staffOnly: true, departmentId: 'department-1', search: 'Nhân' })));
    const list = await screen.findByRole('listbox', { name: 'Nhân sự phù hợp' });
    expect(list.parentElement).toBe(input.parentElement);
    expect(list).toHaveStyle({ top: '100%' });
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

const exportNow = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất file' }));
};

test('xuất Excel: trưởng đơn vị lấy đủ mọi nhân sự đơn vị mình trong đúng khoảng thời gian', async () => {
    getAttendanceUserStats.mockImplementation(async ({ page, limit }) => ({ success: true, data: {
        items: Array.from({ length: Math.min(limit, 60 - (page - 1) * limit) }, (_, i) => ({ userId: `u${(page - 1) * limit + i}`, fullName: `Người ${(page - 1) * limit + i}`, lateRate: 0 })), total: 60 } }));
    render(<MemoryRouter initialEntries={['/manager/attendance-analytics']}><EmployeeOnTimeAnalytics /></MemoryRouter>);
    await screen.findByText('Người 0');
    exportNow();
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    expect(getAttendanceUserStats).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'department-1', preset: 'month', page: 2, limit: 50 }));
    const cfg = downloadReport.mock.calls[0][0];
    expect(cfg.sheets.map(s => s.name)).toEqual(['Theo nhân sự']);
    expect(cfg.sheets[0].rows).toHaveLength(60);
    expect(cfg.fileName).toMatch(/^ty-le-dung-gio_\d{4}-\d{2}-01_\d{4}-\d{2}-\d{2}$/);
});

test('xuất Excel: quản trị có thêm bảng phòng ban', async () => {
    localStorage.setItem('user', JSON.stringify({ roles: ['BUSINESS_ADMIN'] }));
    getAttendanceAnalytics.mockResolvedValue({ success: true, data: { onTimeRate: 90, lateByDepartment: [{ departmentId: 'd1', departmentName: 'Phòng Công nghệ', totalRequiredParticipants: 10, lateCount: 1, lateRate: 10 }] } });
    getAttendanceUserStats.mockResolvedValue({ success: true, data: { items: [{ userId: 'u1', fullName: 'Nguyễn An' }], total: 1 } });
    render(<MemoryRouter initialEntries={['/business-admin/attendance-analytics']}><EmployeeOnTimeAnalytics /></MemoryRouter>);
    await screen.findByText('Phòng Công nghệ');
    exportNow();
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    expect(downloadReport.mock.calls[0][0].sheets.map(s => [s.name, s.rows.length])).toEqual([['Theo phòng ban', 1], ['Theo nhân sự', 1]]);
});
