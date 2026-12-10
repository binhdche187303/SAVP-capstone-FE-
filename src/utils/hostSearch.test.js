import { filterHosts } from './hostSearch';

const hosts = [
    { id: 'adam', fullName: 'Adam Edward Atter', departmentName: 'Viện Quốc tế UEL' },
    { id: 'nam', fullName: 'Nguyễn Hoàng Nam', departmentName: 'Công nghệ thông tin' },
    { id: 'quang', fullName: 'Quang Nguyễn', departmentName: 'Phòng Đào tạo' },
    { id: 'quynh', fullName: 'Nguyễn Thị Quỳnh', departmentName: 'Phòng Đào tạo' },
];

test('prioritizes names before department matches and excludes unrelated people', () => {
    expect(filterHosts(hosts, 'qu').map(host => host.id)).toEqual(['quang', 'quynh', 'adam']);
});

test('accepts Vietnamese names with accents, case and extra spaces', () => {
    expect(filterHosts(hosts, '  NGUYEN   THI QUYNH ').map(host => host.id)).toEqual(['quynh']);
    expect(filterHosts(hosts, 'dao tao').map(host => host.id)).toEqual(['quang', 'quynh'].sort((a, b) =>
        hosts.find(h => h.id === a).fullName.localeCompare(hosts.find(h => h.id === b).fullName, 'vi')));
});
