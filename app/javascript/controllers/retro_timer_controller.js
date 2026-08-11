import { Controller } from "@hotwired/stimulus"

// Drives the shared retro countdown. The server owns the end timestamp, so every
// client renders the same remaining time regardless of how wrong its own clock is.
export default class extends Controller {
  static values = {
    url: String,
    endsAt: String,
    durationSeconds: Number,
    serverNow: String,
    running: Boolean,
    minutesStep: Number,
    minimumMinutes: Number,
    maximumMinutes: Number,
    startLabel: String,
    stopLabel: String
  }

  static targets = ["display", "toggle", "decrement", "increment"]

  connect() {
    this.syncClock()
    // A countdown that already expired before this client loaded is not "finished"
    // for us to announce, so only future ends-at values are allowed to chime.
    this.announcedEndsAt = this.runningValue ? null : this.endsAtValue
    this.renderControls()
    this.restartTicking()
  }

  disconnect() {
    this.stopTicking()
  }

  endsAtValueChanged() {
    if (!this.element.isConnected) return

    this.syncClock()
    this.restartTicking()
  }

  runningValueChanged() {
    this.renderControls()

    if (!this.element.isConnected) return

    this.restartTicking()
  }

  durationSecondsValueChanged() {
    this.renderControls()

    if (!this.runningValue) this.render(this.durationSecondsValue)
  }

  toggle() {
    this.request(this.runningValue ? "DELETE" : "POST")
  }

  increment() {
    this.updateDuration(this.durationMinutes() + this.minutesStepValue)
  }

  decrement() {
    this.updateDuration(this.durationMinutes() - this.minutesStepValue)
  }

  durationMinutes() {
    return Math.round(this.durationSecondsValue / 60)
  }

  // The server broadcasts the new state back, which is what actually re-renders us.
  updateDuration(minutes) {
    const clamped = Math.min(Math.max(minutes, this.minimumMinutesValue), this.maximumMinutesValue)
    if (clamped === this.durationMinutes()) return

    this.request("PATCH", { duration_minutes: clamped })
  }

  request(method, body = null) {
    fetch(this.urlValue, {
      method: method,
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content
      },
      body: body ? JSON.stringify(body) : null
    })
  }

  // The moderator's own controls are never re-rendered by the broadcast, so they
  // are kept in step with the state here.
  renderControls() {
    if (this.hasToggleTarget) {
      this.toggleTarget.textContent = this.runningValue ? this.stopLabelValue : this.startLabelValue
      this.toggleTarget.classList.toggle("bg-flame", this.runningValue)
      this.toggleTarget.classList.toggle("bg-zinc-900", !this.runningValue)
    }

    const minutes = this.durationMinutes()

    if (this.hasDecrementTarget) {
      this.decrementTarget.disabled = this.runningValue || minutes <= this.minimumMinutesValue
    }

    if (this.hasIncrementTarget) {
      this.incrementTarget.disabled = this.runningValue || minutes >= this.maximumMinutesValue
    }
  }

  syncClock() {
    const serverNow = Date.parse(this.serverNowValue)
    this.clockOffset = Number.isNaN(serverNow) ? 0 : serverNow - Date.now()
  }

  restartTicking() {
    this.stopTicking()

    if (this.runningValue) {
      this.tick()
      // The first tick may already have run the clock out, in which case there is
      // nothing left to poll for.
      if (this.remainingSeconds() > 0) this.interval = setInterval(() => this.tick(), 250)
    } else {
      this.render(this.durationSecondsValue)
    }
  }

  stopTicking() {
    if (this.interval) clearInterval(this.interval)
    this.interval = null
  }

  tick() {
    const remaining = this.remainingSeconds()

    if (remaining > 0) {
      this.render(remaining)
    } else {
      this.render(0)
      this.stopTicking()
      this.announceFinish()
    }
  }

  remainingSeconds() {
    const endsAt = Date.parse(this.endsAtValue)
    if (Number.isNaN(endsAt)) return 0

    return Math.ceil((endsAt - (Date.now() + this.clockOffset)) / 1000)
  }

  render(seconds) {
    if (!this.hasDisplayTarget) return

    const safeSeconds = Math.max(0, seconds)
    const minutes = Math.floor(safeSeconds / 60)
    const rest = safeSeconds % 60

    this.displayTarget.textContent = `${minutes}:${String(rest).padStart(2, "0")}`
    this.displayTarget.dataset.running = String(this.runningValue && safeSeconds > 0)
  }

  announceFinish() {
    if (this.announcedEndsAt === this.endsAtValue) return

    this.announcedEndsAt = this.endsAtValue
    this.playChime()
  }

  // Synthesised rather than shipped as an audio file: no asset, no licence, and it
  // sounds the same everywhere. Browsers that block audio without a gesture stay silent.
  playChime() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    try {
      const context = new AudioContextClass()

      ;[ 880, 1108.73, 1318.51 ].forEach((frequency, index) => {
        const startAt = context.currentTime + index * 0.18
        const oscillator = context.createOscillator()
        const gain = context.createGain()

        oscillator.frequency.value = frequency
        oscillator.type = "sine"
        gain.gain.setValueAtTime(0, startAt)
        gain.gain.linearRampToValueAtTime(0.25, startAt + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.4)

        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(startAt)
        oscillator.stop(startAt + 0.45)
      })

      setTimeout(() => context.close(), 1500)
    } catch (error) {
      console.log("[Timer] Chime blocked:", error)
    }
  }
}
