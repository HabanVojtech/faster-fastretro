require "test_helper"

class Retro::TimingTest < ActiveSupport::TestCase
  setup do
    @retro = retros(:one)
    @retro.update!(phase: :brainstorming)
  end

  test "a fresh retro has a stopped five minute timer" do
    assert_equal 300, @retro.timer_duration_seconds
    assert_not @retro.timer_running?
  end

  test "start_timer sets the end time one duration away" do
    freeze_time do
      @retro.start_timer

      assert_equal 5.minutes.from_now, @retro.timer_ends_at
      assert @retro.timer_running?
    end
  end

  test "stop_timer clears the end time" do
    @retro.start_timer
    @retro.stop_timer

    assert_nil @retro.timer_ends_at
    assert_not @retro.timer_running?
  end

  test "a timer whose end time has passed is no longer running" do
    @retro.start_timer

    travel 6.minutes do
      assert_not @retro.reload.timer_running?
    end
  end

  test "change_timer_duration steps in half minutes" do
    @retro.change_timer_duration(@retro.timer_duration_seconds + Retro::Timing::TIMER_SECONDS_STEP)

    assert_equal 330, @retro.reload.timer_duration_seconds
  end

  test "change_timer_duration clamps to the allowed range" do
    @retro.change_timer_duration(0)
    assert_equal Retro::Timing::MINIMUM_TIMER_SECONDS, @retro.reload.timer_duration_seconds

    @retro.change_timer_duration(10.hours.to_i)
    assert_equal Retro::Timing::MAXIMUM_TIMER_SECONDS, @retro.reload.timer_duration_seconds
  end

  test "durations outside the allowed range are invalid" do
    @retro.timer_duration_seconds = 10
    assert_not @retro.valid?

    @retro.timer_duration_seconds = 2.hours.to_i
    assert_not @retro.valid?
  end

  test "timer is controllable until the retro is complete" do
    assert @retro.timer_controllable?

    @retro.update!(phase: :complete)

    assert_not @retro.timer_controllable?
  end

  test "completing a retro stops a running timer" do
    @retro.start_timer

    @retro.update!(phase: :complete)

    assert_nil @retro.timer_ends_at
    assert_not @retro.timer_running?
  end
end
