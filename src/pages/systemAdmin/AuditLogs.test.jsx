import { changeFilter } from '../../testUtils/filterSelection';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuditLogs from './AuditLogs';
import { getAuditLogs, getAuditLogActionTypes, getAuditLogDetail } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    getAuditLogs: jest.fn(), getAuditLogDetail: jest.fn(), getAuditLogActionTypes: jest.fn(), exportAuditLogs: jest.fn(), getUserById: jest.fn(),
}));
const result = total => ({ success: true, data: [], meta: { page: 1, limit: 10, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
const renderPage = () => render(<MemoryRouter initialEntries={['/system-admin/audit-logs']}><AuditLogs /></MemoryRouter>);
beforeEach(() => {
    jest.clearAllMocks();
    getAuditLogActionTypes.mockResolvedValue({ success: true, data: [{ actionType: 'auth.login', count: 3 }] });
    getAuditLogs.mockResolvedValue(result(0));
    getAuditLogDetail.mockResolvedValue({ success: true, data: { actorRoleCodes: [], request: null, changes: [], details: [] } });
});

test('filters automatically and clears criteria without sending the previous filters again', async () => {
    renderPage();
    await waitFor(() => expect(getAuditLogs).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Áp dụng' })).not.toBeInTheDocument();
    changeFilter(screen.getByLabelText('Mức độ'), { target: { value: 'warning' } });
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'warning', page: 1 })));
    changeFilter(screen.getByLabelText('Tìm kiếm từ khóa'), { target: { value: 'admin' } });
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'admin' })));
    fireEvent.click(screen.getByRole('button', { name: 'Ngày', exact: true }));
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ startDate: expect.any(String), endDate: expect.any(String) })));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith({ page: 1, limit: 10, action: undefined, entity: undefined, severity: undefined, startDate: undefined, endDate: undefined }));
    expect(screen.getByLabelText('Tìm kiếm từ khóa')).toHaveValue('');
});

test('trước 7 giờ sáng vẫn chọn được ngày hôm nay', async () => {
    // 01:30 ngày 26/12 giờ Việt Nam, giờ quốc tế vẫn là 25/12.
    jest.useFakeTimers('modern').setSystemTime(new Date('2026-12-25T18:30:00Z'));
    try {
        await act(async () => { renderPage(); });
        const to = screen.getByLabelText('Đến ngày');
        fireEvent.change(to, { target: { value: to.type === 'date' ? '2026-12-26' : '26/12/2026' } });
        await act(async () => { jest.advanceTimersByTime(1000); });
        expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ endDate: expect.stringContaining('2026-12-26') }));
        expect(to).toHaveAttribute('max', '2026-12-26');
    } finally { jest.useRealTimers(); }
});

test('a slow response for old criteria cannot replace the results after clearing', async () => {
    let resolveOld;
    getAuditLogs.mockImplementation(params => params.severity === 'warning'
        ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve(result(101)));
    renderPage();
    await waitFor(() => expect(screen.getByText(/Tìm thấy/)).toHaveTextContent('101'));
    changeFilter(screen.getByLabelText('Mức độ'), { target: { value: 'warning' } });
    await waitFor(() => expect(resolveOld).toEqual(expect.any(Function)));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ severity: undefined })));
    await act(async () => resolveOld(result(55)));
    expect(screen.getByText(/Tìm thấy/)).toHaveTextContent('101');
});

test('shows Vietnamese action labels while sending the original action code to the API', async () => {
    getAuditLogActionTypes.mockResolvedValue({
        success: true,
        data: [
            { actionType: 'expire', count: 3, entityTypes: ['meeting_request'] },
            { actionType: 'assign_room', count: 2 },
        ],
    });
    renderPage();

    const actionFilter = screen.getByLabelText('Loại hành động');
    fireEvent.click(actionFilter);
    expect(await screen.findByRole('option', { name: 'Hết hạn yêu cầu đặt phòng họp (3)' })).toHaveValue('expire');
    expect(screen.getByRole('option', { name: 'Gán phòng (2)' })).toHaveValue('assign_room');
    fireEvent.keyDown(document, { key: 'Escape' });

    changeFilter(actionFilter, { target: { value: 'expire' } });
    await waitFor(() => expect(getAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'expire' })));
});

test('translates the actual admin vehicle-registration action in the table and action options', async () => {
    const actionType = 'anpr_admin_vehicle_registrations_create';
    getAuditLogs.mockResolvedValue({ success: true, data: [{ id: 'registration-log', ipAddress: '192.168.1.15', actionType, entityType: 'anpr', severity: 'info', createdAt: '2026-12-08T03:13:12Z' }], meta: { page: 1, total: 1, totalPages: 1 } });
    getAuditLogActionTypes.mockResolvedValue({ success: true, data: [{ actionType, count: 1 }] });
    renderPage();
    expect(await screen.findByText('Thêm đăng ký phương tiện')).toBeInTheDocument();
    expect(screen.queryByText(/admin vehicle registrations/i)).not.toBeInTheDocument();
    expect(screen.getByText('192.168.1.15')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Loại hành động'));
    expect(await screen.findByRole('option', { name: 'Thêm đăng ký phương tiện (1)' })).toBeInTheDocument();
});


test.each(['Thay đổi vị trí camera theo xác nhận', null])('xem lý do đã lưu trong chi tiết nhật ký thiết bị: %s', async reason => {
    getAuditLogs.mockResolvedValue({ success: true, data: [{ id: 'iot-edit', actionType: 'update', entityType: 'iot_devices', reason, severity: 'info', createdAt: '2026-12-14T05:33:36Z' }], meta: { page: 1, total: 1, totalPages: 1 } });
    renderPage();
    fireEvent.click(await screen.findByTitle('Xem chi tiết nhật ký'));
    expect(await screen.findByText('Lý do')).toBeInTheDocument();
    expect(screen.getByText(reason || 'Chưa ghi nhận lý do')).toBeVisible();
});


test.each([
    ['meeting_request', 'reject', 'Không còn nhu cầu sử dụng phòng'],
    ['rooms', 'update', 'Tạm dừng để sửa chữa'],
    ['anpr', 'delete', 'Phương tiện không còn sử dụng'],
])('hiển thị lý do chung cho phân hệ %s / %s', async (entityType, actionType, reason) => {
    getAuditLogs.mockResolvedValue({ success: true, data: [{ id: 'log-with-reason', actionType, entityType, reason, severity: 'info', createdAt: '2026-12-14T05:33:36Z' }], meta: { page: 1, total: 1, totalPages: 1 } });
    renderPage();
    fireEvent.click(await screen.findByTitle('Xem chi tiết nhật ký'));
    expect(await screen.findByText('Lý do')).toBeVisible();
    expect(screen.getByText(reason)).toBeVisible();
});

test('cột IP: việc hệ thống tự chạy ghi rõ, việc của người dùng thiếu IP vẫn là chưa cung cấp', async () => {
    getAuditLogs.mockResolvedValue({
        ...result(2),
        data: [
            { id: '1', actionType: 'data_retention.purge', actorUserId: null, actorName: 'Hệ thống', createdAt: '2026-12-24T01:00:00Z', severity: 'info' },
            { id: '2', actionType: 'biometric.download', actorUserId: 'u1', actorName: 'Nguyễn A', createdAt: '2026-12-24T01:00:00Z', severity: 'info' },
        ],
    });
    renderPage();
    expect(await screen.findByText('Hệ thống tự động')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa cung cấp')).toHaveLength(1);
});

const openDetail = async (log, detail) => {
    getAuditLogs.mockResolvedValue({ ...result(1), data: [{ id: 'n1', severity: 'info', createdAt: '2026-12-24T01:00:00Z', ...log }] });
    getAuditLogDetail.mockResolvedValue({ success: true, data: { actorRoleCodes: [], request: null, changes: [], details: [], ...detail } });
    renderPage();
    fireEvent.click(await screen.findByTitle('Xem chi tiết nhật ký'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByText('Thông tin kỹ thuật')).toBeInTheDocument());
    return within(dialog);
};

test('chi tiết cho biết đơn vị, vai trò, thiết bị, đối tượng và nội dung trước → sau', async () => {
    const dialog = await openDetail(
        { actionType: 'system_config_update', entityType: 'system_configs', actorUserId: 'u1', actorName: 'Nguyễn A', ipAddress: '10.0.0.5' },
        {
            actorEmail: 'a@uel.edu.vn', actorDepartmentName: 'Phòng CNTT', actorRoleCodes: ['SYSTEM_ADMIN'], device: 'Chrome 126 · Windows', targetName: 'Phòng A102',
            changes: [{ key: 'value', before: '5', after: '6' }], details: [{ key: 'key', value: 'grace_minutes' }, { key: 'rowCount', value: 9 }, { key: 'szUid', value: 'abc' }],
        },
    );
    expect(getAuditLogDetail).toHaveBeenCalledWith('n1');
    ['a@uel.edu.vn', 'Phòng CNTT', 'Quản trị hệ thống', 'Chrome 126 · Windows', 'Phòng A102', 'Thời gian ân hạn (phút)'].forEach(t => expect(dialog.getByText(t)).toBeInTheDocument());
    const changes = within(dialog.getByRole('region', { name: 'Nội dung thay đổi' }));
    expect(changes.getByText('Thời gian ân hạn (phút)')).toBeInTheDocument();
    expect(changes.getByText('5')).toBeInTheDocument();
    expect(changes.getByText('6')).toBeInTheDocument();
    // Trường chưa có nhãn không lẫn vào phần đọc được.
    expect(within(dialog.getByRole('region', { name: 'Thông tin kèm theo' })).queryByText('szUid')).not.toBeInTheDocument();
    expect(dialog.getByText('szUid')).toBeInTheDocument();
});

test('thao tác không thành công thì chi tiết nói rõ vì sao', async () => {
    const dialog = await openDetail({ actionType: 'zones_delete', entityType: 'zones', severity: 'warning' }, {
        request: { method: 'DELETE', path: '/api/v1/zones/1', status: 409, error: 'Kênh camera 201 đang gán vào khu vực này.' },
    });
    expect(dialog.getByText('Không thực hiện được')).toBeInTheDocument();
    expect(dialog.getByText('Kênh camera 201 đang gán vào khu vực này.')).toBeInTheDocument();
});

test('tải chi tiết lỗi thì báo lỗi và thử lại được', async () => {
    getAuditLogs.mockResolvedValue({ ...result(1), data: [{ id: 'n1', actionType: 'login', severity: 'info', createdAt: '2026-12-24T01:00:00Z' }] });
    getAuditLogDetail.mockRejectedValueOnce({ error: { message: 'Mất kết nối.' } });
    renderPage();
    fireEvent.click(await screen.findByTitle('Xem chi tiết nhật ký'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mất kết nối.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Thông tin kỹ thuật')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
