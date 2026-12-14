import { getDeviceRoomOptions } from './deviceRoomScope';
const rooms = [
    { roomId: '102', roomCode: 'A102', roomName: 'Phòng họp A102' },
    { roomId: '103', roomCode: 'A103', roomName: 'Phòng họp A103' },
    { roomId: '204', roomCode: 'A204BIS', roomName: 'Phòng họp A204bis' },
    { roomId: 'hall', roomCode: 'HOI-TRUONG-A', roomName: 'Hội trường A' },
];
test.each([['T1-2', '103'], ['T1-5', '102'], ['T2-1', '204'], ['HT-1', 'hall'], ['HT-2', 'hall']])(
    '%s only suggests the room matching its confirmed duty', (device_code, id) => {
        expect(getDeviceRoomOptions({ device_type: 'ip_camera', device_code }, rooms).map(r => r.roomId)).toEqual([id]);
    },
);
test('hallway and gate cameras do not suggest arbitrary rooms', () => {
    for (const tag of ['Hành lang', 'Cổng']) expect(getDeviceRoomOptions({ device_type: 'ip_camera', metadata_json: { tags: [tag] } }, rooms)).toEqual([]);
});
test('an explicit unique room duty matches, but ambiguous room numbers do not', () => {
    const device = { device_type: 'ip_camera', metadata_json: { tags: ['Phòng 102'] } };
    expect(getDeviceRoomOptions(device, rooms).map(r => r.roomId)).toEqual(['102']);
    expect(getDeviceRoomOptions(device, [...rooms, { roomId: 'b102', roomCode: 'B102' }])).toEqual([]);
});
test('inactive rooms are excluded and face servers retain shared room configuration', () => {
    expect(getDeviceRoomOptions({ device_type: 'ip_camera', device_code: 'HT-1' }, rooms.map(r => ({ ...r, isActive: false })))).toEqual([]);
    expect(getDeviceRoomOptions({ device_type: 'face_server' }, rooms)).toEqual(rooms);
});
