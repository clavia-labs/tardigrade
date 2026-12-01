// exportWake models the collapsed scheduler + exporter design:
// - Scheduler owns opaque wake { wakeScheduled, wakeGen } and in-memory inFlight + crash recovery.
// - Exporter owns { cursor, attempts } in export_cursor; paused is derived as attempts > MAX_RETRIES.
// - Delivery is a 2-transaction cycle: atomic claimBatch -> async sink.write -> atomic commitBatch / failBatch / crashWrite.
module exportWake {
  pure val MAX_EVENTS = 3
  pure val BATCH_SIZE = 2
  pure val MAX_RETRIES = 2

  type State = {
    // Journal state
    journalHead: int,
    // Exporter state (single row in export_cursor)
    cursor: int,
    attempts: int,
    // Ghost counter for noFalsePause (sink failures + mid-write crashes at current cursor)
    unsuccessfulAtCursor: int,
    // Scheduler state (handler-agnostic)
    wakeScheduled: bool,
    wakeGen: int,
    nextGen: int,
    // In-memory live process state
    inFlight: bool,
    claimedGen: int,
    batchEnd: int,
  }

  pure def initial: State = {
    journalHead: 0,
    cursor: 0,
    attempts: 0,
    unsuccessfulAtCursor: 0,
    wakeScheduled: false,
    wakeGen: 0,
    nextGen: 1,
    inFlight: false,
    claimedGen: 0,
    batchEnd: 0,
  }

  var state: State
  action init = state' = initial

  pure def isPaused(s: State): bool = s.attempts > MAX_RETRIES

  // commit appends an event and schedules a wake with a fresh generation unless paused.
  action commit = all {
    state.journalHead < MAX_EVENTS,
    val newHead = state.journalHead + 1
    if (isPaused(state)) {
      state' = state.with("journalHead", newHead)
    } else {
      state' = state
        .with("journalHead", newHead)
        .with("wakeScheduled", true)
        .with("wakeGen", state.nextGen)
        .with("nextGen", state.nextGen + 1)
    }
  }

  // claimBatch (Tx 1) atomically checks paused/caught-up, increments attempts, and snapshots the batch.
  action claimBatch = all {
    state.wakeScheduled,
    not(state.inFlight),
    if (isPaused(state) or state.cursor >= state.journalHead) {
      // Caught up or paused: ack Done without charging an attempt.
      state' = state.with("wakeScheduled", false)
    } else {
      val endPos = if (state.cursor + BATCH_SIZE < state.journalHead) state.cursor + BATCH_SIZE else state.journalHead
      state' = state
        .with("inFlight", true)
        .with("claimedGen", state.wakeGen)
        .with("attempts", state.attempts + 1)
        .with("batchEnd", endPos)
    }
  }

  // commitBatch (Tx 2) advances cursor, resets attempts to 0, re-reads journalHead for hasMore, and applies WakeOutcome.
  action commitBatch = all {
    state.inFlight,
    val nextCursor = state.batchEnd
    val hasMore = nextCursor < state.journalHead
    val genMatches = state.wakeScheduled and state.wakeGen == state.claimedGen
    if (not(genMatches)) {
      state' = state
        .with("cursor", nextCursor)
        .with("attempts", 0)
        .with("unsuccessfulAtCursor", 0)
        .with("inFlight", false)
    } else if (hasMore) {
      state' = state
        .with("cursor", nextCursor)
        .with("attempts", 0)
        .with("unsuccessfulAtCursor", 0)
        .with("inFlight", false)
        .with("wakeScheduled", true)
        .with("wakeGen", state.nextGen)
        .with("nextGen", state.nextGen + 1)
    } else {
      state' = state
        .with("cursor", nextCursor)
        .with("attempts", 0)
        .with("unsuccessfulAtCursor", 0)
        .with("inFlight", false)
        .with("wakeScheduled", false)
    }
  }

  // failBatch handles sink error or writeTimeoutMs; pauses at MAX_RETRIES or reschedules with backoff.
  action failBatch = all {
    state.inFlight,
    val genMatches = state.wakeScheduled and state.wakeGen == state.claimedGen
    val nextUnsuccessful = state.unsuccessfulAtCursor + 1
    if (isPaused(state)) {
      state' = state
        .with("inFlight", false)
        .with("unsuccessfulAtCursor", nextUnsuccessful)
        .with("wakeScheduled", if (genMatches) false else state.wakeScheduled)
    } else if (not(genMatches)) {
      state' = state
        .with("inFlight", false)
        .with("unsuccessfulAtCursor", nextUnsuccessful)
    } else {
      state' = state
        .with("inFlight", false)
        .with("unsuccessfulAtCursor", nextUnsuccessful)
        .with("wakeScheduled", true)
        .with("wakeGen", state.nextGen)
        .with("nextGen", state.nextGen + 1)
    }
  }

  // crashWrite models DO eviction or process crash mid-sink: inFlight resets while durable wake and attempts persist.
  action crashWrite = all {
    state.inFlight,
    state' = state
      .with("inFlight", false)
      .with("unsuccessfulAtCursor", state.unsuccessfulAtCursor + 1),
  }

  action idle = state' = state
  action step = any { commit, claimBatch, commitBatch, failBatch, crashWrite, idle }

  // Safety properties
  val cursorInBounds = state.cursor >= 0 and state.cursor <= state.journalHead
  val boundedAttempts = state.attempts <= MAX_RETRIES + 1
  val noStrandedEvents = (not(isPaused(state)) and state.cursor < state.journalHead) implies (state.wakeScheduled or state.inFlight)
  val noAttemptsWhenCaughtUp = (not(state.inFlight) and state.cursor == state.journalHead) implies state.attempts == 0
  val noFalsePause = (not(state.inFlight) and isPaused(state)) implies state.unsuccessfulAtCursor > MAX_RETRIES
  val safety = cursorInBounds and boundedAttempts and noStrandedEvents and noAttemptsWhenCaughtUp and noFalsePause

  // Liveness properties
  temporal fairDelivery =
    claimBatch.weakFair(state) and
    commitBatch.weakFair(state) and
    failBatch.weakFair(state)

  temporal eventuallyDrainsOrPauses =
    fairDelivery implies
      (state.cursor < state.journalHead).leadsTo(state.cursor == state.journalHead or isPaused(state))

  temporal noLingeringWake =
    fairDelivery implies
      (state.cursor == state.journalHead and state.wakeScheduled).leadsTo(not(state.wakeScheduled) or state.cursor < state.journalHead)

  run crashRecoveryTest = init
    .then(commit)
    .then(claimBatch)
    .then(crashWrite)
    .expect(safety and state.wakeScheduled and state.attempts == 1 and state.cursor == 0)
    .then(claimBatch)
    .then(commitBatch)
    .expect(safety and not(state.wakeScheduled) and state.attempts == 0 and state.cursor == 1)

  run retryThenConcurrentCommitTest = init
    .then(commit)
    .then(claimBatch).then(failBatch)
    .then(claimBatch).then(failBatch)
    .then(claimBatch)
    .then(commit)
    .then(commitBatch)
    .expect(safety and state.cursor == 1 and state.attempts == 0 and state.wakeScheduled)
    .then(claimBatch)
    .then(commitBatch)
    .expect(safety and state.cursor == 2 and state.attempts == 0 and not(state.wakeScheduled))
}
