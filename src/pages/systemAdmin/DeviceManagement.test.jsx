import { getCameraGroups } from '../../service/cameraGroupServices';
import ToastContainer from '../../components/common/ToastContainer';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DeviceManagement from './DeviceManagement';
import { createHgCamera } from '../../service/hgvisionService';
jest.mock('../../service/hgvisionService', () => ({ createHgCamera: jest.fn() }));
jest.mock('../../service/zoneServices', () => ({
    getZones: jest.fn().mockResolvedValue({ success: true, data: [] }),
    assignDeviceToZone: jest.fn(),
    removeDeviceFromZone: jest.fn(),
}));
jest.mock('../../service/cameraGroupServices', () => ({
    getCameraGroups: jest.fn().mockResolvedValue({ success: true, data: [] }),
    addCameraGroupDevices: jest.fn(),
}));
import { getAnprStats, getDevices, getDeviceStatusSummary, getRooms, checkDeviceAvailability, assignDeviceRoom, updateDevice } from '../../service/sysAdminServices';
import { subscribeToDeviceStatusChanges, subscribeToNotificationUpdates, subscribeToSecurityAlerts } from '../../utils/socket';

jest.mock('../../service/sysAdminServices', () => ({
    getDevices: jest.fn(),
    getDeviceStatusSummary: jest.fn(),
    getAnprStats: jest.fn(),
    getRooms: jest.fn(),
    registerDevice: jest.fn(),
    updateDevice: jest.fn(),
    enableDevice: jest.fn(),
    disableDevice: jest.fn(),
    assignDeviceRoom: jest.fn(),
    configDeviceRtsp: jest.fn(),
    rotateFaceServerToken: jest.fn(),
    revokeFaceServerToken: jest.fn(),
    checkDeviceAvailability: jest.fn(),
    configureFaceTerminal: jest.fn(),
}));
jest.mock('../../utils/socket', () => ({
    subscribeToDeviceStatusChanges: jest.fn(),
    subscribeToNotificationUpdates: jest.fn(),
    subscribeToSecurityAlerts: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    getCameraGroups.mockResolvedValue({ success: true, data: [] });
    getRooms.mockResolvedValue({ success: true, data: [] });
    getDevices.mockResolvedValue({ success: true, data: [] });
    getAnprStats.mockResolvedValue({ success: true, data: [] });
    getDeviceStatusSummary.mockResolvedValue({
        success: true,
        data: { total: 15, online: 8, offline: 3, disabled: 2, maintenance: 2 },
    });
    subscribeToDeviceStatusChanges.mockReturnValue(() => {});
    subscribeToNotificationUpdates.mockReturnValue(() => {});
    subscribeToSecurityAlerts.mockReturnValue(() => {});
});

test('lỗi ONVIF hiện trong form đăng ký và giữ form mở để sửa', async () => {
    createHgCamera.mockRejectedValue(new Error('Không kết nối được camera qua ONVIF'));
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Đăng ký thiết bị/ }));
    const form = screen.getByText('Đăng ký thiết bị mới').parentElement.parentElement.querySelector('form');
    fireEvent.change(within(form).getByPlaceholderText('Ví dụ: CAM-ROOM-101'), { target: { value: 'TEST-CAM' } });
    fireEvent.change(within(form).getByPlaceholderText('Ví dụ: Camera chính Phòng 101'), { target: { value: 'Camera thử' } });
    fireEvent.change(within(form).getByPlaceholderText('192.168.1.50'), { target: { value: '10.43.31.45' } });
    fireEvent.change(form.querySelector('input[type="password"]'), { target: { value: 'test-password' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Đăng ký' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('Không kết nối được camera qua ONVIF');
    expect(within(form).getByRole('button', { name: 'Đăng ký' })).toBeEnabled();
});

test('hiện tối đa 4 card và chip Bảo trì vẫn lọc trạng thái thiết bị', async () => {
    const view = render(
        <MemoryRouter initialEntries={['/system-admin/devices']}>
            <Routes>
                <Route path="/system-admin/devices" element={<DeviceManagement />} />
            </Routes>
        </MemoryRouter>,
    );

    const stats = await screen.findByRole('group', { name: 'Thống kê trạng thái thiết bị' });
    expect(stats.querySelectorAll('[data-stat-card="standard"]')).toHaveLength(4);
    ['Tổng thiết bị', 'Online', 'Offline', 'Vô hiệu'].forEach((label) => {
        expect(within(stats).getByRole('button', { name: new RegExp(label) }).querySelector('svg')).toBeInTheDocument();
    });

    const otherStatuses = within(stats).getByRole('group', { name: 'Khác' });
    const maintenance = within(otherStatuses).getByRole('button', { name: /Bảo trì/ });
    fireEvent.click(maintenance);
    expect(maintenance).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.getByLabelText('Trạng thái')).toHaveTextContent('Bảo trì'));

    fireEvent.click(within(stats).getByRole('button', { name: /Tổng thiết bị/ }));
    await waitFor(() => expect(screen.getByLabelText('Trạng thái')).toHaveTextContent('Tất cả trạng thái'));
    view.unmount();
});


test.each([
    ['kết nối được', { success: true, data: { availability: { is_available: true } } }, 'Kiểm tra kết nối thành công'],
    ['không kết nối được', { success: true, data: { availability: { is_available: false, reason_code: 'RTSP_UNREACHABLE' } } }, 'Không thể kết nối'],
    ['thiếu cấu hình', { success: true, data: { availability: { is_available: false, reason_code: 'RTSP_CONFIG_MISSING' } } }, 'chưa được cấu hình luồng hình ảnh'],
    ['API thất bại', { success: false, message: 'Máy chủ không phản hồi' }, 'Máy chủ không phản hồi'],
    ['kết quả không hợp lệ', { success: true, data: {} }, 'Chưa nhận được kết quả kiểm tra'],
])('Ping lại hiện thông báo chung khi %s', async (_case, response, message) => {
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'ping-device', device_code: 'CAM-PING', device_name: 'Camera cổng chính', device_type: 'ip_camera', status: 'offline' }] });
    checkDeviceAvailability.mockResolvedValue(response);
    render(<MemoryRouter initialEntries={['/system-admin/devices']}><DeviceManagement /><ToastContainer /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ping lại' }));
    expect(await screen.findByText(new RegExp(message))).toHaveTextContent(/Camera cổng chính/);
    expect(checkDeviceAvailability).toHaveBeenCalledWith('ping-device');
});

test('Ping lại hiện thông báo chung khi lỗi mạng', async () => {
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'ping-device', device_name: 'Camera thử', device_type: 'ip_camera', status: 'offline' }] });
    checkDeviceAvailability.mockRejectedValue(new Error('Mất kết nối máy chủ'));
    render(<MemoryRouter><DeviceManagement /><ToastContainer /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ping lại' }));
    expect(await screen.findByText(/Không thể kiểm tra kết nối thiết bị Camera thử/)).toHaveTextContent('Mất kết nối máy chủ');
});


test('Ping lại khóa thao tác lặp trong lúc đang kiểm tra', async () => {
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'ping-device', device_name: 'Camera thử', device_type: 'ip_camera', status: 'offline' }] });
    let finishCheck;
    checkDeviceAvailability.mockImplementation(() => new Promise(resolve => { finishCheck = resolve; }));
    render(<MemoryRouter><DeviceManagement /><ToastContainer /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ping lại' }));
    const pending = screen.getByRole('button', { name: 'Đang kiểm tra…' });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(checkDeviceAvailability).toHaveBeenCalledTimes(1);
    await act(async () => finishCheck({ success: true, data: { availability: { is_available: true } } }));
    expect(await screen.findByRole('button', { name: 'Ping lại' })).toBeEnabled();
    expect(screen.getByText(/Kiểm tra kết nối thành công/)).toBeInTheDocument();
});


test('sửa phòng trên thiết bị cũ điền sẵn phòng hiện tại và lưu phòng mới', async () => {
    getRooms.mockResolvedValue({ success: true, data: [
        { roomId: 'room-old', roomName: 'Phòng A102' },
        { roomId: 'room-new', roomName: 'Phòng A103' },
    ] });
    getDevices.mockResolvedValue({ success: true, data: [{
        id: 'camera-1', device_name: 'Camera thử', device_code: 'CAM-1',
        device_type: 'ip_camera', status: 'online', room_id: 'room-old', metadata_json: { tags: ['Phòng A102', 'Phòng A103'] },
    }] });
    assignDeviceRoom.mockResolvedValue({ success: true });
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa phòng đã gán' }));
    const select = screen.getByLabelText('Chọn phòng họp');
    expect(select).toHaveValue('room-old');
    fireEvent.change(select, { target: { value: 'room-new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(assignDeviceRoom).toHaveBeenCalledWith('camera-1', { room_id: 'room-new' }));
    await waitFor(() => expect(screen.queryByText('Cập nhật phòng của thiết bị')).not.toBeInTheDocument());
});

test('lỗi đổi phòng giữ modal và lựa chọn để người dùng sửa lại', async () => {
    getRooms.mockResolvedValue({ success: true, data: [
        { roomId: 'room-old', roomName: 'Phòng A102' },
        { roomId: 'room-new', roomName: 'Phòng A103' },
    ] });
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'camera-1', device_name: 'Camera thử', device_type: 'ip_camera', status: 'online', room_id: 'room-old', metadata_json: { tags: ['Phòng A102', 'Phòng A103'] } }] });
    assignDeviceRoom.mockRejectedValue(new Error('Phòng không hoạt động'));
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa phòng đã gán' }));
    fireEvent.change(screen.getByLabelText('Chọn phòng họp'), { target: { value: 'room-new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Phòng không hoạt động');
    expect(screen.getByLabelText('Chọn phòng họp')).toHaveValue('room-new');
});


test('gỡ phòng khỏi camera ngay cả khi không có phòng phù hợp trong danh sách', async () => {
    getRooms.mockResolvedValue({ success: true, data: [{ roomId: 'room-old', roomName: 'Phòng cũ' }] });
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'camera-1', device_name: 'Camera hành lang', device_type: 'ip_camera', status: 'offline', room_id: 'room-old', metadata_json: { tags: ['Hành lang'] } }] });
    assignDeviceRoom.mockResolvedValue({ success: true });
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa phòng đã gán' }));
    fireEvent.change(screen.getByLabelText('Chọn phòng họp'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(assignDeviceRoom).toHaveBeenCalledWith('camera-1', { room_id: null }));
    await waitFor(() => expect(screen.queryByText('Cập nhật phòng của thiết bị')).not.toBeInTheDocument());
});

test('phòng đề xuất không khóa quản trị viên: tìm phòng khác, lưu và mở lại đúng phòng đã gán', async () => {
    getRooms.mockResolvedValue({ success: true, data: [
        { roomId: 'hall', roomCode: 'HOI-TRUONG-A', roomName: 'Hội trường A' },
        { roomId: 'a103', roomCode: 'A.103', roomName: 'Phòng A.103' },
        { roomId: 'a102', roomCode: 'A102', roomName: 'Phòng A102' },
    ] });
    const device = { id: 'camera-1', device_code: 'HT-1', device_name: 'Camera hội trường', device_type: 'ip_camera', status: 'offline', room_id: 'hall' };
    getDevices.mockResolvedValue({ success: true, data: [device] });
    assignDeviceRoom.mockImplementation(async (_id, { room_id }) => {
        getDevices.mockResolvedValue({ success: true, data: [{ ...device, room_id }] });
        return { success: true };
    });
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa phòng đã gán' }));
    let select = screen.getByLabelText('Chọn phòng họp');
    expect(select).toHaveValue('hall');
    expect(within(select).queryByRole('option', { name: 'Phòng A.103' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phòng đề xuất' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn phòng khác' }));
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'a103' } });
    const results = screen.getByRole('group', { name: 'Kết quả tìm phòng' });
    expect(within(results).getByRole('button', { name: /Phòng A.103/ })).toBeVisible();
    expect(within(results).queryByRole('button', { name: /Phòng A102/ })).not.toBeInTheDocument();
    // Searching must not silently detach the existing room.
    expect(screen.getByText(/Phòng đang chọn:/)).toHaveTextContent('Hội trường A');
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'không có phòng này' } });
    expect(within(results).getByRole('status')).toHaveTextContent('Không tìm thấy phòng');
    expect(screen.getByText(/Phòng đang chọn:/)).toHaveTextContent('Hội trường A');
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'a103' } });
    fireEvent.click(within(results).getByRole('button', { name: /Phòng A.103/ }));
    expect(screen.getByText(/Phòng đang chọn:/)).toHaveTextContent('Phòng A.103');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(assignDeviceRoom).toHaveBeenCalledWith('camera-1', { room_id: 'a103' }));
    await waitFor(() => expect(screen.queryByText('Cập nhật phòng của thiết bị')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa phòng đã gán' }));
    select = screen.getByLabelText('Chọn phòng họp');
    expect(select).toHaveValue('a103');
    expect(within(select).getByRole('option', { name: 'Phòng A.103 (đang gán)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phòng đề xuất' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('Tìm phòng')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeEnabled();
});

test('gõ một chữ tự lọc tên/mã phòng, không khớp chữ và trong vị trí phòng online', async () => {
    getRooms.mockResolvedValue({ success: true, data: [
        { roomId: 'a301', roomCode: 'A.301', roomName: 'A.301 - Cơ sở chính', siteName: 'Cơ sở chính', areaName: 'Tầng 3' },
        { roomId: 'online', roomCode: 'Online 001', roomName: 'Phòng học online 001 - Cơ sở chính', siteName: 'Cơ sở chính', areaName: 'Học và trực tuyến' },
    ] });
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'cam', device_name: 'Camera thử', device_type: 'ip_camera', status: 'offline' }] });
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Gán camera vào phòng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chọn phòng khác' }));
    const results = screen.getByRole('group', { name: 'Kết quả tìm phòng' });
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'A' } });
    expect(within(results).getByRole('button', { name: /A.301/ })).toBeVisible();
    expect(within(results).queryByRole('button', { name: /online 001/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'a301' } });
    expect(within(results).getByRole('button', { name: /A.301/ })).toBeVisible();
    fireEvent.change(screen.getByLabelText('Tìm phòng'), { target: { value: 'online' } });
    expect(within(results).getByRole('button', { name: /online 001/ })).toBeVisible();
    expect(within(results).queryByRole('button', { name: /A.301/ })).not.toBeInTheDocument();
});


test('sửa mọi trường thiết bị yêu cầu lý do trước khi gửi và giữ nguyên id', async () => {
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'camera-1', device_code: 'HT-1', device_name: 'Camera hội trường', device_type: 'ip_camera', ip_address: '10.43.31.238', status: 'offline', metadata_json: { tags: ['Hội trường'] } }] });
    updateDevice.mockResolvedValue({ success: true });
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa thiết bị' }));
    fireEvent.change(screen.getByLabelText(/Mã thiết bị/), { target: { value: 'HT-NEW' } });
    fireEvent.change(screen.getByLabelText('Loại thiết bị'), { target: { value: 'security_camera' } });
    fireEvent.change(screen.getByPlaceholderText('Ví dụ: Camera chính Phòng 101'), { target: { value: 'Camera hội trường mới' } });
    fireEvent.change(screen.getByPlaceholderText('192.168.1.50'), { target: { value: '10.43.31.239' } });
    fireEvent.change(screen.getByPlaceholderText('VD: Phòng họp 103, Hành lang'), { target: { value: 'Hội trường, Hành lang' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByText('Vui lòng nhập lý do thay đổi')).toBeInTheDocument();
    expect(updateDevice).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Lý do thay đổi/), { target: { value: '  Hiệu chỉnh thông tin lắp đặt  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(updateDevice).toHaveBeenCalledWith('camera-1', {
        device_code: 'HT-NEW', device_type: 'security_camera', device_name: 'Camera hội trường mới', ip_address: '10.43.31.239',
        tags: ['Hội trường', 'Hành lang'], served_room_ids: [], reason: 'Hiệu chỉnh thông tin lắp đặt',
    }));
    await waitFor(() => expect(screen.queryByText('Cấu hình thông tin thiết bị')).not.toBeInTheDocument());
});

test('lỗi lưu thiết bị hiện trong modal và giữ lý do đã nhập', async () => {
    getDevices.mockResolvedValue({ success: true, data: [{ id: 'camera-1', device_code: 'HT-1', device_name: 'Camera hội trường', device_type: 'ip_camera', ip_address: '10.43.31.238', status: 'offline' }] });
    updateDevice.mockRejectedValue(new Error('Mã thiết bị đã tồn tại.'));
    render(<MemoryRouter><DeviceManagement /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa thiết bị' }));
    fireEvent.change(screen.getByLabelText(/Mã thiết bị/), { target: { value: 'HT-2' } });
    fireEvent.change(screen.getByLabelText(/Lý do thay đổi/), { target: { value: 'Sửa nhầm mã' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã thiết bị đã tồn tại.');
    expect(screen.getByLabelText(/Lý do thay đổi/)).toHaveValue('Sửa nhầm mã');
});
