import { changeFilter } from '../../testUtils/filterSelection';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuditLogs from './AuditLogs';
import { getAuditLogs, getAuditLogActionTypes } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    getAuditLogs: jest.fn(), getAuditLogActionTypes: jest.fn(), exportAuditLogs: jest.fn(), getUserById: jest.fn(),
}));
const result = total => ({ success: true, data: [], meta: { page: 1, limit: 10, total, totalPages: Math.max(1, Math.ceil(total / 10)) } });
const renderPage = () => render(<MemoryRouter initialEntries={['/system-admin/audit-logs']}><AuditLogs /></MemoryRouter>);
beforeEach(() => {
    jest.clearAllMocks();
    getAuditLogActionTypes.mockResolvedValue({ success: true, data: [{ actionType: 'auth.login', count: 3 }] });
    getAuditLogs.mockResolvedValue(result(0));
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
