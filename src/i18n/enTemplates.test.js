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
