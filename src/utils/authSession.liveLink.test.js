import { getPostLoginPath, rememberLiveLink, rememberPostLoginNext } from './authSession';

const TOKEN = 'aB3_-'.repeat(9).slice(0, 43);

beforeEach(() => sessionStorage.clear());

test('mở link live khi chưa đăng nhập: đăng nhập xong quay lại đúng link, chỉ một lần', () => {
    rememberLiveLink(TOKEN);
    expect(getPostLoginPath(['BUSINESS_ADMIN'])).toBe(`/live/${TOKEN}`);
    expect(getPostLoginPath(['MANAGER'])).toBe('/manager');
});

test.each(['//evil.com', '../x', TOKEN.slice(1), `${TOKEN}/..`, 'https://evil.com/', undefined])(
    'không chuyển hướng theo giá trị lạ %p', (value) => {
        rememberLiveLink(value);
        expect(getPostLoginPath(['MANAGER'])).toBe('/manager');
    });

test('giá trị bị sửa trực tiếp trong sessionStorage cũng không chuyển hướng ra ngoài', () => {
    sessionStorage.setItem('postLoginNext', 'live:/evil.com');
    expect(getPostLoginPath(['MANAGER'])).toBe('/manager');
});

test('next=face vẫn hoạt động, và trang đăng nhập không ghi đè link live đã nhớ', () => {
    rememberPostLoginNext('?next=face');
    expect(getPostLoginPath(['EMPLOYEE'])).toBe('/employee/face-register');
    rememberLiveLink(TOKEN);
    rememberPostLoginNext('');
    expect(getPostLoginPath(['EMPLOYEE'])).toBe(`/live/${TOKEN}`);
});
