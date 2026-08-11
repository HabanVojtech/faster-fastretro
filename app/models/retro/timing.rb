module Retro::Timing
  extend ActiveSupport::Concern

  MINIMUM_TIMER_MINUTES = 1
  MAXIMUM_TIMER_MINUTES = 60
  TIMER_MINUTES_STEP = 1

  included do
    validates :timer_duration_seconds,
      numericality: { only_integer: true, greater_than_or_equal_to: MINIMUM_TIMER_MINUTES * 60, less_than_or_equal_to: MAXIMUM_TIMER_MINUTES * 60 }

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

  def timer_duration_minutes
    timer_duration_seconds / 60
  end

  def timer_duration_minutes=(minutes)
    self.timer_duration_seconds = minutes.to_i.clamp(MINIMUM_TIMER_MINUTES, MAXIMUM_TIMER_MINUTES) * 60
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
