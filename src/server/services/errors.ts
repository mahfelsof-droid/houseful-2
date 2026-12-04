/** A user-facing error raised by domain services (validation, authorization, conflicts). */
export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "forbidden" | "conflict" | "invalid" = "invalid",
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const notFound = (what = "That item") => new DomainError(`${what} could not be found.`, "not_found");
export const forbidden = (msg = "You don't have access to this.") => new DomainError(msg, "forbidden");
export const conflict = (msg: string) => new DomainError(msg, "conflict");
export const invalid = (msg: string) => new DomainError(msg, "invalid");
