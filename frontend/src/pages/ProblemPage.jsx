import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useSelector } from 'react-redux'; 
import { useParams } from 'react-router';
import Editor from '@monaco-editor/react';

import axiosClient from "../utils/axiosClient";
import SubmissionHistory from "../components/SubmissionHistory"; 
import ChatAi from '../components/ChatAi';
import Editorial from '../components/Editorial';

const langMap = {
  cpp: 'C++',
  java: 'Java',
  javascript: 'JavaScript'
};





const ProblemPage = () => {
  const { problemId } = useParams();
  const { user } = useSelector((state) => state.auth);

  // Core States
  const [problem, setProblem] = useState(null);
  const [selectedLanguage, setSelectedLanguage] = useState('javascript');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false); // Redis sync indicator state
  const [submitError, setSubmitError] = useState(false);
  const [runError, setRunError] = useState(false);


  // Navigation & Results States
  const [runResult, setRunResult] = useState(null);
  const [submitResult, setSubmitResult] = useState(null);
  const [activeLeftTab, setActiveLeftTab] = useState('description');
  const [activeRightTab, setActiveRightTab] = useState('code');
  const editorRef = useRef(null);
  const pollingIntervalRef = useRef(null);

  // Clean up polling interval if component unmounts
  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, []);

  const [messages, setMessages] = useState([
    { role: 'model', parts: [{ text: "Hi, How are you" }] },
    { role: 'user', parts: [{ text: "I am Good" }] }
  ]);

  // 1. PHASE 1: Initial Page Load (Fetch Problem Details & Check Redis Cache)
  useEffect(() => {
    const fetchProblemAndCache = async () => {
      setLoading(true);
      try {
        // A. Fetch Problem metadata from DB
        const response = await axiosClient.get(`/problem/problemById/${problemId}`);
        setProblem(response.data);

        // B. Check if code exists in Redis for this problem
        const redisResponse = await axiosClient.get(`/code/get/${problemId}`);
        
        if (redisResponse.data.success && redisResponse.data.data) {
          const { languages, currentLanguage } = redisResponse.data.data;
          
          // Agar cache bacha hua hai, toh use restore karo
          setSelectedLanguage(currentLanguage || 'javascript');
          setCode(languages[currentLanguage || 'javascript'] || '');
        } else {
          // Agar cache nahi hai, toh DB ka fresh initial code template lagao
          const initialCode = response.data.startCode.find(
            sc => sc.language === langMap[selectedLanguage]
          )?.initialCode;
          if (initialCode) setCode(initialCode);
        }
      } catch (error) {
        console.error('Error during initial fetch:', error);
      } finally {
        setLoading(false);
      }
    };

    if (problemId) fetchProblemAndCache();
  }, [problemId]);


  // 2. PHASE 2: Handle Auto-Save with DEBOUNCE (Sync with Redis)
  useEffect(() => {
    // Agar page loading par hai ya code state khali hai, toh API hit mat karo
    if (loading || !problem || !code) return;

    // 1.5 Second ka Debounce timeout lagao
    const delayDebounceFn = setTimeout(async () => {
      try {
        setIsSaving(true); // UI me "Syncing..." dikhao
        await axiosClient.post('/code/save', {
          problemId,
          code,
          language: selectedLanguage
        });
      } catch (error) {
        console.error("Redis Auto-Save Failed:", error);
      } finally {
        setIsSaving(false); // UI me "Saved" dikhao
      }
    }, 1500); // 1500ms continuous gap milte hi sync chalega

    // Cleanup: Agar user 1.5 second se pehle dobara key press karega, toh purana save timer cancel!
    return () => clearTimeout(delayDebounceFn);
  }, [code, selectedLanguage, problemId, problem]);


  // 3. PHASE 3: Handle Manual Language Switching
  const handleLanguageChange = async (newLang) => {
    setSelectedLanguage(newLang);
    
    try {
      // Language badalte waqt check karo ki kya Redis mein is user ka is problem ka kuch save hai?
      const { data } = await axiosClient.get(`/code/get/${problemId}`);
      
      if (data.success && data.data?.languages?.[newLang]) {
        // Agar user ne is language mein thodi der pehle code likha tha, toh wahi se load karo
        setCode(data.data.languages[newLang]);
      } else if (problem) {
        // Agar pehli baar select kar raha hai, toh fresh startCode template fetch karo DB data se
        const initialCode = problem.startCode.find(sc => sc.language === langMap[newLang])?.initialCode;
        setCode(initialCode || '');
      }
    } catch (error) {
      console.error("Error switching language cache:", error);
    }
  };

  const handleEditorChange = (value) => {
    setCode(value || '');
  };

  const handleEditorDidMount = (editor) => {
    editorRef.current = editor;
  };

  const handleRun = async () => {
    setLoading(true);
    setRunResult(null);
    setRunError(false);

    try {
      const response = await axiosClient.post(`/submission/run/${problemId}`, {
        code,
        language: selectedLanguage
      });
      setRunResult(response.data);
      setLoading(false);
      setActiveRightTab('testcase');
    } catch (error) {
      console.error('Error running code:', error);
      setRunError(error.response?.data?.message || true);
      setRunResult({ success: false, error: 'Internal server error', testCases: [] });
      setLoading(false);
      setActiveRightTab('testcase');
    }
  };

  const handleSubmitCode = async () => {
    if (loading) return; // Prevent multiple clicks

    setLoading(true);
    setSubmitResult(null);
    setSubmitError(false);
    setActiveRightTab('result'); // Switch to Result tab to show evaluation progress

    try {
      // 1. Submit code to enqueue (Returns in ~20ms with submissionId)
      const response = await axiosClient.post(`/submission/submit/${problemId}`, {
        code: code,
        language: selectedLanguage
      });

      const submissionId = response.data.submissionId;

      if (!submissionId) {
        throw new Error("No submissionId received from server");
      }

      // 2. Start Polling for status until status !== 'pending'
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }

      pollingIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await axiosClient.get(`/submission/status/${submissionId}`);
          const data = statusRes.data;

          // Jab tak status 'pending' hai, tab tak loop chalega
          // Jaise hi status 'accepted', 'wrong', ya 'error' hua -> Polling STOP
          if (data && data.status && data.status !== 'pending') {
            clearInterval(pollingIntervalRef.current);
            pollingIntervalRef.current = null;

            setSubmitResult(data);
            setLoading(false);
          }
        } catch (pollErr) {
          console.error('Polling error:', pollErr);
          // Temporary network failure me poll continue karega
        }
      }, 1500); // Check every 1.5 seconds

    } catch (error) {
      console.error('Error submitting code:', error);
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
      setSubmitResult(null);
      setSubmitError(error.response?.data?.message || true);
      setLoading(false);
    }
  };

  const getLanguageForMonaco = (lang) => {
    switch (lang) {
      case 'javascript': return 'javascript';
      case 'java': return 'java';
      case 'cpp': return 'cpp';
      default: return 'javascript';
    }
  };

  const getDifficultyColor = (difficulty) => {
    switch (difficulty?.toLowerCase()) {
      case 'easy': return 'text-emerald-400 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/25';
      case 'medium': return 'text-amber-400 bg-amber-500/10 ring-1 ring-inset ring-amber-500/25';
      case 'hard': return 'text-rose-400 bg-rose-500/10 ring-1 ring-inset ring-rose-500/25';
      default: return 'text-zinc-400 bg-white/5 ring-1 ring-inset ring-white/10';
    }
  };

  if (loading && !problem) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-[#0b0c10]">
        <span className="loading loading-spinner loading-lg text-indigo-400"></span>
      </div>
    );
  }

  return (
    <div className="h-screen w-full flex flex-col md:flex-row bg-[#0b0c10] text-zinc-200 overflow-hidden">
      {/* Left Panel */}
      <div className="w-full md:w-1/2 flex flex-col h-[50vh] md:h-full border-b md:border-b-0 md:border-r border-white/[0.06]">
        <div className="tabs bg-[#0f1116] border-b border-white/[0.06] px-2 md:px-3 gap-1 overflow-x-auto flex flex-nowrap whitespace-nowrap scrollbar-none shrink-0 h-11 min-h-[44px]">
          {['description', 'editorial', 'solutions', 'submissions', 'chatAI'].map((tab) => (
            <button
              key={tab}
              className={`tab h-full capitalize px-3 text-sm font-medium border-b-2 transition-colors ${activeLeftTab === tab ? 'tab-active text-white border-indigo-500' : 'text-zinc-400 border-transparent hover:text-zinc-200'}`}
              onClick={() => setActiveLeftTab(tab)}
            >
              {tab === 'chatAI' ? 'ChatAI' : tab}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 md:p-7 custom-scrollbar">
          {problem && (
            <>
              {activeLeftTab === 'description' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-white">{problem.title}</h1>
                    <div className="flex gap-2">
                      <div className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${getDifficultyColor(problem.difficulty)}`}>
                        {problem.difficulty?.charAt(0).toUpperCase() + problem.difficulty?.slice(1)}
                      </div>
                      <div className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize text-indigo-300 bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/25">{problem.tags}</div>
                    </div>
                  </div>

                  <div className="max-w-none text-zinc-300">
                    <div className="whitespace-pre-wrap text-[15px] leading-7 font-sans">
                      {problem.description}
                    </div>
                  </div>

                  <div className="mt-6">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Examples:</h3>
                    <div className="space-y-4">
                      {problem.visibleTestCases?.map((example, index) => (
                        <div key={index} className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.06]">
                          <h4 className="font-medium text-sm mb-2.5 text-zinc-200">Example {index + 1}:</h4>
                          <div className="space-y-1.5 text-[13px] leading-6 font-mono text-zinc-300 overflow-x-auto">
                            <div><strong className="font-medium text-zinc-500">Input:</strong> {example.input}</div>
                            <div><strong className="font-medium text-zinc-500">Output:</strong> {example.output}</div>
                            {example.explanation && (
                              <div className="text-zinc-400 mt-1.5 font-sans"><strong>Explanation:</strong> {example.explanation}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeLeftTab === 'editorial' && (
                <div className="max-w-none">
                  <h2 className="text-lg font-semibold tracking-tight text-white mb-4">Editorial</h2>
                  <div className="whitespace-pre-wrap text-sm leading-relaxed">
                    <Editorial secureUrl={problem.secureUrl} thumbnailUrl={problem.thumbnailUrl} duration={problem.duration} />
                  </div>
                </div>
              )}

              {activeLeftTab === 'solutions' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold tracking-tight text-white mb-2">Solutions</h2>
                  <div className="space-y-4">
                    {problem.referenceSolution?.map((solution, index) => (
                      <div key={index} className="border border-white/[0.06] rounded-xl overflow-hidden bg-white/[0.02]">
                        <div className="bg-white/[0.03] px-4 py-2.5 border-b border-white/[0.06] flex justify-between items-center">
                          <h3 className="font-medium text-sm text-zinc-200">{problem?.title}</h3>
                          <span className="cw-chip uppercase font-mono">{solution?.language}</span>
                        </div>
                        <div className="p-4 bg-[#0d0f14] text-zinc-300">
                          <pre className="text-[13px] leading-6 overflow-x-auto font-mono">
                            <code>{solution?.completeCode}</code>
                          </pre>
                        </div>
                      </div>
                    )) || <p className="text-sm text-zinc-500">Solutions will be available after you solve the problem.</p>}
                  </div>
                </div>
              )}

              {activeLeftTab === 'submissions' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold tracking-tight text-white mb-2">Your Submission History</h2>
                  <SubmissionHistory problemId={problemId} userId={user?._id} />
                </div>
              )}

              {activeLeftTab === 'chatAI' && (
                <div className="h-full flex flex-col">
                  <h2 className="text-lg font-semibold tracking-tight text-white mb-3">CHAT with AI</h2>
                  <div className="flex-1 text-sm leading-relaxed">
                    <ChatAi problem={problem} messages={messages} setMessages={setMessages} />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right Panel */}
      <div className="w-full md:w-1/2 flex flex-col h-[50vh] md:h-full">
        <div className="tabs bg-[#0f1116] border-b border-white/[0.06] px-2 md:px-3 gap-1 overflow-x-auto flex flex-nowrap whitespace-nowrap scrollbar-none shrink-0 h-11 min-h-[44px]">
          {['code', 'testcase', 'result'].map((tab) => (
            <button
              key={tab}
              className={`tab h-full capitalize px-3 text-sm font-medium border-b-2 transition-colors ${activeRightTab === tab ? 'tab-active text-white border-indigo-500' : 'text-zinc-400 border-transparent hover:text-zinc-200'}`}
              onClick={() => setActiveRightTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex-1 flex flex-col overflow-hidden bg-[#0b0c10]">
          {activeRightTab === 'code' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex justify-between items-center px-3 py-2 border-b border-white/[0.06] bg-[#0f1116] shrink-0">
                <div className="flex gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06]">
                  {['javascript', 'java', 'cpp'].map((lang) => (
                    <button
                      key={lang}
                      className={`h-7 px-3 rounded-md text-xs font-medium cursor-pointer transition-all ${selectedLanguage === lang ? 'bg-indigo-500 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05]'}`}
                      onClick={() => handleLanguageChange(lang)} // Fixed: Language selector now checks cache
                    >
                      {lang === 'cpp' ? 'C++' : lang === 'javascript' ? 'JavaScript' : 'Java'}
                    </button>
                  ))}
                </div>

                    {isSaving ? (
                           <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-amber-300 bg-amber-500/10 ring-1 ring-inset ring-amber-500/20 animate-pulse">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-ping"></span>
                    Cloud Syncing...
                           </span>
                       ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-emerald-300 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20">
                         <span>✓</span> Saved
                         </span>
                      )}
              </div>

              <div className="flex-1 relative w-full overflow-hidden bg-[#1e1e1e]">
                <Editor
                  height="100%"
                  width="100%"
                  language={getLanguageForMonaco(selectedLanguage)}
                  value={code}
                  onChange={handleEditorChange}
                  onMount={handleEditorDidMount}
                  theme="vs-dark"
                  options={{
                    fontSize: 14,
                    minimap: { enabled: false },
                    tabSize: 2,
                    insertSpaces: true,
                    wordWrap: 'on',
                    lineNumbers: 'on',
                    folding: true,
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    renderLineHighlight: 'line',
                    padding: { top: 10, bottom: 10 }
                  }}
                />
              </div>

              <div className="px-3 py-2.5 border-t border-white/[0.06] bg-[#0f1116] shrink-0 flex items-center justify-between gap-2">
                <button
                  className="h-9 px-3 rounded-lg text-sm font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] transition cursor-pointer"
                  onClick={() => setActiveRightTab('testcase')}
                >
                  Console
                </button>
                <div className="flex gap-2">
                  <button
                    className="cw-btn-secondary h-9 min-w-[72px]"
                    onClick={handleRun}
                    disabled={loading}
                  >
                    {loading && activeRightTab === 'code' ? <span className="loading loading-spinner loading-xs"></span> : 'Run'}
                  </button>
                  <button
                    className="cw-btn-primary h-9 min-w-[88px]"
                    onClick={handleSubmitCode}
                    disabled={loading}
                  >
                    {loading && activeRightTab === 'result' ? (
                      <>
                        <span className="loading loading-spinner loading-xs"></span>
                        Evaluating...
                      </>
                    ) : (
                      'Submit'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Testcase Tab View */}
          {activeRightTab === 'testcase' && (
            <div className="flex-1 p-5 overflow-y-auto bg-[#0b0c10] text-zinc-200">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-4">Console Outputs</h3>
              {runResult ? (
                <div className={`rounded-xl border p-4 ${runResult.success ? 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300' : 'border-rose-500/20 bg-rose-500/[0.06] text-rose-300'} mb-4`}>
                  <div className="w-full">
                    {runResult.success ? (
                      <div className="space-y-3 w-full">
                        <h4 className="font-semibold text-[15px]">✅ All test cases passed!</h4>
                        <div className="flex gap-4 text-xs font-mono text-zinc-400">
                          <span>Runtime: <strong>{runResult.runtime} sec</strong></span>
                          <span>Memory: <strong>{runResult.memory} KB</strong></span>
                        </div>
                        <div className="mt-3 space-y-2.5 w-full">
                          {runResult.testCases?.map((tc, i) => (
                            <div key={i} className="bg-[#111319] border border-white/[0.06] p-3 rounded-lg text-xs w-full text-zinc-300">
                              <div className="font-mono space-y-1 leading-5">
                                <div><span className="text-zinc-500">Input:</span> {tc.stdin}</div>
                                <div><span className="text-zinc-500">Expected:</span> {tc.expected_output}</div>
                                <div><span className="text-zinc-500">Output:</span> {tc.stdout}</div>
                                <div className="text-emerald-400 font-semibold mt-1.5">✓ Passed</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 w-full">
                        <h4 className="font-semibold text-[15px]">❌ Runtime Error / Failed Testcases</h4>
                        <div className="mt-3 space-y-2.5 w-full">
                          {runResult.testCases?.map((tc, i) => (
                            <div key={i} className="bg-[#111319] border border-white/[0.06] p-3 rounded-lg text-xs w-full text-zinc-300">
                              <div className="font-mono space-y-1 leading-5">
                                <div><span className="text-zinc-500">Input:</span> {tc.stdin}</div>
                                <div><span className="text-zinc-500">Expected:</span> {tc.expected_output}</div>
                                <div><span className="text-zinc-500">Output:</span> {tc.stdout}</div>
                                <div className={`font-semibold mt-1.5 ${tc.status_id === 3 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {tc.status_id === 3 ? '✓ Passed' : '✗ Failed'}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (!runError &&
                <div className="text-sm text-zinc-500 p-1">
                  Click "Run" to test your code with the example test cases.
                </div>
              )}
              {runError && (
                <div className="text-sm text-zinc-500 p-1">
                  {typeof runError === 'string' ? runError : 'Compiler servers are busy (API Limit Reached). Please try again later!'}
                </div>
              )}

            </div>
          )}

          {/* Result Tab View */}
          {activeRightTab === 'result' && (
            <div className="flex-1 p-5 overflow-y-auto bg-[#0b0c10] text-zinc-200">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-4">Submission Status</h3>
              {loading && !submitResult ? (
                <div className="flex flex-col items-center justify-center p-10 space-y-3 bg-white/[0.02] rounded-xl border border-white/[0.06]">
                  <span className="loading loading-spinner loading-lg text-indigo-400"></span>
                  <h4 className="font-semibold text-[15px] text-white">Evaluating Your Code...</h4>
                  <p className="text-xs text-zinc-500">Worker is executing test cases asynchronously on Judge0</p>
                </div>
              ) : submitResult ? (
                <div className={`rounded-xl border p-5 ${submitResult.accepted ? 'border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300' : 'border-rose-500/20 bg-rose-500/[0.06] text-rose-300'}`}>
                  <div className="w-full">
                    {submitResult.accepted ? (
                      <div className="space-y-2 w-full">
                        <h4 className="font-semibold text-lg tracking-tight">🎉 Accepted</h4>
                        <div className="text-[13px] space-y-1 font-mono text-zinc-300 mt-3">
                          <p>Passed: <span className="font-semibold text-emerald-400">{submitResult.passedTestCases}/{submitResult.totalTestCases}</span></p>
                          <p>Runtime: <strong>{submitResult.runtime} sec</strong></p>
                          <p>Memory: <strong>{submitResult.memory} KB</strong></p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 w-full">
                        <h4 className="font-semibold text-lg tracking-tight">❌ {submitResult.errorMessage || submitResult.error || "Wrong Answer"}</h4>
                        <div className="text-[13px] font-mono text-zinc-300 mt-3">
                          <p>Test Cases Passed: <span className="font-semibold text-rose-400">{submitResult.passedTestCases}/{submitResult.totalTestCases}</span></p>
                          {submitResult.errorMessage && (
                            <pre className="mt-3 p-3 bg-black/30 border border-white/[0.06] rounded-lg text-xs leading-5 overflow-x-auto whitespace-pre-wrap text-zinc-300">
                              {submitResult.errorMessage}
                            </pre>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : ((!submitError) &&
                <div className="text-sm text-zinc-500 p-1">
                  Click "Submit" to run your solution against all hidden testcases.
                </div>
              )}
              {submitError && ( 
              <div className="text-sm text-zinc-500 p-1">
                  {typeof submitError === 'string' ? submitError : 'Compiler servers are busy (API Limit Reached). Please try again later!'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProblemPage;