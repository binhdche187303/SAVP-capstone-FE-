import { secretaryNamesOf } from './meetingSecretary';

test('ghép đủ tên mọi thư ký, không lặp người đầu tiên', () => {
    expect(secretaryNamesOf({
        secretary: { id: 'a', fullName: 'Lê An' },
        participants: [
            { userId: 'a', fullName: 'Lê An', participantRole: 'note_taker' },
            { userId: 'b', fullName: 'Trần Bình', participantRole: 'note_taker' },
            { userId: 'c', fullName: 'Võ Chi', participantRole: 'attendee' },
        ],
    })).toBe('Lê An, Trần Bình');
});

test('không có thư ký thì trả null', () => {
    expect(secretaryNamesOf({ participants: [{ userId: 'c', fullName: 'Võ Chi', participantRole: 'attendee' }] })).toBeNull();
});
