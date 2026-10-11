import React, { useState, useCallback, useEffect, useRef } from 'react';

interface ResizeHandleProps {
  onDrag: (deltaX: number) => void;
  onDoubleClick?: () => void;
  title?: string;
  className?: string;
  disabled?: boolean;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  onDrag,
  onDoubleClick,
  title = '拖拽调整面板宽度（双击恢复默认）',
  className = '',
  disabled = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);
  const lastXRef = useRef(0);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      isDraggingRef.current = true;
      setIsDragging(true);
      lastXRef.current = e.clientX;

      // Set global body styling during drag to prevent text selection & maintain col-resize cursor
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const handlePointerMove = (ev: PointerEvent) => {
        if (!isDraggingRef.current) return;
        const deltaX = ev.clientX - lastXRef.current;
        if (deltaX !== 0) {
          onDrag(deltaX);
          lastXRef.current = ev.clientX;
        }
      };

      const handlePointerUp = () => {
        isDraggingRef.current = false;
        setIsDragging(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [disabled, onDrag]
  );

  // Clean up if unmounted while dragging
  useEffect(() => {
    return () => {
      if (isDraggingRef.current) {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
  }, []);

  if (disabled) return null;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      title={title}
      onPointerDown={handlePointerDown}
      onDoubleClick={onDoubleClick}
      className={`group relative hidden lg:flex items-center justify-center w-2.5 -mx-1 shrink-0 z-20 cursor-col-resize touch-none select-none transition-colors ${className}`}
    >
      {/* Invisible wider hit area for easy grabbing */}
      <div className="absolute inset-y-0 -left-1.5 -right-1.5 cursor-col-resize" />

      {/* Visual divider line & grip */}
      <div
        className={`w-1 rounded-full transition-all duration-150 flex flex-col items-center justify-center gap-1 ${
          isDragging
            ? 'h-20 bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.8)] scale-x-125'
            : 'h-10 bg-slate-700/60 group-hover:h-14 group-hover:bg-sky-400/80 group-hover:shadow-[0_0_6px_rgba(56,189,248,0.4)]'
        }`}
      >
        {/* Subtle center grip dots */}
        <span
          className={`w-0.5 h-0.5 rounded-full transition-opacity ${
            isDragging ? 'bg-sky-950 opacity-90' : 'bg-slate-300/60 group-hover:bg-sky-950 group-hover:opacity-80'
          }`}
        />
        <span
          className={`w-0.5 h-0.5 rounded-full transition-opacity ${
            isDragging ? 'bg-sky-950 opacity-90' : 'bg-slate-300/60 group-hover:bg-sky-950 group-hover:opacity-80'
          }`}
        />
        <span
          className={`w-0.5 h-0.5 rounded-full transition-opacity ${
            isDragging ? 'bg-sky-950 opacity-90' : 'bg-slate-300/60 group-hover:bg-sky-950 group-hover:opacity-80'
          }`}
        />
      </div>
    </div>
  );
};
