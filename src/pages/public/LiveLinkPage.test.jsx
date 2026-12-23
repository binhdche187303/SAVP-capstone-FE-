import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '../../i18n';
import LiveLinkPage from './LiveLinkPage';
import { logout } from '../../service/authService';
import { getLiveLink, unlockLiveLink } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ getLiveLink: jest.fn(), unlockLiveLink: jest.fn() }));
jest.mock('../../service/authService', () => ({ logout: jest.fn() }));
let mockView;
jest.mock('../../components/meeting/LiveMeetingView', () => (props) => {
    mockView = props;
    return <div data-testid="live" data-meeting={props.meetingId} data-token={props.viewerToken || ''} />;
});

const TOKEN = 'a'.repeat(43);
const START = new Date('2026-12-23T08:00:00+07:00').toISOString();
const info = (over = {}) => ({ success: true, data: { kind: 'password', state: 'live', meetingId: 'm1', meetingTitle: 'Họp giao ban', startTime: START, recipientName: 'An', ...over } });
const fail = (code, status = 401) => Promise.reject({ status, error: { code, message: 'x' } });

const open = async () => {
    const view = render(
        <MemoryRouter initialEntries={[`/live/${TOKEN}`]}>
            <Routes>
                <Route path="/live/:token" element={<LiveLinkPage />} />
                <Route path="/login" element={<div>Trang đăng nhập</div>} />
            </Routes>
        </MemoryRouter>,
    );
    await act(async () => {});
    return view;
};
const submit = async (value) => {
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Xem live' })); });
};

beforeEach(() => {
    mockView = null;
    sessionStorage.clear();
    localStorage.clear();
    getLiveLink.mockReset().mockResolvedValue(info());
    unlockLiveLink.mockReset().mockResolvedValue({ success: true, data: { viewerToken: 'xem', meetingId: 'm1' } });
});

describe('link cho tài khoản', () => {
    beforeEach(() => getLiveLink.mockResolvedValue(info({ kind: 'account', recipientName: null })));

    test('chưa đăng nhập: nhớ link rồi sang trang đăng nhập', async () => {
        await open();
        expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
        expect(sessionStorage.getItem('postLoginNext')).toBe(`live:${TOKEN}`);
    });

    test('đã đăng nhập: xem bằng tài khoản, không nhớ link thừa', async () => {
        localStorage.setItem('accessToken', 'jwt');
        await open();
        expect(screen.getByTestId('live')).toHaveAttribute('data-meeting', 'm1');
        expect(screen.getByTestId('live')).toHaveAttribute('data-token', '');
        expect(sessionStorage.getItem('postLoginNext')).toBeNull();
    });

    test('vào nhầm tài khoản: đăng xuất rồi đăng nhập lại vẫn quay về link', async () => {
        localStorage.setItem('accessToken', 'jwt');
        logout.mockImplementation(async () => { localStorage.clear(); sessionStorage.clear(); throw new Error('mất mạng'); });
        await open();
        render(mockView.forbiddenAction);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập tài khoản khác' })); });
        expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
        expect(sessionStorage.getItem('postLoginNext')).toBe(`live:${TOKEN}`);
    });

    test('phiên đăng nhập hết hạn khi đang xem: nhớ link để đăng nhập lại quay về', async () => {
        localStorage.setItem('accessToken', 'jwt');
        await open();
        act(() => { window.dispatchEvent(new Event('auth-expired')); });
        expect(sessionStorage.getItem('postLoginNext')).toBe(`live:${TOKEN}`);
    });
});

describe('link kèm mật khẩu', () => {
    test('nhập đúng thì vào xem, tải lại trang không phải nhập lại', async () => {
        const { unmount } = await open();
        expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
        await submit('K7mP-42xQ');
        expect(unlockLiveLink).toHaveBeenCalledWith(TOKEN, 'K7mP-42xQ');
        expect(screen.getByTestId('live')).toHaveAttribute('data-token', 'xem');
        unmount();
        await open();
        expect(screen.getByTestId('live')).toHaveAttribute('data-token', 'xem');
    });

    test('dán mật khẩu bị đổi dấu gạch hoặc dính khoảng trắng: tự sửa trước khi gửi', async () => {
        await open();
        await submit(' K7mP \u2013 42xQ\u200b');
        expect(unlockLiveLink).toHaveBeenCalledWith(TOKEN, 'K7mP-42xQ');
    });

    test('bộ gõ tiếng Việt biến chữ thành có dấu: nhắc tắt, không mất lượt nhập', async () => {
        await open();
        await submit('K7mơ-42xQ');
        expect(screen.getByRole('alert')).toHaveTextContent('Mật khẩu không có chữ có dấu. Tắt bộ gõ tiếng Việt rồi nhập lại');
        expect(unlockLiveLink).not.toHaveBeenCalled();
    });

    test('họp bị hủy lúc đang ở ô mật khẩu: báo đã hủy', async () => {
        unlockLiveLink.mockRejectedValue({ status: 410, error: { code: 'LIVE_ENDED', details: { cancelled: true } } });
        await open();
        await submit('K7mP-42xQ');
        expect(screen.getByRole('alert')).toHaveTextContent('Cuộc họp đã bị hủy');
    });

    test('có sẵn phiên đăng nhập vẫn phải nhập mật khẩu của link', async () => {
        localStorage.setItem('accessToken', 'jwt');
        await open();
        expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    });

    test.each([
        ['LIVE_UNLOCK_WRONG', 'Mật khẩu không đúng'],
        ['LIVE_UNLOCK_BLOCKED', 'Nhập sai quá nhiều lần. Thử lại sau 15 phút'],
        ['CONNECTION_ERROR', 'Không kết nối được máy chủ. Thử lại sau'],
    ])('%s', async (code, text) => {
        unlockLiveLink.mockImplementation(() => fail(code));
        await open();
        await submit('sai');
        expect(screen.getByRole('alert')).toHaveTextContent(text);
        expect(screen.queryByTestId('live')).toBeNull();
    });

    test('mở ở nơi khác: quay về ô mật khẩu kèm lý do', async () => {
        await open();
        await submit('K7mP-42xQ');
        act(() => mockView.onSessionLost('LIVE_SESSION_REPLACED'));
        expect(screen.getByRole('alert')).toHaveTextContent('Link vừa được mở ở nơi khác. Nhập lại mật khẩu để xem ở đây');
        expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
        expect(JSON.stringify(sessionStorage)).not.toContain('xem');
    });
});

test('mở sớm: thấy tên cuộc họp và giờ bắt đầu, tự chuyển khi tới giờ', async () => {
    jest.useFakeTimers();
    getLiveLink.mockResolvedValue(info({ state: 'upcoming' }));
    await open();
    expect(screen.getByText('Họp giao ban')).toBeInTheDocument();
    expect(screen.getByText('Bắt đầu lúc 08:00, 23/12/2026')).toBeInTheDocument();
    getLiveLink.mockResolvedValue(info());
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    jest.useRealTimers();
});

test('đang chờ tới giờ mà mất mạng: vẫn ở trang chờ và tự vào khi có mạng lại', async () => {
    jest.useFakeTimers();
    getLiveLink.mockResolvedValue(info({ state: 'upcoming' }));
    await open();
    getLiveLink.mockImplementation(() => fail('CONNECTION_ERROR', undefined));
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByText('Bắt đầu lúc 08:00, 23/12/2026')).toBeInTheDocument();
    getLiveLink.mockResolvedValue(info());
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    jest.useRealTimers();
});

test('mất mạng ngay lần mở đầu: báo lỗi rồi tự thử lại', async () => {
    jest.useFakeTimers();
    getLiveLink.mockImplementation(() => fail('CONNECTION_ERROR', undefined));
    await open();
    expect(screen.getByText('Không kết nối được máy chủ. Đang thử lại…')).toBeInTheDocument();
    getLiveLink.mockResolvedValue(info());
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    jest.useRealTimers();
});

test('họp kéo dài sau khi đã báo kết thúc: trang tự mở lại', async () => {
    jest.useFakeTimers();
    getLiveLink.mockResolvedValue(info({ state: 'ended' }));
    await open();
    getLiveLink.mockResolvedValue(info());
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    jest.useRealTimers();
});

test('cuộc họp bị hủy thì nói là bị hủy', async () => {
    getLiveLink.mockResolvedValue(info({ state: 'ended', cancelled: true }));
    await open();
    expect(screen.getByText('Cuộc họp đã bị hủy')).toBeInTheDocument();
});

test('cuộc họp đã hết và link không dùng được', async () => {
    getLiveLink.mockResolvedValue(info({ state: 'ended' }));
    const { unmount } = await open();
    expect(screen.getByText('Cuộc họp đã kết thúc')).toBeInTheDocument();
    unmount();
    getLiveLink.mockImplementation(() => fail('LIVE_LINK_INVALID', 404));
    await open();
    expect(screen.getByText('Link không hợp lệ hoặc đã hết hạn')).toBeInTheDocument();
});

test('không gửi địa chỉ trang (chứa chuỗi link) sang trang khác', async () => {
    const { unmount } = await open();
    expect(document.querySelector('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    unmount();
    expect(document.querySelector('meta[name="referrer"]')).toBeNull();
});

test.each([['ô mật khẩu', info()], ['chờ tới giờ', info({ state: 'upcoming' })], ['đã kết thúc', info({ state: 'ended' })]])('khách tự đổi được tiếng Anh ở màn %s', async (_name, res) => {
    getLiveLink.mockResolvedValue(res);
    await open();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'EN' })); });
    expect(i18n.language).toBe('en');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'VI' })); });
    expect(i18n.language).toBe('vi');
});

test('tên cuộc họp không bị dịch theo từ điển', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toHaveAttribute('translate', 'no');
});
