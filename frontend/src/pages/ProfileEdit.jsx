import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import axiosClient from '../utils/axiosClient';

const EditProfile = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [fetchingUser, setFetchingUser] = useState(true);

  //  FIX 1: formState ke andar se 'isDirty' nikal liya hai
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm({
    mode: "onSubmit" 
  });

  useEffect(() => {
    let isMounted = true; 
    const fetchCurrentDetails = async () => {
      try {
         console.log("done");
        const response = await axiosClient.get('/user/current'); 
        console.log("done");
        if (response.data && response.data.user && isMounted) {
          const u = response.data.user;
          console.log(u);

          reset({
            bio: u.bio || "",
            phone: u.phone || "",
            location: u.location || "",
            gender: u.gender || "",
            githubProfile: u.githubProfile || "",
            linkedinProfile: u.linkedinProfile || "",
          });
        }
      } catch (err) {
        console.error("Data pre-fill karne me issue aaya:", err);
      } finally {
        if (isMounted) setFetchingUser(false);
      }
    };
    
    fetchCurrentDetails();
    return () => { isMounted = false; };
  }, []);

  const onSubmit = async (formData) => {
    setLoading(true);
    try {
        // Bhai, dhyan rakhna route ke aage '/' laga ho taaki relative path ka issue na ho
        const response = await axiosClient.put('/user/profile/update-details', formData);
        
        if (response.data.success) {
          alert("updated successfully"); 
          navigate('/profile'); 
        }
    } catch (err) {
        console.error("Update fail ho gaya:", err);
        alert("DB update karne me error aaya bhai!");
    } finally {
        setLoading(false);
    }
  };

  if (fetchingUser) {
    return (
      <div className="cw-page flex justify-center items-center">
        <div className="text-zinc-400 animate-pulse text-sm font-medium">Loading user details...</div>
      </div>
    );
  }

  return (
    <div className="cw-page flex justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-xl cw-card p-6 sm:p-8">
        <div className="flex justify-between items-center mb-6 pb-5 border-b border-white/[0.06]">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-50">Update Profile Details</h2>
          <button 
            onClick={() => navigate('/profile')} 
            className="text-zinc-400 hover:text-white hover:bg-white/[0.05] rounded-md px-2 py-1 transition-colors text-sm font-medium flex items-center gap-1"
          >
            ← Back
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Bio Input */}
          <div>
            <label className="cw-label">Bio</label>
            <textarea 
              {...register("bio", { maxLength: { value: 160, message: "max character should be 160" } })}
              className="cw-input h-auto py-2.5 resize-none leading-relaxed"
              placeholder="Tell us about yourself..."
              rows="3"
            />
            {errors.bio && <p className="cw-field-error">{errors.bio.message}</p>}
          </div>

          {/* Grid Layout for Phone and Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="cw-label">Phone Number</label>
              <input 
                type="text"
                {...register("phone", { 
                  pattern: { value: /^[0-9]{10}$/, message: "Must be a 10-digit number" } 
                })}
                className="cw-input"
                placeholder="9876543210"
              />
              {errors.phone && <p className="cw-field-error">{errors.phone.message}</p>}
            </div>

            <div>
              <label className="cw-label">Location</label>
              <input 
                type="text"
                {...register("location")}
                className="cw-input"
                placeholder="Delhi, India"
              />
            </div>
          </div>

          {/* Gender Dropdown */}
          <div>
            <label className="cw-label">Gender</label>
            <select 
              {...register("gender")}
              className="cw-input"
            >
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* GitHub Input */}
          <div>
            {/*  FIX 2: Label par 'Optional' jod diya */}
            <label className="cw-label">GitHub Profile <span className="text-xs font-normal text-zinc-500">(Optional)</span></label>
            <input 
              type="text"
              {...register("githubProfile", { 
                //  validate function se handle kiya taaki khali hone par error na de, par bharne par regex check kare
                validate: value => !value || /^(https?:\/\/)?(www\.)?github\.com\/[a-zA-Z0-9_-]/.test(value) || "Bhai sahi GitHub link dalo (e.g., github.com/username)"
              })}
              className="cw-input"
              placeholder="https://github.com/your-username"
            />
            {errors.githubProfile && <p className="cw-field-error">{errors.githubProfile.message}</p>}
          </div>

          {/* LinkedIn Input */}
          <div>
            {/*  FIX 3: Label par 'Optional' jod diya */}
            <label className="cw-label">LinkedIn Profile <span className="text-xs font-normal text-zinc-500">(Optional)</span></label>
            <input 
              type="text"
              {...register("linkedinProfile", {        
// validate: value => !value || /regex/.test(value) || "Error Message String"
                validate: value => !value || /^(https?:\/\/)?(www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]/.test(value) || "Bhai sahi LinkedIn link dalo (e.g., linkedin.com/in/username)"
              })}
              className="cw-input"
              placeholder="https://linkedin.com/in/your-username"
            />
            {errors.linkedinProfile && <p className="cw-field-error">{errors.linkedinProfile.message}</p>}
          </div>

          {/* Submit Button */}
          {/* FIX 4: Button tab tak disabled rahega jab tak loading chal rahi ho YA user ne data me koi BADLAV (!isDirty) na kiya ho */}
          <button 
            type="submit" 
            disabled={loading || !isDirty}
            className={`w-full h-11 text-sm font-medium rounded-lg transition-all mt-2 flex justify-center items-center ${
              loading || !isDirty 
                ? 'bg-white/[0.04] text-zinc-500 cursor-not-allowed border border-white/[0.06]' 
                : 'bg-indigo-500 hover:bg-indigo-400 text-white cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_24px_-10px_rgba(99,102,241,0.7)]'
            }`}
          >
            {loading ? 'Saving Details...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default EditProfile;