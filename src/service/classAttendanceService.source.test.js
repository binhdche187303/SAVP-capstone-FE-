import { get, patch } from '../utils/request';
import { fetchClassAttendanceClasses, fetchTeacherClassAttendanceReport, fetchClassAttendanceSettings, updateClassAttendanceSettings } from './classAttendanceService';
jest.mock('../utils/request', () => ({ ...jest.requireActual('../utils/request'), get: jest.fn(), patch: jest.fn() }));
beforeEach(() => get.mockReset().mockResolvedValue({ success: true, data: [] }));
test('all class selectors request synchronized classes by default', async () => {
    expect(await fetchClassAttendanceClasses()).toEqual([]);
    expect(get).toHaveBeenCalledWith('/class-attendance/classes?source=uel_api', { skipToast: true });
});
test('attendance reports request the same synchronized source', async () => {
    await fetchTeacherClassAttendanceReport({ anchorDate: '2026-11-14' });
    expect(get.mock.calls[0][0]).toContain('source=uel_api');
});

test('settings API failures cannot be treated as cached reads or successful saves', async () => {
    get.mockResolvedValue({ success: false });
    await expect(fetchClassAttendanceSettings('class-a')).rejects.toThrow('Không tải được');
    patch.mockResolvedValue({ success: false });
    await expect(updateClassAttendanceSettings({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 12 }, 'class-a')).rejects.toThrow('Không lưu được');
});
