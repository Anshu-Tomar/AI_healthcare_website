import { cleanPhone } from './phone';

// Keep these examples the same as in backend/tests/test_unit.py.
describe('cleanPhone', () => {
  it.each(['9876543210', '+91 98765 43210', '098765-43210', '919876543210', ' 9876543210 '])(
    'accepts "%s"',
    (value) => expect(cleanPhone(value)).toBe('9876543210'),
  );

  it.each(['', '12345', '5876543210', '98765432101', '98765abcde', '+1 9876543210'])(
    'refuses "%s"',
    (value) => expect(cleanPhone(value)).toBeNull(),
  );
});
