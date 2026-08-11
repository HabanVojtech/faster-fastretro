module Retro::Timing
  extend ActiveSupport::Concern

  MINIMUM_TIMER_SECONDS = 30
  MAXIMUM_TIMER_SECONDS = 60.minutes.to_i
  TIMER_SECONDS_STEP = 30

  included do
    validates :timer_duration_seconds,
      numericality: { only_integer: true, greater_than_or_equal_to: MINIMUM_TIMER_SECONDS, less_than_or_equal_to: MAXIMUM_TIMER_SECONDS }

    before_save :clear_timer_when_complete
  end

  def start_timer
    update!(timer_ends_at: timer_duration_seconds.seconds.from_now)
  end

  def stop_timer
    update!(timer_ends_at: nil)
  end

  def timer_running?
    timer_ends_at.present? && timer_ends_at.future?
  end

  def change_timer_duration(seconds)
    update!(timer_duration_seconds: seconds.to_i.clamp(MINIMUM_TIMER_SECONDS, MAXIMUM_TIMER_SECONDS))
  end

  # A finished retro has nothing left to time, so the timer stops being controllable.
  def timer_controllable?
    !complete?
  end

  private
    def clear_timer_when_complete
      self.timer_ends_at = nil if complete?
    end
end
