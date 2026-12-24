/** Nhãn tình trạng điểm danh dùng chung cho báo cáo điểm chuyên cần, lịch sử cuộc họp và file Excel. */
export const CATEGORY_MAP = {
    not_recorded: { label: 'Chưa ghi nhận', cls: 'bg-slate-50 text-slate-600' },
    present:    { label: 'Có mặt',       cls: 'bg-emerald-50 text-emerald-700' },
    late:       { label: 'Đi trễ',       cls: 'bg-amber-50 text-amber-700' },
    left_early: { label: 'Về sớm',       cls: 'bg-orange-50 text-orange-700' },
    absent:     { label: 'Vắng mặt',     cls: 'bg-rose-50 text-rose-700' },
    excused:    { label: 'Có lý do',     cls: 'bg-sky-50 text-sky-700' },
    // Cuộc họp chưa kết thúc (trong ngày): chưa chốt vắng / chưa trừ điểm.
    not_arrived: { label: 'Chưa đến',    cls: 'bg-slate-100 text-slate-700' },
    upcoming:   { label: 'Chưa diễn ra', cls: 'bg-indigo-50 text-indigo-700' },
    // Chỉ dùng cho "tình trạng của tôi" trong lịch sử cá nhân.
    not_tracked: { label: 'Không điểm danh', cls: 'bg-slate-50 text-slate-500' },
    not_participant: { label: 'Không có trong danh sách', cls: 'bg-slate-50 text-slate-500' },
    cancelled:  { label: 'Đã hủy',       cls: 'bg-slate-50 text-slate-500' },
};

export const EXCUSE_MAP = {
    pending:  'Lý do chờ duyệt',
    approved: 'Lý do đã duyệt',
    rejected: 'Lý do bị từ chối',
};

export const CHECK_IN_METHOD_MAP = {
    door_camera: 'Nhận diện khuôn mặt',
    room_camera: 'Camera trong phòng',
    kiosk:       'Máy điểm danh',
    manual:      'Điểm danh thủ công',
    qr:          'Quét mã QR',
    system:      'Hệ thống',
};

export const excuseText = (i) => (i.excuseStatus ? `${EXCUSE_MAP[i.excuseStatus] || i.excuseStatus}${i.excuseReason ? `: ${i.excuseReason}` : ''}${i.excuseStatus === 'rejected' && i.excuseReviewNote ? ` (Từ chối: ${i.excuseReviewNote})` : ''}` : '');
