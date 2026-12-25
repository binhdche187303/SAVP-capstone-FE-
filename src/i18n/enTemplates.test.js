import en from './en';
import { createTranslator } from './domTranslator';
import { templatesOf } from './index';

test('câu có chỗ chèn {0} trong en.js được dịch với số thật', () => {
    const { translate: tr } = createTranslator({ statics: en, templates: templatesOf(en) });
    expect(tr('Vào 1.833 · Ra 1.629')).toBe('In 1.833 · Out 1.629');
    expect(tr('Mới hôm nay: 1.205')).toBe('New today: 1.205');
    expect(tr('Chặn: 1 · Theo dõi: 2')).toBe('Blocked: 1 · Watched: 2');
    expect(tr('Qua cổng hôm nay: 3.701 vào / 2.106 ra')).toBe('Through gates today: 3.701 in / 2.106 out');
    expect(tr('Chưa thấy xe nào trong 12 biển')).toBe('None of 12 listed plates seen');
});

test('chữ ghép với số hoặc tên riêng vẫn dịch phần giao diện', () => {
    const { translate: tr } = createTranslator({ statics: en, templates: templatesOf(en) });
    expect(tr('11.516 lượt · đỉnh 35 lượt/phút')).toBe('11.516 passes · peak 35 per minute');
    expect(tr('Cổng 3 — 07:00: 2120 lượt qua')).toBe('Gate 3 — 07:00: 2120 passes');
    expect(tr('Cổng 3 — 07:00: TB 12,5 lượt/ngày')).toBe('Gate 3 — 07:00: average 12,5 passes per day');
    expect(tr('Thang máy phải')).toBe('Right elevator');
    expect(tr('Phòng họp A107')).toBe('Meeting room A107');
    expect(tr('Hội trường A')).toBe('Auditorium A');
    expect(tr('Tình trạng của tôi')).toBe('My status');
    expect(tr('Truy vết tại camera')).toBe('Trace at this camera');
});
