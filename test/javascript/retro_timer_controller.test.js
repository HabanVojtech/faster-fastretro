import { vi, describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from "vitest"

import { Application } from "@hotwired/stimulus"
import RetroTimerController from "../../app/javascript/controllers/retro_timer_controller"

describe("retro-timer controller", () => {
  // One application for the whole file: starting a fresh one per test leaves the
  // previous one observing the DOM, which connects a second controller to the element.
  let application

  function build({ endsAt = "", running = false, durationSeconds = 300, serverNow = new Date().toISOString() } = {}) {
    document.body.innerHTML = `
      <meta name="csrf-token" content="test-token">
      <div id="retro-timer"
           data-controller="retro-timer"
           data-retro-timer-url-value="/0000001/retros/1/timer"
           data-retro-timer-ends-at-value="${endsAt}"
           data-retro-timer-duration-seconds-value="${durationSeconds}"
           data-retro-timer-server-now-value="${serverNow}"
           data-retro-timer-running-value="${running}"
           data-retro-timer-seconds-step-value="30"
           data-retro-timer-minimum-seconds-value="30"
           data-retro-timer-maximum-seconds-value="3600"
           data-retro-timer-start-label-value="Start"
           data-retro-timer-stop-label-value="Stop">
        <span data-retro-timer-target="display">0:00</span>
        <button data-retro-timer-target="decrement" data-action="retro-timer#decrement"></button>
        <button data-retro-timer-target="toggle" data-action="retro-timer#toggle"></button>
        <button data-retro-timer-target="increment" data-action="retro-timer#increment"></button>
      </div>
    `

    return new Promise(resolve => setTimeout(resolve, 0))
  }

  function element() {
    return document.getElementById("retro-timer")
  }

  function display() {
    return element().querySelector("[data-retro-timer-target=display]").textContent
  }

  function button(name) {
    return element().querySelector(`[data-retro-timer-target=${name}]`)
  }

  beforeAll(() => {
    application = Application.start()
    application.register("retro-timer", RetroTimerController)
  })

  afterAll(() => {
    application.stop()
  })

  beforeEach(() => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true }))
  })

  afterEach(() => {
    document.body.innerHTML = ""
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("shows the configured duration while stopped", async () => {
    await build({ durationSeconds: 420 })

    expect(display()).toBe("7:00")
    expect(button("toggle").textContent).toBe("Start")
  })

  it("counts down from the server end time, ignoring local clock skew", async () => {
    const serverNow = new Date("2026-01-01T12:00:00Z")
    vi.setSystemTime(new Date("2026-01-01T11:30:00Z")) // client clock 30 minutes behind

    await build({
      endsAt: new Date(serverNow.getTime() + 90_000).toISOString(),
      serverNow: serverNow.toISOString(),
      running: true
    })

    expect(display()).toBe("1:30")
    expect(button("toggle").textContent).toBe("Stop")
  })

  it("disables the adjust buttons while running", async () => {
    await build({
      endsAt: new Date(Date.now() + 60_000).toISOString(),
      running: true
    })

    expect(button("decrement").disabled).toBe(true)
    expect(button("increment").disabled).toBe(true)
  })

  it("disables decrement at the minimum duration", async () => {
    await build({ durationSeconds: 30 })

    expect(button("decrement").disabled).toBe(true)
    expect(button("increment").disabled).toBe(false)
  })

  it("posts to start and deletes to stop", async () => {
    await build()

    button("toggle").click()
    expect(global.fetch).toHaveBeenLastCalledWith("/0000001/retros/1/timer", expect.objectContaining({ method: "POST" }))

    element().dataset.retroTimerRunningValue = "true"
    element().dataset.retroTimerEndsAtValue = new Date(Date.now() + 60_000).toISOString()
    await new Promise(resolve => setTimeout(resolve, 0))

    button("toggle").click()
    expect(global.fetch).toHaveBeenLastCalledWith("/0000001/retros/1/timer", expect.objectContaining({ method: "DELETE" }))
  })

  it("steps the duration by thirty seconds", async () => {
    await build({ durationSeconds: 300 })

    button("increment").click()

    expect(global.fetch).toHaveBeenLastCalledWith(
      "/0000001/retros/1/timer",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ duration_seconds: 330 }) })
    )

    button("decrement").click()

    expect(global.fetch).toHaveBeenLastCalledWith(
      "/0000001/retros/1/timer",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ duration_seconds: 270 }) })
    )
  })

  it("renders half minute durations with seconds", async () => {
    await build({ durationSeconds: 330 })

    expect(display()).toBe("5:30")
  })

  it("follows a broadcast that starts the timer for everyone", async () => {
    await build()

    element().dataset.retroTimerEndsAtValue = new Date(Date.now() + 120_000).toISOString()
    element().dataset.retroTimerServerNowValue = new Date().toISOString()
    element().dataset.retroTimerRunningValue = "true"
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(display()).toBe("2:00")
    expect(button("toggle").textContent).toBe("Stop")
  })

  it("chimes once when a running timer reaches zero", async () => {
    const stop = vi.fn()
    const oscillator = { frequency: {}, connect: vi.fn(), start: vi.fn(), stop: stop }
    const gain = {
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn()
    }
    const audioContext = {
      currentTime: 0,
      createOscillator: vi.fn(() => oscillator),
      createGain: vi.fn(() => gain),
      destination: {},
      close: vi.fn()
    }
    global.AudioContext = vi.fn(() => audioContext)

    await build({ endsAt: new Date(Date.now() + 400).toISOString(), running: true })

    await new Promise(resolve => setTimeout(resolve, 700))

    expect(display()).toBe("0:00")
    expect(global.AudioContext).toHaveBeenCalledTimes(1)
    expect(oscillator.start).toHaveBeenCalledTimes(3)
  })

  it("does not chime for a running timer that expired before the page loaded", async () => {
    global.AudioContext = vi.fn()

    await build({ endsAt: new Date(Date.now() - 60_000).toISOString(), running: true })

    await new Promise(resolve => setTimeout(resolve, 300))

    // Settles on the configured duration, the same thing the server renders for a
    // timer it considers stopped.
    expect(global.AudioContext).not.toHaveBeenCalled()
    expect(display()).toBe("5:00")
  })

  it("does not chime for a stopped timer whose last run expired", async () => {
    global.AudioContext = vi.fn()

    await build({ endsAt: new Date(Date.now() - 60_000).toISOString(), running: false })

    await new Promise(resolve => setTimeout(resolve, 300))

    expect(global.AudioContext).not.toHaveBeenCalled()
  })

  it("hands the controls back when the countdown runs out", async () => {
    global.AudioContext = vi.fn(() => ({
      currentTime: 0,
      createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
      createGain: () => ({
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      }),
      destination: {},
      close() {}
    }))

    await build({ endsAt: new Date(Date.now() + 300).toISOString(), running: true })
    await new Promise(resolve => setTimeout(resolve, 600))

    expect(display()).toBe("0:00")
    expect(button("toggle").textContent).toBe("Start")
    expect(button("increment").disabled).toBe(false)
    expect(button("decrement").disabled).toBe(false)

    button("toggle").click()
    expect(global.fetch).toHaveBeenLastCalledWith("/0000001/retros/1/timer", expect.objectContaining({ method: "POST" }))
  })

  it("logs a refused request instead of failing silently", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 422 }))

    await build()
    button("toggle").click()
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(log).toHaveBeenCalledWith(expect.stringContaining("422"))
  })
})
