import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import axiosClient from './utils/axiosClient';

// Backend/axios ke kisi bhi error ko ek saaf, user-friendly message (string) me badalta hai
export const getAuthErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (!error) return fallback;

  // Request server tak pahunchi hi nahi (backend down / internet off / timeout)
  if (!error.response) {
    if (error.code === 'ECONNABORTED') return 'Server is taking too long to respond. Please try again.';
    return 'Unable to reach the server. Check your internet connection.';
  }

  const { status, data } = error.response;
  const serverMessage = typeof data === 'string' ? data : data?.message || data?.error;

  // 429 = rate limiter ne roka (bahut saare login attempts)
  if (status === 429) {
    return serverMessage || 'Too many attempts. Please wait a few minutes and try again.';
  }
  // 5xx = server ki galti: andar ka technical message user ko nahi dikhana
  if (status >= 500) {
    return 'Server error. Please try again in a moment.';
  }
  return serverMessage || fallback;
};

export const registerUser = createAsyncThunk(
  'auth/register',
  async (userData, { rejectWithValue }) => {
    try {
      const response = await axiosClient.post('/user/register', userData);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getAuthErrorMessage(error, 'Registration failed. Please try again.'));
    }
  }
);

export const loginUser = createAsyncThunk(
  'auth/login',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await axiosClient.post('/user/login', credentials);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getAuthErrorMessage(error, 'Invalid email or password.'));
    }
  }
);

export const checkAuth = createAsyncThunk(
  'auth/check',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await axiosClient.get('/user/check');
      return data.user;
    } catch (error) {
      if (error.response?.status === 401) {
        return rejectWithValue(null); // Special case for no session
      }
      return rejectWithValue(getAuthErrorMessage(error));
    }
  }
);

export const logoutUser = createAsyncThunk(
  'auth/logout',
  async (_, { rejectWithValue }) => {
    try {
      await axiosClient.post('/user/logout');
      return null;
    } catch (error) {
      return rejectWithValue(getAuthErrorMessage(error));
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    // Login/Signup/Logout button ka spinner
    loading: false,
    // Sirf app khulte waqt (checkAuth) true. App.jsx isi pe full-screen spinner dikhata hai.
    // Pehle login ke time bhi poori app spinner ban jaati thi -> form unmount -> typed email gayab.
    initializing: true,
    error: null
  },
  reducers: {
    clearAuthError: (state) => {
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      // Register User Cases
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = !!action.payload;
        state.user = action.payload;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Registration failed. Please try again.';
        state.isAuthenticated = false;
        state.user = null;
      })
      // Login User Cases
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = !!action.payload;
        state.user = action.payload;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Login failed. Please try again.';
        state.isAuthenticated = false;
        state.user = null;
      })
      // Check Auth Cases
      .addCase(checkAuth.pending, (state) => {
        state.initializing = true;
      })
      .addCase(checkAuth.fulfilled, (state, action) => {
        state.initializing = false;
        state.isAuthenticated = !!action.payload;
        state.user = action.payload;
      })
      .addCase(checkAuth.rejected, (state) => {
        // Login nahi hai to ye normal case hai: login page pe koi error nahi dikhana
        state.initializing = false;
        state.isAuthenticated = false;
        state.user = null;
      })
      // Logout User Cases
      .addCase(logoutUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.loading = false;
        state.user = null;
        state.isAuthenticated = false;
        state.error = null;
      })
      .addCase(logoutUser.rejected, (state) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
      });
  }
});

export const { clearAuthError } = authSlice.actions;
export default authSlice.reducer;
