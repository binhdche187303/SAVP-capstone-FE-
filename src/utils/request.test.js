import { get, post } from './request';
import { TOAST_EVENT } from './toast';

const API = 'http://localhost/api/v1';
const reply = (status, body, type = 'application/json') => ({
    ok: status < 400, status, url: API,
    headers: { get: () => type },
    text: async () => JSON.stringify(body), json: async () => body,
});
const ok = (data) => reply(200, { success: true, data });
const expired = () => reply(401, { success: false, message: 'Unauthorized' });

let toasts; let logouts;
const onToast = (e) => toasts.push(e.detail);
const onLogout = () => { logouts += 1; };

beforeEach(() => {
    toasts = []; logouts = 0;
    localStorage.setItem('accessToken', 'cu');
    localStorage.setItem('refreshToken', 'lam-moi-cu');
    window.addEventListener(TOAST_EVENT, onToast);
    window.addEventListener('auth-expired', onLogout);
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    window.removeEventListener(TOAST_EVENT, onToast);
    window.removeEventListener('auth-expired', onLogout);
    localStorage.clear();
    console.error.mockRestore();
    delete global.fetch;
});

const tokenOf = (config) => config.headers.Authorization;

test('lỗi tải dữ liệu và lỗi thao tác được báo theo hai loại khác nhau', async () => {
    global.fetch = jest.fn(async () => reply(404, { success: false, message: 'Không tìm thấy cuộc họp' }));
    await expect(get('/meetings/1')).rejects.toMatchObject({ status: 404 });
    await expect(post('/meetings', {})).rejects.toMatchObject({ status: 404 });
    expect(toasts.map((t) => [t.message, t.type, t.request, t.load])).toEqual([
        ['Không tìm thấy cuộc họp', 'error', true, true],
        ['Không tìm thấy cuộc họp', 'error', true, false],
    ]);
});

test('yêu cầu đã hủy (rời trang) không báo lỗi', async () => {
    const controller = new AbortController();
    controller.abort();
    global.fetch = jest.fn(async () => { throw new DOMException('aborted', 'AbortError'); });
    await expect(get('/rooms', { signal: controller.signal })).rejects.toBeTruthy();
    global.fetch = jest.fn(async () => ({ ...reply(200, {}, 'image/jpeg'), blob: async () => { throw new DOMException('aborted', 'AbortError'); }, text: async () => { throw new DOMException('aborted', 'AbortError'); } }));
    await expect(get('/rooms/anh', { signal: controller.signal })).rejects.toBeTruthy();
    expect(toasts).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
});

test('gọi lại sau khi làm mới phiên vẫn giữ tùy chọn không báo lỗi', async () => {
    global.fetch = jest.fn(async (url, config) => {
        if (url.endsWith('/auth/refresh')) return ok({ accessToken: 'moi', refreshToken: 'lam-moi-moi' });
        return tokenOf(config) === 'Bearer moi' ? reply(403, { success: false, message: 'Forbidden' }) : expired();
    });
    await Promise.all([1, 2].map((n) => expect(get(`/meetings/${n}/prep`, { skipToast: true })).rejects.toMatchObject({ status: 403 })));
    expect(global.fetch.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(toasts).toEqual([]);
});

test('hết phiên: mọi yêu cầu đang chờ đều kết thúc, chỉ đăng xuất một lần và cùng một câu báo', async () => {
    global.fetch = jest.fn(async () => expired());
    const results = await Promise.allSettled([post('/a', {}), post('/b', {}), post('/c', {})]);
    expect(results.map((r) => r.reason?.error?.code)).toEqual(['AUTH_EXPIRED', 'AUTH_EXPIRED', 'AUTH_EXPIRED']);
    expect(new Set(toasts.map((t) => t.message)).size).toBe(1);
    expect(logouts).toBe(1);
    expect(localStorage.getItem('accessToken')).toBeNull();
}, 10000);

test('thẻ khác vừa làm mới phiên thì dùng phiên đó, không đăng xuất', async () => {
    global.fetch = jest.fn(async (url, config) => {
        if (url.endsWith('/auth/refresh')) {
            setTimeout(() => { localStorage.setItem('accessToken', 'the-khac'); localStorage.setItem('refreshToken', 'lam-moi-the-khac'); }, 150);
            return reply(401, { success: false, error: { code: 'REFRESH_TOKEN_REVOKED' } });
        }
        return tokenOf(config) === 'Bearer the-khac' ? ok('xong') : expired();
    });
    await expect(get('/rooms')).resolves.toMatchObject({ data: 'xong' });
    expect(logouts).toBe(0);
    expect(localStorage.getItem('refreshToken')).toBe('lam-moi-the-khac');
});

test('thẻ khác đã làm mới xong trước đó thì gọi lại luôn, không làm mới lần nữa', async () => {
    global.fetch = jest.fn(async (url, config) => {
        if (url.endsWith('/auth/refresh')) return ok({ accessToken: 'x', refreshToken: 'y' });
        if (tokenOf(config) === 'Bearer cu') { localStorage.setItem('accessToken', 'the-khac'); return expired(); }
        return ok('xong');
    });
    await expect(get('/rooms')).resolves.toMatchObject({ data: 'xong' });
    expect(global.fetch.mock.calls.some(([url]) => url.endsWith('/auth/refresh'))).toBe(false);
});

test.each([['mất mạng', () => { throw new TypeError('Failed to fetch'); }], ['máy chủ đang khởi động lại', async () => ({ ...reply(502, {}), json: async () => { throw new SyntaxError('html'); } })]])(
    'làm mới phiên thất bại do %s thì không đăng xuất', async (_, refresh) => {
        global.fetch = jest.fn(async (url) => (url.endsWith('/auth/refresh') ? refresh() : expired()));
        await expect(get('/rooms')).rejects.toMatchObject({ error: { code: 'CONNECTION_ERROR' } });
        expect(logouts).toBe(0);
        expect(localStorage.getItem('refreshToken')).toBe('lam-moi-cu');
    });

test.each([
    [404, 'Room not found.', 'Không tìm thấy phòng họp.'],
    [404, 'Attendance record not found', 'Không tìm thấy lượt điểm danh.'],
    [404, 'Camera device not found.', 'Không tìm thấy camera.'],
    [404, 'Recording config not found for this meeting.', 'Không tìm thấy dữ liệu yêu cầu.'],
    [403, 'You can only view your own snapshot', 'Bạn không có quyền xem dữ liệu này.'],
    [403, 'Room is outside your scope', 'Bạn không có quyền xem dữ liệu này.'],
    [409, 'Device code already exists in the system.', 'Mã thiết bị này đã có trong hệ thống.'],
    [400, 'Date range exceeds maximum of 366 days', 'Khoảng thời gian đã chọn quá dài. Vui lòng chọn ngắn hơn.'],
    [400, 'departmentId must be a valid UUID v4', 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.'],
    [400, 'No updatable fields were provided.', 'Chưa có thay đổi nào để lưu.'],
])('lỗi %i tiếng Anh "%s" hiện bằng tiếng Việt', async (status, message, shown) => {
    global.fetch = jest.fn(async () => reply(status, { success: false, message }));
    await expect(get('/x')).rejects.toMatchObject({ error: { message: shown } });
    expect(toasts.map((t) => t.message)).toEqual([shown]);
});

test('câu tiếng Việt của máy chủ giữ nguyên, kể cả khi có lẫn chữ tiếng Anh', async () => {
    for (const message of ['Tên "Room not found" đã được dùng', 'Mã phòng phải là số']) {
        global.fetch = jest.fn(async () => reply(400, { success: false, message }));
        await expect(get('/x')).rejects.toMatchObject({ error: { message } });
    }
});

test('lỗi luôn kèm lý do ở err.message để trang nào cũng hiện đúng câu của máy chủ', async () => {
    global.fetch = jest.fn(async () => reply(409, { success: false, message: 'Biển số này đã được đăng ký' }));
    await expect(post('/x', {})).rejects.toMatchObject({ message: 'Biển số này đã được đăng ký', error: { message: 'Biển số này đã được đăng ký' } });
    global.fetch = jest.fn(async () => { throw new TypeError('Failed to fetch'); });
    await expect(get('/x')).rejects.toMatchObject({ message: expect.stringContaining('Không thể kết nối đến máy chủ') });
});
