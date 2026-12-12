import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, NavLink } from 'react-router';
import { registerUser, clearAuthError } from '../authSlice';

// Zod Schema Validation
const signupSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(3, 'First name must be at least 3 characters'),

  emailId: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Please enter a valid email address'),

  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long'),
});

function Signup() {
  const [showPassword, setShowPassword] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  // error hamesha ek saaf string hai (authSlice ka getAuthErrorMessage banata hai)
  const { isAuthenticated, loading, error } = useSelector(
    (state) => state.auth
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(signupSchema),
  });

  // Page khulte hi purana error (jaise Login page wala) hata do
  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  // User dobara type kare to server wala error hata do
  const clearErrorOnChange = {
    onChange: () => {
      if (error) dispatch(clearAuthError());
    },
  };

  const onSubmit = (data) => {
    dispatch(registerUser({ ...data, emailId: data.emailId.toLowerCase() }));
  };

  return (
    <div className="cw-page flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle Dark Indigo Ambient Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[22rem] h-[22rem] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

      {/* Compact Center Card */}
      <div className="cw-card w-full max-w-[360px] p-5 sm:p-6 relative z-10">
        
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-5">
          <div className="cw-logo w-9 h-9 mb-3">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
            </svg>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-white flex items-center gap-1.5">
            Create an <span className="text-indigo-400">Account</span>
          </h1>
          <p className="text-[13px] text-zinc-400 mt-1">Start solving coding challenges</p>
        </div>

        {/* Backend Error Alert */}
        {error && (
          <div className="cw-alert-error mb-4" role="alert">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0 mt-px" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {/* Signup Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
          
          {/* First Name */}
          <div>
            <label className="cw-label">
              Full Name
            </label>
            <input
              type="text"
              placeholder="Alex Walker"
              className={`cw-input ${
                errors.firstName ? 'cw-input-error' : ''
              }`}
              {...register('firstName', clearErrorOnChange)}
            />
            {errors.firstName && (
              <p className="cw-field-error">{errors.firstName.message}</p>
            )}
          </div>

          {/* Email */}
          <div>
            <label className="cw-label">
              Email Address
            </label>
            <input
              type="email"
              placeholder="alex@example.com"
              className={`cw-input ${
                errors.emailId ? 'cw-input-error' : ''
              }`}
              {...register('emailId', clearErrorOnChange)}
            />
            {errors.emailId && (
              <p className="cw-field-error">{errors.emailId.message}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="cw-label">
              Password (Min 8 chars)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                className={`cw-input pr-10 ${
                  errors.password ? 'cw-input-error' : ''
                }`}
                {...register('password', clearErrorOnChange)}
              />

              <button
                type="button"
                className="absolute inset-y-0 right-0 px-3 flex items-center text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
            {errors.password && (
              <p className="cw-field-error">{errors.password.message}</p>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="cw-btn-primary w-full mt-2"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="loading loading-spinner loading-xs text-white"></span>
                <span>Creating Account...</span>
              </>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        {/* Footer Link */}
        <div className="mt-5 pt-4 cw-divider text-center">
          <p className="text-sm text-zinc-400">
            Already have an account?{' '}
            <NavLink
              to="/login"
              className="cw-link ml-0.5"
            >
              Sign In
            </NavLink>
          </p>
        </div>

      </div>
    </div>
  );
}

export default Signup;
