import { validateVisitorFields } from './visitorValidation';

const NOW = new Date('2026-12-08T09:00:00+07:00').getTime();
const visitor = (over = {}) => ({ fullName: 'Trần Thị Demo', phone: '0912345678', email: 'demo@example.com', idNumber: '', organization: '', plateNumber: '', ...over });
const step0 = (over) => validateVisitorFields(0, { visitor: visitor(over) }, NOW);
const step1 = (over = {}) => validateVisitorFields(1, {
    visitor: visitor(over.visitor),
    host: { id: 'h1' },
    purpose: 'Làm việc',
    schedule: { scheduledFrom: '2026-12-08T10:00', scheduledTo: '2026-12-08T12:00' },
    ...over,
}, NOW);

describe('validateVisitorFields — bước thông tin khách', () => {
    test('dữ liệu hợp lệ → không lỗi', () => {
        expect(step0()).toEqual({});
    });

    test('báo lỗi CÙNG LÚC cho mọi ô sai, không dừng ở ô đầu tiên', () => {
        const errors = step0({ fullName: '', phone: 'đâ', email: 'ádad', idNumber: 'đâ' });
        expect(Object.keys(errors).sort()).toEqual(['email', 'fullName', 'idNumber', 'phone']);
    });

    test('số điện thoại: trống, sai định dạng, và chấp nhận +84 / dấu cách như backend', () => {
        expect(step0({ phone: '' }).phone).toBe('Vui lòng nhập số điện thoại');
        expect(step0({ phone: '12345' }).phone).toMatch(/^Số điện thoại không hợp lệ/);
        expect(step0({ phone: '091234567' }).phone).toMatch(/^Số điện thoại không hợp lệ/);
        expect(step0({ phone: '+84 912 345 678' }).phone).toBeUndefined();
        expect(step0({ phone: '0912.345.678' }).phone).toBeUndefined();
    });

    test('email: trống và sai định dạng có thông báo riêng', () => {
        expect(step0({ email: '' }).email).toBe('Vui lòng nhập email để nhận kết quả duyệt');
        expect(step0({ email: 'ádad' }).email).toMatch(/^Email không đúng định dạng/);
        expect(step0({ email: 'a@b' }).email).toMatch(/^Email không đúng định dạng/);
    });

    test('họ tên và đơn vị: chặn ký tự < > như backend', () => {
        expect(step0({ fullName: '  ' }).fullName).toBe('Vui lòng nhập họ tên khách');
        expect(step0({ fullName: '<b>x</b>' }).fullName).toBe('Họ tên khách không được chứa ký tự < hoặc >');
        expect(step0({ organization: 'A<B' }).organization).toBe('Tên đơn vị không được chứa ký tự < hoặc >');
    });

    test('CCCD/hộ chiếu không bắt buộc; nếu nhập thì chỉ chữ và số, 6–20 ký tự', () => {
        expect(step0({ idNumber: '' }).idNumber).toBeUndefined();
        expect(step0({ idNumber: '079123456789' }).idNumber).toBeUndefined();
        expect(step0({ idNumber: 'C1234567' }).idNumber).toBeUndefined();
        expect(step0({ idNumber: 'đâ' }).idNumber).toMatch(/chỉ gồm chữ và số/);
        expect(step0({ idNumber: '12345' }).idNumber).toMatch(/6–20 ký tự/);
    });
});

describe('validateVisitorFields — bước chuyến thăm', () => {
    test('dữ liệu hợp lệ → không lỗi', () => {
        expect(step1()).toEqual({});
    });

    test('thiếu người cần gặp và mục đích → báo cả hai', () => {
        const errors = step1({ host: null, purpose: '' });
        expect(errors.host).toBe('Vui lòng chọn người cần gặp');
        expect(errors.purpose).toBe('Vui lòng chọn mục đích');
    });

    test('thời gian: quá khứ, kết thúc trước bắt đầu, quá 7 ngày', () => {
        expect(step1({ schedule: { scheduledFrom: '2026-12-07T10:00', scheduledTo: '2026-12-07T12:00' } }).scheduledFrom)
            .toBe('Thời gian bắt đầu không được ở quá khứ');
        expect(step1({ schedule: { scheduledFrom: '2026-12-08T12:00', scheduledTo: '2026-12-08T10:00' } }).scheduledTo)
            .toBe('Thời gian kết thúc phải sau thời gian bắt đầu');
        expect(step1({ schedule: { scheduledFrom: '2026-12-08T10:00', scheduledTo: '2026-12-20T10:00' } }).scheduledTo)
            .toBe('Khung giờ hẹn tối đa 7 ngày');
    });

    test('biển số không bắt buộc; nếu nhập thì theo quy tắc backend', () => {
        expect(step1({ visitor: { plateNumber: '30F-256.58' } }).plateNumber).toBeUndefined();
        expect(step1({ visitor: { plateNumber: '30F@256' } }).plateNumber)
            .toBe('Biển số chỉ được chứa chữ, số, dấu cách, dấu gạch ngang (-) hoặc dấu chấm (.)');
        expect(step1({ visitor: { plateNumber: '123' } }).plateNumber).toBe('Biển số không đúng định dạng (ví dụ: 30F-256.58)');
    });
});
