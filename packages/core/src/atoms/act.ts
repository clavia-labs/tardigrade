import { operationSettlement } from "../runtime/operation"
import { incrementalDecoder } from "./incremental/decode"
import { Context, Effect, Layer, Schema, Option } from "effect"
import { atom, type Atom } from "./atom"
import { EventLog, eventLogContext } from "../services/event-log"
import { effectKey, EffectRef, EffectCancelled, Cancelled, PromiseTimedOut, AttemptTimedOut, ExecutionHandle, RuntimeError, ExecutionResult } from "../runtime/effects"
import { type EffectRequest, EffectAcceptance, EffectSettled, PromiseSettled } from "../runtime/events"
import { EffectExecution } from "../services/effect-execution"

export interface ActService<Name extends string> {
  readonly act: Name
}

export type ActOutcome<Value, Failure> =
  | { readonly status: "fulfilled"; readonly value: Value }
  | { readonly status: "rejected"; readonly reason: Failure }

export type ActFailure<Failure> = Failure | Cancelled | PromiseTimedOut | typeof AttemptTimedOut.Encoded

const DeferredType = Symbol("DeferredAct")
export interface DeferredAct {
  readonly [DeferredType]: true
  readonly handle: ExecutionHandle
}

export interface ActRequest<Value, Failure, Services> {
  // origin identifies the journal event that made this invocation ready and remains stable across reconstruction (quint/checkpoint/acceptanceBinding.qnt, uniqueInvocations, admissionSound). Distinct invocations of the same atom and act require distinct origins; omission identifies a startup invocation scoped to its atom and act.
  readonly origin?: number
  readonly request: EffectRequest
  readonly kind: "act"
  readonly identity: object
  readonly execute: (input: Schema.Json) => Effect.Effect<ExecutionResult, Schema.Json, Services | EffectExecution>
  readonly recover?: (input: Schema.Json) => Effect.Effect<ExecutionResult, Schema.Json, Services | EffectExecution>
  // onRequested derives domain events committed with durable acceptance; callbacks must be pure.
  onRequested?(ref: EffectRef): readonly object[]
  // onDeferred derives domain events committed with the submitted handle; callbacks must be pure.
  onDeferred?(handle: ExecutionHandle, ref: EffectRef): readonly object[]
  // onSettled derives domain events committed with the terminal decision; handle identifies deferred completion and callbacks must be pure.
  onSettled?(result: ActOutcome<Value, ActFailure<Failure>>, ref: EffectRef, handle?: ExecutionHandle): readonly object[]
  readonly ref: Atom<EffectRef | undefined>
}

export interface ActCancellation {
  readonly request: EffectRequest
  readonly ref: EffectRef
  readonly reason: Schema.Json
  readonly handle?: ExecutionHandle
}

interface ImplementationService {
  readonly execute: (input: Schema.Json, ref: EffectRef) => Effect.Effect<ExecutionResult, Schema.Json, EffectExecution>
  readonly recover: (input: Schema.Json, ref: EffectRef) => Effect.Effect<ExecutionResult, Schema.Json, EffectExecution>
  readonly cancel: (request: ActCancellation, execution: Pick<typeof EffectExecution.Service, "get" | "cancel">) => Effect.Effect<void, Error>
}

// cancelAct dispatches idempotent cleanup using durable invocation data rather than proposal closures.
export const cancelAct = (request: ActCancellation, execution: Pick<typeof EffectExecution.Service, "get" | "cancel">): Effect.Effect<void, Error> => Effect.gen(function* () {
  // @effect-diagnostics-next-line serviceNotAsClass:off
  const service = Context.Service<ActService<string>, ImplementationService>(`experimental/act/${request.request.act}`)
  const implementation = Context.getOption(yield* Effect.context<never>(), service)
  if (Option.isNone(implementation)) return yield* Effect.fail(new RuntimeError(`Missing cancellation implementation: ${request.request.act}`))
  yield* implementation.value.cancel(request, execution)
})

// actInputs holds request inputs that request() decoded against their act's input schema and checked as JSON.
export const actInputs = new WeakSet<object>()

// act defines typed durable work whose implementation is supplied by a layer. Implementations must tolerate redelivery with the same reference after a crash.
// Cancellation handlers must tolerate repeated cleanup after reopening; deferred submissions use EffectExecution.submit to retain handles before interruption.
export function act<const Name extends string, Input extends Schema.Json, Value extends Schema.Json, Failure extends Schema.Json>(options: {
  readonly name: Name
  readonly input: Schema.Schema<Input>
  readonly success: Schema.Schema<Value>
  readonly failure: Schema.Schema<Failure>
}) {
  if (!options.name) throw new Error("Act name must not be empty")
  const inputSchema = Schema.toType(options.input)
  const successSchema = Schema.toType(options.success)
  const failureSchema = Schema.toType(options.failure)
  const decodeSuccess = Schema.decodeUnknownSync(successSchema)
  const decodeDeclaredFailure = Schema.decodeUnknownSync(failureSchema)
  const isAttemptTimedOut = Schema.is(Schema.toEncoded(AttemptTimedOut))
  const decodeFailure = (reason: unknown) => isAttemptTimedOut(reason) ? reason : decodeDeclaredFailure(reason)
  // decodeInput freezes what request builds, since prepareRequest freezes request inputs regardless; execute rebuilds those containers unfrozen for implementations.
  const decodeInput = incrementalDecoder(inputSchema)
  // Implementation uses the act name as its service identity across independently constructed definitions.
  // @effect-diagnostics-next-line serviceNotAsClass:off
  const Implementation = Context.Service<ActService<Name>, ImplementationService>(`experimental/act/${options.name}`)

  const layer = <Services, CancellationServices = never, RecoveryServices = never>(implement: (input: Input, context: { readonly ref: EffectRef; readonly signal: AbortSignal }) => Effect.Effect<Value | DeferredAct, Failure, Services>, handlers?: {
    readonly cancel?: (input: Input, context: Omit<ActCancellation, "request"> & Pick<typeof EffectExecution.Service, "get" | "cancel">) => Effect.Effect<void, Error, CancellationServices>
    readonly recover?: (input: Input, context: { readonly ref: EffectRef; readonly signal: AbortSignal }) => Effect.Effect<Value | DeferredAct, Failure, RecoveryServices>
  }) => Layer.effect(Implementation, Effect.gen(function* () {
    const services = yield* Effect.context<Exclude<Services, EffectExecution> | CancellationServices | Exclude<RecoveryServices, EffectExecution>>()
    const run = <RunServices>(handler: (input: Input, context: { readonly ref: EffectRef; readonly signal: AbortSignal }) => Effect.Effect<Value | DeferredAct, Failure, RunServices>) => (input: Schema.Json, ref: EffectRef) => Effect.suspend(() => {
      const decoded = decodeInput(input)
      return decoded ? Effect.succeed(decoded.value as Input) : Schema.decodeUnknownEffect(inputSchema)(input)
    }).pipe(
      Effect.orDie,
      Effect.flatMap(value => EffectExecution.use(execution => Effect.suspend(() => handler(value, { ref, signal: execution.signal })).pipe(Effect.provideService(EffectExecution, execution), Effect.provide(services)))),
      Effect.flatMap((value): Effect.Effect<ExecutionResult> => typeof value === "object" && value !== null && DeferredType in value
        ? Schema.decodeEffect(ExecutionHandle)(value.handle).pipe(Effect.orDie, Effect.map(handle => ({ type: "promise" as const, handle })))
        : Schema.decodeUnknownEffect(successSchema)(value).pipe(Effect.orDie, Effect.map(value => ({ type: "value" as const, value })))),
      Effect.catch(reason => Schema.decodeEffect(failureSchema)(reason).pipe(Effect.orDie, Effect.flatMap(Effect.fail))),
    )
    const execute = run(implement)
    const recover = handlers?.recover ? run(handlers.recover) : execute
    return {
      cancel: (request, execution) => handlers?.cancel ? Schema.decodeUnknownEffect(inputSchema)(request.request.input).pipe(
        Effect.mapError(RuntimeError.from),
        Effect.flatMap(input => handlers.cancel!(input, { ...request, ...execution })), Effect.provide(services),
      ) : Effect.void,
      execute,
      recover,
    }
  }))

  // request creates an invocation proposal whose callbacks retain needed outcomes in durable actor state (platform/test/properties/runtime/cancellation.ts).
  const request = (invocation: { readonly origin?: number; readonly input: Input; readonly onRequested?: ActRequest<Value, Failure, ActService<Name>>["onRequested"]; readonly onDeferred?: ActRequest<Value, Failure, ActService<Name>>["onDeferred"]; readonly onSettled?: ActRequest<Value, Failure, ActService<Name>>["onSettled"] }): ActRequest<Value, Failure, ActService<Name>> => {
    const decoded = decodeInput(invocation.input, { freeze: true })
    const input = decoded ? decoded.value as Schema.Json : Schema.decodeUnknownSync(Schema.Json)(structuredClone(Schema.decodeSync(inputSchema)(invocation.input)))
    if (typeof input === "object" && input !== null) actInputs.add(input)
    const origin = invocation.origin === undefined ? undefined : Schema.decodeSync(EffectRef.fields.seq)(invocation.origin)
    const identity = {}
    const ref = atom(get => {
      const context = get(eventLogContext)
      if (!context) return undefined
      const bindings = Context.get(context, EventLog).bindings
      return bindings ? get(bindings).get(identity) : undefined
    })
    const handle: ActRequest<Value, Failure, ActService<Name>> = Object.freeze({
      kind: "act", identity, ...(origin === undefined ? {} : { origin }), request: { act: options.name, input }, ref,
      ...(invocation.onRequested ? { onRequested: invocation.onRequested } : {}),
      ...(invocation.onDeferred ? { onDeferred: invocation.onDeferred } : {}),
      onSettled: (outcome: ActOutcome<Value, ActFailure<Failure>>, ref: EffectRef, handle?: ExecutionHandle) => {
        const result = outcome.status === "fulfilled"
          ? { status: "fulfilled" as const, value: decodeSuccess(outcome.value) }
          : { status: "rejected" as const, reason: (Schema.is(Cancelled)(outcome.reason) || Schema.is(PromiseTimedOut)(outcome.reason)) ? outcome.reason : decodeFailure(outcome.reason) }
        return invocation.onSettled?.(result, ref, handle) ?? []
      },
      execute: (acceptedInput: Schema.Json) => EffectExecution.use(({ ref }) => Implementation.use(service => service.execute(acceptedInput, ref))),
      recover: (acceptedInput: Schema.Json) => EffectExecution.use(({ ref }) => Implementation.use(service => service.recover(acceptedInput, ref))),
    })
    return handle
  }

  return {
    name: options.name,
    // pending lists submitted promises awaiting a result for this act definition.
    pending: atom(get => {
      const context = get(eventLogContext)
      if (!context) return []
      const service = Context.get(context, EventLog)
      const events = get(service.events)
      if (service.operations) return [...service.operations()].flatMap(operation => {
        if (operation.ref.act !== options.name || operation.cleanup || operation.execution.promise) return []
        const settlement = operationSettlement(operation)
        if (settlement?.outcome.status !== "fulfilled") return []
        const result = Schema.decodeUnknownSync(ExecutionResult)(settlement.outcome.value)
        return result.type === "promise" ? [{ ref: operation.ref, handle: result.handle }] : []
      })
      return events.filter(Schema.is(EffectAcceptance)).filter(event => event.act === options.name).flatMap(event => {
        const key = effectKey(event.ref)
        const operation = service.effect?.(event.ref)
        if (service.effect ? operation?.cleanup?.request : events.some(item => Schema.is(EffectCancelled)(item) && effectKey(item.ref) === key)) return []
        if (service.promise ? service.promise(event.ref) : events.some(item => Schema.is(PromiseSettled)(item) && effectKey(item.ref) === key)) return []
        const settlement = service.effect ? operationSettlement(operation) : events.find(item => Schema.is(EffectSettled)(item) && effectKey(item.ref) === key)
        if (!Schema.is(EffectSettled)(settlement) || settlement.outcome.status !== "fulfilled") return []
        const result = Schema.decodeUnknownSync(ExecutionResult)(settlement.outcome.value)
        return result.type === "promise" ? [{ ref: event.ref, handle: result.handle }] : []
      })
    }),
    layer,
    request,
    defer: (handle: ExecutionHandle): DeferredAct => ({ [DeferredType]: true, handle: Schema.decodeSync(ExecutionHandle)(handle) }),
  }
}
