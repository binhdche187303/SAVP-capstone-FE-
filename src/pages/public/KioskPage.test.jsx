import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '../../i18n';
import en from '../../i18n/en';
import auto from '../../i18n/en.auto.json';
import { createDomTranslator, createTranslator } from '../../i18n/domTranslator';
import useFaceTrigger from '../../hooks/useFaceTrigger';
import { getKioskState, scanKioskFace } from '../../service/attendanceKioskService';
import { clearAppStorage } from '../../utils/request';
import KioskPage from './KioskPage';

jest.mock('../../service/attendanceKioskService', () => ({ getKioskState: jest.fn(), scanKioskFace: jest.fn() }));
jest.mock('../../hooks/useFaceTrigger', () => jest.fn());

const NOW = '2026-12-24T01:10:00Z'; // 08:10
const meeting = (over) => ({ id: 'm1', title: 'Họp giao ban', hostName: 'Nguyễn An', startTime: '2026-12-24T01:00:00Z', endTime: '2026-12-24T02:00:00Z', actualEndTime: null, arrived: 3, total: 9, ...over });
const chieu = meeting({ id: 'm2', title: 'Họp khoa', startTime: '2026-12-24T07:00:00Z', endTime: '2026-12-24T08:00:00Z', arrived: 0 });
const state = (over) => ({ success: true, data: { roomName: 'Phòng A101', now: NOW, openMeetingIds: ['m1'], meetings: [meeting(), chieu], ...over } });
const fail = (code) => ({ success: false, error: { code, message: 'x' } });
const flush = (ms = 0) => act(async () => { for (let i = 0; i <= ms; i += 250) { if (i) jest.advanceTimersByTime(250); for (let k = 0; k < 6; k++) await Promise.resolve(); } });
const show = async () => {
    const view = render(<MemoryRouter initialEntries={['/kiosk/chuoi-link']}><Routes><Route path="/kiosk/:token" element={<KioskPage />} /></Routes></MemoryRouter>);
    await flush();
    return view;
};
const trigger = () => useFaceTrigger.mock.calls[useFaceTrigger.mock.calls.length - 1][0];
let scanned; // kết quả onFace trả cho bộ dò: true = đã xong người này
const scan = async () => { scanned = undefined; await act(async () => { trigger().onFace(new Blob(['x'])).then((v) => { scanned = v; }); for (let k = 0; k < 6; k++) await Promise.resolve(); }); };
let track, getUserMedia;

beforeEach(() => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(new Date(NOW));
    localStorage.clear();
    Object.defineProperty(window, 'crypto', { configurable: true, value: require('crypto').webcrypto });
    getKioskState.mockReset(); scanKioskFace.mockReset();
    getKioskState.mockResolvedValue(state());
    useFaceTrigger.mockReturnValue({ hint: 'no_face' });
    track = { stop: jest.fn(), onended: null };
    getUserMedia = jest.fn(() => Promise.resolve({ getTracks: () => [track], getVideoTracks: () => [track] }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

test('hiện phòng, cuộc đang nhận điểm danh, lịch còn lại và bật webcam 1080p', async () => {
    await show();
    expect(screen.getByText('Phòng A101')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
    expect(screen.getByText('3/9')).toBeInTheDocument();
    expect(screen.getByText('Cuộc họp tiếp theo').closest('section')).toHaveTextContent('14:00 đến 15:00');
    expect(screen.getByText('14:00 đến 15:00')).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: false, video: expect.objectContaining({ width: { ideal: 1920 }, height: { ideal: 1080 } }) });
    expect(trigger().active).toBe(true);
});

test('khóa máy: tạo một lần, dùng lại sau khi tải lại trang và sau khi đăng xuất tài khoản', async () => {
    const first = await show();
    const auth = getKioskState.mock.calls[0][0];
    expect(auth).toMatch(/^chuoi-link\.[A-Za-z0-9_-]{43}$/);
    first.unmount();
    clearAppStorage();
    await show();
    expect(getKioskState.mock.calls.pop()[0]).toBe(auth);
});

test('trình duyệt chặn lưu dữ liệu → báo rõ, không gắn link', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('chặn'); });
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent('Trình duyệt đang chặn lưu dữ liệu');
    expect(getKioskState).not.toHaveBeenCalled();
});

test.each([
    [{ outcome: 'checked_in', name: 'Trần Bình', at: NOW, lateMinutes: 0 }, ['Đã điểm danh thành công', 'Trần Bình', '08:10']],
    [{ outcome: 'checked_in', name: 'Trần Bình', at: NOW, lateMinutes: 10 }, ['Đã điểm danh thành công', 'Trễ 10 phút']],
    [{ outcome: 'already', name: 'Trần Bình', at: '2026-12-24T00:55:00Z' }, ['Bạn đã điểm danh lúc 07:55', 'Trần Bình']],
    [{ outcome: 'already', name: 'Trần Bình', at: null }, ['Bạn đã điểm danh', 'Trần Bình']],
    [{ outcome: 'locked' }, ['Điểm danh của bạn đã được chốt', 'Hãy hỏi chủ trì']],
    [{ outcome: 'not_invited' }, ['Bạn không có trong danh sách cuộc họp này']],
    [{ outcome: 'unknown' }, ['Chưa nhận ra bạn', 'Đứng gần hơn, nhìn thẳng. Nếu chưa đăng ký khuôn mặt, hãy báo chủ trì']],
])('kết quả %j', async (data, texts) => {
    await show();
    scanKioskFace.mockResolvedValue({ success: true, data });
    await scan();
    const box = screen.getByRole('status');
    texts.forEach((s) => expect(box).toHaveTextContent(s));
    // Chưa nhận ra thì đợi hết lời báo rồi cho quét lại; các trường hợp khác mời người tiếp theo ngay.
    const retry = data.outcome === 'unknown';
    expect(scanned).toBe(retry ? undefined : true);
    expect(trigger().active).toBe(true);
    await flush(3000);
    expect(box).not.toHaveTextContent(texts[0]);
    expect(scanned).toBe(!retry);
});

test('điểm danh xong thì số người đã đến cập nhật ngay, không đợi lượt hỏi sau', async () => {
    await show();
    scanKioskFace.mockResolvedValue({ success: true, data: { outcome: 'checked_in', name: 'A', at: NOW, lateMinutes: 0 } });
    getKioskState.mockResolvedValue(state({ meetings: [meeting({ arrived: 4 })] }));
    await scan(); await flush();
    expect(screen.getByText('4/9')).toBeInTheDocument();
});

test('lịch tự nhảy: hết giờ thì tắt webcam, tới cuộc sau thì bật lại', async () => {
    await show();
    getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [chieu] }));
    await flush(15000);
    expect(track.stop).toHaveBeenCalled();
    expect(trigger().active).toBe(false);
    expect(screen.getByText('Máy nhận điểm danh từ 30 phút trước giờ họp')).toBeInTheDocument();
    getKioskState.mockResolvedValue(state({ openMeetingIds: ['m2'], meetings: [chieu] }));
    await flush(15000);
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: 'Họp khoa' })).toBeInTheDocument();
});

describe('chế độ nghỉ', () => {
    const MINUTE = 60000;
    const sleeping = () => screen.queryByRole('button', { name: 'Chạm để bật sáng màn hình' });
    const see = async (hint) => { useFaceTrigger.mockReturnValue({ hint }); await flush(15000); };

    test('không có họp: 1 phút thì tối, chạm vào thì sáng, tới giờ nhận điểm danh thì tự sáng', async () => {
        getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [chieu] }));
        await show();
        await flush(MINUTE - 1000);
        expect(sleeping()).toBeNull();
        await flush(1000);
        expect(sleeping()).toHaveTextContent('Phòng A101');
        expect(sleeping()).toHaveTextContent('14:00');
        fireEvent.click(sleeping());
        expect(sleeping()).toBeNull();
        await flush(MINUTE);
        expect(sleeping()).toBeInTheDocument();
        getKioskState.mockResolvedValue(state({ openMeetingIds: ['m2'], meetings: [chieu] }));
        await flush(15000);
        expect(sleeping()).toBeNull();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    test('đang họp: 5 phút không ai tới gần thì tối nhưng vẫn dò; có người tới gần thì sáng ngay', async () => {
        await show();
        await flush(4 * MINUTE);
        expect(sleeping()).toBeNull();
        await flush(MINUTE);
        expect(sleeping()).toHaveTextContent('Đứng trước màn hình để điểm danh');
        expect(track.stop).not.toHaveBeenCalled();
        expect(trigger().active).toBe(true);
        await see('too_far'); // người ngồi họp ở xa không làm sáng màn hình
        expect(sleeping()).toBeInTheDocument();
        await see('hold');
        expect(sleeping()).toBeNull();
        await flush(6 * MINUTE);
        expect(sleeping()).toBeNull();
    });

    test('webcam hỏng hay mất kết nối thì luôn sáng để người ta thấy lời báo', async () => {
        getUserMedia.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotFoundError' }));
        await show();
        await flush(6 * MINUTE);
        expect(sleeping()).toBeNull();
        expect(screen.getByRole('alert')).toHaveTextContent('Không thấy webcam');
        getKioskState.mockRejectedValue(new Error('mạng'));
        await flush(6 * MINUTE);
        expect(sleeping()).toBeNull();
    });
});

describe('toàn màn hình', () => {
    let element;
    const change = (el) => act(async () => { element = el; document.dispatchEvent(new Event('fullscreenchange')); });
    beforeEach(() => {
        element = null;
        Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element });
        document.documentElement.requestFullscreen = jest.fn(() => Promise.resolve());
        document.exitFullscreen = jest.fn(() => Promise.resolve());
    });
    afterEach(() => {
        delete document.fullscreenEnabled;
        delete document.fullscreenElement;
        delete document.documentElement.requestFullscreen;
        delete document.exitFullscreen;
    });

    test('một nút chỉ có biểu tượng: bấm để mở, bấm lại để thoát (thiết bị không có phím F11)', async () => {
        await show();
        const button = screen.getByRole('button', { name: 'Toàn màn hình' });
        expect(button).toHaveTextContent(/^$/);
        fireEvent.click(button);
        expect(document.documentElement.requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
        await change(document.documentElement);
        const exit = screen.getByRole('button', { name: 'Thoát toàn màn hình' });
        expect(exit).toHaveTextContent(/^$/);
        fireEvent.click(exit);
        expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
        await change(null);
        expect(screen.getByRole('button', { name: 'Toàn màn hình' })).toBeInTheDocument();
    });

    test('liên kết bị thu hồi khi đang toàn màn hình thì vẫn thoát được', async () => {
        element = document.documentElement;
        getKioskState.mockRejectedValue(fail('KIOSK_INVALID'));
        await show();
        fireEvent.click(screen.getByRole('button', { name: 'Thoát toàn màn hình' }));
        expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    });

    test('trình duyệt không cho toàn màn hình thì không hiện nút', async () => {
        Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
        await show();
        expect(screen.queryByRole('button', { name: 'Toàn màn hình' })).toBeNull();
    });

    test('bật quá 12 giờ: chỉ tự tải lại khi không ở toàn màn hình (tải lại sẽ làm mất toàn màn hình)', async () => {
        const reload = jest.fn();
        const { location } = window;
        delete window.location;
        window.location = { ...location, reload };
        try {
            getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [] }));
            await show();
            await change(document.documentElement);
            jest.setSystemTime(new Date(new Date(NOW).getTime() + 13 * 3600 * 1000));
            await flush(15000);
            expect(reload).not.toHaveBeenCalled();
            await change(null);
            await flush(15000);
            expect(reload).toHaveBeenCalled();
        } finally { window.location = location; }
    });
});

test('hôm nay không có họp', async () => {
    getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [] }));
    await show();
    expect(screen.getByText('Hôm nay phòng không còn cuộc họp nào')).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
});

test('cuộc họp tiếp theo: một cuộc gần nhất, chỉ ghi giờ, không để lộ tên và chủ trì cho người đi ngang', async () => {
    const toi = meeting({ id: 'm3', title: 'Họp chi bộ', hostName: 'Trần Bình', startTime: '2026-12-24T09:00:00Z', endTime: '2026-12-24T10:00:00Z', arrived: 0 });
    getKioskState.mockResolvedValue(state({ meetings: [meeting(), chieu, toi] }));
    const { container } = await show();
    const tiepTheo = screen.getByText('Cuộc họp tiếp theo').closest('section');
    expect(tiepTheo).toHaveTextContent('14:00 đến 15:00');
    expect(tiepTheo).not.toHaveTextContent('16:00');
    expect(container).not.toHaveTextContent(/Họp khoa|Họp chi bộ|Trần Bình/);
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
});

describe('cuộc họp không điểm danh', () => {
    const LY_DO = 'Cuộc họp này không điểm danh vì chưa có danh sách người dự';
    const tat = { attendanceEnabled: false, arrived: 0, total: 0 };

    test('đang diễn ra: ghi "Đang họp" kèm lý do không quét, không gọi là cuộc họp tiếp theo', async () => {
        getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [meeting({ ...tat, status: 'in_progress' }), chieu] }));
        await show();
        expect(screen.getByRole('heading', { name: 'Họp giao ban' }).closest('section')).toHaveTextContent('Đang họp');
        expect(screen.getByText(LY_DO)).toBeInTheDocument();
        const tiepTheo = screen.getByText('Cuộc họp tiếp theo').closest('section');
        expect(tiepTheo).toHaveTextContent('14:00 đến 15:00');
        expect(tiepTheo).not.toHaveTextContent('08:00');
        expect(screen.queryByText('Máy nhận điểm danh từ 30 phút trước giờ họp')).not.toBeInTheDocument();
        expect(getUserMedia).not.toHaveBeenCalled();
    });

    test('có danh sách nhưng người đặt lịch tắt điểm danh thì nói đúng như vậy', async () => {
        getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [meeting({ ...tat, total: 9 })] }));
        await show();
        expect(screen.getByText('Cuộc họp này không bật điểm danh')).toBeInTheDocument();
        expect(screen.queryByText(LY_DO)).not.toBeInTheDocument();
    });

    test('sắp họp: ghi "Không điểm danh" ngay trong lịch và không hứa mở máy trước 30 phút', async () => {
        getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [{ ...chieu, ...tat }] }));
        await show();
        expect(screen.getByText('Cuộc họp tiếp theo').closest('section')).toHaveTextContent('Không điểm danh');
        expect(screen.getByText('Hôm nay không còn cuộc họp nào cần điểm danh')).toBeInTheDocument();
        expect(screen.queryByText('Máy nhận điểm danh từ 30 phút trước giờ họp')).not.toBeInTheDocument();
    });

    test('đang nhận điểm danh cuộc này mà phòng có thêm cuộc không điểm danh thì vẫn quét bình thường', async () => {
        getKioskState.mockResolvedValue(state({ meetings: [meeting(), meeting({ ...tat, id: 'm3', title: 'Tập huấn' })] }));
        await show();
        expect(screen.getByText('Đang nhận điểm danh').closest('section')).toHaveTextContent('Họp giao ban');
        expect(screen.getByRole('heading', { name: 'Tập huấn' }).closest('section')).toHaveTextContent('Đang họp');
        expect(trigger().active).toBe(true);
    });

    test('chủ trì kết thúc sớm thì không còn trong lịch', async () => {
        getKioskState.mockResolvedValue(state({ openMeetingIds: [], meetings: [meeting({ status: 'completed' })] }));
        await show();
        expect(screen.queryByText('Họp giao ban')).not.toBeInTheDocument();
        expect(screen.getByText('Hôm nay phòng không còn cuộc họp nào')).toBeInTheDocument();
    });
});

test('máy chưa gắn phòng', async () => {
    getKioskState.mockResolvedValue(state({ roomName: null, openMeetingIds: [], meetings: [] }));
    await show();
    expect(screen.getByText('Máy chưa được gắn phòng')).toBeInTheDocument();
    expect(screen.getByText('Hãy báo quản trị chọn phòng cho máy này')).toBeInTheDocument();
    expect(screen.queryByText('Hôm nay phòng không còn cuộc họp nào')).not.toBeInTheDocument();
});

test('mất mạng: giữ lịch, không nhận quét, có mạng lại thì tự chạy', async () => {
    await show();
    getKioskState.mockRejectedValue(fail('CONNECTION_ERROR'));
    await flush(15000);
    expect(screen.getByText('Mất kết nối, đang thử lại')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
    expect(trigger().active).toBe(false);
    getKioskState.mockResolvedValue(state());
    await flush(15000);
    expect(screen.queryByText('Mất kết nối, đang thử lại')).not.toBeInTheDocument();
    expect(trigger().active).toBe(true);
});

test('máy chủ treo không trả lời: sau 10 giây coi như mất kết nối', async () => {
    await show();
    getKioskState.mockImplementation((_a, signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(fail('CONNECTION_ERROR')))));
    await flush(26000);
    expect(screen.getByText('Mất kết nối, đang thử lại')).toBeInTheDocument();
});

test('HGVision lỗi → báo chủ trì điểm danh giúp, rồi nhận quét tiếp', async () => {
    await show();
    scanKioskFace.mockRejectedValue(fail('KIOSK_RECOGNITION_DOWN'));
    await scan();
    expect(screen.getByRole('status')).toHaveTextContent('Máy chủ nhận diện đang lỗi. Hãy báo chủ trì điểm danh giúp');
    expect(scanned).toBeUndefined();
    await flush(3000);
    expect(scanned).toBe(false);
});

test('người sau quét khi lời báo của người trước còn hiện: lời báo mới đủ 3 giây', async () => {
    await show();
    scanKioskFace.mockResolvedValue({ success: true, data: { outcome: 'checked_in', name: 'Trần Bình', at: NOW, lateMinutes: 0 } });
    await scan(); await flush(2000);
    scanKioskFace.mockResolvedValue({ success: true, data: { outcome: 'checked_in', name: 'Lê Chi', at: NOW, lateMinutes: 0 } });
    await scan(); await flush(2000);
    expect(screen.getByRole('status')).toHaveTextContent('Lê Chi');
    await flush(1000);
    expect(screen.getByRole('status')).not.toHaveTextContent('Lê Chi');
});

test.each([
    ['KIOSK_OTHER_DEVICE', 'Link này đã dùng cho máy khác. Hãy nhờ quản trị hệ thống tạo lại link'],
    ['KIOSK_INVALID', 'Link máy điểm danh không hợp lệ hoặc đã bị thu hồi'],
])('%s giữa chừng → dừng hẳn, tắt webcam', async (code, text) => {
    await show();
    getKioskState.mockRejectedValue(fail(code));
    await flush(15000);
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(track.stop).toHaveBeenCalled();
    const calls = getKioskState.mock.calls.length;
    await flush(30000);
    expect(getKioskState.mock.calls.length).toBe(calls);
});

test('rút webcam giữa chừng → báo rõ, cắm lại là tự chạy', async () => {
    await show();
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotFoundError' }));
    await act(async () => track.onended());
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Không thấy webcam. Kiểm tra dây cắm');
    expect(trigger().active).toBe(false);
    await flush(5000);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(trigger().active).toBe(true);
});

test('chưa cho phép camera → chỉ cách mở', async () => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa cho phép dùng camera');
});

test('mở bằng http (trình duyệt không cho dùng camera) → báo rõ', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent('Trình duyệt này không mở được camera');
});

test('tiếng Anh: hết chữ tiếng Việt, tên riêng giữ nguyên', async () => {
    await act(async () => { await i18n.changeLanguage('en'); });
    const dict = createTranslator({ statics: { ...auto.statics, ...en }, templates: auto.templates });
    const dom = createDomTranslator(dict, document.body);
    dom.start();
    const VI = /[à-ỹÀ-ỸđĐ]/;
    const leftover = () => document.body.textContent.replace(/Phòng A101|Họp giao ban|Họp khoa|Nguyễn An|Trần Bình|Tiếng Việt/g, '').match(VI);
    try {
        await show();
        expect(leftover()).toBeNull();
        for (const data of [
            { outcome: 'checked_in', name: 'Trần Bình', at: NOW, lateMinutes: 10 }, { outcome: 'already', name: 'Trần Bình', at: NOW }, { outcome: 'already', name: 'Trần Bình', at: null },
            { outcome: 'locked' }, { outcome: 'not_invited' }, { outcome: 'unknown' },
        ]) {
            scanKioskFace.mockResolvedValue({ success: true, data });
            await scan(); await flush();
            expect([data.outcome, leftover()]).toEqual([data.outcome, null]);
            await flush(3000);
        }
        const missing = [
            'Đang mở camera nhận diện...', 'Đứng trước màn hình để điểm danh', 'Lại gần hơn một chút', 'Giữ yên, nhìn thẳng', 'Mời người tiếp theo', 'Đang nhận diện...', 'Không tải được bộ nhận diện khuôn mặt. Đang thử lại…',
            'Mất kết nối, đang thử lại', 'Máy chưa được gắn phòng', 'Hãy báo quản trị chọn phòng cho máy này', 'Hôm nay phòng không còn cuộc họp nào', 'Máy nhận điểm danh từ 30 phút trước giờ họp', 'Đang mở máy điểm danh...',
            'Link này đã dùng cho máy khác. Hãy nhờ quản trị hệ thống tạo lại link', 'Link máy điểm danh không hợp lệ hoặc đã bị thu hồi', 'Máy quét quá nhanh. Đợi một phút',
            'Máy chủ nhận diện đang lỗi. Hãy báo chủ trì điểm danh giúp', 'Không thấy webcam. Kiểm tra dây cắm', 'Trình duyệt này không mở được camera. Hãy mở bằng Chrome và địa chỉ https',
            'Chưa cho phép dùng camera. Bấm biểu tượng cạnh địa chỉ trang rồi cho phép camera', 'Trình duyệt đang chặn lưu dữ liệu nên không dùng làm máy điểm danh được',
        ].filter((s) => VI.test(dict.translate(s) ?? s));
        expect(missing).toEqual([]);
    } finally {
        dom.stop();
        await act(async () => { await i18n.changeLanguage('vi'); });
    }
});
