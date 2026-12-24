import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EmployeeHomePage from './homePage';
import { downloadReport } from '../../utils/exportExcel';
import { getMyAttendanceStats } from '../../service/employeeServices';
import { getMyPenaltyReport } from '../../service/managerServices';

jest.mock('../../service/employeeServices', () => ({ getMyAttendanceStats: jest.fn() }));
jest.mock('../../service/managerServices', () => ({ getMyPenaltyReport: jest.fn(), getPendingMeetingRequests: jest.fn() }));
jest.mock('../../service/authService', () => ({ getCurrentUser: jest.fn(async () => ({ data: { permissions: [] } })) }));
jest.mock('../../utils/exportExcel', () => ({ ...jest.requireActual('../../utils/exportExcel'), downloadReport: jest.fn() }));
jest.mock('./EmployeeTodayOverview', () => () => null);
jest.mock('recharts', () => ({ ...jest.requireActual('recharts'), ResponsiveContainer: () => null }));

beforeEach(() => {
    jest.clearAllMocks();
    getMyAttendanceStats.mockResolvedValue({ success: true, data: { summary: { totalRequired: 4, onTimeCount: 2, lateCount: 1, absentCount: 1, onTimeRate: 50 } } });
});
const open = () => render(<MemoryRouter initialEntries={['/employee/statistics']}><EmployeeHomePage view="analytics" /></MemoryRouter>);

test('xuất Excel thống kê cá nhân gồm tổng quan và từng cuộc họp', async () => {
    getMyPenaltyReport.mockResolvedValue({ success: true, data: { summary: { totalPoints: -1 }, items: [{ title: 'Họp giao ban', startTime: '2026-12-01T01:00:00Z', phase: 'ended', category: 'late', lateMinutes: 7, points: -1 }] } });
    open();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Xuất Excel' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất file' }));
    await waitFor(() => expect(downloadReport).toHaveBeenCalledTimes(1));
    const cfg = downloadReport.mock.calls[0][0];
    expect(cfg.info).toContainEqual(['Cuộc họp bắt buộc', 4]);
    expect(cfg.sheets[0].rows[0]).toMatchObject({ title: 'Họp giao ban', points: -1 });
});

test('chưa tải được điểm thì chưa cho xuất, tránh file thiếu dữ liệu', async () => {
    getMyPenaltyReport.mockRejectedValue(new Error('lỗi'));
    open();
    await screen.findByText('Chưa tải được điểm');
    expect(screen.getByRole('button', { name: 'Xuất Excel' })).toBeDisabled();
});
