module scheduler {
  type Wake = {
    generation: int, pending: bool, nextWakeAt: int,
    started: int, running: int -> int, acknowledged: int,
  }
  type State = { wakes: str -> Wake, now: int, guard: str, fence: bool }
  var state: State

  pure val ids = Set("X", "Y")
  pure val emptyWake: Wake = {
    generation: 0, pending: false, nextWakeAt: 0,
    started: 0, running: Map(), acknowledged: 0,
  }
  pure def initial(guard: str, fence: bool): State = {
    wakes: Map("X" -> emptyWake, "Y" -> emptyWake), now: 0, guard: guard, fence: fence,
  }
  action init = state' = initial("perWake", true)
  action initGlobalGuard = state' = initial("global", true)
  action initWithoutGuard = state' = initial("none", true)
  action initWithoutFence = state' = initial("perWake", false)

  pure def update(s: State, id: str, wake: Wake): State = s.with("wakes", s.wakes.set(id, wake))
  pure def due(s: State, id: str): bool = {
    val wake = s.wakes.get(id)
    wake.pending and wake.nextWakeAt <= s.now
  }
  pure def inFlight(s: State, id: str): bool = s.wakes.get(id).running.keys().size() > 0
  pure def canClaim(s: State, id: str): bool = {
    due(s, id) and s.wakes.get(id).started < 3 and
      (s.guard != "perWake" or not(inFlight(s, id))) and
      (s.guard != "global" or not(ids.exists(other => inFlight(s, other))))
  }

  action schedule(id) = {
    val wake = state.wakes.get(id)
    all {
      wake.generation < 2,
      state' = update(state, id, wake.with("generation", wake.generation + 1)
        .with("pending", true).with("nextWakeAt", state.now)),
    }
  }
  action claim(id) = {
    val wake = state.wakes.get(id)
    val attempt = wake.started + 1
    all {
      canClaim(state, id),
      state' = update(state, id, wake.with("nextWakeAt", state.now + 1)
        .with("started", attempt).with("running", wake.running.put(attempt, wake.generation))),
    }
  }
  action deferBusy(id) = {
    val wake = state.wakes.get(id)
    all {
      state.guard == "perWake", due(state, id), inFlight(state, id),
      state' = update(state, id, wake.with("nextWakeAt", state.now + 1)),
    }
  }
  action finish(id, attempt, success) = {
    val wake = state.wakes.get(id)
    val generation = wake.running.get(attempt)
    val stops = wake.running.keys().exclude(Set(attempt))
    val clears = success and wake.pending and (not(state.fence) or generation == wake.generation)
    all {
      wake.running.keys().contains(attempt),
      state' = update(state, id, wake.with("running", stops.mapBy(key => wake.running.get(key)))
        .with("pending", wake.pending and not(clears))
        .with("acknowledged", if (clears) generation else wake.acknowledged)),
    }
  }
  action finishOne(id, success) = {
    nondet attempt = state.wakes.get(id).running.keys().oneOf()
    finish(id, attempt, success)
  }
  action tick = all { state.now < 3, state' = state.with("now", state.now + 1) }
  action restart = state' = state.with("wakes", ids.mapBy(id => state.wakes.get(id).with("running", Map())))
  action idle = state' = state
  action step = any {
    {
      nondet id = ids.oneOf()
      any { schedule(id), claim(id), deferBusy(id), finishOne(id, true), finishOne(id, false) }
    },
    tick, restart, idle,
  }

  val oneAttemptPerWake = ids.forall(id => state.wakes.get(id).running.keys().size() <= 1)
  val acknowledgmentFenced = ids.forall(id => {
    val wake = state.wakes.get(id)
    wake.pending or wake.acknowledged == wake.generation
  })
  val invariant = oneAttemptPerWake and acknowledgmentFenced

  pure def progressState(guard: str): State = {
    val wake = emptyWake.with("generation", 1).with("pending", true)
    initial(guard, true).with("wakes", Map("X" -> wake, "Y" -> wake))
  }
  action initProgress = state' = progressState("perWake")
  action initGlobalProgress = state' = progressState("global")
  action claimY = claim("Y")
  action finishY = finish("Y", 1, true)
  action progressStep = any { claim("X"), claimY, finishY, idle }
  temporal independentDelivery = (claimY.weakFair(state) and finishY.weakFair(state)) implies
    (inFlight(state, "X") and due(state, "Y")).leadsTo(state.wakes.get("Y").acknowledged == 1)

  run independentDeliveryTest = initProgress.then(claim("X")).then(tick).then(deferBusy("X"))
    .then(claimY).then(finishY)
    .expect(invariant and state.wakes.get("X").started == 1 and inFlight(state, "X")
      and state.wakes.get("Y").acknowledged == 1)
  run staleAcknowledgmentTest = init.then(schedule("X")).then(claim("X")).then(schedule("X"))
    .then(deferBusy("X")).then(finish("X", 1, true))
    .expect(invariant and state.wakes.get("X").pending and state.wakes.get("X").generation == 2)
    .then(tick).then(claim("X")).then(finish("X", 2, true))
    .expect(invariant and state.wakes.get("X").acknowledged == 2)
  run restartRetryTest = init.then(schedule("X")).then(claim("X")).then(restart)
    .expect(state.wakes.get("X").pending and not(inFlight(state, "X")) and not(due(state, "X")))
    .then(tick).then(claim("X")).then(finish("X", 2, true))
    .expect(invariant and state.wakes.get("X").acknowledged == 1)
}
