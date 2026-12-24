import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ANPRManagement from './ANPRManagement';
import { getAdminVehicleHistory, getUnknownVehicles, getVehicleHistoryCameras } from '../../service/anprService';
import { getZones } from '../../service/sysAdminServices';

jest.mock('../../components/anpr/CameraMapModal', () => () => null);
jest.mock('../../service/sysAdminServices', () => ({ getZones: jest.fn() }));
jest.mock('../../service/anprService', () => ({
    getAdminVehicleHistory: jest.fn(), getVehicleHistoryCameras: jest.fn(),
    getUnknownVehicles: jest.fn(), mockAnprVehicleEvent: jest.fn(), setupMockAnprCamera: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    getVehicleHistoryCameras.mockResolvedValue({ success: true, data: [] });
    getZones.mockResolvedValue({ success: true, data: [], meta: { totalPages: 1 } });
    getAdminVehicleHistory.mockImplementation(async ({ matchState, q }) => {
        const n = q ? { '': 4, matched: 3, unmatched: 1 } : { '': 25, matched: 20, unmatched: 5 };
        return {
            success: true, data: [],
            meta: {
                total: n[matchState || ''],
                facets: {
                    matchState: n,
                    vehicleType: { '': 25, car: 10, motorbike: 9, motorcycle: 6 },
                    cameraName: { '': 25, 'Gate1-1': 25 },
                    zoneId: { '': 25, z1: 25 },
                },
            },
        };
    });
});

test('admin cards show totals across pages, apply filters and reset to page 1', async () => {
    render(<MemoryRouter initialEntries={['/system-admin/anpr']}><ANPRManagement /></MemoryRouter>);
    const all = screen.getByRole('button', { name: 'Tất cả lượt xe' });
    const matched = screen.getByRole('button', { name: 'Khớp dữ liệu' });
    const unknown = screen.getByRole('button', { name: 'Biển lạ', exact: true });
    await within(all).findByText('25', { exact: true });
    expect(matched).toHaveTextContent('20');
    expect(unknown).toHaveTextContent('5');
    expect(all).toHaveAttribute('data-tone', 'blue');
    expect(matched).toHaveAttribute('data-tone', 'success');
    expect(unknown).toHaveAttribute('data-tone', 'danger');
    fireEvent.click(screen.getByRole('button', { name: '2', exact: true }));
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 10 })));
    fireEvent.click(matched);
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10, matchState: 'matched' })));
    expect(matched).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveTextContent('25');
    fireEvent.click(unknown);
    await waitFor(() => expect(getAdminVehicleHistory).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 10, matchState: 'unmatched' })));
    fireEvent.click(unknown);
    expect(all).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByPlaceholderText('Tìm theo biển số hoặc tên chủ xe'), { target: { value: '51A' } });
    await within(all).findByText('4', { exact: true });
    expect(matched).toHaveTextContent('3');
    expect(unknown).toHaveTextContent('1');
    expect(screen.queryByRole('button', { name: /Đăng ký phương tiện/ })).not.toBeInTheDocument();
});

test('mỗi lần tải chỉ một yêu cầu; số cạnh ô lọc lấy từ cùng câu trả lời, xe máy gộp hai mã', async () => {
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    await within(screen.getByRole('button', { name: 'Tất cả lượt xe' })).findByText('25', { exact: true });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)); });
    expect(getAdminVehicleHistory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Tất cả loại xe (25)'));
    expect(await screen.findByText('Xe máy (15)')).toBeInTheDocument();
    expect(screen.getByText('Ô tô (10)')).toBeInTheDocument();
    expect(screen.getByText('Xe buýt (0)')).toBeInTheDocument();
});

test('tự làm mới không chồng lượt, không hiện trạng thái đang tải, lỗi thì giữ số cũ', async () => {
    jest.useFakeTimers();
    try {
        render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
        await act(async () => {});
        const all = screen.getByRole('button', { name: 'Tất cả lượt xe' });
        expect(all).toHaveTextContent('25');
        let fail;
        getAdminVehicleHistory.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
        const before = getAdminVehicleHistory.mock.calls.length;
        await act(async () => { jest.advanceTimersByTime(5000); });
        await act(async () => { jest.advanceTimersByTime(20000); });
        expect(getAdminVehicleHistory).toHaveBeenCalledTimes(before + 1);
        expect(screen.queryByText('Đang tải...')).not.toBeInTheDocument();
        await act(async () => { fail(new Error('mất mạng')); });
        expect(all).toHaveTextContent('25');
    } finally { jest.useRealTimers(); }
});

test('kết quả của bộ lọc cũ về trễ không ghi đè bộ lọc mới', async () => {
    render(<MemoryRouter><ANPRManagement /></MemoryRouter>);
    const all = screen.getByRole('button', { name: 'Tất cả lượt xe' });
    await within(all).findByText('25', { exact: true });
    const pending = {};
    getAdminVehicleHistory.mockImplementation(({ matchState = '' }) => new Promise((resolve) => { pending[matchState] = resolve; }));
    const reply = (plate) => ({ success: true, data: [{ id: plate, plateNumber: plate }], meta: { total: 1 } });
    fireEvent.click(screen.getByRole('button', { name: 'Khớp dữ liệu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Biển lạ', exact: true }));
    await act(async () => { pending.unmatched(reply('BIEN-MOI')); });
    await act(async () => { pending.matched(reply('BIEN-CU')); });
    expect(screen.getByText('BIEN-MOI')).toBeInTheDocument();
    expect(screen.queryByText('BIEN-CU')).not.toBeInTheDocument();
});

test('tab biển lạ cũng tự làm mới lặng lẽ, không chồng lượt', async () => {
    jest.useFakeTimers();
    try {
        getUnknownVehicles.mockResolvedValue({ success: true, data: [], meta: { total: 0 }, stats: { total: 7 } });
        render(<MemoryRouter initialEntries={['/guard/unknown-vehicles']}><ANPRManagement guardMode guardView="unknown" /></MemoryRouter>);
        await act(async () => {});
        expect(screen.getByRole('button', { name: 'Lượt biển lạ' })).toHaveTextContent('7');
        const before = getUnknownVehicles.mock.calls.length;
        getUnknownVehicles.mockImplementation(() => new Promise(() => {}));
        await act(async () => { jest.advanceTimersByTime(5000); });
        await act(async () => { jest.advanceTimersByTime(20000); });
        expect(getUnknownVehicles).toHaveBeenCalledTimes(before + 1);
        expect(screen.getByRole('button', { name: /Làm mới/ })).toBeEnabled();
    } finally { jest.useRealTimers(); }
});
