import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ExcuseNotificationLink from './ExcuseNotificationLink';

const show = (path, notificationType) => render(
    <MemoryRouter initialEntries={[path]}><ExcuseNotificationLink item={{ notificationType, relatedEntityType: 'meeting', relatedEntityId: 'm1' }} /></MemoryRouter>,
);

test.each([
    ['/system-admin/notifications', 'meeting_live_shared', 'Xem live', '/system-admin/meeting/m1/live'],
    ['/employee', 'meeting_live_shared', 'Xem live', '/employee/meeting/m1/live'],
    ['/manager', 'attendance_excuse_submitted', 'Xem và duyệt lý do', '/manager/meeting/m1?focus=attendance'],
])('%s, %s', (path, type, label, href) => {
    show(path, type);
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
});

test('loại khác hoặc khu không có trang cuộc họp thì không có link', () => {
    show('/employee', 'reminder');
    show('/guard', 'meeting_live_shared');
    expect(screen.queryByRole('link')).toBeNull();
});
