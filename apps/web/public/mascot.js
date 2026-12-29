export function animateMascot(mascot, heading) {
  const controller = new AbortController();
  function listen(element, type, handler) {
    element.addEventListener(type, handler, { signal: controller.signal });
  }

  const headline = document.createRange();
  headline.selectNodeContents(heading);
  const svg = mascot.querySelector("svg");
  const button = mascot.querySelector("button");
  const face = svg.querySelector(".face");
  const gaze = face.querySelector(".gaze");
  const body = svg.querySelector("#tardie-body");
  const outline = body.getAttribute("d");
  const toes = [...svg.querySelectorAll('use[href="#tardie-toes"]')];
  const legs = svg.querySelectorAll('use[href="#tardie-leg"]');
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let offset = 0;
  let facing = 1;
  let target = 0;
  let pointer;
  let following = false;
  let retreating = false;
  let edgeArmed = true;
  let frame, last, returnTimer;
  let reaction;
  let nextBrush = 0;

  const stepLength = 16;
  let audio, pat;
  let lastPat = -Infinity;

  function enableAudio() {
    if (reduced.matches || !window.AudioContext) return;
    if (!audio) {
      audio = new AudioContext();
      const rate = audio.sampleRate;
      pat = audio.createBuffer(1, Math.ceil(rate * 0.055), rate);
      const samples = pat.getChannelData(0);
      let softNoise = 0;
      for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        softNoise +=
          (1 - Math.exp(-6500 / rate)) * (Math.random() * 2 - 1 - softNoise);
        const tap = Math.sin(
          2 * Math.PI * (290 * t + 2 * (1 - Math.exp(-90 * t))),
        );
        samples[i] =
          0.032 *
          Math.min(1, t / 0.002) *
          (tap * Math.exp(-110 * t) + softNoise * Math.exp(-145 * t));
      }
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
  }

  listen(window, "pointerdown", enableAudio);
  listen(window, "keydown", enableAudio);

  function footstep(now, from, to) {
    const beat = Math.trunc(to / stepLength);
    if (
      beat === Math.trunc(from / stepLength) ||
      now - lastPat < 72 ||
      !canPlay()
    )
      return;
    lastPat = now;
    playPat((beat % 2 ? 1.06 : 0.94) + Math.random() * 0.04);
  }

  function canPlay() {
    return (
      !controller.signal.aborted &&
      audio?.state === "running" &&
      !document.hidden &&
      document.hasFocus() &&
      !reduced.matches &&
      mascot.getBoundingClientRect().bottom > 0
    );
  }

  function playPat(rate) {
    const sound = audio.createBufferSource();
    sound.buffer = pat;
    sound.playbackRate.value = rate;
    sound.connect(audio.destination);
    sound.start();
  }

  function squeak(jump) {
    const t = audio.currentTime;
    const duration = jump ? 0.155 : 0.09;
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    const pitch = 0.96 + Math.random() * 0.08;
    voice.frequency.setValueAtTime((jump ? 420 : 590) * pitch, t);
    voice.frequency.exponentialRampToValueAtTime(
      (jump ? 1040 : 840) * pitch,
      t + duration * 0.62,
    );
    voice.frequency.exponentialRampToValueAtTime(
      (jump ? 760 : 480) * pitch,
      t + duration,
    );
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(jump ? 0.014 : 0.009, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    voice.connect(gain).connect(audio.destination);
    voice.start(t);
    voice.stop(t + duration);
  }

  function tickle(click) {
    if (retreating || (!click && performance.now() < nextBrush)) return;
    const duration = click ? 620 : 340;
    nextBrush = performance.now() + duration + 400;
    reaction?.cancel();
    mascot.classList.add("tickled");
    const motion = click
      ? [
          "none",
          "scale(1.06, .86)",
          "translateY(-15px) rotate(-6deg)",
          "scale(1.05, .91)",
          "translateY(-7px) rotate(4deg)",
          "scale(1.02, .96)",
          "none",
        ]
      : ["none", "rotate(-3deg)", "rotate(3deg)", "rotate(-2deg)", "none"];
    reaction = svg.animate(reduced.matches ? [] : { transform: motion }, {
      duration,
      easing: "ease-in-out",
    });
    const animation = reaction;
    if (click) {
      // The first landing is halfway through the eased jump.
      setTimeout(() => {
        if (
          reaction === animation &&
          animation.playState === "running" &&
          canPlay()
        )
          squeak(true);
      }, duration * 0.12);
      setTimeout(() => {
        if (
          reaction === animation &&
          animation.playState === "running" &&
          canPlay()
        )
          playPat(0.78);
      }, duration / 2);
    } else if (canPlay()) squeak(false);
    reaction.onfinish = () => mascot.classList.remove("tickled");
  }

  listen(button, "pointermove", (event) => {
    if (event.pointerType !== "touch" && !reduced.matches) tickle(false);
  });
  listen(button, "click", () => tickle(true));

  function look() {
    if (!pointer || retreating) return;
    const dx = (pointer.x - offset) * facing - pointer.eye;
    const dy = pointer.y;
    const distance = Math.hypot(dx, dy);
    const reach = Math.hypot(distance, 42);
    const x = dx / reach;
    const y = dy / reach;

    face.style.transform = `translate(${x < 0 ? 10 * x : 3 * x}px, ${5 * y}px) rotate(${7 * y}deg)`;
    gaze.style.transform = `translate(${3 * x}px, ${3 * y}px)`;
    mascot.classList.toggle("curious", distance < 145);
    mascot.classList.toggle("happy", distance < 48);
  }

  function pose(stride) {
    const phase = (offset * facing * Math.PI) / stepLength;
    const feet = toes.map((toe, i) => {
      const angle = phase + i * 2.7;
      const dx = stride * 7 * Math.cos(angle);
      const lift = stride * 8 * Math.sin(angle);
      const dy = Math.min(0, lift);
      toe.setAttribute("transform", `translate(${dx} ${dy})`);
      legs[i].setAttribute(
        "transform",
        `translate(${-dx} ${Math.min(0, -lift)})`,
      );
      return { dx, dy };
    });

    // The near feet share the body outline below the belly.
    body.setAttribute(
      "d",
      stride
        ? outline.replace(/(\d+) (\d+)/g, (pair, x, y) => {
            if (+y < 192) return pair;
            const foot = feet[x < 87 ? 0 : x < 133 ? 1 : x < 179 ? 2 : 3];
            return `${+x + foot.dx} ${+y + foot.dy}`;
          })
        : outline,
    );
    const bob = -1.6 * stride * Math.sin(phase) ** 2;
    button.style.transform = `translate(${offset}px, ${bob}px) scaleX(${facing})`;
    look();
  }

  function walk(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    const delta = target - offset;
    const speed = retreating ? 210 : Math.min(145, 65 + 2 * Math.abs(delta));
    const step = Math.min(Math.abs(delta), speed * dt);
    const previous = offset;
    offset = step === Math.abs(delta) ? target : offset + Math.sign(delta) * step;
    footstep(now, previous, offset);
    if (offset === target) {
      if (retreating) retreating = false;
      if (!following) facing = 1;
      pose(0);
      frame = null;
      if (following && pointer.atEdge && offset === pointer.edge) startle();
      return;
    }
    pose(Math.min(1, Math.abs(target - offset) / 5));
    frame = requestAnimationFrame(walk);
  }

  function startle() {
    following = false;
    retreating = true;
    edgeArmed = false;
    mascot.classList.remove("curious", "happy");
    mascot.classList.add("startled");
    face.style.transform = "translate(-4px, 3px) rotate(8deg)";
    gaze.style.transform = "translateY(3px)";
    returnTimer = setTimeout(() => {
      mascot.classList.remove("startled");
      face.style.transform = "";
      gaze.style.transform = "";
      moveTo(0, -1);
    }, 650);
  }

  function moveTo(next, direction) {
    target = next;
    facing = direction;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(walk);
  }

  function backHome() {
    if (!following) return;
    following = false;
    const missed = pointer && Math.abs(target - offset) > 6;
    if (missed) mascot.classList.add("sad");
    cancelAnimationFrame(frame);
    frame = null;
    pose(0);
    returnTimer = setTimeout(
      () => {
        mascot.classList.remove("sad");
        moveTo(0, offset > 0 ? -1 : 1);
      },
      missed ? 1100 : 480,
    );
  }

  listen(window, "pointermove", (event) => {
    if (reduced.matches || event.pointerType === "touch") return;
    const rect = mascot.getBoundingClientRect();
    if (rect.bottom <= 0) return;
    const cliff = headline.getBoundingClientRect().right;
    const edge = Math.max(0, cliff - rect.right);
    const remaining = cliff - event.clientX;
    if (remaining > rect.width) edgeArmed = true;
    pointer = {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height * 0.3,
      eye: rect.width * 0.34,
      edge,
      atEdge: edge > 0 && remaining <= 5,
    };
    look();
    if (retreating || !edgeArmed) return;
    const dx = pointer.x - offset;
    const dy = event.clientY - rect.top - rect.height / 2;
    if (Math.abs(dy) > rect.height / 2) {
      backHome();
      return;
    }
    clearTimeout(returnTimer);
    following = true;
    mascot.classList.remove("sad");
    if (event.target === button) {
      if (frame) moveTo(offset, facing);
      return;
    }
    const direction = Math.abs(dx) > 22 ? Math.sign(dx) : facing;
    const travel = direction * Math.max(0, Math.abs(dx) - rect.width / 2 - 5);
    const left = Math.max(-80, 6 - rect.left, headline.getBoundingClientRect().left - rect.left - 20);
    if (pointer.atEdge) {
      moveTo(edge, 1);
      return;
    }
    const next = Math.max(left, Math.min(edge, offset + travel));
    // Small pointer movements accumulate into a visible step.
    if (Math.abs(next - offset) < 12) {
      if (direction !== facing || Math.abs(next - target) >= 12) {
        moveTo(offset, direction);
      }
      return;
    }
    moveTo(next, direction);
  });

  function rest() {
    pointer = null;
    face.style.transform = "";
    gaze.style.transform = "";
    mascot.classList.remove("curious", "happy", "sad");
    backHome();
  }

  listen(window, "pointerout", (event) => {
    if (!event.relatedTarget) rest();
  });
  listen(window, "blur", rest);
  listen(window, "scroll", rest);
  function reset() {
    rest();
    reaction?.cancel();
    mascot.classList.remove("tickled");
    retreating = false;
    edgeArmed = true;
    mascot.classList.remove("startled");
    clearTimeout(returnTimer);
    cancelAnimationFrame(frame);
    frame = returnTimer = null;
    offset = 0;
    facing = 1;
    pose(0);
  }
  listen(window, "resize", reset);
  listen(reduced, "change", reset);

  return () => {
    controller.abort();
    reset();
    audio?.close();
  };
}
