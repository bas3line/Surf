"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { ScrollArea } from "@surf/ui/components/scroll-area";
import { cn } from "@surf/ui/lib/utils";
import {
  Pencil,
  Square,
  Circle,
  Type,
  Minus,
  ArrowRight,
  Eraser,
  Trash2,
  Download,
  Plus,
} from "lucide-react";
import type { WhiteboardElementData } from "@/lib/types";

type Tool = "pen" | "rectangle" | "ellipse" | "text" | "line" | "arrow" | "eraser";

interface Point {
  x: number;
  y: number;
}

interface DrawElement {
  id: string;
  type: Tool;
  points: Point[];
  color: string;
  strokeWidth: number;
  text?: string;
}

interface WhiteboardPanelProps {
  callId: string;
  socket: WebSocket | null;
  userId: string;
}

const COLORS = [
  "#000000",
  "#ffffff",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

const STROKE_WIDTHS = [2, 4, 6, 8];

export function WhiteboardPanel({ callId, socket, userId }: WhiteboardPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#000000");
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [isDrawing, setIsDrawing] = useState(false);
  const [elements, setElements] = useState<DrawElement[]>([]);
  const [currentElement, setCurrentElement] = useState<DrawElement | null>(null);
  const [textInput, setTextInput] = useState("");
  const [textPosition, setTextPosition] = useState<Point | null>(null);

  // Redraw canvas when elements change
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    elements.forEach((el) => {
      drawElement(ctx, el);
    });

    if (currentElement) {
      drawElement(ctx, currentElement);
    }
  }, [elements, currentElement]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  // Handle canvas resize
  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      redrawCanvas();
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [redrawCanvas]);

  // Listen for whiteboard messages via WebSocket
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "whiteboard" && data.callId === callId) {
          if (data.action === "draw" && data.element) {
            setElements((prev) => [...prev, data.element]);
          } else if (data.action === "clear") {
            setElements([]);
          } else if (data.action === "erase" && data.elementId) {
            setElements((prev) => prev.filter((el) => el.id !== data.elementId));
          }
        }
      } catch {}
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, callId]);

  const drawElement = (ctx: CanvasRenderingContext2D, element: DrawElement) => {
    ctx.strokeStyle = element.color;
    ctx.fillStyle = element.color;
    ctx.lineWidth = element.strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const { points, type, text } = element;

    const firstPoint = points[0];
    const secondPoint = points[1];

    if (type === "pen" && points.length > 0 && firstPoint) {
      ctx.beginPath();
      ctx.moveTo(firstPoint.x, firstPoint.y);
      for (let i = 1; i < points.length; i++) {
        const point = points[i];
        if (point) {
          ctx.lineTo(point.x, point.y);
        }
      }
      ctx.stroke();
    } else if (type === "line" && points.length >= 2 && firstPoint && secondPoint) {
      ctx.beginPath();
      ctx.moveTo(firstPoint.x, firstPoint.y);
      ctx.lineTo(secondPoint.x, secondPoint.y);
      ctx.stroke();
    } else if (type === "arrow" && points.length >= 2 && firstPoint && secondPoint) {
      const start = firstPoint;
      const end = secondPoint;
      const headLength = 15;
      const angle = Math.atan2(end.y - start.y, end.x - start.x);

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - headLength * Math.cos(angle - Math.PI / 6),
        end.y - headLength * Math.sin(angle - Math.PI / 6)
      );
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - headLength * Math.cos(angle + Math.PI / 6),
        end.y - headLength * Math.sin(angle + Math.PI / 6)
      );
      ctx.stroke();
    } else if (type === "rectangle" && points.length >= 2 && firstPoint && secondPoint) {
      const start = firstPoint;
      const end = secondPoint;
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (type === "ellipse" && points.length >= 2 && firstPoint && secondPoint) {
      const start = firstPoint;
      const end = secondPoint;
      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;
      const radiusX = Math.abs(end.x - start.x) / 2;
      const radiusY = Math.abs(end.y - start.y) / 2;

      ctx.beginPath();
      ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
      ctx.stroke();
    } else if (type === "text" && text && points.length > 0 && firstPoint) {
      ctx.font = `${element.strokeWidth * 4}px sans-serif`;
      ctx.fillText(text, firstPoint.x, firstPoint.y);
    }
  };

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const point = getCanvasPoint(e);

    if (tool === "text") {
      setTextPosition(point);
      return;
    }

    if (tool === "eraser") {
      const elementToErase = elements.find((el) => {
        return el.points.some(
          (p) => Math.abs(p.x - point.x) < 10 && Math.abs(p.y - point.y) < 10
        );
      });

      if (elementToErase) {
        setElements((prev) => prev.filter((el) => el.id !== elementToErase.id));
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              type: "whiteboard",
              callId,
              action: "erase",
              elementId: elementToErase.id,
            })
          );
        }
      }
      return;
    }

    setIsDrawing(true);
    const newElement: DrawElement = {
      id: crypto.randomUUID(),
      type: tool,
      points: [point],
      color,
      strokeWidth,
    };
    setCurrentElement(newElement);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentElement) return;

    const point = getCanvasPoint(e);

    if (tool === "pen") {
      setCurrentElement({
        ...currentElement,
        points: [...currentElement.points, point],
      });
    } else {
      const firstPoint = currentElement.points[0];
      if (firstPoint) {
        setCurrentElement({
          ...currentElement,
          points: [firstPoint, point],
        });
      }
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentElement) return;

    setIsDrawing(false);
    setElements((prev) => [...prev, currentElement]);

    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "whiteboard",
          callId,
          action: "draw",
          element: currentElement,
        })
      );
    }

    setCurrentElement(null);
  };

  const handleTextSubmit = () => {
    if (!textPosition || !textInput.trim()) {
      setTextPosition(null);
      setTextInput("");
      return;
    }

    const newElement: DrawElement = {
      id: crypto.randomUUID(),
      type: "text",
      points: [textPosition],
      color,
      strokeWidth,
      text: textInput,
    };

    setElements((prev) => [...prev, newElement]);

    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "whiteboard",
          callId,
          action: "draw",
          element: newElement,
        })
      );
    }

    setTextPosition(null);
    setTextInput("");
  };

  const clearCanvas = () => {
    setElements([]);
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "whiteboard",
          callId,
          action: "clear",
        })
      );
    }
  };

  const downloadCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const link = document.createElement("a");
    link.download = `whiteboard-${callId}.png`;
    link.href = canvas.toDataURL();
    link.click();
  };

  const tools: { tool: Tool; icon: React.ReactNode; label: string }[] = [
    { tool: "pen", icon: <Pencil className="h-4 w-4" />, label: "Pen" },
    { tool: "line", icon: <Minus className="h-4 w-4" />, label: "Line" },
    { tool: "arrow", icon: <ArrowRight className="h-4 w-4" />, label: "Arrow" },
    { tool: "rectangle", icon: <Square className="h-4 w-4" />, label: "Rectangle" },
    { tool: "ellipse", icon: <Circle className="h-4 w-4" />, label: "Ellipse" },
    { tool: "text", icon: <Type className="h-4 w-4" />, label: "Text" },
    { tool: "eraser", icon: <Eraser className="h-4 w-4" />, label: "Eraser" },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        {/* Tools */}
        <div className="flex gap-1">
          {tools.map((t) => (
            <Button
              key={t.tool}
              variant={tool === t.tool ? "default" : "ghost"}
              size="icon"
              onClick={() => setTool(t.tool)}
              title={t.label}
              className="h-8 w-8"
            >
              {t.icon}
            </Button>
          ))}
        </div>

        <div className="bg-border h-6 w-px" />

        {/* Colors */}
        <div className="flex gap-1">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={cn(
                "h-6 w-6 rounded-full border-2 transition-transform",
                color === c ? "scale-110 border-primary" : "border-transparent"
              )}
              style={{ backgroundColor: c }}
              title={c}
            />
          ))}
        </div>

        <div className="bg-border h-6 w-px" />

        {/* Stroke width */}
        <div className="flex gap-1">
          {STROKE_WIDTHS.map((w) => (
            <Button
              key={w}
              variant={strokeWidth === w ? "default" : "ghost"}
              size="icon"
              onClick={() => setStrokeWidth(w)}
              className="h-8 w-8"
              title={`${w}px`}
            >
              <div
                className="rounded-full bg-current"
                style={{ width: w + 2, height: w + 2 }}
              />
            </Button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Actions */}
        <Button
          variant="ghost"
          size="icon"
          onClick={downloadCanvas}
          title="Download"
          className="h-8 w-8"
        >
          <Download className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={clearCanvas}
          title="Clear"
          className="h-8 w-8 text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* Canvas */}
      <div ref={containerRef} className="relative flex-1 bg-white">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="cursor-crosshair"
        />

        {/* Text input overlay */}
        {textPosition && (
          <div
            className="absolute"
            style={{ left: textPosition.x, top: textPosition.y }}
          >
            <Input
              autoFocus
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleTextSubmit();
                if (e.key === "Escape") {
                  setTextPosition(null);
                  setTextInput("");
                }
              }}
              onBlur={handleTextSubmit}
              className="w-48"
              placeholder="Type text..."
            />
          </div>
        )}
      </div>
    </div>
  );
}
