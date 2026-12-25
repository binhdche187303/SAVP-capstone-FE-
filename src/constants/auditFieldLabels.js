// Nhãn tiếng Việt cho tên trường và giá trị trong chi tiết nhật ký (GET /audit-logs/:id).
// Trường chưa có nhãn vẫn hiện, nhưng nằm trong khối "Thông tin kỹ thuật" để không lẫn với phần đọc được.
const FIELD_VI = {
    accessStatus: 'Trạng thái truy cập', accountStatus: 'Trạng thái tài khoản', accountType: 'Loại tài khoản',
    accountExpiresAt: 'Tài khoản hết hạn lúc', active: 'Đang dùng', actualEndTime: 'Giờ kết thúc thực tế',
    actualStartTime: 'Giờ bắt đầu thực tế', administrativeStatus: 'Trạng thái vận hành', affectedMeetingIds: 'Cuộc họp bị ảnh hưởng',
    alertType: 'Loại cảnh báo', allowFrom: 'Cho phép từ', allowTo: 'Cho phép đến', allowRecording: 'Cho phép ghi hình',
    approvalStatus: 'Trạng thái duyệt', areaName: 'Khu vực', assignedPermissionIds: 'Quyền được cấp',
    attempts: 'Số lần thử', attendanceEnabled: 'Có điểm danh', attendanceStatus: 'Kết quả điểm danh',
    attendanceSource: 'Nguồn điểm danh', autoAddedDueToDependency: 'Quyền được cấp kèm', bookingStatus: 'Trạng thái đặt phòng',
    building: 'Tòa nhà', cameraId: 'Camera', cameraIds: 'Camera', cameraName: 'Camera', cameraNames: 'Camera',
    cancellationReason: 'Lý do hủy', cancelledCount: 'Số bị hủy', capacity: 'Sức chứa', capturedAt: 'Thời điểm ghi hình',
    changeReason: 'Lý do thay đổi', changedFields: 'Trường đã sửa', channel: 'Kênh', channelId: 'Kênh camera', channels: 'Kênh gửi',
    checkInTime: 'Giờ vào', checkOutTime: 'Giờ ra', code: 'Mã', comparisonFrom: 'So sánh từ', comparisonTo: 'So sánh đến',
    comparisonMode: 'Cách so sánh', completedMeetingCount: 'Số cuộc họp đã xong', content: 'Nội dung', count: 'Số lượng',
    createdAt: 'Tạo lúc', currentStatus: 'Trạng thái hiện tại', date: 'Ngày', days: 'Số ngày', daysOfWeek: 'Ngày trong tuần',
    deadlineMinutes: 'Hạn chót (phút)', decisionBy: 'Người quyết định', decisionNote: 'Ghi chú quyết định', deletedAt: 'Xóa lúc',
    departmentCode: 'Mã đơn vị', departmentId: 'Đơn vị', departmentIds: 'Đơn vị', departmentName: 'Đơn vị', description: 'Mô tả',
    deviceCode: 'Mã thiết bị', deviceId: 'Thiết bị', deviceIds: 'Thiết bị', deviceName: 'Tên thiết bị', deviceStatus: 'Trạng thái thiết bị',
    deviceType: 'Loại thiết bị', directManagerId: 'Quản lý trực tiếp', displayName: 'Tên hiển thị', duplicates: 'Dòng bị trùng',
    earlyCheckinMinutes: 'Được vào sớm (phút)', earlyLeaveThresholdMinutes: 'Ngưỡng về sớm (phút)', email: 'Email', employeeCode: 'Mã nhân sự', enabled: 'Đang bật',
    endDate: 'Đến ngày', endTime: 'Giờ kết thúc', entity: 'Phân hệ', expectedAttendeeCount: 'Số người dự kiến', expiresAt: 'Hết hạn lúc',
    extensionMinutes: 'Gia hạn (phút)', failedCount: 'Số lỗi', fileId: 'Tệp', fileName: 'Tên tệp', flagged: 'Đánh dấu vi phạm',
    floor: 'Tầng', floorKey: 'Tầng', format: 'Định dạng', from: 'Từ', fromStatus: 'Trạng thái trước', fullName: 'Họ và tên',
    gateId: 'Cổng', graceMinutes: 'Thời gian ân hạn (phút)', granularity: 'Gộp theo', groupId: 'Nhóm', grantedBy: 'Người cấp quyền',
    hasCamera: 'Có camera', hasDisplay: 'Có màn hình', hasMicrophone: 'Có micro', hostAlerted: 'Đã báo chủ trì', hostId: 'Chủ trì',
    importSource: 'Nguồn nhập', inCount: 'Số lượt vào', outCount: 'Số lượt ra', invitedBy: 'Người mời', isActive: 'Đang dùng',
    isDefaultExport: 'Mẫu mặc định', issuedAt: 'Ban hành lúc', issuedBy: 'Người ban hành', key: 'Cấu hình', kind: 'Loại',
    lateGraceMinutes: 'Ân hạn đi trễ (phút)', lateMeetingCount: 'Số cuộc họp có người trễ', lateMinutes: 'Số phút trễ',
    leadershipTitle: 'Chức danh lãnh đạo', limit: 'Số dòng tối đa', listType: 'Loại danh sách', locationDescription: 'Mô tả vị trí',
    managerUserId: 'Trưởng đơn vị', mediaFileId: 'Tệp', meetingCode: 'Mã cuộc họp', meetingCount: 'Số cuộc họp', meetingId: 'Cuộc họp',
    meetingStatus: 'Trạng thái cuộc họp', meetingType: 'Loại cuộc họp', message: 'Nội dung', method: 'Cách thực hiện', minutes: 'Số phút',
    mode: 'Chế độ', moduleCode: 'Nhóm quyền', name: 'Tên', newEndTime: 'Giờ kết thúc mới', newRoomId: 'Phòng mới', newRoom: 'Phòng mới',
    noShowCount: 'Số lượt vắng', note: 'Ghi chú', notes: 'Ghi chú', noteType: 'Loại ghi chú', oldRoomId: 'Phòng cũ', oldRoom: 'Phòng cũ',
    organizationName: 'Đơn vị công tác', organizerEmail: 'Email người tổ chức', organizerId: 'Người tổ chức', page: 'Trang',
    parentDepartmentId: 'Đơn vị cấp trên', participantId: 'Thành viên', participantRole: 'Vai trò trong cuộc họp', participantUserIds: 'Thành viên',
    participantsAlerted: 'Số người đã nhắc', penaltyPoints: 'Điểm trừ', permissionCode: 'Mã quyền', permissionId: 'Quyền', permissionIds: 'Quyền',
    permissionName: 'Tên quyền', personCode: 'Mã người', personRole: 'Vai trò', phoneNumber: 'Số điện thoại', plateNumber: 'Biển số',
    plateRaw: 'Biển số đọc được', positionTitle: 'Chức vụ', previousStatus: 'Trạng thái trước', priority: 'Mức ưu tiên', q: 'Từ khóa',
    queuedRecipientCount: 'Số người sẽ nhận', rankBy: 'Xếp hạng theo', reason: 'Lý do', reasonCode: 'Lý do', recipients: 'Người nhận',
    recipientNames: 'Người nhận', recipientScope: 'Phạm vi người nhận', recordId: 'Bản ghi', rejectionReason: 'Lý do từ chối', reminderType: 'Loại nhắc',
    removed: 'Đã gỡ', removedAt: 'Gỡ lúc', removedByUserId: 'Người gỡ', removedUserId: 'Người bị gỡ', reportType: 'Loại báo cáo',
    requestType: 'Loại yêu cầu', requestedEndTime: 'Giờ kết thúc đề nghị', resolutionNote: 'Ghi chú xử lý', resolutionStatus: 'Kết quả xử lý',
    resolvedScopeDepartmentIds: 'Đơn vị trong phạm vi', resolvedScopeRoomIds: 'Phòng trong phạm vi', restoredFromCamera: 'Trở về kết quả camera',
    resultCount: 'Số kết quả', retentionDays: 'Số ngày lưu', reviewedAt: 'Duyệt lúc', reviewedBy: 'Người duyệt', revisionNote: 'Ghi chú sửa đổi',
    role: 'Vai trò', roleCode: 'Vai trò', roleId: 'Vai trò', roleIds: 'Vai trò', roleName: 'Tên vai trò', roomCode: 'Mã phòng', roomCount: 'Số phòng',
    roomId: 'Phòng', roomIds: 'Phòng', roomName: 'Phòng', roomType: 'Loại phòng', rowCount: 'Số dòng dữ liệu', ruleName: 'Tên quy tắc',
    scope: 'Phạm vi', search: 'Từ khóa', secretaryId: 'Thư ký', sendAt: 'Gửi lúc', servedRoomIds: 'Phòng phục vụ', severity: 'Mức độ',
    similarity: 'Độ giống', siteName: 'Địa điểm', skippedAlreadyAssigned: 'Quyền đã có sẵn', skippedRecipientCount: 'Số người bỏ qua', sortBy: 'Sắp xếp theo',
    source: 'Nguồn', startDate: 'Từ ngày', startTime: 'Giờ bắt đầu', status: 'Trạng thái', successCount: 'Số thành công', tags: 'Nhãn',
    targetId: 'Đối tượng', targetUserId: 'Người được xem', templateId: 'Mẫu báo cáo', termsVersion: 'Phiên bản điều khoản', text: 'Nội dung',
    thresholdMinutes: 'Ngưỡng (phút)', title: 'Tiêu đề', titles: 'Chức danh', to: 'Đến', toStatus: 'Trạng thái sau', totalAlerted: 'Số người đã nhắc',
    totalCount: 'Tổng số', totalFound: 'Số tìm thấy', totalInPeriod: 'Tổng trong kỳ', totalMatching: 'Số dòng khớp', totalMeetingCount: 'Tổng số cuộc họp',
    totalRequiredParticipants: 'Số người phải dự', totalRows: 'Tổng số dòng', totalToday: 'Tổng hôm nay', totalUsers: 'Tổng số người dùng',
    type: 'Loại', updatedAt: 'Cập nhật lúc', updatedFields: 'Trường đã sửa', userId: 'Người dùng', userIds: 'Người dùng', username: 'Tên đăng nhập',
    validFrom: 'Hiệu lực từ', validTo: 'Hiệu lực đến', value: 'Giá trị', vehicleType: 'Loại xe', verifiedAt: 'Xác nhận lúc', verifiedBy: 'Người xác nhận',
    versionNo: 'Phiên bản', viewerRole: 'Vai trò người xem', visitorPolicy: 'Quy định khách', zoneCategory: 'Nhóm khu vực', zoneCode: 'Mã khu vực',
    zoneId: 'Khu vực', zoneIds: 'Khu vực', zoneName: 'Tên khu vực', zoneType: 'Loại khu vực',
};

const CONFIG_VI = {
    access_log_retention_days: 'Số ngày lưu nhật ký ra/vào', audit_log_retention_days: 'Số ngày lưu nhật ký hệ thống',
    'attendance.late_grace_minutes': 'Ân hạn đi muộn (phút)', 'campus.journey.gap_threshold_seconds': 'Ngưỡng nối hành trình (giây)',
    data_retention_enabled: 'Tự dọn dữ liệu quá hạn', early_departure_threshold_minutes: 'Ngưỡng về sớm (phút)', grace_minutes: 'Thời gian ân hạn (phút)',
    is_auto_release_enabled: 'Tự trả phòng khi không có người đến', is_early_release_enabled: 'Tự trả phòng khi trống sớm', is_host_warning_enabled: 'Nhắc chủ trì',
    is_recording_consent_required: 'Bắt buộc đồng ý ghi hình', 'ivss.channel_direction_map': 'Chiều vào/ra của kênh camera',
    'ivss.channel_presence_zone_map': 'Khu vực hiện diện của kênh camera', 'ivss.channel_room_map': 'Phòng của kênh camera',
    'ivss.channel_zone_map': 'Khu vực cổng của kênh camera', 'ivss.presence.gap_threshold_seconds': 'Ngưỡng hiện diện (giây)',
    no_show_threshold_minutes: 'Ngưỡng tính vắng (phút)', overrun_grace_minutes: 'Cho phép họp lố giờ (phút)',
    recording_retention_days: 'Số ngày lưu bản ghi', snapshot_retention_days: 'Số ngày lưu ảnh chụp', gate_main_cfg: 'Cổng chính',
};

// Giá trị viết theo mã; tra không phân biệt trường vì các mã này cùng nghĩa ở mọi phân hệ.
const VALUE_VI = {
    active: 'Đang dùng', inactive: 'Ngừng dùng', locked: 'Đã khóa', disabled: 'Vô hiệu', enabled: 'Đang bật', maintenance: 'Bảo trì', online: 'Đang kết nối', offline: 'Mất kết nối',
    draft: 'Bản nháp', pending: 'Chờ duyệt', pending_approval: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', cancelled: 'Đã hủy', canceled: 'Đã hủy',
    scheduled: 'Đã lên lịch', in_progress: 'Đang diễn ra', completed: 'Đã kết thúc', expired: 'Hết hạn', released: 'Đã trả phòng', confirmed: 'Đã xác nhận',
    new: 'Mới', acknowledged: 'Đã tiếp nhận', resolved: 'Đã xử lý', issued: 'Đã ban hành', revoked: 'Đã thu hồi', removed: 'Đã gỡ',
    present: 'Có mặt', late: 'Đi trễ', absent: 'Vắng', excused: 'Có lý do', invalidated: 'Đã hủy hiệu lực',
    info: 'Thông tin', warning: 'Cảnh báo', error: 'Lỗi', critical: 'Nghiêm trọng', low: 'Thấp', medium: 'Trung bình', high: 'Cao',
    password: 'Mật khẩu', wrong_password: 'Sai mật khẩu', manual: 'Nhập tay', self_confirm: 'Tự xác nhận', camera: 'Camera', face: 'Khuôn mặt',
    enter: 'Vào', leave: 'Ra', seen: 'Chỉ ghi nhận', corridor: 'Hành lang', day: 'Ngày', week: 'Tuần', month: 'Tháng', room: 'Phòng', previous_period: 'Kỳ trước',
    ip_camera: 'Camera IP', room_camera: 'Camera phòng họp', door_camera: 'Camera cửa', anpr_camera: 'Camera biển số', face_server: 'Máy chủ nhận diện khuôn mặt',
    pending_reset: 'Chờ đổi mật khẩu', exit_unrecorded: 'Chưa ghi nhận giờ ra', must_leave: 'Phải rời đi',
    checked_in: 'Đã vào', checked_out: 'Đã ra', available: 'Sẵn sàng', closed: 'Đã đóng', blocked: 'Bị chặn',
    host: 'Chủ trì', secretary: 'Thư ký', note_taker: 'Thư ký', participant: 'Thành viên', organizer: 'Người tổ chức',
    system_admin: 'Quản trị hệ thống', business_admin: 'Quản trị nghiệp vụ', manager: 'Trưởng đơn vị', employee: 'Cán bộ, viên chức',
    teacher: 'Giảng viên', student: 'Sinh viên', guard: 'Bảo vệ',
};

const camel = (s) => s.replace(/_+([a-z0-9])/g, (_, c) => c.toUpperCase());
const pad = (n) => String(n).padStart(2, '0');

/** `filter.from` → "Từ"; `mappings.2.userId` → "Người dùng (2)"; không có nhãn ⇒ null. */
export const auditFieldLabel = (path, configKey = '') => {
    const parts = String(path).split('.');
    const last = parts[parts.length - 1];
    if (/^\d+$/.test(last)) {
        if (/channel/.test(configKey)) return `Kênh ${last}`;
        const parent = FIELD_VI[camel(parts[parts.length - 2] || '')];
        return parent ? `${parent} (${last})` : null;
    }
    const label = FIELD_VI[camel(last)];
    const index = parts.slice(0, -1).reverse().find((p) => /^\d+$/.test(p));
    return label && index ? `${label} (${index})` : label || null;
};

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_ITEMS = 30;

export const auditFieldValue = (value, key = '') => {
    if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return 'Chưa cung cấp';
    if (typeof value === 'boolean') return value ? 'Có' : 'Không';
    if (Array.isArray(value)) {
        const items = value.slice(0, MAX_ITEMS).map((v) => auditFieldValue(v, key)).join(', ');
        return value.length > MAX_ITEMS ? `${items} … (+${value.length - MAX_ITEMS})` : items;
    }
    if (typeof value === 'object') return JSON.stringify(value);
    if (typeof value === 'number') return String(value);
    const text = String(value);
    if (key === 'key') return CONFIG_VI[text] || text;
    if (key === 'updatedFields' || key === 'changedFields') return FIELD_VI[camel(text)] || text;
    if (text === 'true' || text === 'false') return text === 'true' ? 'Có' : 'Không';
    if (DATE_TIME.test(text) && !Number.isNaN(Date.parse(text))) {
        const d = new Date(text);
        return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    }
    const day = text.match(DATE_ONLY);
    if (day) return `${day[3]}/${day[2]}/${day[1]}`;
    return VALUE_VI[text.toLowerCase()] || text;
};
