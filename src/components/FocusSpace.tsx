import { useState, useEffect, useRef } from "react";
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Volume2, 
  VolumeX, 
  Volume1,
  Coffee, 
  Flame, 
  Sparkles, 
  Moon, 
  Clock, 
  Sliders, 
  Activity,
  Radio,
  Timer
} from "lucide-react";
import { FlowAppData } from "../types";

interface FocusSpaceProps {
  appData: FlowAppData;
  setAppData: (data: FlowAppData | ((prev: FlowAppData) => FlowAppData)) => void;
  saveDataToServer?: (data: FlowAppData) => void;
}

type AudioType = "none" | "brown" | "pink" | "lofi";

export default function FocusSpace({ appData, setAppData, saveDataToServer }: FocusSpaceProps) {
  // Pomodoro Timer States
  const [sessionLength, setSessionLength] = useState<number>(25);
  const [shortBreakLength, setShortBreakLength] = useState<number>(5);
  const [longBreakLength, setLongBreakLength] = useState<number>(15);
  
  const [timerMode, setTimerMode] = useState<"session" | "shortBreak" | "longBreak">("session");
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Audio Synthesizer States
  const [activeAudio, setActiveAudio] = useState<AudioType>("none");
  const [volume, setVolume] = useState<number>(0.5);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  
  // 15-Minute Auto-Shutdown states (900 seconds)
  const [shutdownEnabled, setShutdownEnabled] = useState<boolean>(true);
  const [shutdownTimeLeft, setShutdownTimeLeft] = useState<number>(15 * 60);
  const shutdownTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Web Audio API refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const lofiIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lofiBeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // InitializetimeLeft when modes or lengths change (only if not running)
  useEffect(() => {
    if (!timerRunning) {
      if (timerMode === "session") {
        setTimeLeft(sessionLength * 60);
      } else if (timerMode === "shortBreak") {
        setTimeLeft(shortBreakLength * 60);
      } else if (timerMode === "longBreak") {
        setTimeLeft(longBreakLength * 60);
      }
    }
  }, [sessionLength, shortBreakLength, longBreakLength, timerMode, timerRunning]);

  // Pomodoro countdown timer logic
  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            // Timer finished! Play a synthesized chime, transition modes
            playCompletionChime();
            handleTimerCompletion();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerRunning, timerMode]);

  // 15-Minute Auto-Shutdown timer logic
  useEffect(() => {
    if (activeAudio !== "none" && shutdownEnabled) {
      shutdownTimerRef.current = setInterval(() => {
        setShutdownTimeLeft((prev) => {
          if (prev <= 1) {
            // Shut down active audio
            stopAllSynthesis();
            setActiveAudio("none");
            setShutdownTimeLeft(15 * 60); // reset to 15m
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (shutdownTimerRef.current) clearInterval(shutdownTimerRef.current);
    }

    return () => {
      if (shutdownTimerRef.current) clearInterval(shutdownTimerRef.current);
    };
  }, [activeAudio, shutdownEnabled]);

  // Handle master volume adjustments in active GainNode
  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      const targetVolume = isMuted ? 0 : volume;
      masterGainRef.current.gain.linearRampToValueAtTime(targetVolume, audioCtxRef.current.currentTime + 0.1);
    }
  }, [volume, isMuted]);

  // Clean up all audio on unmount
  useEffect(() => {
    return () => {
      stopAllSynthesis();
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  // Set up Visualizer Animation Frame
  useEffect(() => {
    if (activeAudio !== "none") {
      drawVisualizer();
    } else {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      // Clear canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    }
  }, [activeAudio]);

  const handleTimerCompletion = () => {
    setTimerRunning(false);
    if (timerMode === "session") {
      // Suggest moving to a short break or long break
      setTimerMode("shortBreak");
      setTimeLeft(shortBreakLength * 60);
    } else {
      setTimerMode("session");
      setTimeLeft(sessionLength * 60);
    }
  };

  const playCompletionChime = () => {
    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtxClass();
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.35); // A5
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.2);
    } catch (e) {
      console.error("Failed to play synthesized chime:", e);
    }
  };

  // Web Audio Context initialization
  const initAudioContext = (): AudioContext => {
    const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!audioCtxRef.current) {
      const ctx = new AudioCtxClass();
      const masterGain = ctx.createGain();
      const analyser = ctx.createAnalyser();

      analyser.fftSize = 256;
      masterGain.gain.setValueAtTime(isMuted ? 0 : volume, ctx.currentTime);

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      masterGainRef.current = masterGain;
      analyserRef.current = analyser;
    } else if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  // Synthesize custom ambient channels
  const stopAllSynthesis = () => {
    // Stop intervals
    if (lofiIntervalRef.current) clearInterval(lofiIntervalRef.current);
    if (lofiBeatIntervalRef.current) clearInterval(lofiBeatIntervalRef.current);
    
    // Stop buffer source
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.stop();
      } catch (e) {}
      activeSourceRef.current.disconnect();
      activeSourceRef.current = null;
    }
  };

  // Generator: Brown Noise
  const generateBrownNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
    const bufferSize = 4 * ctx.sampleRate; // 4 seconds loop
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + (0.02 * white)) / 1.02;
      lastOut = data[i];
      data[i] *= 3.5; // Gain correction
    }
    return buffer;
  };

  // Generator: Pink Noise
  const generatePinkNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
    const bufferSize = 4 * ctx.sampleRate; // 4 seconds loop
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = b0 + b1 + b2 + b3 + b4 + b5 + white * 0.5362;
      data[i] *= 0.11; // Gain correction
    }
    return buffer;
  };

  // Synthesize & play selected sound source
  const handleSelectSound = (type: AudioType) => {
    stopAllSynthesis();
    
    if (type === "none" || activeAudio === type) {
      setActiveAudio("none");
      return;
    }

    try {
      const ctx = initAudioContext();
      setActiveAudio(type);
      
      // Reset 15m countdown whenever a new track is activated
      setShutdownTimeLeft(15 * 60);

      if (type === "brown") {
        const buffer = generateBrownNoiseBuffer(ctx);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(masterGainRef.current!);
        source.start(0);
        activeSourceRef.current = source;
      } 
      else if (type === "pink") {
        const buffer = generatePinkNoiseBuffer(ctx);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(masterGainRef.current!);
        source.start(0);
        activeSourceRef.current = source;
      } 
      else if (type === "lofi") {
        // Start synthesis sequencer
        startLofiSequencer(ctx);
      }
    } catch (err) {
      console.error("Audio Synthesis error: ", err);
    }
  };

  // Mellow, filtered retro chord loop for the Lofi beats
  const startLofiSequencer = (ctx: AudioContext) => {
    if (!masterGainRef.current) return;
    
    // 1. Cozy vinyl crackle layer
    const crackleBuffer = generatePinkNoiseBuffer(ctx);
    const crackleSource = ctx.createBufferSource();
    crackleSource.buffer = crackleBuffer;
    crackleSource.loop = true;
    
    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = "highpass";
    crackleFilter.frequency.setValueAtTime(1200, ctx.currentTime);
    
    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.04, ctx.currentTime); // Soft crackle
    
    crackleSource.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(masterGainRef.current);
    crackleSource.start(0);
    activeSourceRef.current = crackleSource;

    // Chords and drum triggers
    let step = 0;
    const chords = [
      [130.81, 164.81, 196.00, 246.94], // Cmaj7 (C3, E3, G3, B3)
      [110.00, 146.83, 164.81, 220.00], // Am7 (A2, D3, E3, A3)
      [116.54, 138.59, 174.61, 207.65], // Bbm7 (Bb2, Db3, F3, Ab3)
      [98.00, 146.83, 196.00, 246.94]   // G6 (G2, D3, G3, B3)
    ];

    const triggerLofiChord = (chordIdx: number) => {
      const notes = chords[chordIdx % chords.length];
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.connect(masterGainRef.current!);

      notes.forEach((freq) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        // Add subtle tape flutter / detuning
        osc.detune.setValueAtTime((Math.random() - 0.5) * 12, ctx.currentTime);

        // Warm chord envelopment
        oscGain.gain.setValueAtTime(0, ctx.currentTime);
        oscGain.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.6);
        oscGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 4.2);

        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 4.5);
      });
    };

    const triggerLofiKick = () => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      
      osc.type = "sine";
      // Sudden pitch bend downwards for that warm kick
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.12);
      
      oscGain.gain.setValueAtTime(0.3, ctx.currentTime);
      oscGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      
      osc.connect(oscGain);
      oscGain.connect(masterGainRef.current!);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.22);
    };

    const triggerLofiSnare = () => {
      // Snare is high-passed band of short noise
      const bufferSize = 0.15 * ctx.sampleRate;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = buffer;
      
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1000, ctx.currentTime);
      
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      
      noiseSource.connect(filter);
      filter.connect(gain);
      gain.connect(masterGainRef.current!);
      
      noiseSource.start(ctx.currentTime);
      noiseSource.stop(ctx.currentTime + 0.15);
    };

    // Initial triggers
    triggerLofiChord(0);
    triggerLofiKick();

    // 4.5-second rhythm beat interval
    lofiIntervalRef.current = setInterval(() => {
      step = (step + 1) % 4;
      triggerLofiChord(step);
    }, 4500);

    // 0.75-second drum sub-sequencer
    let drumStep = 0;
    lofiBeatIntervalRef.current = setInterval(() => {
      drumStep = (drumStep + 1) % 6;
      if (drumStep === 0 || drumStep === 3) {
        triggerLofiKick();
      } else if (drumStep === 2 || drumStep === 5) {
        triggerLofiSnare();
      }
    }, 750);
  };

  // Interactive dynamic canvas-based wave rendering
  const drawVisualizer = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      animationFrameRef.current = requestAnimationFrame(render);
      analyser.getByteTimeDomainData(dataArray);

      // Clear with subtle opacity to create trail motion
      ctx.fillStyle = "rgba(10, 10, 10, 0.2)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.lineWidth = 1.8;
      // Get theme colored stroke
      ctx.strokeStyle = appData.personalization.primaryColor || "#8b5cf6";
      ctx.beginPath();

      const sliceWidth = canvas.width / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * canvas.height) / 2;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }

        x += sliceWidth;
      }

      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();
    };

    render();
  };

  // Helper formats
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Style helper based on selected theme style preset
  const getThemeHighlightColor = () => {
    return appData.personalization.primaryColor || "#8b5cf6";
  };

  return (
    <div id="focus-space-container" className="space-y-6 animate-fade-in">
      
      {/* Intro Header & Personalized Motivation */}
      <div id="focus-intro-card" className="p-4 sm:p-6 rounded-2xl border bg-gradient-to-r from-zinc-950/80 via-zinc-950/50 to-zinc-900 border-white/5 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="absolute top-0 right-1/4 w-72 h-20 bg-violet-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center p-2.5 rounded-xl bg-violet-600/10 border border-violet-500/20 text-violet-400">
            <Timer className="w-5 h-5 text-violet-400 animate-pulse" />
          </span>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-white">Interactive Focus Space</h2>
            <p className="text-xs text-white/55">Calibrate your high-intensity focus sessions with customized Pomodoros and offline ambient noise synthesis.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1 bg-white/5 border border-white/10 rounded-xl text-xs font-semibold text-white/70">
          <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          <span>Session Controller Active</span>
        </div>
      </div>

      {/* Bento Grid Layout Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* LEFT COLUMN: Customizable Pomodoro (Col Span 5) */}
        <div className="lg:col-span-5 bg-black/40 border border-white/5 rounded-3xl p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden space-y-6">
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />
          
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-white/40 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-violet-400" />
                Pomodoro Cycle
              </span>

              {/* Mode Buttons */}
              <div className="flex items-center gap-1 bg-zinc-950 p-1 border border-white/5 rounded-lg">
                <button
                  id="mode-btn-session"
                  onClick={() => { setTimerMode("session"); setTimerRunning(false); }}
                  className={`px-2 py-1 text-[9px] font-black uppercase rounded transition-all ${
                    timerMode === "session" ? "bg-white/10 text-white" : "text-white/40 hover:text-white"
                  }`}
                >
                  Focus
                </button>
                <button
                  id="mode-btn-short"
                  onClick={() => { setTimerMode("shortBreak"); setTimerRunning(false); }}
                  className={`px-2 py-1 text-[9px] font-black uppercase rounded transition-all ${
                    timerMode === "shortBreak" ? "bg-white/10 text-white" : "text-white/40 hover:text-white"
                  }`}
                >
                  Short
                </button>
                <button
                  id="mode-btn-long"
                  onClick={() => { setTimerMode("longBreak"); setTimerRunning(false); }}
                  className={`px-2 py-1 text-[9px] font-black uppercase rounded transition-all ${
                    timerMode === "longBreak" ? "bg-white/10 text-white" : "text-white/40 hover:text-white"
                  }`}
                >
                  Long
                </button>
              </div>
            </div>

            {/* Circular representation containing clock */}
            <div className="flex flex-col items-center justify-center py-6 relative">
              {/* Glowing decorative background */}
              <div 
                className="absolute inset-0 w-44 h-44 rounded-full opacity-10 blur-xl mx-auto my-auto"
                style={{ backgroundColor: getThemeHighlightColor() }}
              />

              <div className="relative w-48 h-48 rounded-full border border-white/5 flex flex-col items-center justify-center bg-zinc-950/40 p-4">
                {/* SVG Progress Ring */}
                <svg className="absolute inset-0 w-full h-full -rotate-90">
                  <circle
                    cx="50%"
                    cy="50%"
                    r="45%"
                    fill="transparent"
                    stroke={getThemeHighlightColor()}
                    strokeWidth="4"
                    strokeDasharray={`${2 * Math.PI * 90}`}
                    strokeDashoffset={`${2 * Math.PI * 90 * (1 - timeLeft / ((timerMode === "session" ? sessionLength : timerMode === "shortBreak" ? shortBreakLength : longBreakLength) * 60))}`}
                    className="transition-all duration-1000 ease-linear"
                    opacity="0.85"
                  />
                </svg>

                {/* Mode Icon */}
                <span className="text-[10px] font-black tracking-widest uppercase opacity-40 mb-1.5 flex items-center gap-1.5">
                  {timerMode === "session" ? (
                    <>
                      <Flame className="w-3 h-3 text-red-400 animate-pulse" />
                      Session Active
                    </>
                  ) : (
                    <>
                      <Coffee className="w-3 h-3 text-emerald-400" />
                      Rest Cycle
                    </>
                  )}
                </span>

                {/* Digital Clock readout */}
                <span className="text-4xl font-mono font-black text-white tracking-tight">
                  {formatTime(timeLeft)}
                </span>

                <span className="text-[9px] uppercase font-bold text-white/30 tracking-widest mt-1">
                  Remaining
                </span>
              </div>
            </div>

            {/* Quick Timer Triggers */}
            <div className="flex items-center justify-center gap-3">
              <button
                id="pomodoro-toggle-btn"
                onClick={() => setTimerRunning(!timerRunning)}
                className="w-24 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest text-zinc-950 bg-white hover:bg-neutral-200 transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-md"
              >
                {timerRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Focus
                  </>
                )}
              </button>

              <button
                id="pomodoro-reset-btn"
                onClick={() => {
                  setTimerRunning(false);
                  if (timerMode === "session") setTimeLeft(sessionLength * 60);
                  else if (timerMode === "shortBreak") setTimeLeft(shortBreakLength * 60);
                  else if (timerMode === "longBreak") setTimeLeft(longBreakLength * 60);
                }}
                className="px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider bg-zinc-900 border border-white/10 text-white hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Settings Customizers */}
          <div className="pt-4 border-t border-white/5 space-y-3">
            <span className="block text-[9px] font-black uppercase tracking-widest text-[#a78bfa]">
              Configure Cycle Lengths (Minutes)
            </span>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="len-session" className="text-[8px] text-white/50 uppercase font-bold block">Session</label>
                <input
                  id="len-session"
                  type="number"
                  min={1}
                  max={60}
                  value={sessionLength}
                  onChange={(e) => setSessionLength(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-zinc-950 border border-white/5 hover:border-white/10 rounded-lg p-2 text-xs font-mono font-bold text-center text-white focus:border-violet-500/50 outline-none transition-all"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="len-short" className="text-[8px] text-white/50 uppercase font-bold block">Short Break</label>
                <input
                  id="len-short"
                  type="number"
                  min={1}
                  max={30}
                  value={shortBreakLength}
                  onChange={(e) => setShortBreakLength(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-zinc-950 border border-white/5 hover:border-white/10 rounded-lg p-2 text-xs font-mono font-bold text-center text-white focus:border-violet-500/50 outline-none transition-all"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="len-long" className="text-[8px] text-white/50 uppercase font-bold block">Long Break</label>
                <input
                  id="len-long"
                  type="number"
                  min={1}
                  max={45}
                  value={longBreakLength}
                  onChange={(e) => setLongBreakLength(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-zinc-950 border border-white/5 hover:border-white/10 rounded-lg p-2 text-xs font-mono font-bold text-center text-white focus:border-violet-500/50 outline-none transition-all"
                />
              </div>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: Offline Synthesis & Audio Hub (Col Span 7) */}
        <div className="lg:col-span-7 bg-black/40 border border-white/5 rounded-3xl p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden space-y-6">
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-violet-500/30 to-transparent" />

          {/* Section title */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-white/40 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-violet-400" />
                Analog Ambient Synth Core
              </span>

              {/* Volume Controller */}
              <div className="flex items-center gap-2 bg-zinc-950 px-3 py-1.5 border border-white/5 rounded-xl shrink-0">
                <button
                  id="synth-mute-toggle"
                  onClick={() => setIsMuted(!isMuted)}
                  className="text-white/60 hover:text-white transition-colors"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  ) : volume < 0.4 ? (
                    <Volume1 className="w-3.5 h-3.5 text-violet-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-violet-400" />
                  )}
                </button>
                <input
                  id="synth-volume-slider"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(e) => {
                    setVolume(parseFloat(e.target.value));
                    setIsMuted(false);
                  }}
                  className="w-20 accent-violet-500 h-1 rounded-lg bg-white/10 outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* Audio Waveform Canvas Box */}
            <div className="bg-zinc-950/80 border border-white/5 rounded-2xl p-4 flex flex-col items-stretch relative overflow-hidden h-32 justify-center">
              <canvas 
                ref={canvasRef} 
                width={480} 
                height={120} 
                className="w-full h-full absolute inset-0 opacity-60 pointer-events-none" 
              />
              {activeAudio === "none" ? (
                <div className="text-center space-y-1 relative z-10 select-none">
                  <p className="text-[11px] font-black text-white/40 uppercase tracking-widest">Ambient Synth Idle</p>
                  <p className="text-[9px] text-white/20">Select an offline focus channel below to begin active synthesis</p>
                </div>
              ) : (
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between z-10">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                      Synthesizing {activeAudio} Noise
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-white/30">44.1 kHz • Realtime Synth</span>
                </div>
              )}
            </div>

            {/* Sound selectors bento */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Brown Noise */}
              <button
                id="btn-sound-brown"
                onClick={() => handleSelectSound("brown")}
                className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden cursor-pointer group ${
                  activeAudio === "brown" 
                    ? "bg-violet-950/30 border-violet-500/40 shadow-lg" 
                    : "bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-violet-500/20"
                }`}
              >
                <div className="absolute -top-10 -right-10 w-20 h-20 bg-amber-500/5 rounded-full blur-xl group-hover:scale-110 transition-transform" />
                <p className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1">
                  Brown Noise
                  {activeAudio === "brown" && <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />}
                </p>
                <p className="text-[9px] text-white/45 mt-1 leading-normal">Deep, warm rumbling sound ideal for high task immersion.</p>
              </button>

              {/* Pink Noise */}
              <button
                id="btn-sound-pink"
                onClick={() => handleSelectSound("pink")}
                className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden cursor-pointer group ${
                  activeAudio === "pink" 
                    ? "bg-violet-950/30 border-violet-500/40 shadow-lg" 
                    : "bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-violet-500/20"
                }`}
              >
                <div className="absolute -top-10 -right-10 w-20 h-20 bg-pink-500/5 rounded-full blur-xl group-hover:scale-110 transition-transform" />
                <p className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1">
                  Pink Noise
                  {activeAudio === "pink" && <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-pulse" />}
                </p>
                <p className="text-[9px] text-white/45 mt-1 leading-normal">Soft, balanced rainfall frequency to shield distractions.</p>
              </button>

              {/* Lofi Beats Loop */}
              <button
                id="btn-sound-lofi"
                onClick={() => handleSelectSound("lofi")}
                className={`p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden cursor-pointer group ${
                  activeAudio === "lofi" 
                    ? "bg-violet-950/30 border-violet-500/40 shadow-lg" 
                    : "bg-white/[0.01] border-white/5 hover:bg-white/5 hover:border-violet-500/20"
                }`}
              >
                <div className="absolute -top-10 -right-10 w-20 h-20 bg-violet-500/5 rounded-full blur-xl group-hover:scale-110 transition-transform" />
                <p className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1">
                  Lofi Beats
                  {activeAudio === "lofi" && <span className="w-1.5 h-1.5 rounded-full bg-[#a78bfa] animate-pulse" />}
                </p>
                <p className="text-[9px] text-white/45 mt-1 leading-normal">Cozy vintage vinyl crackle with slow warm analog synth loops.</p>
              </button>
            </div>
          </div>

          {/* 15-Minute Auto-Shutdown countdown */}
          <div className="pt-4 border-t border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="block text-[10px] font-black uppercase tracking-widest text-[#a78bfa] flex items-center gap-1">
                  <Moon className="w-3.5 h-3.5 text-indigo-400" />
                  15-Min Auto-Shutdown Timer
                </span>
                <span className="block text-[9px] text-white/40 leading-normal">
                  Automatically fades and shuts off audio after 15 minutes to protect hearings.
                </span>
              </div>

              {/* Switch */}
              <button
                id="shutdown-timer-toggle"
                onClick={() => {
                  setShutdownEnabled(!shutdownEnabled);
                  setShutdownTimeLeft(15 * 60); // Reset
                }}
                className={`w-11 h-6 rounded-full p-1 transition-colors duration-350 cursor-pointer outline-none shrink-0 ${
                  shutdownEnabled ? "bg-violet-600" : "bg-white/10"
                }`}
              >
                <div 
                  className={`bg-white w-4 h-4 rounded-full shadow-md transition-transform duration-350 ${
                    shutdownEnabled ? "translate-x-5" : "translate-x-0"
                  }`} 
                />
              </button>
            </div>

            {shutdownEnabled && activeAudio !== "none" && (
              <div className="space-y-1.5 animate-fade-in">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-white/50">Shutdown countdown active:</span>
                  <span className="text-[#a78bfa] font-bold">{formatTime(shutdownTimeLeft)} Remaining</span>
                </div>
                {/* Horizontal countdown bar */}
                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-violet-500 to-[#a78bfa] transition-all duration-1000 ease-linear"
                    style={{ width: `${(shutdownTimeLeft / 900) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>

        </div>

      </div>

      {/* Quick helpful focus tips */}
      <div id="focus-tips-bar" className="bg-white/[0.01] border border-white/5 p-4 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span className="text-[11px] font-semibold text-white/60">Expert Focus tip:</span>
          <span className="text-[11px] text-white/50">Pair the warm Brown Noise with a 25-minute Pomodoro block to maximize exam or coding throughput.</span>
        </div>
        <div className="text-[9px] font-bold text-white/30 uppercase tracking-widest text-right shrink-0">
          ✓ Clean Synthesis Engine
        </div>
      </div>

    </div>
  );
}
