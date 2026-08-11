class AddTimerToRetros < ActiveRecord::Migration[8.1]
  def change
    add_column :retros, :timer_duration_seconds, :integer, default: 300, null: false
    add_column :retros, :timer_ends_at, :datetime
  end
end
