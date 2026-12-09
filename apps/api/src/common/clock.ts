/**
 * Time is injected: time-dependent rules (account lockout) are tested by
 * moving a fake clock, without waiting 15 real minutes.
 */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
