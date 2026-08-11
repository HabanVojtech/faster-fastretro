require "test_helper"

class RetroTimerRenderingTest < ActionDispatch::IntegrationTest
  setup do
    @retro = retros(:one)
    @retro.update!(phase: :brainstorming)
    @retro.add_participant(users(:two), role: :participant)
  end

  test "the moderator sees the timer with its controls" do
    sign_in_as :one

    get retro_brainstorming_path(@retro)

    assert_response :success
    assert_select "#retro-timer" do
      assert_select "[data-retro-timer-target=display]", text: "5:00"
      assert_select "[data-retro-timer-target=toggle]", text: /Start/i
      assert_select "[data-retro-timer-target=increment]"
      assert_select "[data-retro-timer-target=decrement]"
    end
  end

  test "a participant sees the timer without controls" do
    sign_in_as :two

    get retro_brainstorming_path(@retro)

    assert_response :success
    assert_select "#retro-timer" do
      assert_select "[data-retro-timer-target=display]", text: "5:00"
      assert_select "[data-retro-timer-target=toggle]", false
    end
    assert_select "#retro-timer", text: /moderator controls the timer/i
  end

  test "a running timer renders the remaining time and a stop control" do
    sign_in_as :one
    @retro.update!(timer_duration_seconds: 600)
    @retro.start_timer

    get retro_brainstorming_path(@retro)

    assert_response :success
    assert_select "[data-retro-timer-target=display]", text: "10:00"
    assert_select "[data-retro-timer-target=toggle]", text: /Stop/i
    assert_select "[data-retro-timer-target=increment][disabled]"
    assert_select "[data-retro-timer-target=decrement][disabled]"
  end

  test "a complete retro hides the timer, moderator included" do
    sign_in_as :one
    @retro.update!(phase: :complete)

    get retro_complete_path(@retro)

    assert_response :success
    assert_select "#retro-timer", false
    assert_select "body", text: /moderator controls the timer/i, count: 0
  end
end
