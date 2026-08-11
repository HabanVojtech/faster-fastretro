class Retros::TimersController < ApplicationController
  include RetroAuthorization

  before_action :set_retro
  before_action :ensure_retro_participant
  before_action :ensure_retro_admin
  before_action :ensure_timer_controllable
  before_action :ensure_timer_stopped, only: :update

  def create
    @retro.start_timer
    broadcast_timer_state

    head :ok
  end

  def update
    @retro.update!(timer_duration_minutes: params.expect(:duration_minutes))
    broadcast_timer_state

    head :ok
  end

  def destroy
    @retro.stop_timer
    broadcast_timer_state

    head :ok
  end

  private
    def set_retro
      @retro = Current.account.retros.find(params[:retro_id])
    end

    def ensure_timer_controllable
      head :unprocessable_entity unless @retro.timer_controllable?
    end

    # The duration is what a run starts from, so it only changes between runs.
    def ensure_timer_stopped
      head :unprocessable_entity if @retro.timer_running?
    end

    def broadcast_timer_state
      Turbo::StreamsChannel.broadcast_action_to(
        @retro,
        action: :timer,
        attributes: {
          state: @retro.timer_running? ? "running" : "stopped",
          "ends-at": @retro.timer_ends_at&.iso8601.to_s,
          "duration-seconds": @retro.timer_duration_seconds,
          "server-now": Time.current.iso8601
        }
      )
    end
end
