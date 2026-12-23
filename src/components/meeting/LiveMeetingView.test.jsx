import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '../../i18n';
import LiveMeetingView from './LiveMeetingView';
import { getLiveCameras, getLiveSummary } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({
    getLiveSummary: jest.fn(),
    getLiveCameras: jest.fn(),
    liveCameraUrl: (m, d) => `http://be.test/${m}/${d}.m3u8`,
}));
const mockPlayers = {};
jest.mock('../camera/HlsPlayer', () => (props) => {
    mockPlayers[props.src] = props;
    return <div data-testid="player" data-src={props.src} />;
});

const at = (hm) => new Date(`2026-12-23T${hm}:00+07:00`).toISOString();
const SUMMARY = {
    state: 'live', title: 'Họp giao ban', roomName: 'Phòng A107', startTime: at('08:00'), endTime: at('09:00'), updatedAt: at('08:18'),
    arrived: 12, total: 15, present: 11, left: 1,
    people: [
        { userId: 'u1', fullName: 'Nguyễn An', status: 'present', checkInTime: at('07:58') },
        { userId: 'u2', fullName: 'Trần Bình', status: 'left', checkInTime: at('08:01') },
        { userId: 'u3', fullName: 'Lê Chi', status: 'not_arrived', checkInTime: null },
    ],
};
const cams = (n) => Array.from({ length: n }, (_, i) => ({ deviceId: `d${i + 1}`, name: `Camera ${i + 1}`, online: true }));
const ok = (data) => Promise.resolve({ success: true, data });
const err = (code, status = 410) => Promise.reject({ success: false, status, error: { code, message: 'x' } });

const open = async (props = {}) => {
    const view = render(<LiveMeetingView meetingId="m1" {...props} />);
    await act(async () => {});
    return view;
};
const tick = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const players = () => screen.queryAllByTestId('player').map((p) => p.dataset.src);

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(at('08:18')));
    getLiveSummary.mockReset().mockImplementation(() => ok(SUMMARY));
    getLiveCameras.mockReset().mockImplementation(() => ok(cams(2)));
});
afterEach(() => jest.useRealTimers());

test('hiện cuộc họp, thời gian còn lại, số người và danh sách người dự', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
    expect(screen.getByText('Phòng A107').parentElement).toHaveTextContent('còn 42 phút');
    expect(screen.getByRole('group', { name: 'Đã đến' })).toHaveTextContent('12/15');
    expect(screen.getByRole('group', { name: 'Đang có mặt' })).toHaveTextContent('11');
    expect(screen.getByRole('group', { name: 'Đã rời phòng' })).toHaveTextContent('1');
    expect(screen.getByText('Theo nhận diện khuôn mặt')).toBeInTheDocument();
    const list = within(screen.getByRole('list', { name: 'Danh sách người dự' }));
    expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        expect.stringMatching(/Nguyễn An.*Đang có mặt/), expect.stringMatching(/Trần Bình.*Đã rời phòng/), expect.stringMatching(/Lê Chi.*Chưa đến/),
    ]);
});

test('đồng hồ máy người xem sai: thời gian còn lại vẫn theo giờ máy chủ', async () => {
    jest.setSystemTime(new Date('2026-12-25T23:00:00Z'));
    await open();
    expect(screen.getByText('Phòng A107').parentElement).toHaveTextContent('còn 42 phút');
});

test.each([
    ['2026-12-23T10:23:00+07:00', 'Phòng A107 · 08:00 đến 10:23, còn 2 giờ 5 phút'],
    ['2026-12-23T10:18:00+07:00', 'Phòng A107 · 08:00 đến 10:18, còn 2 giờ'],
    ['2026-12-25T11:18:00+07:00', 'Phòng A107 · 08:00 23/12 đến 11:18 25/12, còn 2 ngày 3 giờ'],
])('họp dài, kết thúc lúc %s', async (endTime, text) => {
    getLiveSummary.mockImplementation(() => ok({ ...SUMMARY, endTime: new Date(endTime).toISOString() }));
    await open();
    expect(screen.getByText('Phòng A107').parentElement).toHaveTextContent(new RegExp(`${text}$`));
});

test('người xem bằng link: gọi API và phát video bằng token của link, vẫn thấy danh sách người dự', async () => {
    await open({ viewerToken: 'xem' });
    expect(getLiveSummary).toHaveBeenCalledWith('m1', 'xem');
    expect(getLiveCameras).toHaveBeenCalledWith('m1', 'xem');
    expect(mockPlayers['http://be.test/m1/d1.m3u8'].getToken()).toBe('xem');
    expect(screen.getByText('Nguyễn An')).toBeInTheDocument();
});

test('tối đa 4 camera một trang; camera mất kết nối giữ ô nhưng không phát', async () => {
    const six = cams(6);
    six[1].online = false;
    getLiveCameras.mockImplementation(() => ok(six));
    await open();
    expect(players()).toEqual(['http://be.test/m1/d1.m3u8', 'http://be.test/m1/d3.m3u8', 'http://be.test/m1/d4.m3u8']);
    expect(screen.getByText('Camera này đang mất kết nối')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trang camera sau' }));
    expect(players()).toEqual(['http://be.test/m1/d5.m3u8', 'http://be.test/m1/d6.m3u8']);
});

test('bấm một camera để phóng to, bấm Thu nhỏ để về lưới', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to Camera 2' }));
    expect(players()).toEqual(['http://be.test/m1/d2.m3u8']);
    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }));
    expect(players()).toHaveLength(2);
});

test('tải lại số liệu mỗi 5 giây; mất mạng thì giữ số cũ và nói rõ', async () => {
    await open();
    getLiveSummary.mockImplementation(() => ok({ ...SUMMARY, arrived: 13, present: 12 }));
    await tick(5000);
    expect(screen.getByRole('group', { name: 'Đã đến' })).toHaveTextContent('13/15');
    getLiveSummary.mockImplementation(() => err('CONNECTION_ERROR', undefined));
    await tick(5000);
    expect(screen.getByRole('group', { name: 'Đã đến' })).toHaveTextContent('13/15');
    expect(screen.getByText(/Cập nhật lúc 08:18:00/)).toHaveTextContent('đang kết nối lại');
    expect(players()).toHaveLength(2);
});

test('họp đổi phòng: tải lại camera ngay, không chờ tới lượt 30 giây', async () => {
    await open();
    expect(getLiveCameras).toHaveBeenCalledTimes(1);
    getLiveSummary.mockImplementation(() => ok({ ...SUMMARY, roomName: 'Phòng A114' }));
    getLiveCameras.mockImplementation(() => ok([{ deviceId: 'd9', name: 'Camera 9', online: true }]));
    await tick(5000);
    expect(players()).toEqual(['http://be.test/m1/d9.m3u8']);
    await tick(5000);
    expect(getLiveCameras).toHaveBeenCalledTimes(2);
});

test('mạng chậm: không gửi chồng nhiều yêu cầu số liệu', async () => {
    await open();
    getLiveSummary.mockClear().mockImplementation(() => new Promise(() => {}));
    await tick(20000);
    expect(getLiveSummary).toHaveBeenCalledTimes(1);
});

test.each([
    ['LIVE_LINK_REVOKED', 'Link đã bị thu hồi'],
    ['LIVE_FORBIDDEN', 'Link đã bị thu hồi'],
    ['LIVE_SESSION_REPLACED', 'Link vừa được mở ở nơi khác'],
])('đang xem mà gặp %s: gỡ hết video, báo lý do, ngừng gọi API', async (code, text) => {
    const onSessionLost = jest.fn();
    await open({ onSessionLost });
    getLiveSummary.mockImplementation(() => err(code));
    await tick(5000);
    expect(players()).toEqual([]);
    expect(screen.getByText(text)).toBeInTheDocument();
    const calls = getLiveSummary.mock.calls.length;
    const cameraCalls = getLiveCameras.mock.calls.length;
    await tick(60000);
    expect(getLiveSummary).toHaveBeenCalledTimes(calls);
    expect(getLiveCameras).toHaveBeenCalledTimes(cameraCalls);
    expect(onSessionLost).toHaveBeenCalledTimes(code === 'LIVE_SESSION_REPLACED' ? 1 : 0);
});

test('hết giờ: gỡ hết video, hỏi lại thưa hơn; họp kéo dài thì tự xem tiếp', async () => {
    await open();
    getLiveSummary.mockClear().mockImplementation(() => err('LIVE_ENDED'));
    await tick(5000);
    expect(players()).toEqual([]);
    expect(screen.getByText('Cuộc họp đã kết thúc')).toBeInTheDocument();
    await tick(25000);
    expect(getLiveSummary).toHaveBeenCalledTimes(1);
    getLiveSummary.mockImplementation(() => ok(SUMMARY));
    await tick(5000);
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
    expect(players()).toHaveLength(2);
});

test('chưa từng xem được mà bị chặn thì nói là không có trong danh sách, kèm lối đổi tài khoản', async () => {
    getLiveSummary.mockImplementation(() => err('LIVE_FORBIDDEN', 403));
    await open({ forbiddenAction: <button>Đổi tài khoản</button> });
    expect(screen.getByText('Bạn không có trong danh sách được xem')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đổi tài khoản' })).toBeInTheDocument();
});

test('họp bị hủy thì nói là bị hủy', async () => {
    getLiveSummary.mockImplementation(() => Promise.reject({ status: 410, error: { code: 'LIVE_ENDED', details: { cancelled: true } } }));
    await open();
    expect(screen.getByText('Cuộc họp đã bị hủy')).toBeInTheDocument();
});

test('video báo hết phiên đăng nhập: trang làm mới phiên bằng cách hỏi lại số liệu', async () => {
    await open();
    getLiveSummary.mockClear();
    await act(async () => { await mockPlayers['http://be.test/m1/d1.m3u8'].onUnauthorized(); });
    expect(getLiveSummary).toHaveBeenCalledTimes(1);
});

test('mở sớm: báo giờ bắt đầu rồi tự vào khi tới giờ', async () => {
    getLiveSummary.mockImplementation(() => Promise.reject({ status: 409, error: { code: 'LIVE_NOT_STARTED', details: { startTime: at('08:20') } } }));
    getLiveCameras.mockImplementation(() => err('LIVE_NOT_STARTED', 409));
    await open();
    expect(screen.getByText('Bắt đầu lúc 08:20')).toBeInTheDocument();
    getLiveSummary.mockImplementation(() => ok(SUMMARY));
    getLiveCameras.mockImplementation(() => ok(cams(2)));
    await tick(5000);
    expect(screen.getByRole('heading', { name: 'Họp giao ban' })).toBeInTheDocument();
    expect(players()).toHaveLength(2);
});

test('máy chủ camera hỏng: số liệu vẫn hiện, phần camera báo lỗi và tự thử lại', async () => {
    getLiveCameras.mockImplementation(() => err('HGVISION_UNAVAILABLE', 503));
    await open();
    expect(screen.getByRole('group', { name: 'Đã đến' })).toHaveTextContent('12/15');
    expect(screen.getByText('Không kết nối được máy chủ camera. Đang thử lại…')).toBeInTheDocument();
    getLiveCameras.mockImplementation(() => ok(cams(1)));
    await tick(30000);
    expect(players()).toHaveLength(1);
});

test('video bị từ chối thì hỏi lại số liệu ngay để biết lý do', async () => {
    await open();
    getLiveSummary.mockImplementation(() => err('LIVE_ENDED'));
    await act(async () => { mockPlayers['http://be.test/m1/d1.m3u8'].onDenied(410); });
    expect(screen.getByText('Cuộc họp đã kết thúc')).toBeInTheDocument();
});

test('điện thoại: camera nằm trước danh sách người dự, không phải cuộn qua cả danh sách mới thấy', async () => {
    await open();
    const cameras = screen.getByRole('region', { name: 'Camera phòng họp' });
    const people = screen.getByRole('list', { name: 'Danh sách người dự' });
    expect(cameras.compareDocumentPosition(people) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
