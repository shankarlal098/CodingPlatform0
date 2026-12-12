import { useState, useEffect } from 'react';
import axiosClient from '../utils/axiosClient';

const SubmissionHistory = ({ problemId }) => {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  useEffect(() => {
    const fetchSubmissions = async () => {
      try {
        setLoading(true);
        const response = await axiosClient.get(`/problem/submittedProblem/${problemId}`);
        setSubmissions(response.data);
        setError(null);
      } catch (err) {
        setError('Failed to fetch submission history');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    if (problemId) fetchSubmissions();
  }, [problemId]);

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'accepted': return 'text-emerald-300 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/25';
      case 'wrong': return 'text-rose-300 bg-rose-500/10 ring-1 ring-inset ring-rose-500/25';
      case 'error': return 'text-amber-300 bg-amber-500/10 ring-1 ring-inset ring-amber-500/25';
      case 'pending': return 'text-sky-300 bg-sky-500/10 ring-1 ring-inset ring-sky-500/25';
      default: return 'text-zinc-300 bg-white/5 ring-1 ring-inset ring-white/10';
    }
  };

  const formatMemory = (memory) => {
    if (!memory) return '0 kB';
    if (memory < 1024) return `${memory} kB`;
    return `${(memory / 1024).toFixed(2)} MB`;
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48 w-full">
        <span className="loading loading-spinner loading-md text-indigo-400"></span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cw-alert-error my-2">
        <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-4 w-4 mt-0.5" fill="none" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>{error}</span>
      </div>
    );
  }

  return (
    // Fixed: container mx-auto hata kar w-full lagaya taaki left tab layout me perfectly set ho sake
    <div className="w-full space-y-4">
      {submissions.length === 0 ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/20 bg-sky-500/[0.06] px-3 py-2.5 text-[13px] text-sky-300">
          <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-4 w-4 mt-0.5" fill="none" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>No submissions found for this problem yet.</span>
        </div>
      ) : (
        <>
          {/* Table Container with proper responsive overflow */}
          <div className="overflow-x-auto w-full border border-white/[0.06] rounded-xl bg-[#0f1116] max-h-[400px] custom-scrollbar">
            <table className="table table-sm w-full text-sm">
              <thead className="bg-[#13151c] sticky top-0 z-10 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th>#</th>
                  <th>Language</th>
                  <th>Status</th>
                  <th>Runtime</th>
                  <th>Memory</th>
                  <th>Test Cases</th>
                  <th>Submitted</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub, index) => (
                  <tr key={sub._id} className="hover:bg-white/[0.02] border-white/[0.04]">
                    <th>{index + 1}</th>
                    <td className="font-mono text-xs font-medium text-zinc-300">{sub.language}</td>
                    <td>
                      <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${getStatusColor(sub.status)}`}>
                        {sub.status ? sub.status.charAt(0).toUpperCase() + sub.status.slice(1) : ''}
                      </span>
                    </td>
                    <td className="font-mono text-xs text-zinc-300">{sub.runtime || 0}s</td>
                    <td className="font-mono text-xs text-zinc-300">{formatMemory(sub.memory)}</td>
                    <td className="font-mono text-xs text-zinc-400">
                      {sub.testCasesPassed ?? 0}/{sub.testCasesTotal ?? 0}
                    </td>
                    <td className="text-xs text-zinc-500">{formatDate(sub.createdAt)}</td>
                    <td className="text-right">
                      {/* Fixed: Changed 'btn-s' to 'btn-xs md:btn-sm' for dynamic layout scaling */}
                      <button 
                        className="h-7 px-2.5 rounded-md text-xs font-medium text-indigo-300 bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/25 hover:bg-indigo-500/20 transition cursor-pointer"
                        onClick={() => setSelectedSubmission(sub)}
                      >
                        Code
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-zinc-500 px-1">
            Total {submissions.length} dynamic attempts tracked.
          </p>
        </>
      )}

      {/* Code View Modal Section */}
      {selectedSubmission && (
        <div className="modal modal-open z-50">
          <div className="modal-box w-11/12 max-w-4xl bg-[#111319] border border-white/[0.08] shadow-2xl shadow-black/60 rounded-2xl relative">
            <h3 className="font-semibold text-base tracking-tight text-white border-b border-white/[0.06] pb-3 mb-4 flex justify-between items-center">
              <span>Code Submission Logs</span>
              <span className="cw-chip font-mono uppercase">{selectedSubmission.language}</span>
            </h3>
            
            <div className="mb-4 bg-white/[0.03] border border-white/[0.06] p-3 rounded-xl flex flex-wrap gap-4 text-sm font-medium text-zinc-300">
              <div className="flex items-center gap-1.5">
                <span className="text-zinc-500">Verdict:</span>
                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${getStatusColor(selectedSubmission.status)}`}>
                  {selectedSubmission.status}
                </span>
              </div>
              <div><span className="text-zinc-500">Runtime:</span> <strong className="font-mono">{selectedSubmission.runtime}s</strong></div>
              <div><span className="text-zinc-500">Memory:</span> <strong className="font-mono">{formatMemory(selectedSubmission.memory)}</strong></div>
              <div><span className="text-zinc-500">Passed:</span> <strong className="font-mono">{selectedSubmission.testCasesPassed}/{selectedSubmission.testCasesTotal}</strong></div>
            </div>

            {selectedSubmission.errorMessage && (
              <div className="cw-alert-error mb-4 font-mono text-xs">
                <span>{selectedSubmission.errorMessage}</span>
              </div>
            )}
            
            {/* Syntax View Box */}
            <div className="relative rounded-xl overflow-hidden border border-white/[0.06]">
              <pre className="p-4 bg-[#0d0f14] text-zinc-300 rounded-xl text-[13px] font-mono overflow-x-auto max-h-[350px] custom-scrollbar leading-6">
                <code>{selectedSubmission.code}</code>
              </pre>
            </div>
            
            <div className="modal-action border-t border-white/[0.06] pt-3 mt-4">
              <button 
                className="cw-btn-secondary h-9"
                onClick={() => setSelectedSubmission(null)}
              >
                Close
              </button>
            </div>
          </div>
          {/* Backdrop layer to click outside close / view dimming */}
          <div className="modal-backdrop bg-black/60 backdrop-blur-sm" onClick={() => setSelectedSubmission(null)}></div>
        </div>
      )}
    </div>
  );
};

export default SubmissionHistory;