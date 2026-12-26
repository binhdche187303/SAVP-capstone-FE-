import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import auto from '../../i18n/en.auto.json';
import en from '../../i18n/en';
import { createTranslator } from '../../i18n/domTranslator';
import { templatesOf } from '../../i18n';
import SystemSettings from './SystemSettings';
import { getSystemConfigs, getChannelMaps, getRooms, getZones, updateSystemConfig, getEmptyRoomAlertConfig, updateEmptyRoomAlertConfig, getSecurityAlertsConfig, updateSecurityAlertsConfig, updateChannelMap } from '../../service/sysAdminServices';
import { fetchClassAttendanceClasses, fetchClassAttendanceSettings, getClassAttendanceSettings, updateClassAttendanceSettings } from '../../service/classAttendanceService';

jest.mock('../../service/sysAdminServices', () => ({
    getSystemConfigs: jest.fn(), updateSystemConfig: jest.fn(), getChannelMaps: jest.fn(), updateChannelMap: jest.fn(),
    getRooms: jest.fn(), getZones: jest.fn(), getEmptyRoomAlertConfig: jest.fn(), updateEmptyRoomAlertConfig: jest.fn(),
    getSecurityAlertsConfig: jest.fn(), updateSecurityAlertsConfig: jest.fn(),
}));
jest.mock('../../service/classAttendanceService', () => ({
    DEFAULT_CLASS_ATTENDANCE_SETTINGS: { classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 },
    fetchClassAttendanceClasses: jest.fn(), fetchClassAttendanceSettings: jest.fn(),
    getClassAttendanceSettings: jest.fn(), saveClassAttendanceSettings: jest.fn(), updateClassAttendanceSettings: jest.fn(),
}));

const HOURS = {
    unknown_vehicle: 168, vehicle_unauthorized: 168, stranger: 24, crowd: 24, intrusion: 24, person_watchlist_match: 0,
    vehicle_control_match: 0, visitor_overstay: 0, visitor_must_leave: 0, visitor_zone_violation: 0,
};
const alertCfg = (o = {}) => ({ autoResolveEnabled: { value: true, source: 'system_configs' }, autoResolveHours: HOURS, schedulerActive: true, ...o });

beforeEach(() => {
    jest.clearAllMocks();
    [getSystemConfigs, getChannelMaps, getRooms, getZones].forEach(api => api.mockResolvedValue({ success: true, data: [] }));
    getEmptyRoomAlertConfig.mockResolvedValue({ success: true, data: { enabled: false, thresholdMinutes: 15 } });
    getSecurityAlertsConfig.mockResolvedValue({ success: true, data: alertCfg() });
    fetchClassAttendanceClasses.mockResolvedValue([]);
    fetchClassAttendanceSettings.mockResolvedValue({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 });
    getClassAttendanceSettings.mockReturnValue({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 });
});

const openClassroom = async () => {
    render(<MemoryRouter initialEntries={['/system-admin/settings']}><SystemSettings /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình lớp học', exact: true }));
};

test('class list is not loaded until the admin searches; defaults apply to every class', async () => {
    await openClassroom();
    expect(screen.getByText('Đang sửa: Mặc định cho mọi lớp')).toBeInTheDocument();
    expect(fetchClassAttendanceClasses).not.toHaveBeenCalled();
    await waitFor(() => expect(fetchClassAttendanceSettings).toHaveBeenCalledWith(undefined, undefined));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Lưu cấu hình lớp học', exact: true })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Cảnh báo', exact: true }));
    expect(screen.getByRole('heading', { name: 'Phòng chưa có người', exact: true })).toBeInTheDocument();
    expect(updateClassAttendanceSettings).not.toHaveBeenCalled();
});

test('searching a class loads the list once and selecting it edits that class only', async () => {
    fetchClassAttendanceClasses.mockResolvedValue([
        { id: 'synced-a', code: 'A', subject: 'Môn A', administrativeClasses: ['Lớp A'] },
        { id: 'synced-b', code: 'B', subject: 'Môn B', administrativeClasses: ['Lớp B'] },
    ]);
    await openClassroom();
    const search = screen.getByLabelText('Tìm lớp để đặt cấu hình riêng');
    fireEvent.focus(search);
    fireEvent.change(search, { target: { value: 'môn b' } });
    fireEvent.click(await screen.findByRole('button', { name: /B - Môn B - Lớp Lớp B/ }));
    await waitFor(() => expect(fetchClassAttendanceSettings).toHaveBeenLastCalledWith('synced-b', 'Lớp B'));
    expect(screen.getByText('Đang sửa riêng: B - Môn B - Lớp Lớp B')).toBeInTheDocument();
    expect(fetchClassAttendanceClasses).toHaveBeenCalledTimes(1);
    expect(fetchClassAttendanceClasses).toHaveBeenCalledWith({ source: 'uel_api' });
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại mặc định', exact: true }));
    expect(screen.getByText('Đang sửa: Mặc định cho mọi lớp')).toBeInTheDocument();
});

test('a class-list failure is shown in the search results without blocking navigation', async () => {
    fetchClassAttendanceClasses.mockRejectedValue(new Error('Unavailable'));
    await openClassroom();
    const search = screen.getByLabelText('Tìm lớp để đặt cấu hình riêng');
    fireEvent.change(search, { target: { value: 'a' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được danh sách lớp đã đồng bộ');
    fireEvent.click(screen.getByRole('button', { name: 'Cảnh báo', exact: true }));
    expect(screen.getByRole('heading', { name: 'Phòng chưa có người', exact: true })).toBeInTheDocument();
});


const vehicleHours = () => screen.findByLabelText('Số giờ tự đóng: Xe lạ');
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));

test('khách tự đặt số giờ tự đóng cho từng loại cảnh báo', async () => {
    updateSecurityAlertsConfig.mockResolvedValue({ success: true });
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    const input = await vehicleHours();
    await waitFor(() => expect(input).toHaveValue(168));
    expect(screen.getByLabelText('Số giờ tự đóng: Đối tượng theo dõi')).toHaveValue(0);
    fireEvent.change(input, { target: { value: '72' } });
    save();
    await waitFor(() => expect(updateSecurityAlertsConfig).toHaveBeenCalledWith({ autoResolveEnabled: true, autoResolveHours: { ...HOURS, unknown_vehicle: 72 } }));
});

test('khách tự bật/tắt tự đóng ngay trên màn hình; đang tắt thì khóa ô số giờ', async () => {
    getSecurityAlertsConfig.mockResolvedValue({ success: true, data: alertCfg({ autoResolveEnabled: { value: false, source: 'default' } }) });
    updateSecurityAlertsConfig.mockResolvedValue({ success: true });
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    expect(await vehicleHours()).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Tự động đóng cảnh báo'));
    expect(await vehicleHours()).toBeEnabled();
    save();
    await waitFor(() => expect(updateSecurityAlertsConfig).toHaveBeenCalledWith({ autoResolveEnabled: true, autoResolveHours: HOURS }));
});

test.each(['', '-1', '1.5', '8761'])('không lưu số giờ tự đóng sai: %s', async value => {
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    const input = await vehicleHours();
    await waitFor(() => expect(input).toHaveValue(168));
    fireEvent.change(input, { target: { value } });
    save();
    expect(await screen.findByText(/Số giờ tự đóng của "Xe lạ" phải là số nguyên từ 0 đến 8760/)).toBeInTheDocument();
    expect(updateSecurityAlertsConfig).not.toHaveBeenCalled();
});

test('không đổi phần tự đóng thì không ghi lại', async () => {
    render(<MemoryRouter><SystemSettings /></MemoryRouter>);
    const input = await vehicleHours();
    await waitFor(() => expect(input).toHaveValue(168));
    save();
    expect(await screen.findByText('Không có thay đổi nào cần lưu.')).toBeInTheDocument();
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

test('header save writes the default classroom settings instead of reporting no changes', async () => {
    updateClassAttendanceSettings.mockResolvedValue({ classStartTime: '08:00', lateThresholdMinutes: 20, autoScanIntervalSeconds: 4 });
    await openClassroom();
    await waitFor(() => expect(screen.getAllByRole('spinbutton')[0]).toBeEnabled());
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateClassAttendanceSettings).toHaveBeenCalledWith(
        expect.objectContaining({ lateThresholdMinutes: 20 }), undefined, undefined,
    ));
    expect(await screen.findByText('Đã lưu cấu hình mặc định cho mọi lớp.')).toBeInTheDocument();
    expect(updateEmptyRoomAlertConfig).not.toHaveBeenCalled();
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

test('kênh trỏ tới khu vực đã xóa: báo rõ tên cũ và bắt chọn lại, không hiện mã', async () => {
    const OLD = '9a3aaedf-9bcd-4092-998a-69fdd159a0d0';
    const GONE = 'd34abd0e-ced5-4b64-b1cc-8cdaace14f49';
    const UNKNOWN = '11111111-2222-3333-4444-555555555555';
    getChannelMaps.mockResolvedValue({
        success: true,
        data: [{
            key: 'ivss.channel_presence_zone_map', kind: 'map',
            value: { 3: OLD, 5: GONE, 6: 'z-live', 7: UNKNOWN },
            missing: { [OLD]: 'Hành lang cũ', [GONE]: null },
        }],
    });
    getZones.mockResolvedValue({ success: true, data: [{ id: 'z-live', zone_name: 'Tòa A - Tầng 2' }] });
    render(<MemoryRouter initialEntries={['/system-admin/settings']}><SystemSettings /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình Camera & Cảm biến' }));

    expect(await screen.findByText('Khu vực đã xóa (tên cũ: Hành lang cũ), cần chọn lại')).toBeInTheDocument();
    expect(screen.getByText('Khu vực đã xóa, cần chọn lại')).toBeInTheDocument();
    expect(screen.getByText('Tòa A - Tầng 2')).toBeInTheDocument();
    expect(screen.getByText('Chưa tải được tên khu vực')).toBeInTheDocument();
    [OLD, GONE, UNKNOWN].forEach((id) => expect(document.body.textContent).not.toContain(id));

    // Mở sửa: ô khu vực để trống cho người dùng chọn, không giữ ngầm khu vực đã xóa.
    fireEvent.click(screen.getAllByTitle('Sửa')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }));
    expect((await screen.findAllByText('Vui lòng chọn Khu vực.')).length).toBeGreaterThan(0);
    expect(updateChannelMap).not.toHaveBeenCalled();
});

const openSettings = () => render(<MemoryRouter><SystemSettings /></MemoryRouter>);

test('cảnh báo phòng chưa có người: bật rồi lưu; các ô thu hồi phòng cũ không còn hiện', async () => {
    updateEmptyRoomAlertConfig.mockResolvedValue({ success: true });
    openSettings();
    const toggle = await screen.findByRole('checkbox', { name: 'Cảnh báo phòng chưa có người' });
    expect(toggle).not.toBeChecked();
    expect(screen.getByLabelText('Cảnh báo sau giờ bắt đầu')).toBeDisabled();
    expect(screen.queryByText('Thời gian chờ phản hồi')).not.toBeInTheDocument();
    expect(screen.queryByText('Trễ gửi cảnh báo')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText('Cảnh báo sau giờ bắt đầu'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateEmptyRoomAlertConfig).toHaveBeenCalledWith({ enabled: true, thresholdMinutes: 20 }));
});

test('lỗi tải cấu hình phòng chưa có người không chặn trang và không ghi đè', async () => {
    getEmptyRoomAlertConfig.mockRejectedValue(new Error('404'));
    openSettings();
    expect(await screen.findByText(/Không tải được cấu hình cảnh báo phòng/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Cảnh báo phòng chưa có người' })).toBeDisabled();
    expect(await vehicleHours()).toHaveValue(168);
});

test('thời hạn lưu dữ liệu nằm ở tab riêng và lưu được', async () => {
    getSystemConfigs.mockResolvedValue({ success: true, data: [{ key: 'snapshot_retention_days', value: '30' }] });
    updateSystemConfig.mockResolvedValue({ success: true });
    openSettings();
    await screen.findByRole('heading', { name: 'Phòng chưa có người' });
    expect(screen.queryByText('Thời hạn lưu dữ liệu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trữ dữ liệu' }));
    const input = screen.getByLabelText('Ảnh chụp sự kiện');
    expect(input).toHaveValue(30);
    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình', exact: true }));
    await waitFor(() => expect(updateSystemConfig).toHaveBeenCalledWith({ key: 'snapshot_retention_days', value: '45' }));
});

test('báo rõ khi tác vụ nền trên máy chủ đang tắt', async () => {
    getSecurityAlertsConfig.mockResolvedValue({ success: true, data: alertCfg({ schedulerActive: false }) });
    openSettings();
    expect(await screen.findByText(/Tác vụ nền trên máy chủ đang tắt/)).toBeInTheDocument();
});

describe('ánh xạ kênh camera cổng', () => {
    const Z1 = 'zone-1';
    const Z2 = 'zone-2';
    const openGate = async (maps = {}) => {
        const { room = {}, dir = { 31: 'leave' }, presence = { 31: Z1 }, gate = { 31: Z1 } } = maps;
        getZones.mockResolvedValue({ success: true, data: [{ id: Z1, zone_name: 'Cổng 2' }, { id: Z2, zone_name: 'Cổng 3' }] });
        getChannelMaps.mockResolvedValue({
            success: true, cameraNames: { 31: 'Gate2-1' }, data: [
                { key: 'ivss.channel_room_map', value: room }, { key: 'ivss.channel_direction_map', value: dir },
                { key: 'ivss.channel_presence_zone_map', value: presence }, { key: 'ivss.channel_zone_map', value: gate },
            ],
        });
        updateChannelMap.mockResolvedValue({ success: true });
        openSettings();
        fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình Camera & Cảm biến' }));
        fireEvent.click(await screen.findByTitle('Sửa'));
    };
    const saveRow = async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
        await screen.findByText('Đã cập nhật ánh xạ kênh camera.');
    };

    test('hiện đúng vai trò, khu vực, hướng và tên camera', async () => {
        await openGate();
        const row = document.querySelector('tbody tr');
        expect(row).toHaveTextContent('Camera cổng ra vào');
        expect(row).toHaveTextContent('Cổng 2 · Ra');
        expect(row).toHaveTextContent('Gate2-1');
    });

    test('mở ra rồi lưu mà không đổi gì → không ghi đè gì', async () => {
        await openGate();
        await saveRow();
        expect(updateChannelMap).not.toHaveBeenCalled();
    });

    test('đổi hướng → chỉ ghi hướng, vai trò cổng và khu vực giữ nguyên', async () => {
        await openGate();
        fireEvent.click(screen.getByRole('button', { name: 'Vào' }));
        await saveRow();
        expect(updateChannelMap.mock.calls).toEqual([[{ key: 'ivss.channel_direction_map', value: { 31: 'enter' } }]]);
    });

    test('đổi khu vực cổng → khu vực hiện diện của kênh đổi theo', async () => {
        await openGate();
        fireEvent.change(screen.getAllByRole('combobox').at(-1), { target: { value: Z2 } });
        await saveRow();
        expect(updateChannelMap).toHaveBeenCalledTimes(2);
        expect(updateChannelMap).toHaveBeenCalledWith({ key: 'ivss.channel_presence_zone_map', value: { 31: Z2 } });
        expect(updateChannelMap).toHaveBeenCalledWith({ key: 'ivss.channel_zone_map', value: { 31: Z2 } });
    });

    test('camera khu vực có hướng "Hiện diện" → lưu lại không làm mất hướng', async () => {
        await openGate({ dir: { 31: 'seen' }, gate: {} });
        await saveRow();
        expect(updateChannelMap).not.toHaveBeenCalled();
    });
});

describe('cấu hình riêng một lớp', () => {
    const NONE = { classStartTime: false, lateThresholdMinutes: false, autoScanIntervalSeconds: false };
    const openClass = async (settings) => {
        fetchClassAttendanceClasses.mockResolvedValue([{ id: 'c1', code: 'A', subject: 'Môn A', administrativeClasses: ['K1'] }]);
        fetchClassAttendanceSettings.mockImplementation(async (classId) => (classId
            ? { classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4, overrides: NONE, ...settings }
            : { classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4 }));
        updateClassAttendanceSettings.mockImplementation(async (body) => ({ classStartTime: '08:00', lateThresholdMinutes: 10, autoScanIntervalSeconds: 4, overrides: NONE, ...body }));
        await openClassroom();
        fireEvent.change(screen.getByLabelText('Tìm lớp để đặt cấu hình riêng'), { target: { value: 'môn a' } });
        fireEvent.click(await screen.findByRole('button', { name: /A - Môn A - Lớp K1/ }));
        await waitFor(() => expect(screen.getByLabelText('Ngưỡng đi muộn')).toBeEnabled());
    };
    const saveClass = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình lớp học' }));

    test('chưa đặt giờ riêng → ô giờ để trống; đổi ngưỡng muộn thì chỉ gửi ngưỡng muộn', async () => {
        await openClass();
        expect(screen.getByLabelText('Giờ bắt đầu vào học')).toHaveValue('');
        fireEvent.change(screen.getByLabelText('Ngưỡng đi muộn'), { target: { value: '20' } });
        saveClass();
        await waitFor(() => expect(updateClassAttendanceSettings).toHaveBeenCalledWith({ lateThresholdMinutes: 20 }, 'c1', 'K1'));
    });

    test('không đổi gì → không gửi', async () => {
        await openClass();
        saveClass();
        expect(await screen.findByText('Không có thay đổi nào cần lưu.')).toBeInTheDocument();
        expect(updateClassAttendanceSettings).not.toHaveBeenCalled();
    });

    test('xóa giờ riêng → quay về thời khóa biểu', async () => {
        await openClass({ classStartTime: '18:00', overrides: { ...NONE, classStartTime: true } });
        expect(screen.getByLabelText('Giờ bắt đầu vào học')).toHaveValue('18:00');
        fireEvent.change(screen.getByLabelText('Giờ bắt đầu vào học'), { target: { value: '' } });
        saveClass();
        await waitFor(() => expect(updateClassAttendanceSettings).toHaveBeenCalledWith({ classStartTime: null }, 'c1', 'K1'));
    });

    test('nút "Dùng lại mặc định" bỏ mọi phần đặt riêng; lớp chưa đặt riêng thì không có nút', async () => {
        await openClass({ lateThresholdMinutes: 20, overrides: { ...NONE, lateThresholdMinutes: true } });
        fireEvent.click(screen.getByRole('button', { name: 'Dùng lại mặc định' }));
        await waitFor(() => expect(updateClassAttendanceSettings).toHaveBeenCalledWith(
            { classStartTime: null, lateThresholdMinutes: null, autoScanIntervalSeconds: null }, 'c1', 'K1'));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Dùng lại mặc định' })).not.toBeInTheDocument());
    });
});

test('tiếng Anh: mọi chữ giao diện ở dòng kênh và tab lớp học đều có bản dịch', async () => {
    const { translate } = createTranslator({ statics: { ...auto.statics, ...en }, templates: [...auto.templates, ...templatesOf(en)] });
    const missing = (root) => {
        const out = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const text = walker.currentNode.nodeValue;
            if (/[à-ỹđ]/i.test(translate(text) ?? text)) out.push(text);
        }
        return out;
    };
    getChannelMaps.mockResolvedValue({ success: true, data: [
        { key: 'ivss.channel_direction_map', value: { 3: 'leave' } },
        { key: 'ivss.channel_zone_map', value: { 3: 'gone' }, missing: { gone: 'Cong chinh' } },
    ] });
    openSettings();
    fireEvent.click(await screen.findByRole('button', { name: 'Cấu hình Camera & Cảm biến' }));
    const cells = document.querySelectorAll('tbody td');
    const detail = [...cells].find(cell => cell.textContent.includes('Cong chinh'));
    expect(detail).toHaveTextContent('Khu vực đã xóa (tên cũ: Cong chinh), cần chọn lại · Ra');
    expect(missing(detail)).toEqual([]);
    expect([...detail.childNodes].map(n => translate(n.textContent) ?? n.textContent).join('')).toBe('Deleted zone (former name: Cong chinh), please select again · Out');
    fireEvent.click(screen.getByRole('button', { name: 'Cấu hình lớp học' }));
    const heading = screen.getByRole('heading', { name: 'Cấu hình điểm danh lớp học' });
    expect(missing(heading.parentElement.parentElement)).toEqual([]);
});

test('ghi rõ giờ vào học và ngưỡng đi muộn chỉ dùng cho điểm danh tự động', async () => {
    await openClassroom();
    expect(screen.getByText(/chỉ áp dụng khi điểm danh lớp tự động bằng khuôn mặt/)).toBeInTheDocument();
});
