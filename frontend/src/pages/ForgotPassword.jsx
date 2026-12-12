import { useState } from "react";
import { NavLink } from "react-router";
import axiosClient from "../utils/axiosClient";

function ForgotPassword() {

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  const validateEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleSubmit = async (e) => {

    e.preventDefault();

    setMessage("");
    setEmailError("");

    if (!validateEmail(email)) {
      setEmailError("Please enter a valid email address");
      return;
    }

    try {

      setLoading(true);

      const { data } = await axiosClient.post(
        "/user/forgot-password",
        { email }
      );

      setIsSuccess(true);
      setMessage(data.message);

    } catch (error) {

      setIsSuccess(false);

      setMessage(
        error?.response?.data?.message ||
        "Something went wrong"
      );

    } finally {

      setLoading(false);

    }
  };

  return (
    <div className="cw-page flex items-center justify-center p-4 sm:p-6">

      <div className="cw-card w-full max-w-[400px]">

        <div className="p-6 sm:p-8 flex flex-col gap-1">

          {/* Icon */}
          <div className="flex justify-center mb-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/25 flex items-center justify-center text-2xl">
              📧
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-2xl font-semibold tracking-tight text-white text-center">
            Forgot Password
          </h1>

          <p className="text-center text-sm leading-relaxed text-zinc-400 mt-1">
            Enter your registered email address and we'll send you a password reset link.
          </p>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="mt-6"
          >

            <div className="flex flex-col">

              <label className="mb-1.5">
                <span className="text-[13px] font-medium text-zinc-300">
                  Email Address
                </span>
              </label>

              <input
                type="email"
                placeholder="john@example.com"
                className={`cw-input ${
                  emailError ? "cw-input-error" : ""
                }`}
                value={email}
                onChange={(e) =>
                  setEmail(e.target.value)
                }
              />

              {emailError && (
                <span className="cw-field-error">
                  {emailError}
                </span>
              )}

            </div>

            <button
              type="submit"
              disabled={loading}
              className={`cw-btn-primary w-full mt-5 ${
                loading ? "opacity-70" : ""
              }`}
            >
              {loading
                ? "Sending..."
                : "Send Reset Link"}
            </button>

          </form>

          {/* Message */}
          {message && (
            <div
              className={`mt-5 ${
                isSuccess
                  ? "cw-alert-success"
                  : "cw-alert-error"
              }`}
            >
              <span>{message}</span>
            </div>
          )}

          <div className="flex items-center gap-3 my-5 text-xs font-medium uppercase tracking-wider text-zinc-600 before:h-px before:flex-1 before:bg-white/[0.06] after:h-px after:flex-1 after:bg-white/[0.06]">
            OR
          </div>

          <div className="text-center">
            <NavLink
              to="/login"
              className="cw-link text-sm"
            >
              Back to Login
            </NavLink>
          </div>

        </div>

      </div>

    </div>
  );
}

export default ForgotPassword;