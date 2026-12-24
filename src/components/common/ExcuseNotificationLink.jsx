import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

// Khu vực có trang chi tiết cuộc họp (routers/index.js: <khu>/meeting/:id).
const MEETING_AREAS = ['/system-admin', '/business-admin', '/manager', '/teacher', '/employee'];

/**
 * Thông báo lý do vắng/trễ (gửi lý do / kết quả duyệt) → link thẳng tới mục "Tình trạng điểm danh"
 * của cuộc họp, nơi chủ trì/thư ký bấm Duyệt / Từ chối.
 * Thông báo được mời xem trực tiếp → mở thẳng trang live.
 */
const TARGETS = {
    attendance_excuse_submitted: { label: 'Xem và duyệt lý do', path: '?focus=attendance' },
    attendance_excuse_reviewed: { label: 'Xem chi tiết', path: '?focus=attendance' },
    meeting_live_shared: { label: 'Xem live', path: '/live' },
};
const ExcuseNotificationLink = ({ item, onNavigate }) => {
    const { pathname } = useLocation();
    const target = TARGETS[item?.notificationType || item?.type];
    if (!target) return null;
    if (item?.relatedEntityType !== 'meeting' || !item?.relatedEntityId) return null;
    const area = MEETING_AREAS.find((a) => pathname === a || pathname.startsWith(`${a}/`));
    if (!area) return null;
    return (
        <Link
            to={`${area}/meeting/${item.relatedEntityId}${target.path}`}
            state={target.path === '/live' ? { from: pathname } : undefined}
            onClick={(e) => { e.stopPropagation(); onNavigate?.(); }}
            className="inline-flex items-center gap-1 w-fit text-xs font-semibold text-action-blue hover:underline"
        >
            {target.label}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
    );
};

export default ExcuseNotificationLink;
