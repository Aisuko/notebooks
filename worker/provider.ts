// The app only knows a platform through this interface.
import type { Machine, Status } from "../src/lib/shared"

export type Ref = { owner: string; slug: string; version: number }
export type TaskInput = { id: string; name: string; code: string; machine: Machine }
export type Output = { log: { stream: string; time: number; text: string }[]; files: { name: string; url: string }[] }
export interface Provider {
  submit(task: TaskInput): Promise<Ref>
  cancel(ref: Ref): Promise<void>
  status(ref: Ref): Promise<{ state: Status }>
  outputs(ref: Ref): Promise<Output>
}
/** The platform answered and refused. Its message is safe to show. */
export class PlatformError extends Error {}
/** The platform could not be reached or did not let us in; nothing is known about the task. */
export class Unreachable extends Error {}
