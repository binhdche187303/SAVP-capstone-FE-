import { act, fireEvent, render, screen, within } from '@testing-library/react';
import '../../i18n';
import LiveShareModal from './LiveShareModal';
import { createLiveShares, listLiveShares, revokeLiveShare } from '../../service/meetingLiveService';

jest.mock('../../service/meetingLiveService', () => ({ createLiveShares: jest.fn(), listLiveShares: jest.fn(), revokeLiveShare: jest.fn() }));
jest.mock('../common/UserSearchPicker', () => ({ onChange }) => (
    <div>
        <button onClick={() => onChange({ id: 'u1', fullName: 'Nguyễn An', email: 'an@x' })}>chon-an</button>
        <button onClick={() => onChange({ id: 'u2', fullName: 'Trần Bình', email: 'binh@x' })}>chon-binh</button>
    </div>
));

const share = (over) => ({ id: 's1', kind: 'account', recipients: ['Nguyễn An'], createdByName: 'Chủ trì', createdAt: '2026-12-23T01:00:00Z', revokedAt: null, viewers: [], ...over });
const open = async (props = {}) => {
    render(<LiveShareModal meetingId="m1" canSharePassword onClose={() => {}} {...props} />);
    await act(async () => {});
};
const click = (name, scope = screen) => act(async () => { fireEvent.click(scope.getByRole('button', { name })); });

beforeEach(() => {
    listLiveShares.mockReset().mockResolvedValue({ success: true, data: [] });
    createLiveShares.mockReset();
    revokeLiveShare.mockReset().mockResolvedValue({ success: true });
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue() } });
});

test('chủ trì không thấy lựa chọn link kèm mật khẩu', async () => {
    await open({ canSharePassword: false });
    expect(screen.queryByRole('radio', { name: 'Người không có tài khoản' })).toBeNull();
});

test('chọn nhiều tài khoản, bỏ bớt được, tạo một link chung', async () => {
    createLiveShares.mockResolvedValue({ success: true, data: [{ id: 's1', kind: 'account', recipients: ['Trần Bình'], token: 'tok', password: null }] });
    await open();
    expect(screen.getByRole('button', { name: 'Tạo link' })).toBeDisabled();
    await click('chon-an');
    await click('chon-binh');
    await click('chon-an');
    await click('Bỏ Nguyễn An');
    await click('Tạo link');
    expect(createLiveShares).toHaveBeenCalledWith('m1', { kind: 'account', userIds: ['u2'] });
    expect(screen.getByLabelText('Link của Trần Bình')).toHaveValue(`${window.location.origin}/live/tok`);
    expect(screen.queryByLabelText('Mật khẩu của Trần Bình')).toBeNull();
    expect(listLiveShares).toHaveBeenCalledTimes(2);
});

test('mời 2 người ngoài: ra 2 link, 2 mật khẩu, chép riêng từng mục', async () => {
    createLiveShares.mockResolvedValue({ success: true, data: [
        { id: 's1', kind: 'password', recipients: ['An'], token: 'tokA', password: 'K7mP-42xQ' },
        { id: 's2', kind: 'password', recipients: ['Bình'], token: 'tokB', password: 'aaaa-bbbb' },
    ] });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Người không có tài khoản' }));
    fireEvent.change(screen.getByLabelText('Tên người nhận, mỗi người một dòng'), { target: { value: ' An \n\nBình\n' } });
    await click('Tạo link');
    expect(createLiveShares).toHaveBeenCalledWith('m1', { kind: 'password', recipientNames: ['An', 'Bình'] });
    expect(screen.getByText('Link và mật khẩu chỉ hiện một lần. Nên gửi mật khẩu qua kênh khác.')).toBeInTheDocument();
    await click('Chép mật khẩu của Bình');
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith('aaaa-bbbb');
    await click('Chép link của An');
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(`${window.location.origin}/live/tokA`);
});

jest.mock('../common/ResponsiveTable', () => ({ children }) => <table>{children}</table>);

describe('trang mở bằng http, trình duyệt không cho dùng clipboard', () => {
    const copyLink = async (allowed) => {
        Object.assign(navigator, { clipboard: undefined });
        let selected = '';
        document.execCommand = jest.fn(() => { const el = document.activeElement; selected = el.value?.slice(el.selectionStart, el.selectionEnd); return allowed; });
        createLiveShares.mockResolvedValue({ success: true, data: [{ id: 's1', kind: 'account', recipients: ['Nguyễn An'], token: 'tok', password: null }] });
        await open();
        await click('chon-an');
        await click('Tạo link');
        await click('Chép link của Nguyễn An');
        delete document.execCommand;
        return selected;
    };

    test('vẫn chép được bằng cách cũ', async () => {
        expect(await copyLink(true)).toBe(`${window.location.origin}/live/tok`);
        expect(screen.getByRole('button', { name: 'Chép link của Nguyễn An' })).toHaveTextContent('Đã sao chép');
    });

    test('cách cũ cũng không được: hướng dẫn tự chép, dùng được cả trên điện thoại', async () => {
        await copyLink(false);
        expect(screen.getByText('Không chép tự động được. Chọn chữ trong ô rồi chép.')).toBeInTheDocument();
    });
});

test('lỗi tạo link hiện ngay trong hộp, giữ nguyên người đã chọn', async () => {
    createLiveShares.mockRejectedValue({ error: { code: 'LIVE_ENDED', message: 'Cuộc họp đã kết thúc' } });
    await open();
    await click('chon-an');
    await click('Tạo link');
    expect(screen.getByRole('alert')).toHaveTextContent('Cuộc họp đã kết thúc');
    expect(screen.getByRole('button', { name: 'Bỏ Nguyễn An' })).toBeInTheDocument();
});

test('tạo thêm link không làm mất link và mật khẩu vừa tạo trước đó', async () => {
    const made = (id, name) => ({ success: true, data: [{ id, kind: 'password', recipients: [name], token: `tok${id}`, password: `mk-${id}` }] });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Người không có tài khoản' }));
    for (const [id, name] of [['1', 'An'], ['2', 'Bình']]) {
        createLiveShares.mockResolvedValue(made(id, name));
        fireEvent.change(screen.getByLabelText('Tên người nhận, mỗi người một dòng'), { target: { value: name } });
        await click('Tạo link');
    }
    expect(screen.getByLabelText('Mật khẩu của An')).toHaveValue('mk-1');
    expect(screen.getByLabelText('Mật khẩu của Bình')).toHaveValue('mk-2');
});

test('sau cuộc họp: chỉ xem lại ai đã xem, không tạo hay thu hồi được', async () => {
    listLiveShares.mockResolvedValue({ success: true, data: [share({ recipients: ['Nguyễn An', 'Trần Bình'], viewers: [
        { name: 'Nguyễn An', firstSeenAt: '2026-12-23T01:05:00Z', lastSeenAt: '2026-12-23T01:30:00Z' }] })] });
    await open({ readOnly: true });
    expect(screen.queryByRole('button', { name: 'Tạo link' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Thu hồi/ })).toBeNull();
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(['Nguyễn An, Trần Bình', 'Có tài khoản', 'Chủ trì08:00 23/12', 'Nguyễn An08:05 – 08:30 23/12', 'Hết hạn']);
});

test('xem qua nửa đêm: ghi đủ ngày ở cả hai đầu', async () => {
    listLiveShares.mockResolvedValue({ success: true, data: [share({ viewers: [{ name: null, firstSeenAt: '2026-12-23T16:50:00Z', lastSeenAt: '2026-12-23T17:10:00Z' }] })] });
    await open({ readOnly: true });
    expect(screen.getByText('23:50 23/12 – 00:10 24/12')).toBeInTheDocument();
    expect(screen.getByText('Không rõ tên')).toBeInTheDocument();
});

test('chủ trì thấy link mật khẩu của quản trị nghiệp vụ nhưng không thu hồi được', async () => {
    listLiveShares.mockResolvedValue({ success: true, data: [share({ id: 's2', kind: 'password', recipients: ['Khách Bình'], createdByName: 'Quản trị' }), share()] });
    await open({ canSharePassword: false });
    const [, guest, own] = screen.getAllByRole('row');
    expect(guest).toHaveTextContent('Khách BìnhKèm mật khẩuQuản trị');
    expect(guest).toHaveTextContent('Đang hiệu lực');
    expect(within(guest).queryByRole('button')).toBeNull();
    expect(within(own).getByRole('button', { name: 'Thu hồi link của Nguyễn An' })).toBeInTheDocument();
});

test('sau cuộc họp mà chưa tạo link nào', async () => {
    await open({ readOnly: true });
    expect(screen.getByText('Cuộc họp này chưa có link nào')).toBeInTheDocument();
});

test('danh sách link: loại, người nhận, lần xem cuối; thu hồi phải xác nhận', async () => {
    listLiveShares.mockResolvedValue({ success: true, data: [
        share({ viewers: [{ name: 'Nguyễn An', firstSeenAt: '2026-12-23T01:05:00Z', lastSeenAt: '2026-12-23T01:30:00Z' }] }),
        share({ id: 's2', kind: 'password', recipients: ['Khách Bình'], revokedAt: '2026-12-23T01:10:00Z' }),
    ] });
    await open();
    const [, first, second] = screen.getAllByRole('row');
    expect(first).toHaveTextContent('Nguyễn An');
    expect(first).toHaveTextContent('08:05 – 08:30 23/12');
    expect(second).toHaveTextContent('Khách Bình');
    expect(second).toHaveTextContent('Đã thu hồi08:10 23/12');
    expect(within(second).queryByRole('button', { name: /Thu hồi/ })).toBeNull();

    await click('Thu hồi link của Nguyễn An', within(first));
    expect(revokeLiveShare).not.toHaveBeenCalled();
    listLiveShares.mockResolvedValue({ success: true, data: [share({ revokedAt: '2026-12-23T01:31:00Z' })] });
    await click('Thu hồi');
    expect(revokeLiveShare).toHaveBeenCalledWith('m1', 's1');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Đã thu hồi');
});
