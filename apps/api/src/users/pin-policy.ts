import { registerDecorator, ValidationOptions } from 'class-validator';

const PIN_FORMAT = /^\d{4,6}$/;
const ASCENDING = '01234567890';
const DESCENDING = '09876543210';

/**
 * A 4 to 6 digit PIN has little entropy; the most common ones (1234, 0000,
 * 1111) are guessed in the first attempts, before the lockout kicks in.
 */
export function pinProblem(pin: string): string | null {
  if (!PIN_FORMAT.test(pin)) {
    return 'The PIN must be 4 to 6 digits';
  }
  if (/^(\d)\1+$/.test(pin)) {
    return 'The PIN cannot have all identical digits';
  }
  if (ASCENDING.includes(pin) || DESCENDING.includes(pin)) {
    return 'The PIN cannot be a sequence';
  }
  return null;
}

export function IsSecurePin(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isSecurePin',
      target: target.constructor,
      propertyName: propertyName as string,
      options,
      validator: {
        validate: (value: unknown) => typeof value === 'string' && pinProblem(value) === null,
        defaultMessage: (args) =>
          typeof args?.value === 'string'
            ? (pinProblem(args.value) ?? 'Invalid PIN')
            : 'The PIN must be text',
      },
    });
  };
}
