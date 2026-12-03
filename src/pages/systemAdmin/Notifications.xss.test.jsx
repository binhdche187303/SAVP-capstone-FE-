// PoC: Stored XSS qua tiêu đề cuộc họp -> notification body.
// BE (meetings.service.ts ~L1623) ghép nguyên dto.title vào `<b>"${title}"</b>`,
// FE (Notifications.jsx) render bằng dangerouslySetInnerHTML và chỉ loại <script>.
// Test này ĐANG FAIL = lỗi còn tồn tại. Sau khi vá, test sẽ PASS.
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Notifications from './Notifications';
import { getNotifications, getNotificationGroups } from '../../service/sysAdminServices';

jest.mock('../../service/sysAdminServices', () => ({
    getNotifications: jest.fn(),
    getNotificationGroups: jest.fn(),
    markNotificationGroupRead: jest.fn(),
    markNotificationRead: jest.fn(),
    markAllNotificationsRead: jest.fn(),
}));

// Mô phỏng đúng template của BE với title độc hại
const buildBody = (title) => `<b>Nguyễn Văn A</b> đã tạo yêu cầu cuộc họp <b>"${title}"</b> chờ phê duyệt.`;

const PAYLOADS = {
    'img onerror': '<img src=x onerror="window.__xss=\'img\'">',
    'svg onload': '<svg onload="window.__xss=\'svg\'">',
    'details ontoggle': '<details open ontoggle="window.__xss=\'details\'">',
    'a javascript: href': '<a href="javascript:window.__xss=\'href\'">click</a>',
};

const renderPage = () => render(<MemoryRouter><Notifications /></MemoryRouter>);

beforeEach(() => {
    delete window.__xss;
    jest.clearAllMocks();
    getNotificationGroups.mockResolvedValue({ success: true, data: [], meta: { total: 0, totalPages: 1 } });
});

describe.each(Object.entries(PAYLOADS))('Stored XSS - %s', (_name, payload) => {
    test('body thông báo không được chứa thẻ/thuộc tính nguy hiểm', async () => {
        getNotifications.mockResolvedValue({
            success: true,
            data: [{ id: 1, subject: 'Yêu cầu cuộc họp mới', content: buildBody(payload), notificationType: 'meeting', isRead: false }],
            meta: { total: 1, totalPages: 1 },
        });
        const { container } = renderPage();
        fireEvent.click(screen.getByRole('button', { name: /Từng thông báo/ }));
        await waitFor(() => expect(screen.getByText('Yêu cầu cuộc họp mới')).toBeInTheDocument());

        // Chỉ ra phần tử độc hại đã lọt vào DOM
        const dangerous = container.querySelectorAll('img[onerror], svg[onload], details[ontoggle], a[href^="javascript:"], [onerror], [onload], [ontoggle]');
        // eslint-disable-next-line no-console
        console.log(`[${_name}] phần tử độc hại trong DOM:`, [...dangerous].map((n) => n.outerHTML));
        expect(dangerous).toHaveLength(0);
    });
});
