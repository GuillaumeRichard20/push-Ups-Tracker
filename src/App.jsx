import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronDown, ChevronUp, Trophy, Check, Lock, Calendar, Coffee, Crown, AlertTriangle, XCircle, RefreshCw, Flag, AlertCircle, Shield, Star, Zap, Clock, ArrowUpCircle } from 'lucide-react';

// --- CONFIG ---
const TOTAL_DAYS = 30; 
const FULL_TURN_VALUE = 10; 

// --- TROPHY DEFINITIONS ---
const TROPHIES = [
    { id: 'early_bird', title: "Early Bird", desc: "Complete target before 8:00 AM", color: "from-yellow-300 to-orange-400" },
    { id: 'noon_raider', title: "Noon Raider", desc: "Complete target between 11 AM - 1 PM", color: "from-sky-400 to-blue-500" },
    { id: 'night_owl', title: "Night Owl", desc: "Complete target after 10:00 PM", color: "from-indigo-900 to-purple-800" },
    { id: 'one_shot', title: "One Shot", desc: "Bank 100% of daily target in one go", color: "from-red-500 to-orange-600" },
    { id: 'comeback_kid', title: "The Comeback Kid", desc: "Recover from 3+ missed days", color: "from-emerald-400 to-teal-600" },
    { id: 'perfect_week', title: "Perfect Week", desc: "7 consecutive days complete", color: "from-sky-400 to-blue-600" },
    { id: 'triple_threat', title: "Triple Threat", desc: "3 days in a row with 100+ reps", color: "from-yellow-400 to-red-500" },
    { id: 'clutch_finisher', title: "Clutch Finisher", desc: "Finish between 11:30 PM - Midnight", color: "from-purple-600 to-pink-600" },
    { id: 'titan_trial', title: "Titan Trial", desc: "Complete a day with 200+ target", color: "from-slate-700 to-slate-900" },
    { id: 'the_finisher', title: "The Finisher", desc: "Successfully complete Day 30", color: "from-slate-900 to-black" },
];

// --- HELPER: TIME LOGIC (LIVE MODE) ---
const getCurrentDayNumber = (startDateISO) => {
  if (!startDateISO) return 1;
  const start = new Date(startDateISO);
  const now = new Date(); // LIVE TIME
  
  // Normalize to midnight for day calculation
  start.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  
  const diffTime = now - start;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)); 
  
  // If start is today, diffDays is 0, so we are on Day 1.
  return Math.max(1, diffDays + 1);
};

const getDateLabel = (dayIndex, startDateISO) => {
    if (!startDateISO) return dayIndex;
    const date = new Date(startDateISO);
    date.setDate(date.getDate() + (dayIndex - 1));
    return date.getDate();
};

const getFullDateString = (dayIndex, startDateISO) => {
    if (!startDateISO) return `Day ${dayIndex}`;
    const date = new Date(startDateISO);
    date.setDate(date.getDate() + (dayIndex - 1));
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};

// --- HELPER: RANK LOGIC ---
const getRankInfo = (total) => {
    if (total >= 3000) return { title: "Chestforge Leviathan", color: "text-cyan-300", fill: "fill-cyan-900", border: "border-cyan-500/50", bg: "bg-cyan-900/30" };
    if (total >= 1500) return { title: "Rising Juggernaut", color: "text-purple-400", fill: "fill-purple-900", border: "border-purple-500/50", bg: "bg-purple-900/30" };
    if (total >= 750)  return { title: "Power Pusher", color: "text-yellow-400", fill: "fill-yellow-900", border: "border-yellow-500/50", bg: "bg-yellow-900/30" };
    if (total >= 250)  return { title: "Iron-Will Beginner", color: "text-slate-300", fill: "fill-slate-700", border: "border-slate-400/50", bg: "bg-slate-800/50" };
    return { title: "Warm-Up Rookie", color: "text-emerald-400", fill: "fill-emerald-900", border: "border-emerald-700/50", bg: "bg-emerald-900/20" };
};

// --- HELPER: TARGET GENERATION ---
const regenerateTargets = (currentDays, currentDayNum) => {
    let days = JSON.parse(JSON.stringify(currentDays));
    
    for (let i = 0; i < days.length; i++) {
        const day = days[i];
        // STRICT LOCK: Never change Today or Past
        if (day.day <= currentDayNum) continue; 
        if (day.isRestDay) continue;
        
        if (i === 0) {
            if (day.target === 0) day.target = 30; 
            continue;
        }
        let k = i - 1;
        while (k >= 0 && days[k].isRestDay) k--;

        if (k >= 0) {
            const prevDay = days[k];
            // Use ACTUAL banked if past, TARGET if future
            let base = prevDay.day < currentDayNum ? prevDay.banked : prevDay.target;
            base = Math.max(base, 30);
            
            // Non-linear growth with noise
            const pseudoRandom1 = ((i * 9301 + 49297) % 233280) / 233280;
            const growthFactor = 1.03 + (pseudoRandom1 * 0.04); 
            let rawTarget = base * growthFactor;
            
            const pseudoRandom2 = ((i * 49297 + 9301) % 233280) / 233280;
            const randomFactor = 0.95 + (pseudoRandom2 * 0.1); 
            let newTarget = Math.round(rawTarget * randomFactor);
            
            newTarget = Math.max(30, Math.min(newTarget, 300));

            day.target = newTarget; 
        }
    }

    // Mercy Rule (Future Days Only)
    days.forEach((d, index) => {
        const isFailure = d.day < currentDayNum && !d.isRestDay && d.banked < d.target;
        if (isFailure) {
            const adjustmentFactor = 0.9;
            let count = 0;
            let offset = 1;
            while (count < 3 && (index + offset) < days.length) {
                const futureDay = days[index + offset];
                if (!futureDay.isRestDay && futureDay.day > currentDayNum) {
                    futureDay.target = Math.round(futureDay.target * adjustmentFactor);
                    count++;
                }
                offset++;
            }
        }
    });

    // Validation
    days.forEach(d => {
        if (!d.isRestDay) {
            const isMet = d.banked >= d.target;
            if (d.completed !== isMet) {
                d.completed = isMet;
            }
        }
    });

    return days;
};

// --- HELPER: STREAK CALCULATION ---
const calculateStreak = (days, currentDayNum) => {
    let streak = 0;
    let checkIndex = currentDayNum - 1; // Start checking from (index of today)
    
    // Safety check for array bounds
    if (checkIndex < 0) return 0;
    if (checkIndex >= days.length) checkIndex = days.length - 1;

    // If today is done (or rest), count it. If not, start checking from yesterday.
    if (days[checkIndex] && (days[checkIndex].completed || days[checkIndex].isRestDay)) {
        // start from today
    } else {
        checkIndex--; 
    }

    while (checkIndex >= 0) {
        const d = days[checkIndex];
        const isSuccess = d.isRestDay || (d.banked >= d.target);
        if (isSuccess) {
            streak++;
            checkIndex--;
        } else {
            break;
        }
    }
    return streak;
};

// --- COMPONENT: TROPHY BADGE ---
const TrophyBadge = ({ id, locked }) => {
    const defs = (
        <defs>
            <linearGradient id="earlyBirdGrad" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="#f97316"/><stop offset="100%" stopColor="#facc15"/></linearGradient>
            <linearGradient id="noonRaiderGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38bdf8"/><stop offset="100%" stopColor="#0ea5e9"/></linearGradient>
            <linearGradient id="nightOwlGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#1e1b4b"/><stop offset="100%" stopColor="#4c1d95"/></linearGradient>
            <linearGradient id="oneShotGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#ef4444"/><stop offset="100%" stopColor="#f97316"/></linearGradient>
            <linearGradient id="comebackGrad" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor="#059669"/><stop offset="100%" stopColor="#34d399"/></linearGradient>
            <linearGradient id="perfectGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#0ea5e9"/><stop offset="100%" stopColor="#3b82f6"/></linearGradient>
            <linearGradient id="tripleGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fbbf24"/><stop offset="100%" stopColor="#ef4444"/></linearGradient>
            <linearGradient id="clutchGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#4c1d95"/><stop offset="100%" stopColor="#db2777"/></linearGradient>
            <linearGradient id="titanGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#334155"/><stop offset="50%" stopColor="#94a3b8"/><stop offset="100%" stopColor="#0f172a"/></linearGradient>
            <linearGradient id="finisherGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#000000"/><stop offset="50%" stopColor="#333333"/><stop offset="100%" stopColor="#000000"/></linearGradient>
        </defs>
    );

    const content = {
        early_bird: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#earlyBirdGrad)" stroke="#fff" strokeWidth="2"/>
                <path d="M20 60 Q 50 30 80 60" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
                <circle cx="50" cy="45" r="15" fill="#fff" opacity="0.3"/>
                <path d="M35 50 L45 40 L50 55 L55 40 L65 50" stroke="#fff" strokeWidth="2" fill="none"/> 
            </g>
        ),
        noon_raider: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#noonRaiderGrad)" stroke="#fff" strokeWidth="2"/>
                <circle cx="50" cy="50" r="15" fill="#facc15" stroke="#fff" strokeWidth="2"/> 
                <line x1="50" y1="20" x2="50" y2="10" stroke="#facc15" strokeWidth="3" strokeLinecap="round"/> 
                <line x1="50" y1="80" x2="50" y2="90" stroke="#facc15" strokeWidth="3" strokeLinecap="round"/>
                <line x1="20" y1="50" x2="10" y2="50" stroke="#facc15" strokeWidth="3" strokeLinecap="round"/>
                <line x1="80" y1="50" x2="90" y2="50" stroke="#facc15" strokeWidth="3" strokeLinecap="round"/>
                <line x1="50" y1="50" x2="50" y2="40" stroke="#000" strokeWidth="2"/> 
            </g>
        ),
        night_owl: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#nightOwlGrad)" stroke="#818cf8" strokeWidth="2"/>
                <path d="M35 40 Q 50 60 65 40" fill="none" stroke="#22d3ee" strokeWidth="3"/>
                <circle cx="35" cy="40" r="8" fill="#facc15"/>
                <circle cx="65" cy="40" r="8" fill="#facc15"/>
                <path d="M70 20 Q 60 50 80 80" fill="none" stroke="#fff" strokeWidth="2" opacity="0.5"/>
            </g>
        ),
        one_shot: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#oneShotGrad)" stroke="#fff" strokeWidth="2"/>
                <circle cx="50" cy="50" r="30" fill="none" stroke="#fff" strokeWidth="4"/>
                <circle cx="50" cy="50" r="10" fill="#fff"/>
                <path d="M50 10 L50 30 M50 70 L50 90 M10 50 L30 50 M70 50 L90 50" stroke="#fff" strokeWidth="3"/>
            </g>
        ),
        comeback_kid: (
            <g>
                <path d="M50 5 L90 25 L90 85 L50 100 L10 85 L10 25 Z" fill="url(#comebackGrad)" stroke="#fff" strokeWidth="2"/>
                <path d="M25 70 Q 40 70 50 40 T 75 25" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
                <path d="M65 25 L75 25 L75 35" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
            </g>
        ),
        perfect_week: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#perfectGrad)" stroke="#fff" strokeWidth="2"/>
                <path d="M20 50 L30 60 L40 45 M45 50 L55 60 L65 45 M70 50 L80 60 L90 45" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
                <path d="M40 20 L50 10 L60 20 L60 30 L40 30 Z" fill="#facc15"/>
            </g>
        ),
        triple_threat: (
            <g>
                <path d="M50 5 L90 25 L90 75 L50 95 L10 75 L10 25 Z" fill="url(#tripleGrad)" stroke="#fff" strokeWidth="2"/>
                <path d="M45 15 L65 15 L35 50 L55 50 L25 85" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round"/>
                <path d="M60 30 L70 30 L50 55 L60 55 L40 80" fill="none" stroke="#fff" strokeWidth="2" opacity="0.5"/>
            </g>
        ),
        clutch_finisher: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#clutchGrad)" stroke="#fff" strokeWidth="2"/>
                <circle cx="50" cy="50" r="35" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 4"/>
                <line x1="50" y1="50" x2="50" y2="20" stroke="#facc15" strokeWidth="3" strokeLinecap="round"/>
                <line x1="50" y1="50" x2="30" y2="40" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
                <circle cx="50" cy="50" r="3" fill="#fff"/>
            </g>
        ),
        titan_trial: (
            <g>
                <path d="M15 15 Q 50 5 85 15 L 85 50 Q 50 100 15 50 Z" fill="url(#titanGrad)" stroke="#94a3b8" strokeWidth="3"/>
                <path d="M50 15 L 50 90" stroke="#475569" strokeWidth="2"/>
                <path d="M25 30 L 75 30" stroke="#475569" strokeWidth="2"/>
                <circle cx="50" cy="30" r="5" fill="#f97316"/>
            </g>
        ),
        the_finisher: (
            <g>
                <circle cx="50" cy="50" r="45" fill="url(#finisherGrad)" stroke="#facc15" strokeWidth="3"/>
                <rect x="25" y="35" width="10" height="10" fill="#fff"/>
                <rect x="35" y="35" width="10" height="10" fill="#333"/>
                <rect x="45" y="35" width="10" height="10" fill="#fff"/>
                <rect x="55" y="35" width="10" height="10" fill="#333"/>
                <rect x="65" y="35" width="10" height="10" fill="#fff"/>
                <rect x="25" y="45" width="10" height="10" fill="#333"/>
                <rect x="35" y="45" width="10" height="10" fill="#fff"/>
                <rect x="45" y="45" width="10" height="10" fill="#333"/>
                <rect x="55" y="45" width="10" height="10" fill="#fff"/>
                <rect x="65" y="45" width="10" height="10" fill="#333"/>
                <line x1="25" y1="20" x2="25" y2="80" stroke="#94a3b8" strokeWidth="3"/>
            </g>
        )
    };

    return (
        <div className={`w-20 h-20 flex items-center justify-center transition-all duration-500 ${locked ? 'grayscale opacity-40' : 'hover:scale-110 cursor-pointer drop-shadow-lg'}`}>
            <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
                {defs}
                {content[id] || <circle cx="50" cy="50" r="40" fill="#ccc"/>}
            </svg>
        </div>
    );
};

// --- COMPONENT: TROPHY CASE VIEW ---
const TrophyCase = ({ achievements, onClose }) => {
    return (
        <div className="absolute inset-0 bg-slate-50 z-30 flex flex-col animate-in slide-in-from-bottom-10 duration-300">
            <div className="bg-slate-900 p-6 pb-8 rounded-b-3xl shadow-lg flex items-center justify-between">
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                    <Trophy className="text-yellow-400" /> Trophy Case
                </h2>
                <button onClick={onClose} className="p-2 bg-slate-800 rounded-full text-white hover:bg-slate-700">
                    <XCircle size={24} />
                </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-2 gap-4">
                    {TROPHIES.map(t => {
                        const isUnlocked = achievements.includes(t.id);
                        return (
                            <div key={t.id} className={`bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center text-center ${!isUnlocked ? 'opacity-60' : ''}`}>
                                <TrophyBadge id={t.id} locked={!isUnlocked} />
                                <h3 className={`mt-3 font-bold text-sm ${isUnlocked ? 'text-slate-900' : 'text-slate-400'}`}>{t.title}</h3>
                                <p className="text-xs text-slate-500 mt-1 leading-tight">{t.desc}</p>
                                {isUnlocked && <span className="mt-2 text-[10px] font-bold text-green-600 bg-green-50 px-2 py-1 rounded-full">UNLOCKED</span>}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

// --- COMPONENT: CALENDAR GRID (HEATMAP) ---
const CalendarGrid = ({ days, currentDayNum, startDate, onSelectDay, onClose }) => {
    return (
        <div className="bg-slate-100 border-b border-slate-200 p-4 animate-in slide-in-from-top-5 duration-300">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider">30 Day Overview</h3>
                <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
                    <ChevronUp size={20} />
                </button>
            </div>
            
            <div className="grid grid-cols-7 gap-2">
                {days.map((day) => {
                    const isLocked = day.day > currentDayNum;
                    const isPast = day.day < currentDayNum;
                    const isToday = day.day === currentDayNum;
                    const isIncomplete = isPast && !day.isRestDay && !day.completed;
                    const dateLabel = getDateLabel(day.day, startDate);

                    let bgClass = "bg-slate-200"; 
                    let borderClass = "border-transparent";
                    let textClass = "text-slate-400";

                    if (day.isRestDay) {
                        bgClass = "bg-slate-300/50"; 
                        textClass = "text-slate-400";
                    } else if (day.completed) {
                        bgClass = "bg-green-500";
                        textClass = "text-white";
                    } else if (isIncomplete) {
                        bgClass = "bg-orange-400"; 
                        textClass = "text-white";
                    } else if (isToday) {
                        bgClass = "bg-blue-500";
                        textClass = "text-white";
                        borderClass = "border-blue-300 ring-2 ring-blue-200";
                    }

                    if (isLocked) {
                        bgClass = "bg-slate-100";
                        textClass = "text-slate-300";
                    }

                    return (
                        <button
                            key={day.day}
                            disabled={isLocked}
                            onClick={() => { onSelectDay(day.day); onClose(); }}
                            className={`
                                aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-bold border-2 transition-all
                                ${bgClass} ${borderClass} ${textClass}
                                ${!isLocked ? 'hover:scale-110 hover:shadow-md active:scale-95' : 'cursor-not-allowed'}
                            `}
                        >
                            {dateLabel}
                            {day.isRestDay && <Coffee size={10} className="mt-0.5 opacity-70" />}
                            {day.completed && !day.isRestDay && <Check size={10} className="mt-0.5" />}
                        </button>
                    );
                })}
            </div>
            
            <div className="flex justify-center gap-4 mt-4 text-[10px] text-slate-500 font-medium">
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-green-500"></div> Done</div>
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-orange-400"></div> Missed</div>
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-slate-300/50"></div> Rest</div>
            </div>
        </div>
    );
};

// --- COMPONENT: POPUP MODAL ---
const AlertPopup = ({ status, onClose, onReset }) => {
    if (status === 'none') return null;

    let title = "";
    let msg = "";
    let color = "bg-white";
    let icon = null;

    if (status === 'warn1') {
        title = "Missed a day?";
        msg = "You have 1 unfinished day. Go back and make up for it!";
        icon = <AlertCircle className="text-orange-500 w-12 h-12 mb-2" />;
    } else if (status === 'warn2') {
        title = "Falling behind";
        msg = "You have 2 unfinished days. Don't let the streak die!";
        icon = <AlertTriangle className="text-orange-600 w-12 h-12 mb-2" />;
    } else if (status === 'critical') {
        title = "Critical Status";
        msg = "You have 3+ unfinished days. The challenge is at risk.";
        icon = <XCircle className="text-red-600 w-12 h-12 mb-2" />;
    }

    return (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className={`${color} w-full max-w-sm rounded-2xl p-6 shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-200`}>
                {icon}
                <h3 className="text-xl font-bold text-slate-800 mb-2">{title}</h3>
                <p className="text-slate-600 mb-6">{msg}</p>
                
                {status === 'critical' ? (
                    <div className="flex flex-col gap-3 w-full">
                         <button onClick={onClose} className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-transform active:scale-95">
                            <Trophy size={18} /> I still want to go
                         </button>
                         <button onClick={onReset} className="w-full py-3 bg-red-50 text-red-700 border border-red-200 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-red-100 transition-transform active:scale-95">
                            <RefreshCw size={18} /> Reset to Day 1
                         </button>
                    </div>
                ) : (
                    <button onClick={onClose} className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold">
                        I'll do it!
                    </button>
                )}
            </div>
        </div>
    );
};

// --- COMPONENT: THE ROTARY WHEEL ---
const PushUpWheel = ({ maxAddable, onValueChange }) => {
  const [angle, setAngle] = useState(0);
  const [turns, setTurns] = useState(0);
  
  const turnsRef = useRef(0);
  const wheelRef = useRef(null);
  const lastAngleRef = useRef(0); 
  const prevValueRef = useRef(0);

  const currentValue = Math.min(maxAddable, Math.round((turns * FULL_TURN_VALUE) + ((angle / 360) * FULL_TURN_VALUE)));

  useEffect(() => {
    if (currentValue !== prevValueRef.current) {
        if (navigator.vibrate) {
            navigator.vibrate(5);
        }
        prevValueRef.current = currentValue;
    }
    onValueChange(currentValue);
  }, [currentValue, onValueChange]);

  const handleStart = (clientX, clientY) => {
    handleMove(clientX, clientY);
  };

  const handleMove = (clientX, clientY) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const deltaX = clientX - centerX;
    const deltaY = clientY - centerY;
    
    let deg = (Math.atan2(deltaY, deltaX) * (180 / Math.PI)) + 90;
    if (deg < 0) deg += 360;

    const prev = lastAngleRef.current;
    let newTurns = turnsRef.current;
    
    if (prev > 300 && deg < 60) newTurns++;
    else if (prev < 60 && deg > 300) newTurns--;

    if (newTurns < 0) {
        newTurns = 0;
        deg = 0;
    }

    const rawValue = (newTurns * FULL_TURN_VALUE) + ((deg / 360) * FULL_TURN_VALUE);
    if (rawValue > maxAddable) {
        const maxFullTurns = Math.floor(maxAddable / FULL_TURN_VALUE);
        const remainder = maxAddable - (maxFullTurns * FULL_TURN_VALUE);
        const maxDeg = (remainder / FULL_TURN_VALUE) * 360;
        newTurns = maxFullTurns;
        deg = maxDeg;
    }

    if (newTurns !== turnsRef.current) {
        turnsRef.current = newTurns;
        setTurns(newTurns);
    }
    
    setAngle(deg);
    lastAngleRef.current = deg;
  };

  const onMouseDown = (e) => {
    e.preventDefault();
    handleStart(e.clientX, e.clientY);
    const onMouseMove = (ev) => handleMove(ev.clientX, ev.clientY);
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const onTouchStart = (e) => {
    const touch = e.touches[0];
    handleStart(touch.clientX, touch.clientY);
  };

  const onTouchMove = (e) => {
    const touch = e.touches[0];
    handleMove(touch.clientX, touch.clientY);
  };

  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const progressOffset = circumference - (angle / 360) * circumference;

  const knobRad = (angle - 90) * (Math.PI / 180);
  const radiusPercent = (radius / 256) * 100;
  const leftPercent = 50 + (radiusPercent * Math.cos(knobRad));
  const topPercent = 50 + (radiusPercent * Math.sin(knobRad));

  return (
    <div className="flex flex-col items-center justify-center py-6 select-none touch-none">
      <div 
        ref={wheelRef}
        className="relative w-64 h-64 cursor-grab active:cursor-grabbing"
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
      >
        <svg className="w-full h-full transform" viewBox="0 0 256 256">
          <circle cx="128" cy="128" r={radius} stroke="#e5e7eb" strokeWidth="24" fill="none" />
          <circle
            cx="128"
            cy="128"
            r={radius}
            stroke="#f97316"
            strokeWidth="24"
            fill="none"
            strokeLinecap="round"
            style={{
              strokeDasharray: circumference,
              strokeDashoffset: progressOffset,
              transition: 'stroke-dashoffset 0.05s linear',
              transform: 'rotate(-90deg)',
              transformOrigin: '50% 50%'
            }}
          />
          <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" className="text-5xl font-bold fill-slate-700">
            {currentValue}
          </text>
           <text x="50%" y="65%" dominantBaseline="middle" textAnchor="middle" className="text-xs font-semibold fill-slate-400 uppercase tracking-wider">
            Pushups
          </text>
        </svg>
        <div 
          className="absolute w-10 h-10 bg-white border-4 border-orange-500 rounded-full shadow-lg z-10"
          style={{
            left: `${leftPercent}%`, 
            top: `${topPercent}%`,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none'
          }}
        />
      </div>
    </div>
  );
};


// --- MAIN APP COMPONENT ---
const App = () => {
  const [view, setView] = useState('dashboard');
  const [selectedDayId, setSelectedDayId] = useState(1);
  const [days, setDays] = useState([]); 
  const [startDate, setStartDate] = useState(null);
  const [currentDayNum, setCurrentDayNum] = useState(1);
  const [tempBankValue, setTempBankValue] = useState(0);
  const [popupStatus, setPopupStatus] = useState('none');
  const [streak, setStreak] = useState(0);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [showTrophies, setShowTrophies] = useState(false);
  const [achievements, setAchievements] = useState([]); 
  
  const scrollRef = useRef(null);

  // --- INITIALIZATION ---
  const initializeApp = (reset = false) => {
    // LIVE MODE: Use real current time for Start Date
    let storedStart = localStorage.getItem('pushup-tracker-start-date');
    
    // If reset OR no start date exists, create a new one using NOW
    if (!storedStart || reset) {
        storedStart = new Date().toISOString(); 
        localStorage.setItem('pushup-tracker-start-date', storedStart);
    }
    setStartDate(storedStart);
    
    const todayNum = getCurrentDayNumber(storedStart);
    setCurrentDayNum(todayNum);

    let loadedDays = [];
    const savedDays = localStorage.getItem('pushup-tracker-data');
    const savedAchievements = JSON.parse(localStorage.getItem('pushup-tracker-achievements') || '[]');
    setAchievements(savedAchievements);
    
    if (savedDays && !reset) {
        loadedDays = JSON.parse(savedDays);
    } else {
        // FRESH GENERATION
        loadedDays = [];
        let initialTarget = 30; 
        for (let i = 1; i <= TOTAL_DAYS; i++) {
            loadedDays.push({
                day: i,
                target: initialTarget, 
                banked: 0,
                completed: false,
                isRestDay: false
            });
            // For a fresh start, we just ramp linearly
            initialTarget += 3; 
        }
        const BLOCK_SIZE = 14;
        const numBlocks = Math.ceil(TOTAL_DAYS / BLOCK_SIZE);
        for (let b = 0; b < numBlocks; b++) {
            const startIdx = b * BLOCK_SIZE;
            const endIdx = Math.min(startIdx + BLOCK_SIZE, TOTAL_DAYS) - 1;
            if (endIdx - startIdx < 3) continue;
            let r1, r2, attempts = 0;
            do {
                r1 = Math.floor(Math.random() * (endIdx - startIdx + 1)) + startIdx;
                r2 = Math.floor(Math.random() * (endIdx - startIdx + 1)) + startIdx;
                attempts++;
            } while ((r1===0 || r2===0 || r1===r2 || Math.abs(r1-r2)<2) && attempts<100);
            if (attempts<100) {
                loadedDays[r1].isRestDay = true; loadedDays[r1].target = 0; loadedDays[r1].completed = true;
                loadedDays[r2].isRestDay = true; loadedDays[r2].target = 0; loadedDays[r2].completed = true;
            }
        }
    }

    const processedDays = regenerateTargets(loadedDays, todayNum);

    let incompleteCount = 0;
    processedDays.forEach(d => {
        if (d.day < todayNum && !d.isRestDay && d.banked < d.target) {
            incompleteCount++;
        }
    });

    if (incompleteCount === 1) setPopupStatus('warn1');
    else if (incompleteCount === 2) setPopupStatus('warn2');
    else if (incompleteCount >= 3) setPopupStatus('critical');
    else setPopupStatus('none');

    const currentStreak = calculateStreak(processedDays, todayNum);
    setStreak(currentStreak);

    setDays(processedDays);
    setSelectedDayId(Math.min(todayNum, TOTAL_DAYS));
  };

  useEffect(() => {
    initializeApp();
  }, []);

  useEffect(() => {
    if(days.length > 0) {
        localStorage.setItem('pushup-tracker-data', JSON.stringify(days));
    }
  }, [days]);

  useEffect(() => {
    if (achievements.length > 0) {
        localStorage.setItem('pushup-tracker-achievements', JSON.stringify(achievements));
    }
  }, [achievements]);

  useEffect(() => {
    if (scrollRef.current && selectedDayId && !isCalendarOpen) {
        const el = scrollRef.current.children[selectedDayId - 1];
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }
  }, [selectedDayId, view, isCalendarOpen]);

  // --- JUDGE LOGIC (Unlock Trophies) ---
  const checkTrophies = (updatedDays, addedAmount) => {
      const now = new Date(); 
      const hour = now.getHours();
      const newUnlocks = [];

      // 1. Early Bird (< 8 AM)
      if (hour < 8 && !achievements.includes('early_bird')) newUnlocks.push('early_bird');

      // 2. Noon Raider (11 AM - 1 PM)
      if (hour >= 11 && hour < 13 && !achievements.includes('noon_raider')) newUnlocks.push('noon_raider');

      // 3. Night Owl (> 10 PM)
      if (hour >= 22 && !achievements.includes('night_owl')) newUnlocks.push('night_owl');

      // 4. Clutch Finisher (11:30 PM - 12:00 PM)
      if (hour === 23 && now.getMinutes() >= 30 && !achievements.includes('clutch_finisher')) newUnlocks.push('clutch_finisher');

      const currentDay = updatedDays.find(d => d.day === selectedDayId);
      if (currentDay) {
          // 5. One Shot (Bank 100% target in one entry)
          if (addedAmount >= currentDay.target && !achievements.includes('one_shot')) newUnlocks.push('one_shot');

          // 6. Titan Trial (Complete 200+ target)
          if (currentDay.target >= 200 && currentDay.completed && !achievements.includes('titan_trial')) newUnlocks.push('titan_trial');
          
          // 7. The Finisher (Complete Day 30)
          if (currentDay.day === 30 && currentDay.completed && !achievements.includes('the_finisher')) newUnlocks.push('the_finisher');
      }

      // 8. Triple Threat (3 days 100+)
      if (!achievements.includes('triple_threat')) {
          let highRepDays = 0;
          for(let i = selectedDayId - 1; i >= Math.max(0, selectedDayId - 3); i--) {
              if (updatedDays[i] && updatedDays[i].banked >= 100) highRepDays++;
          }
          if (highRepDays >= 3) newUnlocks.push('triple_threat');
      }

      if (newUnlocks.length > 0) {
          setAchievements(prev => [...prev, ...newUnlocks]);
      }
  };

  const handleBankConfirm = () => {
    if (tempBankValue === 0) return;
    
    const updatedDays = days.map(d => {
      if (d.day === selectedDayId) {
        const newBanked = d.banked + tempBankValue;
        return { ...d, banked: newBanked, completed: newBanked >= d.target };
      }
      return d;
    });

    const regeneratedDays = regenerateTargets(updatedDays, currentDayNum);
    const newStreak = calculateStreak(regeneratedDays, currentDayNum);
    setStreak(newStreak);

    setDays(regeneratedDays);
    
    checkTrophies(regeneratedDays, tempBankValue);

    setView('dashboard');
  };

  const handleReset = () => {
      localStorage.removeItem('pushup-tracker-data');
      localStorage.removeItem('pushup-tracker-achievements'); 
      localStorage.removeItem('pushup-tracker-start-date'); // Ensure start date is also wiped
      initializeApp(true);
      setPopupStatus('none');
  };

  if (days.length === 0) return null;

  const currentDayData = days.find(d => d.day === selectedDayId) || days[0];
  const maxCanAdd = currentDayData.target - currentDayData.banked;
  const isFuture = selectedDayId > currentDayNum;
  const isRestDay = currentDayData.isRestDay;
  const isPast = selectedDayId < currentDayNum;

  const totalBanked = days.reduce((acc, curr) => acc + curr.banked, 0);
  const rank = getRankInfo(totalBanked);

  // --- RENDER DASHBOARD ---
  if (view === 'dashboard') {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-800 max-w-md mx-auto shadow-2xl overflow-hidden relative flex flex-col">
        {/* Popup System */}
        <AlertPopup 
            status={popupStatus} 
            onClose={() => setPopupStatus('none')}
            onReset={handleReset}
        />

        {/* TROPHY CASE OVERLAY */}
        {showTrophies && <TrophyCase achievements={achievements} onClose={() => setShowTrophies(false)} />}

        {/* Header Stats */}
        <div className="bg-slate-900 text-white p-6 pb-8 shadow-lg z-10 relative">
          <div className="flex justify-between items-start mb-4">
            <div>
                <h1 className="text-lg font-bold flex items-center gap-2">
                <Trophy className="text-orange-400 w-5 h-5" />
                Push-up Tracker
                </h1>
                <div className="text-xs font-mono text-slate-400 mt-1">
                {startDate && new Date(startDate).getFullYear()}
                </div>
            </div>
            {/* STREAK & RANK DISPLAY */}
            <div 
                className="flex flex-col items-end gap-2"
            >
                {/* Streak */}
                <div className="flex items-center gap-1 bg-slate-800/80 px-3 py-1 rounded-full border border-slate-700">
                    <Crown size={14} className="text-yellow-400 fill-yellow-400" />
                    <span className="text-xs font-bold text-yellow-100">{streak} Day Streak</span>
                </div>
                {/* Rank */}
                <div className={`flex items-center gap-1 px-3 py-1 rounded-full border ${rank.bg} ${rank.border}`}>
                    <Shield size={14} className={`${rank.color} ${rank.fill}`} />
                    <span className={`text-xs font-bold ${rank.color}`}>{rank.title}</span>
                </div>
                
                {/* Trophy Case Button */}
                <button 
                    onClick={() => setShowTrophies(true)}
                    className="flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-slate-400 hover:text-white transition-colors mt-1 active:scale-95"
                >
                    View Trophies <ChevronLeft size={10} className="rotate-180" />
                </button>
            </div>
          </div>
          <div className="flex items-baseline gap-2">
             <span className="text-4xl font-black">{totalBanked}</span>
             <span className="text-sm text-slate-400 uppercase tracking-widest">Total Reps</span>
          </div>
        </div>

        {/* DATE SELECTION AREA */}
        <div className="bg-white border-b border-slate-100 shadow-sm z-20 relative">
            {/* Calendar Grid Overlay (when open) */}
            {isCalendarOpen && (
                <CalendarGrid 
                    days={days} 
                    currentDayNum={currentDayNum} 
                    startDate={startDate}
                    onSelectDay={setSelectedDayId} 
                    onClose={() => setIsCalendarOpen(false)} 
                />
            )}

            {/* Horizontal Scroll Strip */}
            {!isCalendarOpen && (
                <div 
                    ref={scrollRef}
                    className="flex overflow-x-auto px-4 py-6 gap-3 no-scrollbar snap-x items-center pr-16"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                    {days.map((day) => {
                        const dIsLocked = day.day > currentDayNum;
                        const dIsPast = day.day < currentDayNum;
                        const dIsToday = day.day === currentDayNum;
                        const dIsSelected = day.day === selectedDayId;
                        const dateLabel = getDateLabel(day.day, startDate);
                        const dIsIncomplete = dIsPast && !day.isRestDay && !day.completed;
                        
                        let bgClass = "bg-slate-100 text-slate-500"; 
                        
                        if (day.isRestDay) {
                            bgClass = "bg-slate-200 text-slate-400 border border-slate-300";
                        } else if (day.completed) {
                            bgClass = "bg-green-500 text-white shadow-md shadow-green-200"; 
                        } else if (dIsIncomplete) {
                            bgClass = "bg-red-100 text-red-400 border border-red-200";
                        } else if (dIsPast) {
                            bgClass = "bg-orange-100 text-orange-600";
                        } else if (dIsToday) {
                            bgClass = "bg-[#c9daf8] text-slate-800 border-none";
                        } else if (dIsLocked) {
                            bgClass = "bg-slate-50 text-slate-300 opacity-60";
                        }

                        if (dIsSelected) {
                            if (day.isRestDay) {
                                bgClass = "bg-slate-600 text-white scale-110 shadow-xl shadow-slate-600/20";
                            } else if (day.completed) {
                                bgClass = "bg-green-600 text-white scale-110 shadow-xl shadow-green-900/20";
                            } else if (dIsIncomplete) {
                                bgClass = "bg-red-500 text-white scale-110 shadow-xl shadow-red-500/30";
                            } else if (dIsToday) {
                                bgClass = "bg-sky-500 text-white scale-110 shadow-xl shadow-sky-500/40";
                            } else if (dIsLocked) {
                                bgClass = "bg-slate-100 text-slate-400 scale-100";
                            }
                        }

                        return (
                            <button 
                                key={day.day}
                                onClick={() => !dIsLocked && setSelectedDayId(day.day)}
                                className={`
                                    flex-shrink-0 w-14 h-14 rounded-full flex flex-col items-center justify-center transition-all duration-300 snap-center border-2
                                    ${dIsSelected ? 'border-slate-900 z-30' : 'border-transparent'}
                                    ${bgClass}
                                `}
                            >
                                {day.isRestDay ? (
                                    <Coffee size={20} />
                                ) : day.completed && !dIsSelected ? (
                                    <Check size={24} strokeWidth={3} />
                                ) : dIsIncomplete && !dIsSelected ? (
                                    <AlertCircle size={24} />
                                ) : (
                                    <span className="text-xl font-bold leading-none">{dateLabel}</span>
                                )}
                            </button>
                        )
                    })}
                    <div className="w-2 flex-shrink-0"></div>
                </div>
            )}

            {/* Expand/Collapse Button (Floating right) */}
            {!isCalendarOpen && (
                <button 
                    onClick={() => setIsCalendarOpen(true)}
                    className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-white via-white to-transparent flex items-center justify-center text-slate-400 hover:text-slate-600 z-40"
                >
                    <div className="bg-white shadow-sm border border-slate-200 rounded-full p-1">
                        <ChevronDown size={20} />
                    </div>
                </button>
            )}
        </div>

        {/* ACTIVE DAY CARD (Main Content) */}
        <div className="flex-1 p-6 flex flex-col items-center justify-center bg-slate-50">
            {isFuture ? (
                <div className="text-center opacity-50">
                    <div className="w-20 h-20 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Lock size={32} className="text-slate-400" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-400">Locked</h3>
                    <p className="text-slate-400 text-sm">Wait for this day to arrive!</p>
                </div>
            ) : isRestDay ? (
                 <div className="w-full bg-slate-50 rounded-3xl p-6 shadow-inner border border-slate-200 text-center relative overflow-hidden flex flex-col items-center justify-center h-80">
                    <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mb-6 shadow-sm">
                        <Coffee size={40} className="text-slate-400" />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-700 mb-2">Rest Day</h2>
                    <p className="text-slate-500 text-sm max-w-[200px]">
                        Take a break and recover. No push-ups required today.
                    </p>
                 </div>
            ) : (
                <div className="w-full bg-white rounded-3xl p-6 shadow-xl border border-slate-100 text-center relative overflow-hidden flex flex-col">
                    
                    <h2 className="text-sm uppercase tracking-widest text-slate-500 mb-2">
                        {getFullDateString(selectedDayId, startDate)}
                    </h2>
                    
                    {/* The Numbers */}
                    <div className="text-5xl font-black text-slate-900 mb-6">
                        {currentDayData.banked} <span className="text-2xl text-slate-300">/ {currentDayData.target}</span>
                    </div>

                    {/* PROGRESS BAR */}
                    <div className="w-full bg-slate-100 rounded-full h-8 mb-8 relative overflow-hidden shadow-inner border border-slate-200">
                        <div className="absolute left-1/4 top-0 bottom-0 w-px bg-white/50 z-10 border-r border-slate-300/20"></div>
                        <div className="absolute left-2/4 top-0 bottom-0 w-px bg-white/50 z-10 border-r border-slate-300/20"></div>
                        <div className="absolute left-3/4 top-0 bottom-0 w-px bg-white/50 z-10 border-r border-slate-300/20"></div>

                        <div
                            className={`h-full transition-all duration-1000 ease-out flex items-center justify-end pr-2 ${currentDayData.completed ? 'bg-green-500' : 'bg-gradient-to-r from-orange-400 to-orange-500'}`}
                            style={{ width: `${Math.min(100, (currentDayData.banked / currentDayData.target) * 100)}%` }}
                        >
                            {(currentDayData.banked / currentDayData.target) > 0.15 && (
                                <span className="text-xs font-bold text-white drop-shadow-md">
                                    {Math.round((currentDayData.banked / currentDayData.target) * 100)}%
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="mt-auto">
                    {/* Button Logic: If target met, show Green Badge. If not (even if previously met), show Bank Button */}
                    {!currentDayData.completed ? (
                        <button
                            onClick={() => { setTempBankValue(0); setView('bank'); }}
                            className="w-full py-4 bg-slate-900 text-white rounded-xl font-bold text-lg shadow-lg active:scale-95 transition-transform flex items-center justify-center gap-2 hover:bg-slate-800"
                        >
                            Bank Push-ups
                        </button>
                    ) : (
                        <div className="py-4 bg-green-50 text-green-700 rounded-xl font-bold border border-green-200 flex items-center justify-center gap-2">
                            <Check size={20} /> Target Met!
                        </div>
                    )}
                    </div>
                </div>
            )}
        </div>
      </div>
    );
  }

  // --- RENDER BANK SCREEN ---
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans max-w-md mx-auto shadow-2xl">
      <div className="bg-white p-4 flex items-center shadow-sm z-10">
        <button 
          onClick={() => setView('dashboard')}
          className="p-2 -ml-2 hover:bg-slate-100 rounded-full transition"
        >
          <ChevronLeft className="text-slate-600" />
        </button>
        <h2 className="flex-1 text-center font-bold text-lg text-slate-800">
          Add for Day {selectedDayId}
        </h2>
        <div className="w-10"></div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="mb-8 text-center">
            <h3 className="text-slate-500 text-sm uppercase tracking-wide mb-1">Remaining</h3>
            <p className="text-3xl font-black text-slate-800">{maxCanAdd - tempBankValue}</p>
        </div>

        <PushUpWheel 
          maxAddable={maxCanAdd} 
          onValueChange={setTempBankValue} 
        />

        <div className="mt-8 text-center text-slate-600 text-sm bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-sm">
          Already Banked: <span className="font-bold text-slate-900">{currentDayData?.banked}</span>
        </div>
      </div>

      <div className="p-6 bg-white border-t border-slate-100">
        <button
          onClick={handleBankConfirm}
          disabled={tempBankValue === 0}
          className={`w-full py-4 rounded-2xl text-lg font-bold shadow-lg transition-all transform active:scale-95
            ${tempBankValue > 0 
              ? 'bg-yellow-400 text-yellow-900 hover:bg-yellow-300' 
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          {tempBankValue > 0 ? `Confirm +${tempBankValue}` : 'Spin to Add'}
        </button>
      </div>
    </div>
  );
};

export default App;