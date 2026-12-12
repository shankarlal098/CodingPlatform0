import { Routes, Route, Navigate } from "react-router";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Homepage from "./pages/Homepage";
import { useDispatch, useSelector } from 'react-redux';
import { checkAuth } from "./authSlice";
import { useEffect, useState } from "react"; // 🔥 useState add kiya
import AdminPanel from "./components/AdminPanel";
import ProblemPage from "./pages/ProblemPage";
import Admin from "./pages/Admin";
import AdminVideo from "./components/AdminVideo";
import AdminDelete from "./components/AdminDelete";
import AdminUpload from "./components/AdminUpload";
import ResetPassword from "./pages/ResetPassword";
import ForgotPassword from "./pages/ForgotPassword";
import ProfilePage from "./pages/Profile";
import EditProfile from "./pages/ProfileEdit";

function App() {
  const dispatch = useDispatch();
  const { isAuthenticated, user, initializing } = useSelector((state) => state.auth);

  useEffect(() => {
    dispatch(checkAuth())
  }, [dispatch]);

  // Sirf app khulte waqt (auth check chal raha hai) screen roko.
  // Login/Signup ke time nahi, warna form unmount hokar reset ho jaata hai.
  if (initializing) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center">
        <span className="loading loading-spinner loading-lg text-neutral-500"></span>
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route path="/" element={isAuthenticated ? <Homepage /> : <Navigate to="/signup" replace />} />
        <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/signup" element={isAuthenticated ? <Navigate to="/" replace /> : <Signup />} />
        
        {/* Admin Routes */}
        <Route path="/admin" element={isAuthenticated && user?.role === 'admin' ? <Admin /> : <Navigate to="/" replace />} />
        <Route path="/admin/create" element={isAuthenticated && user?.role === 'admin' ? <AdminPanel /> : <Navigate to="/" replace />} />
        <Route path="/admin/delete" element={isAuthenticated && user?.role === 'admin' ? <AdminDelete /> : <Navigate to="/" replace />} />
        <Route path="/admin/video" element={isAuthenticated && user?.role === 'admin' ? <AdminVideo /> : <Navigate to="/" replace />} />
        <Route path="/admin/upload/:problemId" element={isAuthenticated && user?.role === 'admin' ? <AdminUpload /> : <Navigate to="/" replace />} />
        
        {/* Problem Route */}
        <Route path="/problem/:problemId" element={<ProblemPage />} />    
        
        {/* Password Routes */}
        <Route path="/forgot-password" element={isAuthenticated ? <Navigate to="/" replace /> : <ForgotPassword />} />
        <Route path="/reset-password/:token" element={isAuthenticated ? <Navigate to="/" replace /> : <ResetPassword />} />
        
        {/* Profile Routes */}
        <Route path="/profile" element={isAuthenticated ? <ProfilePage /> : <Navigate to="/login" replace />} />
        <Route path="/profile/edit" element={isAuthenticated ? <EditProfile /> : <Navigate to="/login" replace />} />
      </Routes>
    </>
  );
}

export default App;