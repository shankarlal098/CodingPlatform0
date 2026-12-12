import { useState } from "react";
import { useParams, useNavigate } from "react-router";
import axiosClient from "../utils/axiosClient";

function ResetPassword() {

  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] =useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setMessage(
        "Passwords do not match"
      );
      return;
    }
    try {
      setLoading(true);
      const { data } =
        await axiosClient.post(
          "/user/reset-password",
          {
            token,
            password,
          }
        );
      setMessage(data.message);

      setTimeout(() => {
        navigate("/login");
      }, 2000);

    } catch (error) {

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
        <div className="p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-white text-center">
            Reset Password
          </h2>
          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-4"
          >
            <div className="flex flex-col">
              <label className="mb-1.5">
                <span className="text-[13px] font-medium text-zinc-300">
                  New Password
                </span>
              </label>
              <input
                type="password"
                className="cw-input"
                value={password}
                onChange={(e) =>
                  setPassword(
                    e.target.value
                  )
                }
                required
              />
            </div>

            <div className="flex flex-col">
              <label className="mb-1.5">
                <span className="text-[13px] font-medium text-zinc-300">
                  Confirm Password
                </span>
              </label>
              <input
                type="password"
                className="cw-input"
                value={confirmPassword}
                onChange={(e) =>
                  setConfirmPassword(
                    e.target.value
                  )
                }
                required
              />

            </div>
            <button
              type="submit"
              className={`cw-btn-primary w-full !mt-6 ${
                loading
                  ? "opacity-70"
                  : ""
              }`}
              disabled={loading}
            >
              {loading
                ? "Resetting..."
                : "Reset Password"}
            </button>
          </form>
          {message && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-sky-500/20 bg-sky-500/[0.08] px-3 py-2.5 text-[13px] leading-snug text-sky-300">
              <span>{message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ResetPassword;