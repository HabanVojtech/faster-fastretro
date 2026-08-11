require "test_helper"

class Retros::TimersControllerTest < ActionDispatch::IntegrationTest
  setup do
    @retro = retros(:one)
    @retro.update!(phase: :brainstorming)
    @member_user = users(:two)
    @retro.add_participant(@member_user, role: :participant)
  end

  test "admin can start the timer" do
    sign_in_as :one

    freeze_time do
      post retro_timer_path(@retro)

      assert_response :ok
      assert_equal 5.minutes.from_now, @retro.reload.timer_ends_at
      assert @retro.timer_running?
    end
  end

  test "admin can stop the timer" do
    sign_in_as :one
    @retro.start_timer

    delete retro_timer_path(@retro)

    assert_response :ok
    assert_nil @retro.reload.timer_ends_at
  end

  test "admin can change the duration while the timer is stopped" do
    sign_in_as :one

    patch retro_timer_path(@retro), params: { duration_minutes: 8 }

    assert_response :ok
    assert_equal 480, @retro.reload.timer_duration_seconds
  end

  test "duration changes are clamped to the allowed range" do
    sign_in_as :one

    patch retro_timer_path(@retro), params: { duration_minutes: 0 }

    assert_response :ok
    assert_equal Retro::Timing::MINIMUM_TIMER_MINUTES * 60, @retro.reload.timer_duration_seconds
  end

  test "the duration cannot change while the timer runs" do
    sign_in_as :one
    @retro.start_timer

    patch retro_timer_path(@retro), params: { duration_minutes: 9 }

    assert_response :unprocessable_entity
    assert_equal 300, @retro.reload.timer_duration_seconds
  end

  test "a complete retro refuses timer changes" do
    sign_in_as :one
    @retro.update!(phase: :complete)

    post retro_timer_path(@retro)

    assert_response :unprocessable_entity
    assert_nil @retro.reload.timer_ends_at
  end

  test "non-admin participant cannot start the timer" do
    sign_in_as :two

    post retro_timer_path(@retro)

    assert_redirected_to retros_path
    assert_nil @retro.reload.timer_ends_at
  end

  test "non-admin participant cannot stop a running timer" do
    sign_in_as :two
    @retro.start_timer

    delete retro_timer_path(@retro)

    assert_redirected_to retros_path
    assert @retro.reload.timer_running?
  end

  test "unauthenticated user cannot start the timer" do
    post retro_timer_path(@retro, script_name: nil)

    assert_redirected_to session_menu_path(script_name: nil)
    assert_nil @retro.reload.timer_ends_at
  end

  test "starting the timer broadcasts the state to the retro stream" do
    sign_in_as :one

    Turbo::StreamsChannel.expects(:broadcast_action_to).with(
      @retro,
      has_entries(action: :timer)
    )

    post retro_timer_path(@retro)

    assert_response :ok
  end
end
