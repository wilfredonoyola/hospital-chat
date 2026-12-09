import { avatarColor, initials } from './Avatar';

describe('Avatar', () => {
  it.each([
    ['Ana Martínez', 'AM'],
    ['  carla   rivas  ', 'CR'],
    ['Luis Alberto Hernández', 'LH'],
    ['Sofía', 'S'],
    ['', '?'],
  ])('initials of %j → %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });

  it('the color is stable for the same person and varies between people', () => {
    expect(avatarColor('ana')).toBe(avatarColor('ana'));
    const colors = new Set(['ana', 'carla', 'luis', 'sofia', 'pedro', 'marta'].map(avatarColor));
    expect(colors.size).toBeGreaterThan(1);
  });
});
