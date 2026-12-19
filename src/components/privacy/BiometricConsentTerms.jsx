/**
 * ISO F14/F08 — nội dung điều khoản xử lý dữ liệu khuôn mặt. Chỉ nêu đúng những gì hệ thống đang làm.
 * Sửa nội dung ở đây thì PHẢI tăng BIOMETRIC_TERMS_VERSION ở BE (common/constants/biometric-consent.constants.ts)
 * để mọi người được hỏi xác nhận lại.
 */
const BiometricConsentTerms = ({ version }) => (
    <div className="space-y-3 text-sm leading-relaxed text-slate-blue">
        <p className="text-xs text-slate-blue/80">Phiên bản điều khoản: <span className="font-mono">{version || '—'}</span></p>
        <div>
            <p className="font-semibold text-midnight-indigo">Dữ liệu được xử lý</p>
            <p>Ảnh khuôn mặt (các góc) đã đăng ký cho tài khoản của bạn, và đặc trưng khuôn mặt do hệ thống camera nhận diện tạo ra từ các ảnh đó.</p>
        </div>
        <div>
            <p className="font-semibold text-midnight-indigo">Mục đích</p>
            <p>Tự động nhận diện bạn để ghi nhận ra/vào, điểm danh lớp học và cuộc họp, và cảnh báo an ninh trong khuôn viên Trường. Không dùng cho mục đích khác.</p>
        </div>
        <div>
            <p className="font-semibold text-midnight-indigo">Nơi lưu và người được xem</p>
            <p>Lưu trên máy chủ và thiết bị nhận diện do Trường quản lý. Chỉ người có thẩm quyền trong Trường được xem. Không chia sẻ cho bên thứ ba ngoài mục đích trên.</p>
        </div>
        <div>
            <p className="font-semibold text-midnight-indigo">Thời hạn lưu</p>
            <p>Ảnh đăng ký được giữ trong thời gian tài khoản còn hoạt động, hoặc đến khi bạn rút lại đồng ý. Ảnh chụp lúc nhận diện và lịch sử ra/vào được tự động xoá theo thời hạn lưu do Trường cấu hình.</p>
        </div>
        <div>
            <p className="font-semibold text-midnight-indigo">Quyền của bạn</p>
            <p>Bạn có thể tải dữ liệu cá nhân của mình, và rút lại đồng ý bất kỳ lúc nào tại trang Hồ sơ cá nhân. Khi rút lại, ảnh và đặc trưng khuôn mặt của bạn bị xoá, hệ thống không nhận diện bạn bằng khuôn mặt nữa. Thắc mắc vui lòng liên hệ quản trị hệ thống của Trường.</p>
        </div>
    </div>
);

export default BiometricConsentTerms;
