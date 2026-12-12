import axios from "axios";

// If running on localhost/127.0.0.1, connect to local backend (port 4000)
const isLocalhost = 
  typeof window !== 'undefined' && 
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const axiosClient = axios.create({
    baseURL: isLocalhost ? 'http://localhost:4000' : 'https://backcode-t4o3.onrender.com',
    withCredentials: true,
    timeout: 8000, // Prevent infinite hang
    headers: {
        'Content-Type': 'application/json'
    }
});

export default axiosClient;
