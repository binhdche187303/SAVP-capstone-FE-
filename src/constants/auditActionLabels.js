// Nhãn tiếng Việt cho audit_logs.action_type (màn Nhật ký hệ thống).
// GIỮ ĐỒNG BỘ với BE capstone-be/src/modules/administration/constants/audit-log-vn-labels.constant.ts
// (ACTION_TYPE_VN_MAP — dùng cho file Excel xuất ra) để màn hình và file Excel cùng một nhãn.
// Key viết thường, tra không phân biệt hoa/thường. Chỉ đổi chữ hiển thị — giá trị lọc gửi BE vẫn là mã gốc.
// Không thêm nhãn riêng của 1 module cho mã chung (create/update/delete...) — các mã này dùng cho mọi entity.
export const AUDIT_ACTION_VI = {
    'face_profile_review': 'Duyệt dữ liệu khuôn mặt',
    'face_profile_reject': 'Từ chối dữ liệu khuôn mặt',
    'biometric.consent.granted': 'Đồng ý xử lý dữ liệu khuôn mặt',
    'biometric.consent.withdrawn': 'Rút lại đồng ý xử lý dữ liệu khuôn mặt',
    'biometric.purge': 'Xóa hẳn dữ liệu khuôn mặt',
    'privacy.data_export': 'Tải dữ liệu cá nhân',
    'auth.mfa.enrolled': 'Đăng ký xác thực hai lớp',
    'auth.mfa.failed': 'Nhập sai mã xác thực hai lớp',
    'auth.mfa.reset': 'Đặt lại xác thực hai lớp',
    'password_change_success': 'Đổi mật khẩu thành công',
    'password_change_rate_limited': 'Tạm chặn đổi mật khẩu do thử quá nhiều lần',
    'password_reset_request': 'Yêu cầu đặt lại mật khẩu',
    'password_reset_success': 'Đặt lại mật khẩu thành công',
    'face.stranger.alert': 'Cảnh báo người lạ',
    'face.stranger.review': 'Xác nhận danh tính người lạ',
    'face.stranger.dismiss': 'Đóng cảnh báo người lạ',
    'face.stranger.reopen': 'Mở lại cảnh báo người lạ',
    'face.unmapped.map': 'Gán người dùng cho khuôn mặt chưa khớp',
    'release_room': 'Giải phóng phòng họp',
    'data_retention.purge': 'Dọn dữ liệu quá hạn lưu trữ',
    'configure_rtsp': 'Cấu hình luồng hình ảnh thiết bị',
    'rotate_face_server_token': 'Đổi khóa kết nối máy chủ nhận diện khuôn mặt',
    'revoke_face_server_token': 'Thu hồi kết nối máy chủ nhận diện khuôn mặt',
    'unassign_device': 'Gỡ thiết bị khỏi khu vực',
    'scheduling_participant_conflicts_check_create': 'Kiểm tra trùng lịch người tham dự',
    'public_visitor_verifications_request_create': 'Gửi mã xác minh cho khách',
    'dev_mock_anpr_event_create': 'Tạo sự kiện biển số thử nghiệm',
    'dev_test_mail_create': 'Gửi email thử',
    'dev_test_mail_verify_create': 'Kiểm tra kết nối email',
    'account.partner.create': 'Tạo tài khoản đối tác',
    'configure_floor_plan': 'Cấu hình ảnh mặt bằng',
    'remove_floor_plan': 'Xóa ảnh mặt bằng',
    'configure_layout': 'Cấu hình vị trí camera trên sơ đồ',
    'configure_recording': 'Cấu hình ghi hình camera',
    'hgvision_cameras_import_create': 'Nhập danh sách camera vào HGVision',
    'anpr_admin_vehicle_registrations_hgvision_sync_create': 'Đồng bộ đăng ký phương tiện sang HGVision',
    'notifications_read_update': 'Đánh dấu thông báo đã đọc',
    'minutes.ai_draft.generated': 'Tạo bản nháp biên bản họp tự động',
    'report_document_export': 'Xuất báo cáo theo mẫu',
    'report_template_create': 'Tạo mẫu báo cáo',
    'report_template_update': 'Cập nhật mẫu báo cáo',
    'report_template_delete': 'Xóa mẫu báo cáo',
    'report_schedule_create': 'Tạo lịch gửi báo cáo',
    'report_schedule_update': 'Cập nhật lịch gửi báo cáo',
    'report_schedule_enable': 'Kích hoạt lịch gửi báo cáo',
    'report_schedule_disable': 'Tạm dừng lịch gửi báo cáo',
    'report_schedule_duplicate': 'Sao chép lịch gửi báo cáo',
    'report_schedule_delete': 'Xóa lịch gửi báo cáo',
    'report_schedule_runs_retry_create': 'Gửi lại báo cáo theo lịch',
    'visitor_visit_approve': 'Duyệt lượt khách',
    'visitor_visit_reject': 'Từ chối lượt khách',
    'visitor_visit_cancel': 'Hủy lượt khách',
    'visitor_visit_extend': 'Gia hạn lượt khách',
    'visitor_visit_check_in': 'Ghi nhận khách vào khuôn viên',
    'visitor_visit_check_out': 'Ghi nhận khách rời khuôn viên',
    'visitor_visit_reassign_host': 'Đổi người tiếp khách',
    'visitor_visit_revoke': 'Thu hồi quyền ra vào của khách',
    'visitor_visit_update_access': 'Cập nhật quyền ra vào của khách',
    'visitor_visit_photo': 'Cập nhật ảnh của khách',
    'visitor_visit_close_manual': 'Đóng lượt khách thủ công',
    'visitor_visit_close_not_found': 'Đóng lượt khách không tìm thấy trong khuôn viên',
    iot_devices_check_availability_create: 'Kiểm tra kết nối thiết bị',
    iot_devices_probe_status_create: 'Kiểm tra trạng thái thiết bị',
    iot_devices_assign_room_create: 'Gán thiết bị vào phòng',
    iot_devices_disable_create: 'Vô hiệu hóa thiết bị',
    iot_devices_enable_create: 'Kích hoạt thiết bị',
    iot_devices_rtsp_config_update: 'Cấu hình luồng hình ảnh thiết bị',
    iot_devices_ai_config_update: 'Cấu hình nhận diện tự động của thiết bị',
    iot_devices_recording_policy_update: 'Cập nhật chính sách ghi hình thiết bị',
    iot_devices_layout_update: 'Cập nhật vị trí camera trên sơ đồ',
    iot_devices_layout_floor_plan_update: 'Cập nhật ảnh mặt bằng',
    iot_devices_layout_floor_plan_delete: 'Xóa ảnh mặt bằng',
    iot_devices_face_server_configure_create: 'Cấu hình máy chủ nhận diện khuôn mặt',
    iot_devices_face_server_revoke_create: 'Thu hồi kết nối máy chủ nhận diện khuôn mặt',
    iot_devices_face_server_rotate_create: 'Đổi khóa kết nối máy chủ nhận diện khuôn mặt',
    export_permission_denied: 'Từ chối xuất dữ liệu do không có quyền',
    login: 'Đăng nhập',
    login_success: 'Đăng nhập thành công',
    login_failed: 'Đăng nhập thất bại',
    logout: 'Đăng xuất',
    request_otp: 'Yêu cầu mã OTP',
    user_create: 'Thêm tài khoản',
    account_create: 'Thêm tài khoản',
    create_user: 'Thêm tài khoản',
    account_update: 'Cập nhật tài khoản',
    update_user: 'Cập nhật tài khoản',
    account_lock: 'Khóa tài khoản',
    lock_user: 'Khóa tài khoản',
    account_unlock: 'Mở khóa tài khoản',
    unlock_user: 'Mở khóa tài khoản',
    account_delete: 'Xóa tài khoản',
    delete_user: 'Xóa tài khoản',
    account_role_update: 'Cập nhật vai trò tài khoản',
    account_status_update: 'Cập nhật trạng thái tài khoản',
    account_import: 'Nhập danh sách tài khoản',
    partner_account_import: 'Nhập tài khoản đối tác',
    'account.partner.extend': 'Gia hạn tài khoản đối tác',
    'account.partner.lock_early': 'Khóa sớm tài khoản đối tác',
    export_users: 'Xuất tệp nhân viên',
    'avatar.updated': 'Cập nhật ảnh đại diện',
    avatar_update: 'Cập nhật ảnh đại diện',
    avatar_submit: 'Gửi ảnh đại diện chờ duyệt',
    role_assign: 'Gán vai trò',
    create_role: 'Tạo vai trò',
    update_role: 'Cập nhật vai trò',
    delete_role: 'Xóa vai trò',
    create_permission: 'Tạo quyền',
    assign_permission: 'Gán quyền',
    revoke_permission: 'Thu hồi quyền',
    toggle_permission: 'Bật/tắt quyền',
    update_permission: 'Cập nhật quyền',
    create: 'Tạo mới',
    update: 'Cập nhật',
    delete: 'Xóa',
    soft_delete: 'Xóa (lưu trữ)',
    view_detail: 'Xem chi tiết',
    approve: 'Phê duyệt',
    reject: 'Từ chối',
    enable: 'Kích hoạt',
    disable: 'Vô hiệu hóa',
    deactivate: 'Ngừng hoạt động',
    reactivate: 'Kích hoạt lại',
    export: 'Xuất dữ liệu',
    export_audit_logs: 'Xuất nhật ký hệ thống',
    expire: 'Hết hạn',
    assign_room: 'Gán phòng',
    'assign room': 'Gán phòng',
    auto_offline: 'Thiết bị mất kết nối',
    device_offline: 'Thiết bị mất kết nối',
    auto_online: 'Thiết bị kết nối lại',
    register_device: 'Đăng ký thiết bị',
    update_device: 'Cập nhật thiết bị',
    remove_device: 'Vô hiệu hóa thiết bị',
    assign_device: 'Gán thiết bị vào phòng',
    device_enable: 'Kích hoạt thiết bị',
    device_disable: 'Vô hiệu hóa thiết bị',
    configure_face_server: 'Cấu hình máy chủ nhận diện khuôn mặt',
    configure_ai: 'Cấu hình AI',
    resolve_fault: 'Xử lý sự cố thiết bị',
    confirm_fault: 'Xác nhận sự cố thiết bị',
    system_config_update: 'Cập nhật cấu hình hệ thống',
    update_config: 'Cập nhật cấu hình hệ thống',
    empty_room_alert_config_update: 'Cập nhật cảnh báo phòng chưa có người',
    no_show_config_update: 'Cập nhật cấu hình vắng mặt',
    early_vacancy_config_update: 'Cập nhật cấu hình trả phòng sớm',
    channel_map_config_update: 'Cập nhật ánh xạ kênh camera',
    ivss_presence_config_update: 'Cập nhật cấu hình hiện diện IVSS',
    security_alert_config_update: 'Cập nhật cấu hình cảnh báo an ninh',
    create_meeting: 'Tạo cuộc họp',
    start_meeting: 'Bắt đầu cuộc họp',
    end_meeting: 'Kết thúc cuộc họp',
    cancel_meeting: 'Hủy cuộc họp',
    meeting_cancel: 'Hủy cuộc họp',
    extend_meeting: 'Gia hạn cuộc họp',
    extend_meeting_pending: 'Yêu cầu gia hạn cuộc họp chờ duyệt',
    extend_meeting_reject: 'Từ chối gia hạn cuộc họp',
    extend_meeting_auto_rejected: 'Gia hạn cuộc họp bị tự động từ chối',
    meeting_request_approve: 'Duyệt yêu cầu đặt phòng họp',
    update_requested: 'Gửi yêu cầu cập nhật cuộc họp',
    update_room_requested: 'Gửi yêu cầu đổi phòng họp',
    update_room: 'Đổi phòng họp',
    add_participant: 'Thêm người tham gia',
    remove_participant: 'Xóa người tham gia',
    add_external_participant: 'Thêm khách mời bên ngoài',
    remove_external_participant: 'Xóa khách mời bên ngoài',
    import_participants: 'Nhập danh sách người tham gia',
    meeting_invitation_sent: 'Gửi lời mời họp',
    meeting_reminder_sent: 'Gửi nhắc lịch họp',
    meeting_reminder_scheduled: 'Lên lịch nhắc họp',
    meeting_cancellation_notification_resent: 'Gửi lại thông báo hủy họp',
    agenda_saved: 'Lưu chương trình họp',
    agenda_item_updated: 'Cập nhật mục chương trình họp',
    agenda_item_deleted: 'Xóa mục chương trình họp',
    meeting_agenda_attachment_uploaded: 'Tải lên tệp chương trình họp',
    meeting_agenda_attachment_deleted: 'Xóa tệp chương trình họp',
    no_show_manual_release: 'Giải phóng phòng vắng mặt thủ công',
    meeting_minutes_draft_created: 'Tạo bản nháp biên bản họp',
    meeting_minutes_updated: 'Cập nhật biên bản họp',
    meeting_minutes_issued: 'Ban hành biên bản họp',
    meeting_minutes_distributed: 'Phân phối biên bản họp',
    meeting_minutes_deleted: 'Xóa biên bản họp',
    meeting_minutes_exported: 'Xuất biên bản họp',
    meeting_minutes_shared: 'Chia sẻ biên bản họp',
    meeting_minutes_unshared: 'Hủy chia sẻ biên bản họp',
    meeting_minutes_live_share_toggled: 'Bật/tắt chia sẻ trực tiếp biên bản họp',
    meeting_minutes_resources_linked: 'Liên kết tài liệu vào biên bản họp',
    meeting_minutes_attachment_uploaded: 'Tải lên tệp đính kèm biên bản họp',
    meeting_minutes_attachment_deleted: 'Xóa tệp đính kèm biên bản họp',
    checkin_alert_sent: 'Gửi nhắc điểm danh',
    checkin_alert_skipped: 'Bỏ qua nhắc điểm danh',
    create_manual_attendance: 'Điểm danh thủ công',
    update_attendance_status: 'Cập nhật trạng thái điểm danh',
    update_attendance_record: 'Cập nhật bản ghi điểm danh',
    invalidate_attendance: 'Hủy bản ghi điểm danh',
    export_attendance: 'Xuất dữ liệu điểm danh',
    'biometric.upload': 'Tải lên dữ liệu khuôn mặt',
    'biometric.download': 'Tải xuống dữ liệu khuôn mặt',
    'biometric.approve': 'Duyệt dữ liệu khuôn mặt',
    'biometric.auto_approve_legacy': 'Tự động duyệt dữ liệu khuôn mặt cũ',
    'biometric.revoke': 'Thu hồi dữ liệu khuôn mặt',
    'biometric.reject': 'Từ chối dữ liệu khuôn mặt',
    'biometric.delete': 'Xóa dữ liệu khuôn mặt',
    'biometric.import_upload': 'Nhập hàng loạt dữ liệu khuôn mặt',
    'biometric.auto_revoked_on_role_downgrade': 'Tự động thu hồi dữ liệu khuôn mặt khi hạ vai trò',
    visitor_visit_create: 'Tạo lượt khách đến',
    'visitor visit create': 'Tạo lượt khách đến',
    'visitor visit approve': 'Duyệt lượt khách',
    'visitor visit check in': 'Khách vào khuôn viên',
    'visitor visit check out': 'Khách rời khuôn viên',
    'visitor visit reassign host': 'Đổi người tiếp khách',
    'visitor visit revoke': 'Thu hồi quyền ra vào của khách',
    'visitor.visit.create': 'Tạo lượt khách đến',
    'visitor.visit.approve': 'Duyệt lượt khách',
    'visitor.visit.check_in': 'Khách vào khuôn viên',
    'visitor.visit.check_out': 'Khách rời khuôn viên',
    'visitor.visit.reassign_host': 'Đổi người tiếp khách',
    'visitor.visit.revoke': 'Thu hồi quyền ra vào của khách',
    live_share_created: 'Tạo link xem live',
    live_share_revoked: 'Thu hồi link xem live',
    live_share_unlock_failed: 'Nhập sai mật khẩu link live',
    live_share_blocked: 'Khóa tạm link live',
    attendance_kiosk_created: 'Tạo máy điểm danh',
    attendance_kiosk_moved: 'Đổi phòng máy điểm danh',
    attendance_kiosk_renewed: 'Tạo lại link máy điểm danh',
    attendance_kiosk_revoked: 'Thu hồi máy điểm danh',
    attendance_kiosk_updated: 'Sửa máy điểm danh',
    attendance_kiosk_deleted: 'Xóa máy điểm danh',
    guest_invite_issued: 'Gửi lời mời khách',
    guest_invite_resent: 'Gửi lại lời mời khách',
    guest_admitted: 'Cho khách vào',
    guest_rejected: 'Từ chối khách',
    guest_access_revoked: 'Thu hồi quyền truy cập của khách',
    guest_otp_requested: 'Khách yêu cầu mã OTP',
    guest_otp_verified: 'Khách xác thực OTP thành công',
    guest_otp_verify_failed: 'Khách xác thực OTP thất bại',
    export_vehicle_report: 'Xuất báo cáo phương tiện',
    export_security_alert_report: 'Xuất báo cáo cảnh báo an ninh',
    export_room_utilization_report: 'Xuất báo cáo sử dụng phòng',
    export_meeting_activity_report: 'Xuất báo cáo hoạt động họp',
    export_gate_access_report: 'Xuất báo cáo ra vào cổng',
    report_center_export: 'Xuất báo cáo từ Trung tâm báo cáo',
    notification_failure: 'Gửi thông báo thất bại',
    notification_enqueue_failed: 'Xếp hàng thông báo thất bại',
    read_analytics_dashboard_overview: 'Xem thống kê tổng quan',
    read_analytics_room_dashboard: 'Xem thống kê bảng điều khiển phòng',
    read_analytics_room_detail: 'Xem thống kê chi tiết phòng',
    read_analytics_room_utilization_rate: 'Xem thống kê tỷ lệ sử dụng phòng',
    read_analytics_on_time_rate: 'Xem thống kê tỷ lệ đúng giờ',
    read_analytics_on_time_rate_users: 'Xem thống kê tỷ lệ đúng giờ theo người dùng',
    read_analytics_on_time_rate_me: 'Xem thống kê tỷ lệ đúng giờ của tôi',
    read_analytics_on_time_rate_late_history: 'Xem thống kê lịch sử đi muộn',
    read_analytics_no_show_rate: 'Xem thống kê tỷ lệ vắng mặt',
    read_analytics_meeting_count_by_period: 'Xem thống kê số cuộc họp theo kỳ',
    read_analytics_meeting_cancel_rate: 'Xem thống kê tỷ lệ hủy họp',
    read_analytics_meeting_status_breakdown: 'Xem thống kê trạng thái cuộc họp',
    read_analytics_meeting_average_duration: 'Xem thống kê thời lượng họp trung bình',
    read_analytics_security_alerts_daily_trend: 'Xem thống kê xu hướng cảnh báo an ninh theo ngày',
    read_analytics_audit_activity_hourly: 'Xem thống kê hoạt động hệ thống theo giờ',
    'biometric.auto_approve': 'Tự động duyệt dữ liệu khuôn mặt',
    'camera_trace.view': 'Xem truy vết camera',
    'user_journey.view': 'Xem hành trình người dùng',
    'meeting.create': 'Tạo cuộc họp',
    hgvision_plate_mismatch: 'Phát hiện lệch biển số với HGVision',
    hgvision_plate_restored: 'Khôi phục biển số trên HGVision',
    read_live_participants: 'Xem người tham gia đang họp',
    read_meeting_attendance: 'Xem điểm danh cuộc họp',
};

// Tên tài nguyên (đoạn đầu route) — dùng cho mã nhật ký tự động `<route>_<create|update|delete>`.
const RESOURCE_VI = {
    'zone_types': 'loại khu vực',
    vpdt_sync: 'đồng bộ lịch Văn phòng điện tử',
    auth: 'thông tin xác thực',
    auth_sso: 'đăng nhập qua tài khoản trường',
    room_camera: 'camera phòng họp',
    face_access_stranger_alerts: 'cảnh báo người lạ',
    face_access_unmapped_verifies: 'xác minh lượt nhận diện',
    admin_biometric_submissions: 'hồ sơ đăng ký khuôn mặt',
    admin_ivss_portrait: 'ảnh nhận diện khuôn mặt',
    attendance_violation_rules: 'quy định điểm chuyên cần',
    meetings_attendance_excuse: 'lý do vắng họp',
    meetings_attendance: 'điểm danh cuộc họp',
    guest_invites: 'lời mời khách',
    meeting_live_shares: 'link xem live cuộc họp',
    attendance_kiosks: 'máy điểm danh',
    notifications: 'thông báo',
    visitor_visits: 'lượt khách',
    report_schedule: 'lịch gửi báo cáo',
    report_template: 'mẫu báo cáo',
    admin: 'Quản trị', alert_rules: 'quy tắc cảnh báo', analytics: 'thống kê', anpr: 'nhận diện biển số',
    anpr_vehicle_registrations: 'đăng ký phương tiện',
    anpr_admin_vehicle_registrations: 'đăng ký phương tiện',
    anpr_vehicle_registrations_status: 'trạng thái đăng ký phương tiện',
    anpr_admin_control_list: 'danh sách biển số giám sát', anpr_admin_vehicles: 'xe đăng ký',
    attendance: 'điểm danh', audit_logs: 'nhật ký hệ thống', background_jobs: 'tác vụ nền',
    camera_groups: 'nhóm camera', camera_groups_members: 'camera trong nhóm', campus: 'khuôn viên',
    campus_dashboard: 'bảng điều khiển khuôn viên', class_attendance: 'điểm danh lớp học',
    departments: 'phòng ban', early_vacancy_config: 'cấu hình trả phòng sớm', equipments: 'thiết bị',
    face_access: 'ra vào bằng khuôn mặt', gate_access: 'ra vào cổng', hgvision: 'HGVision',
    iot_devices: 'thiết bị IoT', ivss: 'IVSS', live_meetings: 'phiên họp trực tiếp',
    meeting_calendar_roles: 'vai trò lịch', meeting_minutes: 'biên bản họp', meeting_requests: 'yêu cầu họp',
    meetings: 'cuộc họp', minutes_inbox: 'hộp biên bản', no_show_config: 'cấu hình vắng mặt',
    permissions: 'quyền hạn', person_control_list: 'danh sách người giám sát',
    report_schedule_runs: 'lượt chạy lịch báo cáo', report_schedules: 'lịch báo cáo',
    report_templates: 'mẫu báo cáo', reports: 'báo cáo', roles: 'vai trò', room_bookings: 'đặt phòng',
    rooms: 'phòng', security_alerts: 'cảnh báo an ninh', security_alerts_config: 'cấu hình cảnh báo an ninh',
    system_configurations: 'cấu hình hệ thống', transcripts: 'bản ghi lời nói', uel_sync: 'đồng bộ UEL',
    users: 'tài khoản', visitors: 'khách', zones: 'khu vực', me: 'hồ sơ cá nhân',
};
const AUTO_VERB_VI = { create: 'Thêm', update: 'Cập nhật', delete: 'Xóa' };

/** Mã tự động: `camera_groups_members_delete` → "Xóa camera trong nhóm". */
const formatAutoAction = (code) => {
    const m = /^(.+)_(create|update|delete)$/.exec(code);
    if (!m) return null;
    const parts = m[1].split('_');
    for (let i = parts.length; i > 0; i--) {
        const key = parts.slice(0, i).join('_');
        if (AUDIT_ENTITY_NAMES[key]) {
            return `${AUTO_VERB_VI[m[2]]} ${AUDIT_ENTITY_NAMES[key]}`;
        }
    }
    return null;
};

// Mã chưa có trong bảng: dịch các cụm phổ biến, phần còn lại giữ nguyên (giống BE translateActionTypeToVn).
const KEYWORD_FALLBACK = [
    [/\bvisitor visit approve\b/g, 'Duyệt lượt khách'],
    [/\bvisitor visit check in\b/g, 'Khách vào khuôn viên'],
    [/\bvisitor visit check out\b/g, 'Khách rời khuôn viên'],
    [/\bvisitor visit reassign host\b/g, 'Đổi người tiếp khách'],
    [/\bvisitor visit revoke\b/g, 'Thu hồi quyền ra vào của khách'],
    [/\bview detail\b/g, 'Xem chi tiết'],
    [/\bread analytics\b/g, 'Xem thống kê'],
    [/\bexport\b/g, 'Xuất'],
    [/\bcreate\b/g, 'Tạo mới'],
    [/\bupdate\b/g, 'Cập nhật'],
    [/\bdelete\b/g, 'Xóa'],
];

const GENERIC_ACTION_VERBS = {
    confirm: 'Xác nhận', create: 'Tạo mới', update: 'Cập nhật', delete: 'Xóa', soft_delete: 'Lưu trữ',
    view_detail: 'Xem chi tiết', approve: 'Phê duyệt', reject: 'Từ chối',
    enable: 'Kích hoạt', disable: 'Vô hiệu hóa', deactivate: 'Ngừng hoạt động',
    reactivate: 'Kích hoạt lại', expire: 'Hết hạn', export: 'Xuất dữ liệu',
};
const AUDIT_ENTITY_NAMES = {
    ...RESOURCE_VI,
    iot_devices: 'thiết bị', equipment: 'trang thiết bị', equipments: 'trang thiết bị',
    meeting_request: 'yêu cầu đặt phòng họp', meeting_requests: 'yêu cầu đặt phòng họp',
    meeting: 'cuộc họp', department: 'phòng ban', recording_configs: 'cấu hình ghi hình',
    face_profile: 'dữ liệu khuôn mặt', face_profiles: 'dữ liệu khuôn mặt',
    zones: 'khu vực giám sát', role: 'vai trò', permission: 'quyền hạn',
};

export const formatAuditAction = (action, entityType) => {
    if (!action) return '';
    const verb = GENERIC_ACTION_VERBS[action.toLowerCase()];
    const entity = AUDIT_ENTITY_NAMES[entityType?.trim().toLowerCase()];
    if (verb) return entity ? `${verb} ${entity}` : `${verb} dữ liệu (chưa xác định đối tượng)`;
    const mapped = AUDIT_ACTION_VI[action.toLowerCase()];
    if (mapped) return mapped;
    const auto = formatAutoAction(action.toLowerCase());
    if (auto) return auto;
    const words = action.toLowerCase().split(/[\s_.-]+/).filter(Boolean);
    let text = words.join(' ');
    for (const [pattern, replacement] of KEYWORD_FALLBACK) text = text.replace(pattern, replacement);
    // Còn sót từ tiếng Anh của mã: nói rõ là thao tác khác kèm mã, không hiện câu nửa Anh nửa Việt.
    if (!text || text.toLowerCase().split(' ').some((w) => words.includes(w))) return `Thao tác khác (${action})`;
    return text.charAt(0).toUpperCase() + text.slice(1);
};

/**
 * Gom mã cùng nhãn (vd UPDATE_ROOM / room_update) thành 1 lựa chọn, cộng dồn số,
 * sắp theo nhãn A→Z. value = các mã nối bằng '|'.
 */
export const formatAuditActionOption = ({ actionType, entityTypes = [], entity_types = [] }) => {
    entityTypes = entityTypes.length ? entityTypes : entity_types;
    const names = [...new Set(entityTypes.map(type => AUDIT_ENTITY_NAMES[type?.trim().toLowerCase()]).filter(Boolean))];
    const verb = GENERIC_ACTION_VERBS[actionType?.toLowerCase()];
    if (verb && names.length) return names.length === 1 ? `${verb} ${names[0]}` : `${verb}: ${names.join(', ')}`;
    return formatAuditAction(actionType);
};

export const groupAuditActionOptions = (actionTypes = []) => {
    const byLabel = new Map();
    for (const entry of actionTypes) {
        const { actionType, count } = entry;
        if (!actionType) continue;
        const label = formatAuditActionOption(entry);
        const g = byLabel.get(label) ?? { label, codes: [], count: 0 };
        g.codes.push(actionType);
        g.count += Number(count) || 0;
        byLabel.set(label, g);
    }
    return [...byLabel.values()]
        .map((g) => ({ ...g, value: g.codes.join('|') }))
        .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
};

/** Lựa chọn dropdown ('a|b' hoặc mảng) → danh sách mã gửi BE. */
export const expandAuditActionSelection = (selection) => {
    const codes = (Array.isArray(selection) ? selection : [selection])
        .flatMap((v) => (v ? String(v).split('|') : []))
        .filter(Boolean);
    if (!codes.length) return undefined;
    return codes.length === 1 ? codes[0] : codes;
};
