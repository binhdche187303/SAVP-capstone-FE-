import { getAvatarSubmissions } from './avatarReviewService';
import { get } from '../utils/request';

jest.mock('../utils/request', () => ({
    ...jest.requireActual('../utils/request'),
    get: jest.fn().mockResolvedValue({ success: true, data: [] }),
}));

beforeEach(() => jest.clearAllMocks());

test('sends each selected biometric filter as a separate query parameter', async () => {
    await getAvatarSubmissions({
        status: ['active', 'revoked'],
        departmentId: ['department-1', 'department-2'],
        role: ['EMPLOYEE', 'TEACHER'],
        classId: ['class-1', 'class-2'],
        page: 1,
        q: undefined,
    });
    const query = new URLSearchParams(get.mock.calls[0][0].split('?')[1]);
    expect(query.getAll('status')).toEqual(['active', 'revoked']);
    expect(query.getAll('departmentId')).toEqual(['department-1', 'department-2']);
    expect(query.getAll('role')).toEqual(['EMPLOYEE', 'TEACHER']);
    expect(query.getAll('classId')).toEqual(['class-1', 'class-2']);
    expect(query.has('q')).toBe(false);
});

test('keeps scalar and all-status requests compatible with the API', async () => {
    await getAvatarSubmissions({ status: 'all', page: 1, limit: 10 });
    expect(get).toHaveBeenCalledWith('/admin/biometric-submissions?status=all&page=1&limit=10');
    await getAvatarSubmissions();
    expect(get).toHaveBeenLastCalledWith('/admin/biometric-submissions');
});
