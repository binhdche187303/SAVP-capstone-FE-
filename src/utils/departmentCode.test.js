import { displayDepartmentCode, isUelDepartmentCode } from './departmentCode';

test('mã UEL (UUID) bị ẩn, mã tự đặt giữ nguyên', () => {
    expect(isUelDepartmentCode('15ba2683-84e6-4a23-a202-ad7ef3d5f3d6')).toBe(true);
    expect(displayDepartmentCode('15ba2683-84e6-4a23-a202-ad7ef3d5f3d6')).toBe('');
    expect(isUelDepartmentCode('IT')).toBe(false);
    expect(displayDepartmentCode('IT')).toBe('IT');
    expect(displayDepartmentCode(null)).toBe('');
});
