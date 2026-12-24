import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../i18n';
import en from '../../i18n/en';
import auto from '../../i18n/en.auto.json';
import { createDomTranslator, createTranslator } from '../../i18n/domTranslator';
import { createKiosk, listKiosks, listKioskScans, updateKiosk, renewKiosk, revokeKiosk, removeKiosk } from '../../service/attendanceKioskService';
import { getRooms } from '../../service/businessAdminServices';
import AttendanceKiosks from './AttendanceKiosks';

jest.mock('../../service/attendanceKioskService', () => ({
    listKiosks: jest.fn(), createKiosk: jest.fn(), updateKiosk: jest.fn(), renewKiosk: jest.fn(), revokeKiosk: jest.fn(), removeKiosk: jest.fn(), listKioskScans: jest.fn(),
    kioskScanPhotoPath: (id) => `/anh/${id}`,
}));
jest.mock('../../service/businessAdminServices', () => ({ getRooms: jest.fn() }));
jest.mock('../../hooks/useAuthImage', () => (path) => ({ src: path && `blob:${path}`, loading: false, error: null }));
jest.mock('../../components/common/ResponsiveTable', () => ({ children }) => <table>{children}</table>);
jest.mock('../../components/common/SearchSelect', () => ({ id, value, options, onChange }) => (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}><option value="" />{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
));

const NOW = '2026-12-24T03:00:00Z'; // 10:00
const ok = (data, meta) => ({ success: true, data, meta });
const kiosk = (over) => ({ id: 'k1', name: 'Máy số 1', roomId: 'r1', roomName: 'A101', paired: true, lastSeenAt: '2026-12-24T02:59:00Z', createdAt: '2026-12-20T01:00:00Z', revokedAt: null, note: null, ...over });
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
const show = async () => { render(<MemoryRouter initialEntries={['/system-admin/attendance-kiosks']}><AttendanceKiosks /></MemoryRouter>); await flush(); };
const click = async (name, box = screen) => { fireEvent.click(box.getByRole('button', { name })); await flush(); };

beforeEach(() => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(new Date(NOW));
    [listKiosks, createKiosk, updateKiosk, renewKiosk, revokeKiosk, removeKiosk, listKioskScans, getRooms].forEach((f) => f.mockReset());
    listKiosks.mockResolvedValue(ok([kiosk()]));
    getRooms.mockImplementation(({ page }) => Promise.resolve(ok(page === 1 ? [{ roomId: 'r1', roomName: 'A101' }] : [{ roomId: 'r2', roomName: 'A102' }], { totalPages: 2 })));
    [updateKiosk, revokeKiosk, removeKiosk].forEach((f) => f.mockResolvedValue(ok(null)));
    renewKiosk.mockResolvedValue(ok({ token: 'chuoi-moi' }));
});
afterEach(() => jest.useRealTimers());

test.each([
    [{}, 'Đang hoạt động'],
    [{ lastSeenAt: '2026-12-24T01:30:00Z' }, 'Tắt từ 08:30 24/12'],
    [{ paired: false, lastSeenAt: null }, 'Chưa mở trên máy nào'],
    [{ revokedAt: NOW }, 'Đã thu hồi'],
])('trạng thái máy %j → %s', async (over, text) => {
    listKiosks.mockResolvedValue(ok([kiosk(over)]));
    await show();
    expect(screen.getByText(text)).toBeInTheDocument();
    if (over.revokedAt) expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull();
});

test('phòng của máy đã bị xóa → nhắc chọn lại', async () => {
    listKiosks.mockResolvedValue(ok([kiosk({ roomId: null, roomName: null })]));
    await show();
    expect(screen.getByText('Chưa gắn phòng')).toBeInTheDocument();
});

test('tạo máy: chọn được phòng ở mọi trang danh sách, link hiện một lần', async () => {
    listKiosks.mockResolvedValue(ok([]));
    createKiosk.mockResolvedValue(ok({ id: 'k2', name: 'Máy 2', roomName: 'A102', token: 'chuoi-link' }));
    await show();
    expect(screen.getByText('Chưa có máy nào')).toBeInTheDocument();
    await click('Thêm máy');
    const box = within(screen.getByRole('dialog'));
    expect(box.getByRole('button', { name: 'Tạo link' })).toBeDisabled();
    fireEvent.change(box.getByLabelText('Tên máy'), { target: { value: ' Máy 2 ' } });
    expect(box.getByLabelText('Tên máy')).toHaveAttribute('placeholder', 'Ví dụ: C43AT phòng họp A107');
    fireEvent.change(box.getByLabelText('Phòng đặt máy'), { target: { value: 'r2' } });
    fireEvent.change(box.getByLabelText('Ghi chú (không bắt buộc)'), { target: { value: ' Webcam C930e ' } });
    await click('Tạo link', box);
    expect(createKiosk).toHaveBeenCalledWith({ name: 'Máy 2', roomId: 'r2', note: 'Webcam C930e' });
    expect(screen.getByLabelText('Link của Máy 2')).toHaveValue(`${window.location.origin}/kiosk/chuoi-link`);
    // Bản để gõ tay trên máy: không có https://.
    expect(screen.getByText(`${window.location.host}/kiosk/chuoi-link`)).toBeInTheDocument();
    await click('Đóng', within(screen.getByRole('dialog')));
    expect(screen.queryByLabelText('Link của Máy 2')).toBeNull();
});

test('tạo lỗi → giữ hộp và dữ liệu đã nhập, báo lý do', async () => {
    createKiosk.mockRejectedValue({ error: { message: 'Phòng không tồn tại hoặc đã ngừng sử dụng' } });
    await show();
    await click('Thêm máy');
    fireEvent.change(screen.getByLabelText('Tên máy'), { target: { value: 'Máy 2' } });
    fireEvent.change(screen.getByLabelText('Phòng đặt máy'), { target: { value: 'r1' } });
    await click('Tạo link');
    expect(screen.getByRole('alert')).toHaveTextContent('Phòng không tồn tại hoặc đã ngừng sử dụng');
    expect(screen.getByLabelText('Tên máy')).toHaveValue('Máy 2');
});

test('sửa tên, phòng, ghi chú: điền sẵn dữ liệu cũ, không phải mở lại link', async () => {
    listKiosks.mockResolvedValue(ok([kiosk({ note: 'Treo cạnh cửa\nPhụ trách: An' })]));
    await show();
    expect(screen.getByText('Treo cạnh cửa')).toBeInTheDocument();
    expect(screen.getByText('Phụ trách: An')).toBeInTheDocument();
    await click('Sửa');
    expect(screen.getByLabelText('Tên máy')).toHaveValue('Máy số 1');
    expect(screen.getByLabelText('Phòng đặt máy')).toHaveValue('r1');
    expect(screen.getByLabelText('Ghi chú (không bắt buộc)')).toHaveValue('Treo cạnh cửa\nPhụ trách: An');
    fireEvent.change(screen.getByLabelText('Tên máy'), { target: { value: ' ' } });
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Tên máy'), { target: { value: 'C43AT ' } });
    fireEvent.change(screen.getByLabelText('Phòng đặt máy'), { target: { value: 'r2' } });
    fireEvent.change(screen.getByLabelText('Ghi chú (không bắt buộc)'), { target: { value: '' } });
    await click('Lưu');
    expect(updateKiosk).toHaveBeenCalledWith('k1', { name: 'C43AT', roomId: 'r2', note: '' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listKiosks).toHaveBeenCalledTimes(2);
});

test('tạo lại link phải xác nhận, rồi hiện link mới', async () => {
    await show();
    await click('Tạo lại link');
    expect(renewKiosk).not.toHaveBeenCalled();
    expect(screen.getByText('Tạo lại link cho Máy số 1? Link và máy đang dùng sẽ ngừng hoạt động ngay.')).toBeInTheDocument();
    await click('Tạo lại');
    expect(renewKiosk).toHaveBeenCalledWith('k1');
    expect(screen.getByLabelText('Link của Máy số 1')).toHaveValue(`${window.location.origin}/kiosk/chuoi-moi`);
});

test('thu hồi phải xác nhận', async () => {
    await show();
    await click('Thu hồi');
    expect(revokeKiosk).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Thu hồi' }).pop());
    await flush();
    expect(revokeKiosk).toHaveBeenCalledWith('k1');
});

test.each([[{}], [{ revokedAt: NOW }]])('xóa máy phải xác nhận, máy đã thu hồi cũng xóa được %j', async (over) => {
    listKiosks.mockResolvedValue(ok([kiosk(over)]));
    await show();
    await click('Xóa');
    expect(removeKiosk).not.toHaveBeenCalled();
    expect(screen.getByText('Xóa Máy số 1 khỏi danh sách? Máy ngừng hoạt động ngay. Lịch sử điểm danh và ảnh đã quét vẫn được giữ.')).toBeInTheDocument();
    listKiosks.mockResolvedValue(ok([]));
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa' }).pop());
    await flush();
    expect(removeKiosk).toHaveBeenCalledWith('k1');
    expect(revokeKiosk).not.toHaveBeenCalled();
    expect(screen.getByText('Chưa có máy nào')).toBeInTheDocument();
});

test('xem lượt quét theo ngày, kèm ảnh', async () => {
    listKioskScans.mockResolvedValue(ok([
        { id: 's1', scannedAt: '2026-12-24T01:05:00Z', fullName: 'Nguyễn An', meetingTitle: 'Họp giao ban', score: 0.823, hasPhoto: true },
        { id: 's2', scannedAt: '2026-12-24T01:04:00Z', fullName: 'Trần Bình', meetingTitle: 'Họp giao ban', score: 0.7, hasPhoto: false },
    ]));
    await show();
    await click('Lượt quét');
    expect(listKioskScans).toHaveBeenCalledWith('k1', '2026-12-24');
    const dialog = screen.getByRole('dialog', { name: 'Lượt quét' });
    expect(within(dialog).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Họ tên', 'Cuộc họp', 'Thời gian', 'Độ khớp']);
    const row = within(dialog).getByRole('row', { name: /Nguyễn An/ });
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Nguyễn An', 'Họp giao ban', '08:05', '82.3%']);
    expect(within(row).getByAltText('Ảnh lúc quét của Nguyễn An')).toHaveAttribute('src', 'blob:/anh/s1');
    expect(screen.getByText('Ảnh đã xóa')).toBeInTheDocument();
    listKioskScans.mockResolvedValue(ok([]));
    fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-12-23' } });
    await flush();
    expect(listKioskScans).toHaveBeenLastCalledWith('k1', '2026-12-23');
    expect(screen.getByText('Không có lượt điểm danh nào')).toBeInTheDocument();
});

test('bấm ảnh để mở to, xem tiếp ảnh sau; bỏ qua lượt đã xóa ảnh', async () => {
    const scan = (id, fullName, hasPhoto = true) => ({ id, fullName, hasPhoto, scannedAt: '2026-12-24T01:05:00Z', meetingTitle: 'Họp giao ban', score: 0.9 });
    listKioskScans.mockResolvedValue(ok([scan('s1', 'Nguyễn An'), scan('s2', 'Trần Bình', false), scan('s3', 'Lê Chi')]));
    await show();
    await click('Lượt quét');
    await click('Ảnh lúc quét của Nguyễn An');
    const big = () => screen.getByAltText('Ảnh đối tượng').getAttribute('src');
    const who = () => screen.getByText('Họ tên', { selector: 'dt' }).nextSibling.textContent;
    expect([big(), who()]).toEqual(['blob:/ivss/device-events/s1/snapshot', 'Nguyễn An']);
    fireEvent.click(screen.getByTitle('Ảnh tiếp theo')); await flush();
    expect([big(), who()]).toEqual(['blob:/ivss/device-events/s3/snapshot', 'Lê Chi']);
    fireEvent.click(screen.getByTitle('Đóng')); await flush();
    expect(screen.queryByAltText('Ảnh đối tượng')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Lượt quét' })).toBeInTheDocument();
});

test('ngày đông người: chia trang, chỉ tải ảnh của trang đang xem', async () => {
    listKioskScans.mockResolvedValue(ok(Array.from({ length: 45 }, (_, i) => ({ id: `s${i}`, scannedAt: NOW, fullName: `Người ${i}`, meetingTitle: 'Họp', score: 0.9, hasPhoto: true }))));
    await show();
    await click('Lượt quét');
    expect(screen.getAllByAltText(/^Ảnh lúc quét của/)).toHaveLength(20);
});

test('tiếng Anh: hết chữ tiếng Việt, tên riêng giữ nguyên', async () => {
    await act(async () => { await i18n.changeLanguage('en'); });
    const dom = createDomTranslator(createTranslator({ statics: { ...auto.statics, ...en }, templates: auto.templates }), document.body);
    dom.start();
    const leftover = () => {
        const attrs = [...document.body.querySelectorAll('*')].flatMap((e) => ['placeholder', 'title', 'aria-label', 'alt'].map((a) => e.getAttribute(a) || ''));
        return [...attrs, document.body.textContent].map((s) => s.replace(/Máy số 1|Nguyễn An|Họp giao ban/g, '')).filter((s) => /[à-ỹÀ-ỸđĐ]/.test(s));
    };
    try {
        listKiosks.mockResolvedValue(ok([kiosk(), kiosk({ id: 'k2', lastSeenAt: '2026-12-24T01:30:00Z', roomName: null }), kiosk({ id: 'k3', paired: false, lastSeenAt: null }), kiosk({ id: 'k4', revokedAt: NOW })]));
        listKioskScans.mockResolvedValue(ok([{ id: 's1', scannedAt: NOW, fullName: 'Nguyễn An', meetingTitle: 'Họp giao ban', score: 0.8, hasPhoto: true }, { id: 's2', scannedAt: NOW, fullName: 'Nguyễn An', meetingTitle: 'Họp giao ban', score: 0.8, hasPhoto: false }]));
        await show();
        expect(leftover()).toEqual([]);
        fireEvent.click(screen.getAllByRole('button', { name: 'Scans' })[0]); await flush();
        expect(leftover()).toEqual([]);
        await click('Scan photo of Nguyễn An');
        expect(leftover()).toEqual([]);
        fireEvent.click(screen.getByTitle('Close')); await flush();
        await click('Close');
        fireEvent.click(screen.getAllByRole('button', { name: 'New link' })[0]); await flush();
        expect(leftover()).toEqual([]);
        fireEvent.click(screen.getByRole('button', { name: 'Regenerate' })); await flush();
        expect(leftover()).toEqual([]);
        await click('Close');
        await click('Add kiosk');
        expect(leftover()).toEqual([]);
        await click('Close');
        fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]); await flush();
        expect(leftover()).toEqual([]);
        await click('Close');
        fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]); await flush();
        expect(leftover()).toEqual([]);
    } finally {
        dom.stop();
        await act(async () => { await i18n.changeLanguage('vi'); });
    }
});
