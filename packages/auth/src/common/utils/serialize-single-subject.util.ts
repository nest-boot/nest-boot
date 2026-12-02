/**
 * Returns name of the subject class or string subject.
 * @param subject - Resource instance or type to authorize.
 * @returns Name of the subject class or string subject.
 */
export function serializeSingleSubject(subject: unknown): string {
  if (typeof subject === "string") {
    return subject;
  }
  if (typeof subject === "function" && subject.name) {
    return subject.name;
  }

  throw new TypeError("CASL rule subject must be a string or named class");
}
