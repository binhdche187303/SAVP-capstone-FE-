import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../../i18n';
import en from '../../i18n/en';
import auto from '../../i18n/en.auto.json';
import { createDomTranslator, createTranslator } from '../../i18n/domTranslator';
import ActiveLiveMeetings from '../../pages/bussinessAdmin/ActiveLiveMeetings';
import { createLiveShares, getActiveLiveMeetings, getLiveCameras, getLiveSummary, listLiveShares } from '../../service/meetingLiveService';
import LiveMeetingView from './LiveMeetingView';
import LiveShareModal from './LiveShareModal';

jest.mock('../../service/meetingLiveService', () => ({
    createLiveShares: jest.fn(), listLiveShares: jest.fn(), revokeLiveShare: jest.fn(),
    getActiveLiveMeetings: jest.fn(), getLiveSummary: jest.fn(), getLiveCameras: jest.fn(), liveCameraUrl: () => 'x',
}));
jest.mock('../camera/HlsPlayer', () => () => <div />);
jest.mock('../common/ResponsiveTable', () => ({ children }) => <table>{children}</table>);
jest.mock('../common/UserSearchPicker', () => ({ onChange, placeholder }) => (
    <input placeholder={placeholder} onClick={() => onChange({ id: 'u1', fullName: 'Nguyễn An' })} />
));

const VI = /[à-ỹÀ-ỸđĐ]/;
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
// Tên riêng giữ nguyên tiếng Việt; phần còn lại phải là tiếng Anh.
const NAMES = /Nguyễn An|Trần Bình|Họp giao ban|Phòng khách|Cửa ra vào/g;
const leftover = () => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n.nodeValue);
    document.body.querySelectorAll('*').forEach((e) => ATTRS.forEach((a) => out.push(e.getAttribute(a) || '')));
    return out.map((s) => s.replace(NAMES, '').trim()).filter((s) => VI.test(s));
};
const ok = (data) => ({ success: true, data });
let dom;
const show = async (ui) => { render(<MemoryRouter>{ui}</MemoryRouter>); await act(async () => {}); };
const share = { id: 's1', kind: 'password', recipients: ['Nguyễn An'], createdByName: 'Trần Bình', createdAt: '2026-12-23T01:00:00Z', revokedAt: null, viewers: [{ name: 'Nguyễn An', firstSeenAt: '2026-12-23T01:05:00Z', lastSeenAt: '2026-12-23T01:30:00Z' }] };

beforeEach(async () => {
    await act(async () => { await i18n.changeLanguage('en'); });
    dom = createDomTranslator(createTranslator({ statics: { ...auto.statics, ...en }, templates: auto.templates }), document.body);
    dom.start();
    listLiveShares.mockResolvedValue(ok([share, { ...share, id: 's2', kind: 'account', createdByName: null, viewers: [] }]));
});
afterEach(async () => { dom.stop(); await act(async () => { await i18n.changeLanguage('vi'); }); });

test('hộp chia sẻ: hết chữ tiếng Việt, tên người giữ nguyên', async () => {
    createLiveShares.mockResolvedValue(ok([{ id: 's3', kind: 'password', recipients: ['Nguyễn An'], token: 'tok', password: 'abcd-efgh' }]));
    await show(<LiveShareModal meetingId="m1" canSharePassword onClose={() => {}} />);
    fireEvent.click(screen.getByPlaceholderText('Type a name, email or code'));
    await act(async () => {});
    expect(leftover()).toEqual([]);
    fireEvent.click(screen.getAllByRole('radio')[1]);
    await act(async () => {});
    fireEvent.change(screen.getByRole('textbox', { name: 'Recipient names, one per line' }), { target: { value: 'Nguyễn An' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create link' })); });
    expect(screen.getByLabelText('Password for Nguyễn An')).toHaveValue('abcd-efgh');
    expect(screen.getAllByText('Nguyễn An watched from 08:05 23/12 to 08:30 23/12').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke link for Nguyễn An' })[0]);
    await act(async () => {});
    expect(screen.getByText('Revoke the link for Nguyễn An? Anyone watching will be stopped immediately.')).toBeInTheDocument();
    expect(leftover()).toEqual([]);
});

test('hộp chia sẻ: lỗi có tài khoản đối tác cũng ra tiếng Anh', async () => {
    createLiveShares.mockRejectedValue({ error: { code: 'LIVE_PARTNER_NOT_ALLOWED', message: 'x', details: { names: ['Trần Bình'] } } });
    await show(<LiveShareModal meetingId="m1" canSharePassword onClose={() => {}} />);
    fireEvent.click(screen.getByPlaceholderText('Type a name, email or code'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create link' })); });
    expect(screen.getByRole('alert')).toHaveTextContent('Partner accounts cannot view this page: Trần Bình. Ask a business admin to create a link with a password');
});

test('trang xem: hết chữ tiếng Việt, tên cuộc họp, phòng, camera, người dự giữ nguyên', async () => {
    getLiveSummary.mockResolvedValue(ok({ title: 'Họp giao ban', roomName: 'Phòng khách', startTime: '2026-12-23T01:00:00Z', endTime: '2026-12-23T04:05:00Z', updatedAt: '2026-12-23T01:00:00Z', arrived: 1, total: 3, present: 1, left: 1,
        people: ['present', 'left', 'not_arrived'].map((status) => ({ userId: status, fullName: 'Nguyễn An', status })) }));
    getLiveCameras.mockResolvedValue(ok([{ deviceId: 'd1', name: 'Cửa ra vào', online: true }, ...[2, 3, 4, 5].map((n) => ({ deviceId: `d${n}`, name: 'Cửa ra vào', online: false }))]));
    await show(<LiveMeetingView meetingId="m1" />);
    expect(screen.getByText('08:00 to 11:05, 3 h 5 min left')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Zoom in on Cửa ra vào' })).toHaveLength(4);
    // Từ điển có sẵn "Phòng khách", "Cửa ra vào": tên riêng không được dịch theo.
    expect(screen.getByText('Phòng khách')).toBeInTheDocument();
    expect(screen.getAllByText('Cửa ra vào')).toHaveLength(4);
    expect(leftover()).toEqual([]);
});

test('danh sách đang diễn ra: hết chữ tiếng Việt', async () => {
    getActiveLiveMeetings.mockResolvedValue(ok([
        { meetingId: 'm1', title: 'Họp giao ban', roomName: 'Phòng khách', hostName: 'Trần Bình', startTime: '2026-12-23T01:00:00Z', endTime: '2026-12-23T02:00:00Z', arrived: 1, total: 2, hasCamera: true },
        { meetingId: 'm2', title: 'Họp giao ban', roomName: null, hostName: null, startTime: '2026-12-23T01:00:00Z', endTime: '2026-12-23T02:00:00Z', arrived: 1, total: 2, hasCamera: false },
    ]));
    await show(<ActiveLiveMeetings />);
    expect(screen.getAllByText('08:00 to 09:00')).toHaveLength(2);
    expect(leftover()).toEqual([]);
});

// Câu chỉ hiện khi có lỗi: kiểm tra thẳng từ điển.
test('mọi câu báo lỗi và chờ của phần live đều có bản dịch', () => {
    const { translate } = createTranslator({ statics: { ...auto.statics, ...en }, templates: auto.templates });
    const missing = [
        'Phiên xem đã hết hạn', 'Phiên xem đã hết hạn. Nhập lại mật khẩu để xem tiếp', 'Link vừa được mở ở nơi khác', 'Link vừa được mở ở nơi khác. Nhập lại mật khẩu để xem ở đây',
        'Link đã bị thu hồi', 'Link không hợp lệ hoặc đã hết hạn', 'Bạn không có trong danh sách được xem', 'Cuộc họp đã kết thúc', 'Cuộc họp đã bị hủy', 'Mật khẩu không đúng', 'Nhập sai quá nhiều lần. Thử lại sau 15 phút',
        'Máy chủ chưa cấu hình kết nối camera.', 'Không kết nối được máy chủ camera. Đang thử lại…', 'Không tải được danh sách camera. Đang thử lại…', 'Không kết nối được máy chủ', 'Không kết nối được máy chủ. Thử lại sau', 'Không kết nối được máy chủ. Đang thử lại…',
        'Trang sẽ tự thử lại.', 'Đang mở trang trực tiếp...', 'Đang tải camera...', 'Đang mở link...', 'Phòng họp này chưa có camera', 'Chưa đến giờ họp', 'Bắt đầu lúc 08:00', 'Bắt đầu lúc 08:00, 23/12/2026', 'Cập nhật lúc 08:00:01, đang kết nối lại',
        '08:00 đến 09:00, còn 42 phút', '08:00 đến 09:00, còn 2 giờ', '08:00 23/12 đến 09:00 25/12, còn 2 ngày 1 giờ', '08:00 23/12 đến 09:00 25/12, còn 2 ngày',
        'Không tải được danh sách link', 'Không tạo được link', 'Không thu hồi được link', 'Mỗi lần tối đa 20 người', 'Không tải được danh sách cuộc họp', 'Không chép tự động được. Chọn chữ trong ô rồi chép.',
        'Chỉ quản trị nghiệp vụ được tạo link kèm mật khẩu', 'Máy chủ chưa cấu hình link kèm mật khẩu', 'Có tài khoản không tồn tại hoặc đã bị khóa trong danh sách', 'Cuộc họp chưa gắn phòng có camera',
        'Buổi xem trực tiếp đã kết thúc.', 'Bạn chưa được cấp quyền xem camera.', 'Camera chưa có luồng trực tiếp.', 'Không kết nối được máy chủ camera.', 'Mất luồng video — đang thử lại…', 'Máy chủ camera không trả luồng video — đang thử lại…',
        'Trình duyệt này không phát được video trực tiếp. iPhone cần iOS 17.1 trở lên; máy khác hãy dùng Chrome, Edge hoặc Firefox.',
    ].filter((s) => VI.test(translate(s) ?? s));
    expect(missing).toEqual([]);
});
