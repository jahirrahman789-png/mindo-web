import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Palette,
  FileText,
  RotateCcw,
  Trash2,
  Send,
  Download,
  Sparkles,
  Users,
  Check,
  Highlighter,
  PenTool,
  Eraser,
} from 'lucide-react';
import { User, Conversation, CoCreateState, CoCreateCanvasStroke } from '../../types';
import { coCreateService, chatService } from '../../services';
import { Button } from './Button';

interface LiveCoCreateModalProps {
  conversation: Conversation;
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  onPostToChat?: (text: string, imageUrl?: string) => void;
}

const COLORS = [
  { hex: '#06b6d4', label: 'Cyan' },
  { hex: '#14b8a6', label: 'Turquoise' },
  { hex: '#10b981', label: 'Emerald' },
  { hex: '#f43f5e', label: 'Rose' },
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#a855f7', label: 'Purple' },
  { hex: '#ffffff', label: 'White' },
];

export const LiveCoCreateModal: React.FC<LiveCoCreateModalProps> = ({
  conversation,
  currentUser,
  isOpen,
  onClose,
  onPostToChat,
}) => {
  const [activeTab, setActiveTab] = useState<'canvas' | 'notes'>('canvas');
  const [coCreateState, setCoCreateState] = useState<CoCreateState>(
    coCreateService.getCoCreateState(conversation.id)
  );

  // Drawing tools state
  const [activeTool, setActiveTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [selectedColor, setSelectedColor] = useState(COLORS[0].hex);
  const [brushSize, setBrushSize] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const currentStrokePoints = useRef<{ x: number; y: number }[]>([]);

  // Notes state
  const [notesText, setNotesText] = useState(coCreateState.notes);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const showToast = (text: string) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Subscribe to real-time co-create updates
  useEffect(() => {
    if (!isOpen) return;
    const unsub = coCreateService.subscribe(conversation.id, (state) => {
      setCoCreateState(state);
      setNotesText(state.notes);
    });
    return unsub;
  }, [conversation.id, isOpen]);

  // Redraw canvas whenever strokes change
  useEffect(() => {
    if (activeTab !== 'canvas' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    coCreateState.strokes.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

      ctx.strokeStyle = stroke.tool === 'eraser' ? '#090d16' : stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.35 : 1.0;

      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    });

    ctx.globalAlpha = 1.0;
  }, [coCreateState.strokes, activeTab]);

  if (!isOpen) return null;

  // Canvas Mouse & Touch Coordinates
  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();

    let clientX = 0;
    let clientY = 0;
    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const handleStartDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    const coords = getCoordinates(e);
    currentStrokePoints.current = [coords];

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(coords.x, coords.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = activeTool === 'eraser' ? '#090d16' : selectedColor;
      ctx.fill();
    }
  };

  const handleDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const coords = getCoordinates(e);
    currentStrokePoints.current.push(coords);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && currentStrokePoints.current.length > 1) {
      const pts = currentStrokePoints.current;
      const prev = pts[pts.length - 2];
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(coords.x, coords.y);
      ctx.strokeStyle = activeTool === 'eraser' ? '#090d16' : selectedColor;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = activeTool === 'highlighter' ? 0.35 : 1.0;
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }
  };

  const handleStopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    if (currentStrokePoints.current.length > 1) {
      const newStroke: CoCreateCanvasStroke = {
        id: `strk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: currentUser.id,
        color: selectedColor,
        size: brushSize,
        tool: activeTool,
        points: [...currentStrokePoints.current],
      };
      coCreateService.addStroke(conversation.id, newStroke, currentUser.name);
    }
    currentStrokePoints.current = [];
  };

  const handleUndo = () => {
    coCreateService.undoStroke(conversation.id, currentUser.name);
  };

  const handleClear = () => {
    coCreateService.clearCanvas(conversation.id, currentUser.name);
    showToast('Canvas cleared');
  };

  const handleSendDrawingToChat = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');

    try {
      await chatService.sendMessage(
        conversation.id,
        '🎨 Shared a Live Co-Create drawing with the group',
        currentUser,
        {
          type: 'image',
          name: `CoCreate_Drawing_${Date.now()}.png`,
          url: dataUrl,
        }
      );
      showToast('Drawing sent to chat feed!');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send drawing to chat');
    }
  };

  const handleSaveNotes = (val: string) => {
    setNotesText(val);
    coCreateService.updateNotes(conversation.id, val, currentUser.name);
  };

  const handleSendNotesToChat = async () => {
    if (!notesText.trim()) return;
    try {
      await chatService.sendMessage(
        conversation.id,
        `📝 Shared Co-Create Notes:\n\n${notesText.trim()}`,
        currentUser
      );
      showToast('Notes posted to conversation!');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post notes to conversation');
    }
  };

  // Non-passive touch listener to prevent Android/iOS gesture conflicts
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const preventScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    canvas.addEventListener('touchstart', preventScroll, { passive: false });
    canvas.addEventListener('touchmove', preventScroll, { passive: false });
    canvas.addEventListener('touchend', preventScroll, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', preventScroll);
      canvas.removeEventListener('touchmove', preventScroll);
      canvas.removeEventListener('touchend', preventScroll);
    };
  }, [activeTab]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-0 sm:p-6 animate-in fade-in duration-200 select-none overflow-hidden"
      onClick={onClose}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 sm:top-8 z-60 bg-cyan-600/95 text-white text-xs px-4 py-2 rounded-full shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 border border-cyan-400/30">
          {toastMessage}
        </div>
      )}

      <div
        className="w-full h-[100dvh] sm:h-[90vh] sm:max-h-[850px] sm:max-w-4xl bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* DESKTOP HEADER (sm and up) */}
        <div className="hidden sm:flex p-4 border-b border-slate-800 items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">Live Co-Create</h3>
                <span className="text-[10px] font-semibold text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                  Real-Time Synced
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Co-drawing & notes with {conversation.title}
              </p>
            </div>
          </div>

          {/* Desktop Mode Switcher Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('canvas')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'canvas'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Shared Drawing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'notes'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Shared Notes</span>
            </button>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MOBILE HEADER (< sm) */}
        <div className="flex sm:hidden flex-col border-b border-slate-800 bg-slate-900 shrink-0">
          <div className="flex items-center justify-between px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white">Live Co-Create</h3>
                  <span className="flex h-1.5 w-1.5 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-500"></span>
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate max-w-[190px]">
                  {conversation.title}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition-colors active:scale-95"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 px-3 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('canvas')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'canvas'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-slate-950/70 text-slate-400'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Shared Drawing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'notes'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-slate-950/70 text-slate-400'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Shared Notes</span>
            </button>
          </div>
        </div>

        {/* TAB 1: DRAWING CANVAS */}
        {activeTab === 'canvas' && (
          <div className="flex-1 flex flex-col min-h-0 bg-slate-950 overflow-hidden">
            {/* DESKTOP TOOLBAR (sm and up) */}
            <div className="hidden sm:flex p-3 border-b border-slate-800 flex-wrap items-center justify-between gap-3 bg-slate-900/60 shrink-0">
              {/* Tool Selector */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTool('pen')}
                  className={`p-2 rounded-lg transition-colors ${
                    activeTool === 'pen' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Pen tool"
                >
                  <PenTool className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('highlighter')}
                  className={`p-2 rounded-lg transition-colors ${
                    activeTool === 'highlighter' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Highlighter"
                >
                  <Highlighter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('eraser')}
                  className={`p-2 rounded-lg transition-colors ${
                    activeTool === 'eraser' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Eraser"
                >
                  <Eraser className="w-4 h-4" />
                </button>
              </div>

              {/* Color Palette */}
              {activeTool !== 'eraser' && (
                <div className="flex items-center gap-1.5">
                  {COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setSelectedColor(c.hex)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                        selectedColor === c.hex ? 'border-white scale-110 shadow-md ring-2 ring-cyan-400/50' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                    />
                  ))}
                </div>
              )}

              {/* Size Slider */}
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Size:</span>
                <input
                  type="range"
                  min="2"
                  max="24"
                  value={brushSize}
                  onChange={(e) => setBrushSize(parseInt(e.target.value))}
                  className="w-20 accent-cyan-400 cursor-pointer"
                />
              </div>

              {/* Undo / Clear / Post Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1"
                  title="Undo last stroke"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-rose-400 text-xs font-medium flex items-center gap-1"
                  title="Clear canvas"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>

                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={handleSendDrawingToChat}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                  className="bg-cyan-600 hover:bg-cyan-500"
                >
                  Share to Chat
                </Button>
              </div>
            </div>

            {/* MOBILE TOOLBAR (< sm) - COMPACT & NEVER CUT OFF */}
            <div className="flex sm:hidden flex-col gap-2 p-2 bg-slate-900/90 border-b border-slate-800 shrink-0">
              {/* Row 1: Tool Picker + Size + Actions */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTool('pen')}
                    className={`p-1.5 rounded-md transition-colors ${
                      activeTool === 'pen' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                    }`}
                    title="Pen"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTool('highlighter')}
                    className={`p-1.5 rounded-md transition-colors ${
                      activeTool === 'highlighter' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                    }`}
                    title="Highlighter"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTool('eraser')}
                    className={`p-1.5 rounded-md transition-colors ${
                      activeTool === 'eraser' ? 'bg-cyan-600 text-white' : 'text-slate-400'
                    }`}
                    title="Eraser"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <input
                    type="range"
                    min="2"
                    max="24"
                    value={brushSize}
                    onChange={(e) => setBrushSize(parseInt(e.target.value))}
                    className="w-14 accent-cyan-400"
                    title={`Size: ${brushSize}`}
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 active:bg-slate-700"
                    title="Undo"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="p-1.5 rounded-lg bg-slate-800 text-rose-400 active:bg-slate-700"
                    title="Clear"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSendDrawingToChat}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600 active:bg-cyan-500 text-white text-[11px] font-semibold shadow-xs"
                    title="Share drawing"
                  >
                    <Send className="w-3 h-3" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Color Palette (Non-wrapping, touch-sized dots) */}
              {activeTool !== 'eraser' && (
                <div className="flex items-center justify-around px-1 py-0.5 bg-slate-950/60 rounded-xl border border-slate-800/80">
                  {COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setSelectedColor(c.hex)}
                      className={`w-6 h-6 rounded-full border-2 transition-all ${
                        selectedColor === c.hex ? 'border-white scale-110 shadow-sm ring-2 ring-cyan-400/70' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.label}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Canvas Area */}
            <div className="flex-1 relative overflow-hidden flex items-center justify-center p-1 sm:p-2 bg-[#090d16] touch-none select-none">
              <canvas
                ref={canvasRef}
                width={1200}
                height={750}
                onMouseDown={handleStartDrawing}
                onMouseMove={handleDraw}
                onMouseUp={handleStopDrawing}
                onMouseLeave={handleStopDrawing}
                onTouchStart={handleStartDrawing}
                onTouchMove={handleDraw}
                onTouchEnd={handleStopDrawing}
                className="w-full h-full max-h-full rounded-xl sm:rounded-2xl bg-[#090d16] border border-slate-800/80 shadow-inner cursor-crosshair touch-none select-none"
              />
            </div>
          </div>
        )}

        {/* TAB 2: SYNCHRONIZED NOTES */}
        {activeTab === 'notes' && (
          <div className="flex-1 flex flex-col min-h-0 bg-slate-950 p-3 sm:p-4 space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-1.5 sm:gap-2 truncate">
                <Users className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="truncate">Synchronous Dialogue Notepad</span>
              </div>
              <span className="font-mono text-[10px] sm:text-[11px] text-cyan-400 shrink-0">
                By {coCreateState.lastUpdatedBy}
              </span>
            </div>

            <textarea
              value={notesText}
              onChange={(e) => handleSaveNotes(e.target.value)}
              placeholder="Type shared reflections, thoughts, meeting agendas..."
              className="flex-1 w-full bg-slate-900/90 border border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 text-sm text-slate-100 placeholder:text-slate-600 outline-none focus:border-cyan-500 leading-relaxed font-sans resize-none"
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
              <span className="text-[10px] sm:text-[11px] text-slate-400 text-center sm:text-left">
                Changes sync automatically to all participants in real time.
              </span>

              <Button
                type="button"
                variant="primary"
                onClick={handleSendNotesToChat}
                leftIcon={<Send className="w-3.5 h-3.5" />}
                className="bg-cyan-600 hover:bg-cyan-500 text-xs sm:text-sm py-2 sm:py-2.5"
              >
                Post Notes to Conversation
              </Button>
            </div>
          </div>
        )}

        {/* DESKTOP BOTTOM STATUS BAR */}
        <div className="hidden sm:flex px-4 py-2.5 border-t border-slate-800 bg-slate-950 items-center justify-between text-[11px] text-slate-400 shrink-0">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span>MINDO Live Co-Create Environment</span>
          </span>
          <span className="font-mono">Real-time collaborative room</span>
        </div>
      </div>
    </div>
  );
};
