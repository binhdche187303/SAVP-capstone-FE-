/** Câu lỗi tiếng Anh máy chủ còn trả về → câu tiếng Việt cho người dùng. Xét từ trên xuống, khớp câu đầu tiên. */
const RULES = [
    [/attendance list is not open yet|please come back when the meeting starts/, 'Danh sách điểm danh chưa được mở. Vui lòng quay lại khi cuộc họp bắt đầu.'],
    [/unauthorized/, 'Phiên làm việc không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'],
    [/forbidden/, 'Bạn không có quyền thực hiện hành động này.'],
    [/invalid credentials/, 'Tài khoản hoặc mật khẩu không chính xác.'],
    [/email is already in use/, 'Email này đã được đăng ký sử dụng bởi người dùng khác.'],
    [/username is already in use/, 'Tên đăng nhập này đã được đăng ký sử dụng.'],
    [/meeting has already ended/, 'Cuộc họp này đã kết thúc.'],
    [/room is already booked during this time range/, 'Phòng họp đã được đặt trong khung giờ này. Vui lòng chọn phòng khác.'],
    [/pdpa consent is required/, 'Bạn phải đồng ý với cam kết bảo vệ dữ liệu cá nhân (PDPA) khi kích hoạt ghi âm/ghi hình.'],
    [/cannot book meeting in the past/, 'Không thể đặt cuộc họp trong quá khứ.'],
    [/meeting time range is invalid/, 'Khung giờ cuộc họp không hợp lệ.'],

    [/do not have (permission|access)|outside your scope|you can only view your own|only meeting participants can|you are not the /, 'Bạn không có quyền xem dữ liệu này.'],

    [/^room not found/, 'Không tìm thấy phòng họp.'],
    [/^meeting not found/, 'Không tìm thấy cuộc họp.'],
    [/^(user|owning user) not found/, 'Không tìm thấy người dùng.'],
    [/^camera( device)? not found/, 'Không tìm thấy camera.'],
    [/^(iot )?device not found/, 'Không tìm thấy thiết bị.'],
    [/^zone not found/, 'Không tìm thấy khu vực.'],
    [/^student not found/, 'Không tìm thấy sinh viên trong lớp.'],
    [/^attendance record not found/, 'Không tìm thấy lượt điểm danh.'],
    [/^biometric submission not found/, 'Không tìm thấy hồ sơ khuôn mặt.'],
    [/not found|does not belong to|khong tim thay/, 'Không tìm thấy dữ liệu yêu cầu.'],

    [/^device code already exists/, 'Mã thiết bị này đã có trong hệ thống.'],
    [/^mac address already exists/, 'Địa chỉ MAC này đã có trong hệ thống.'],
    [/^attendance record already exists/, 'Người này đã có lượt điểm danh trong cuộc họp.'],
    [/not a participant of this meeting/, 'Người này không có trong danh sách dự cuộc họp.'],
    [/^meeting is not in (progress|a state)/, 'Cuộc họp chưa bắt đầu hoặc đã hủy nên chưa điểm danh được.'],
    [/is required to invalidate|^rejection reason is required/, 'Vui lòng nhập lý do.'],
    [/^biometric submission is not in/, 'Hồ sơ này đã được xử lý trước đó. Vui lòng tải lại trang.'],
    [/^no-show case is already|booking is no longer/, 'Trường hợp này đã được xử lý trước đó. Vui lòng tải lại trang.'],
    [/already mapped to another user/, 'Khuôn mặt này đang gắn với người khác. Vui lòng gỡ liên kết cũ trước.'],
    [/^room is not active/, 'Phòng họp đang ngừng hoạt động.'],
    [/^portrait (must be|exceeds)/, 'Ảnh chân dung phải là JPG hoặc PNG và không quá dung lượng cho phép.'],
    [/must be assigned to a room/, 'Vui lòng gắn thiết bị vào phòng trước.'],
    [/^only .*(cameras|devices) can|does not support|is not supported/, 'Loại thiết bị này không dùng được chức năng này.'],
    [/^no updatable fields|^at least one .*(field|is required)/, 'Chưa có thay đổi nào để lưu.'],
    [/^date range exceeds/, 'Khoảng thời gian đã chọn quá dài. Vui lòng chọn ngắn hơn.'],
    [/before or equal to|must not be after|cannot be earlier than/, 'Ngày bắt đầu phải trước ngày kết thúc.'],
    [/must be |is required|are required|must be provided|^invalid (preset|comparison|uuid)|validation failed|not a valid/, 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.'],
];

const VIETNAMESE = /[à-ỹđ]/i;

export const translateServerMessage = (message) => {
    if (typeof message !== 'string' || VIETNAMESE.test(message)) return message;
    const text = message.toLowerCase().trim();
    return RULES.find(([pattern]) => pattern.test(text))?.[1] || message;
};
