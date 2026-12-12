import { useEffect, useState } from 'react';
import { NavLink } from 'react-router'; 
import { useDispatch, useSelector } from 'react-redux';
import axiosClient from '../utils/axiosClient';
import { logoutUser } from '../authSlice';

const getDifficultyBadge = (difficulty) => {
  switch (difficulty?.toLowerCase()) {
    case 'easy':
      return 'bg-emerald-500/10 text-emerald-400 ring-1 ring-inset ring-emerald-500/25';
    case 'medium':
      return 'bg-amber-500/10 text-amber-400 ring-1 ring-inset ring-amber-500/25';
    case 'hard':
      return 'bg-rose-500/10 text-rose-400 ring-1 ring-inset ring-rose-500/25';
    default:
      return 'bg-white/[0.04] text-zinc-400 ring-1 ring-inset ring-white/10';
  }
};

function Homepage() {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  
  // Core States
  const [problems, setProblems] = useState([]);
  const [solvedProblems, setSolvedProblems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Filter State
  const [filters, setFilters] = useState({
    difficulty: 'all',
    tag: 'all',
    status: 'all' 
  });

  // 1. Core Fetch Function (With Server-Side Filters)
  const fetchProblems = async (pageNum, currentFilters) => {
    setIsLoading(true);
    try {
      const { data } = await axiosClient.get(
        `/problem/getAllProblem?page=${pageNum}&limit=10&difficulty=${currentFilters.difficulty}&tag=${currentFilters.tag}`
      );
      
      setProblems((prev) => pageNum === 1 ? data.data : [...prev, ...data.data]);
      
      if (data.meta.currentPage >= data.meta.totalPages) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }
    } catch (error) {
      console.error('Error fetching problems:', error);
    } finally {
      setIsLoading(false); 
    }
  };

  // 2. Effect for Filters: Reset to Page 1 and Fetch
  useEffect(() => {
    setPage(1);
    setHasMore(true);
    fetchProblems(1, filters);
  }, [filters.difficulty, filters.tag]); 

  // 3. Effect for Initial Load & Solved Problems Fetching
  useEffect(() => {
    const fetchSolvedProblems = async () => {
      try {
        const { data } = await axiosClient.get('/problem/problemSolvedByUser');
        setSolvedProblems(data || []);
      } catch (error) {
        console.error('Error fetching solved problems:', error);
      }
    };

    if (user) fetchSolvedProblems();
  }, [user]); 

  // 4. Load More Click Handler
  const handleLoadMore = () => {
    if (isLoading || !hasMore) return; 
    const nextPage = page + 1;
    setPage(nextPage);
    fetchProblems(nextPage, filters);
  };

  const handleLogout = () => {
    dispatch(logoutUser());
    setSolvedProblems([]); 
  };

  // 5. Filter & Search Processing
  const displayedProblems = problems.filter((problem) => {
    // Search query filter
    if (searchQuery.trim() !== '') {
      const matchesSearch = problem.title.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;
    }

    // Status filter
    if (filters.status === 'solved') {
      return solvedProblems.some((sp) => sp._id === problem._id);
    }
    if (filters.status === 'unsolved') {
      return !solvedProblems.some((sp) => sp._id === problem._id);
    }

    return true;
  });

  return (
    <div className="cw-page">
      
      {/* 1. Header / Navigation Bar */}
      <nav className="sticky top-0 z-50 h-16 bg-[#0b0c10]/80 backdrop-blur-xl border-b border-white/[0.06] px-4 sm:px-8 flex items-center justify-between">
        
        {/* Brand Logo */}
        <div className="flex items-center gap-6">
          <NavLink to="/" className="flex items-center gap-2.5 group">
            <div className="cw-logo w-8 h-8 rounded-lg">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
            </div>
            <span className="text-[17px] font-semibold tracking-tight text-zinc-100 group-hover:text-white transition">
              Code<span className="text-indigo-400">with</span>
            </span>
          </NavLink>

          <span className="hidden md:inline-flex items-center text-xs font-medium text-zinc-400 bg-white/[0.04] border border-white/[0.08] px-2.5 py-1 rounded-full">
            Problem Hub
          </span>
        </div>

        {/* User Stats & Profile Dropdown */}
        <div className="flex items-center gap-3">
          
          {/* Quick Solved Stats Badge */}
          <div className="hidden sm:flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg bg-emerald-500/[0.08] ring-1 ring-inset ring-emerald-500/20 text-emerald-400">
            <span>✓</span>
            <span>{solvedProblems.length} Solved</span>
          </div>

          {/* User Menu Dropdown */}
          <div className="dropdown dropdown-end">
            <div
              tabIndex={0}
              role="button"
              className="flex items-center gap-2 h-9 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-lg pl-1.5 pr-2.5 transition cursor-pointer"
            >
              <div className="w-6 h-6 rounded-md bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center text-xs font-semibold">
                {user?.firstName?.charAt(0).toUpperCase() || 'U'}
              </div>
              <span className="text-sm font-medium text-zinc-200 hidden sm:inline">{user?.firstName}</span>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            <ul tabIndex={0} className="mt-2 p-1.5 shadow-2xl shadow-black/60 menu menu-sm dropdown-content bg-[#13151c] border border-white/[0.08] rounded-xl w-56 z-50 space-y-0.5">
              <li>
                <NavLink to="/profile" className="py-2 px-3 text-sm text-zinc-300 hover:text-white hover:bg-white/[0.06] rounded-lg flex items-center gap-2">
                  <span>👤</span> My Profile
                </NavLink>
              </li>

              {user?.role === 'admin' && (
                <li>
                  <NavLink to="/admin" className="py-2 px-3 text-sm text-indigo-300 hover:bg-indigo-500/10 rounded-lg font-medium flex items-center gap-2">
                    <span>⚡</span> Admin Panel
                  </NavLink>
                </li>
              )}

              <div className="h-px bg-white/[0.06] my-1"></div>

              <li>
                <button onClick={handleLogout} className="py-2 px-3 text-sm text-red-400 hover:bg-red-500/10 rounded-lg font-medium flex items-center gap-2">
                  <span>🚪</span> Logout
                </button>
              </li>
            </ul>
          </div>

        </div>
      </nav>

      {/* 2. Main Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        
        {/* Welcome & Stats Hero (Dark Grey Minimalist Card) */}
        <div className="cw-card p-5 sm:p-6 mb-6 relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div>
              <p className="text-[11px] text-indigo-400/90 font-medium tracking-[0.14em] uppercase mb-1.5">Dashboard</p>
              <h1 className="text-lg sm:text-xl font-semibold text-zinc-50 tracking-tight">
                Hey, <span className="text-indigo-400">{user?.firstName || 'Coder'}</span> — ready to solve?
              </h1>
              <p className="text-zinc-400 text-[13px] mt-1.5 max-w-lg leading-relaxed">
                Sharpen your problem-solving skills with data structures and algorithmic challenges. Pick a problem and start coding!
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="flex items-center gap-6 bg-white/[0.03] border border-white/[0.07] rounded-xl px-4 py-3 sm:px-5">
              <div className="text-center pr-6 border-r border-white/[0.07]">
                <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Solved</p>
                <p className="text-xl font-semibold text-emerald-400 font-mono mt-1 tabular-nums">{solvedProblems.length}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Available</p>
                <p className="text-xl font-semibold text-zinc-100 font-mono mt-1 tabular-nums">{problems.length}+</p>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Search & Filter Bar */}
        <div className="cw-card p-3 mb-5">
          <div className="flex flex-col md:flex-row gap-2.5">
            
            {/* Search Input */}
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search problem title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="cw-input pl-9"
              />
            </div>

            {/* Status Filter */}
            <select
              className="cw-select md:w-44"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            >
              <option value="all">All Problems</option>
              <option value="solved">Solved Only</option>
              <option value="unsolved">Unsolved Only</option>
            </select>

            {/* Difficulty Filter */}
            <select
              className="cw-select md:w-44"
              value={filters.difficulty}
              onChange={(e) => setFilters({ ...filters, difficulty: e.target.value })}
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            {/* Tag Filter */}
            <select
              className="cw-select md:w-44"
              value={filters.tag}
              onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
            >
              <option value="all">All Tags</option>
              <option value="array">Array</option>
              <option value="linkedList">Linked List</option>
              <option value="graph">Graph</option>
              <option value="dp">Dynamic Programming</option>
              <option value="math">Math</option>
            </select>

          </div>
        </div>

        {/* 4. Problems List (Modern Dark Grey Cards) */}
        <div className="space-y-2.5">
          {displayedProblems.map((problem, index) => {
            const isSolved = solvedProblems.some((sp) => sp._id === problem._id);

            return (
              <NavLink
                to={`/problem/${problem._id}`}
                key={problem._id}
                className="group block cw-card cw-card-hover rounded-xl px-4 py-3.5 sm:px-5 sm:py-4"
              >
                <div className="flex items-center justify-between gap-4">
                  
                  {/* Left: Status Icon + Title */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Status Indicator */}
                    <div className="shrink-0">
                      {isSolved ? (
                        <div className="w-7 h-7 rounded-full bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/30 text-emerald-400 flex items-center justify-center text-xs font-semibold">
                          ✓
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-full ring-1 ring-inset ring-white/10 flex items-center justify-center text-xs text-zinc-500 font-mono tabular-nums">
                          {index + 1}
                        </div>
                      )}
                    </div>

                    {/* Title */}
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-medium text-zinc-100 group-hover:text-white transition truncate">
                        {problem.title}
                      </h2>
                    </div>
                  </div>

                  {/* Right: Badges & Solve Action */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {/* Tag Badge */}
                    {problem.tags && (
                      <span className="hidden sm:inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md bg-white/[0.04] text-zinc-400 ring-1 ring-inset ring-white/[0.08] capitalize">
                        {problem.tags}
                      </span>
                    )}

                    {/* Difficulty Badge */}
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-md capitalize ${getDifficultyBadge(problem.difficulty)}`}>
                      {problem.difficulty}
                    </span>

                    {/* Arrow Action */}
                    <div className="w-7 h-7 rounded-md text-zinc-600 group-hover:bg-indigo-500/15 group-hover:text-indigo-300 flex items-center justify-center transition">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>

                </div>
              </NavLink>
            );
          })}

          {/* Empty State */}
          {!isLoading && displayedProblems.length === 0 && (
            <div className="cw-card p-12 text-center my-6">
              <div className="w-12 h-12 rounded-xl bg-white/[0.04] ring-1 ring-inset ring-white/[0.08] flex items-center justify-center mx-auto mb-4 text-zinc-400 text-xl">
                🔍
              </div>
              <h3 className="text-base font-semibold text-zinc-100">No problems found</h3>
              <p className="text-sm text-zinc-400 mt-1">Try adjusting your filters or search keywords</p>
            </div>
          )}

          {/* Skeletons while loading */}
          {isLoading && (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="cw-card rounded-xl px-5 py-4 animate-pulse flex items-center justify-between">
                  <div className="flex items-center gap-3 w-2/3">
                    <div className="w-7 h-7 rounded-full bg-white/[0.06] shrink-0"></div>
                    <div className="h-4 bg-white/[0.06] rounded-md w-3/4"></div>
                  </div>
                  <div className="flex gap-2">
                    <div className="w-16 h-6 bg-white/[0.06] rounded-md"></div>
                    <div className="w-16 h-6 bg-white/[0.06] rounded-md"></div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Load More Button */}
          {!isLoading && hasMore && displayedProblems.length > 0 && (
            <div className="flex justify-center pt-6 pb-2">
              <button
                onClick={handleLoadMore}
                className="cw-btn-secondary px-5"
              >
                <span>Load More Challenges</span>
                <span>↓</span>
              </button>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}

export default Homepage;
