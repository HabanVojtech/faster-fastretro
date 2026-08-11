class RetroTimerComponent < ApplicationComponent
  def initialize(retro:, participant: nil)
    @retro = retro
    @participant = participant
  end

  private

  def controllable?
    @retro.timer_controllable? && admin?
  end

  def admin?
    if @participant
      @participant.admin?
    else
      @retro.admin?(Current.user)
    end
  end

  def running?
    @retro.timer_running?
  end

  # Rendered server side so the display is right before the Stimulus controller ticks.
  def formatted_remaining
    format("%d:%02d", remaining_seconds / 60, remaining_seconds % 60)
  end

  def remaining_seconds
    @remaining_seconds ||= if running?
      (@retro.timer_ends_at - Time.current).ceil
    else
      @retro.timer_duration_seconds
    end
  end

  # The duration only changes between runs, so a running timer locks the steppers.
  def decrement_disabled?
    running? || @retro.timer_duration_minutes <= Retro::Timing::MINIMUM_TIMER_MINUTES
  end

  def increment_disabled?
    running? || @retro.timer_duration_minutes >= Retro::Timing::MAXIMUM_TIMER_MINUTES
  end
end
