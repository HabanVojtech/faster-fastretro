require "test_helper"

# The test environment disables forgery protection, so CSRF regressions in the logout
# form go unnoticed. Per-form CSRF tokens are scoped to the form's action path: a logout
# button rendered with the account prefix cannot post to the unscoped /session, and vice
# versa. These tests turn protection back on to keep that pairing honest.
class LogoutCsrfTest < ActionDispatch::IntegrationTest
  teardown do
    ActionController::Base.allow_forgery_protection = false
  end

  test "logout button rendered on an account scoped page passes CSRF verification" do
    sign_in_as :one
    ActionController::Base.allow_forgery_protection = true

    form = logout_form_on_profile_page

    assert_difference -> { Session.count }, -1 do
      post form[:action], params: { _method: "delete", authenticity_token: form[:token] }
    end

    assert_response :redirect
    assert_not cookies[:session_token].present?
  end

  private
    def logout_form_on_profile_page
      get "#{account_path_prefix}/users/#{users(:one).id}"
      assert_response :success

      form = css_select("form").find { |element| element["action"].to_s.include?("/session") }
      assert_not_nil form, "Expected a logout form on the profile page"

      { action: form["action"], token: form.css("input[name=authenticity_token]").first["value"] }
    end
end
