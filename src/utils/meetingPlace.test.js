import { meetingPlace } from './meetingPlace';

// Cuộc họp đồng bộ từ Văn phòng điện tử có thể diễn ra ngoài trường: không gắn phòng nhưng có ghi địa điểm.
test.each([
    [{ room: { roomName: 'A102' }, externalLocation: 'Khách sạn Rex' }, 'A102'],
    [{ room: { room_name: 'A102' } }, 'A102'],
    [{ room: { name: 'A102' } }, 'A102'],
    [{ roomName: 'A102' }, 'A102'],
    [{ room: null, externalLocation: 'Khách sạn Rex, Quận 1' }, 'Khách sạn Rex, Quận 1'],
    [{ room: { roomName: '' }, externalLocation: ' ' }, 'Chưa gắn phòng'],
    [null, 'Chưa gắn phòng'],
])('%j → %s', (meeting, place) => expect(meetingPlace(meeting)).toBe(place));
