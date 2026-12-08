import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SystemSettings from './SystemSettings';
import { getSystemConfigs, getChannelMaps, getRooms, getZones, getNoShowConfig, getSecurityAlertsConfig, updateNoShowConfig, updateSecurityAlertsConfig, updateChannelMap } from '../../service/sysAdminServices';
import { fetchClassAttendanceClasses, fetchClassAttendanceSettings, getClassAttendanceSettings, updateClassAttendanceSettings } from '../../service/classAttendanceService';

jest.mock('../../service/sysAdminServices', () => ({
    getSystemConfigs: jest.fn(), updateSystemConfig: jest.fn(), getChannelMaps: jest.fn(), updateChannelMap: jest.fn(),
    getRooms: jest.fn(), getZones: jest.fn(), getNoShowConfig: jest.fn(), updateNoShowConfig: jest.fn(),
    getSecurityAlertsConfig: jest.fn(), updateSecurityAlertsConfig: jest.fn(),
}));
jest.mock('../../service/classAttendanceService', () => ({
    DEFAULT_CLASS_ATTENDANCE_SETTINGS: { classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 },
    fetchClassAttendanceClasses: jest.fn(), fetchClassAttendanceSettings: jest.fn(),
    getClassAttendanceSettings: jest.fn(), saveClassAttendanceSettings: jest.fn(), updateClassAttendanceSettings: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    [getSystemConfigs, getChannelMaps, getRooms, getZones].forEach(api => api.mockResolvedValue({ success: true, data: [] }));
    getNoShowConfig.mockResolvedValue({ success: true, data: {} });
    getSecurityAlertsConfig.mockResolvedValue({ success: true, data: { autoResolveTimeoutMinutes: { value: 25, source: 'system_configs' } } });
    fetchClassAttendanceClasses.mockResolvedValue([]);
    fetchClassAttendanceSettings.mockResolvedValue({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 });
    getClassAttendanceSettings.mockReturnValue({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 });
});

const openClassroom = async () => {
    render(<MemoryRouter initialEntries={['/system-admin/settings']}><SystemSettings /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình lớp học', exact: true }));
};

test('empty synchronized data shows an explanation instead of an unusable dropdown and tabs remain available', async () => {
    await openClassroom();
    expect(screen.getByRole('status')).toHaveTextContent('Chưa có lớp học đã đồng bộ');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đi đến đồng bộ dữ liệu UEL/ })).toHaveAttribute('href', '/system-admin/uel-sync');
    expect(screen.getByRole('button', { name: 'Lưu cấu hình lớp học', exact: true })).toBeDisabled();
    fireEvent.click(screen.getByRole('status'));
    fireEvent.click(screen.getByRole('button', { name: 'Quy tắc không gian', exact: true }));
    expect(screen.getByRole('heading', { name: 'Chính sách Vắng mặt', exact: true })).toBeInTheDocument();
    expect(fetchClassAttendanceClasses).toHaveBeenCalledWith({ source: 'uel_api' });
    expect(updateClassAttendanceSettings).not.toHaveBeenCalled();
    expect(updateNoShowConfig).not.toHaveBeenCalled();
});

test('synchronized classes can be selected and other tabs can still be clicked afterwards', async () => {
    fetchClassAttendanceClasses.mockResolvedValue([
        { id: 'synced-a', code: 'A', subject: 'Môn A', administrativeClasses: ['Lớp A'] },
        { id: 'synced-b', code: 'B', subject: 'Môn B', administrativeClasses: ['Lớp B'] },
    ]);
    await openClassroom();
    const select = screen.getByRole('combobox', { name: 'Lớp / môn học áp dụng' });
    expect(select).toBeEnabled();
    fireEvent.change(select, { target: { value: 'synced-b::Lớp B' } });
    await waitFor(() => expect(fetchClassAttendanceSettings).toHaveBeenLastCalledWith('synced-b', 'Lớp B'));
    expect(select).toHaveValue('synced-b::Lớp B');
    fireEvent.click(screen.getByRole('button', { name: 'Quy tắc không gian', exact: true }));
    expect(screen.getByRole('heading', { name: 'Chính sách Vắng mặt', exact: true })).toBeInTheDocument();
    expect(updateClassAttendanceSettings).not.toHaveBeenCalled();
});

test('a class-list failure remains visible without blocking navigation', async () => {
    fetchClassAttendanceClasses.mockRejectedValue(new Error('Unavailable'));
    await openClassroom();
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được danh sách lớp đã đồng bộ');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quy tắc không gian', exact: true }));
    expect(screen.getByRole('heading', { name: 'Chính sách Vắng mặt', exact: true })).toBeInTheDocument();
});


const timeoutInput = () => screen.getByText('Thời gian tự động đóng cảnh báo không tái phát').parentElement.querySelector('input');

test('reads the effective timeout returned by the real API and saves a number', async () => {
    updateSecurityAlertsConfig.mockResolvedValue({ success: true });
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    await screen.findByText('Thời gian tự động đóng cảnh báo không tái phát');
    expect(timeoutInput()).toHaveValue(25);
    fireEvent.change(timeoutInput(), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateSecurityAlertsConfig).toHaveBeenCalledWith({ autoResolveTimeoutMinutes: 30 }));
});

test.each(['', '0', '-1', '1.5', '1441'])('does not submit invalid timeout %s', async value => {
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    await screen.findByText('Thời gian tự động đóng cảnh báo không tái phát');
    fireEvent.change(timeoutInput(), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    expect(await screen.findByText(/Thời gian tự động đóng cảnh báo phải là số nguyên/)).toBeInTheDocument();
    expect(updateSecurityAlertsConfig).not.toHaveBeenCalled();
});

test('missing thresholds use real runtime defaults and zero late grace is retained', async () => {
    getChannelMaps.mockResolvedValue({ success: true, data: [
        { key: 'ivss.presence.gap_threshold_seconds', value: null, effectiveValue: 120 },
        { key: 'campus.journey.gap_threshold_seconds', value: null, effectiveValue: 600 },
        { key: 'attendance.late_grace_minutes', value: 0, effectiveValue: 0 },
    ] });
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình Camera & Cảm biến', exact: true }));
    const inputs = screen.getAllByRole('spinbutton');
    expect(inputs[0]).toHaveValue(120);
    expect(inputs[1]).toHaveValue(600);
    expect(inputs[2]).toHaveValue(0);
    updateChannelMap.mockResolvedValue({ success: true });
    fireEvent.change(inputs[0], { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateChannelMap).toHaveBeenCalledWith({ key: 'ivss.presence.gap_threshold_seconds', value: 150 }));
});

test('header save writes the selected classroom settings instead of reporting no changes', async () => {
    fetchClassAttendanceClasses.mockResolvedValue([{ id: 'synced-a', code: 'A', subject: 'Môn A' }]);
    updateClassAttendanceSettings.mockResolvedValue({ classStartTime: '08:00', lateThresholdMinutes: 20, autoScanIntervalSeconds: 4 });
    await openClassroom();
    await waitFor(() => expect(screen.getAllByRole('spinbutton')[0]).toBeEnabled());
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateClassAttendanceSettings).toHaveBeenCalledWith(
        expect.objectContaining({ lateThresholdMinutes: 20 }), 'synced-a', undefined,
    ));
    expect(await screen.findByText('Đã lưu cấu hình điểm danh lớp học.')).toBeInTheDocument();
    expect(updateNoShowConfig).not.toHaveBeenCalled();
});

test('classroom settings load failure blocks saving stale cached values', async () => {
    fetchClassAttendanceClasses.mockResolvedValue([{ id: 'synced-a', code: 'A', subject: 'Môn A' }]);
    fetchClassAttendanceSettings.mockRejectedValue(new Error('Offline'));
    await openClassroom();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được cấu hình lớp học');
    expect(screen.getByRole('button', { name: 'Lưu cấu hình lớp học', exact: true })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    expect(updateClassAttendanceSettings).not.toHaveBeenCalled();
});
