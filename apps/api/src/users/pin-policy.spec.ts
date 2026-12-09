import { pinProblem } from './pin-policy';

describe('pinProblem', () => {
  it.each(['2580', '7391', '482619'])('accepts %s', (pin) => {
    expect(pinProblem(pin)).toBeNull();
  });

  it.each([
    ['123', /4 to 6 digits/],
    ['1234567', /4 to 6 digits/],
    ['12a4', /4 to 6 digits/],
    ['0000', /identical/],
    ['111111', /identical/],
    ['1234', /sequence/],
    ['4321', /sequence/],
    ['7890', /sequence/],
    ['3210', /sequence/],
  ])('rejects %s', (pin, message) => {
    expect(pinProblem(pin)).toMatch(message);
  });
});
