import { round1 } from "../utils.js";

function drawFittedText(ctx, command) {
  let size = command.baseSize;
  ctx.textAlign = command.align;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#050505";
  const setFont = () => { ctx.font = `${command.weight} ${size}px Arial, Helvetica, sans-serif`; };
  setFont();
  while (size > command.minSize && ctx.measureText(command.value).width > command.maxWidth) {
    size = Math.max(command.minSize, round1(size - 0.2));
    setFont();
  }
  const clipX = command.align === "center" ? command.x - command.maxWidth / 2
    : command.align === "right" ? command.x - command.maxWidth : command.x;
  ctx.save();
  ctx.beginPath();
  ctx.rect(clipX, command.y - 0.2, command.maxWidth, size * 1.25);
  ctx.clip();
  ctx.fillText(command.value, command.x, command.y);
  ctx.restore();
}

export function drawCanvasModel(ctx, model) {
  ctx.scale(model.pxPerMm, model.pxPerMm);
  for (const command of model.commands) {
    if (command.type === "fill") {
      ctx.fillStyle = command.color;
      ctx.fillRect(command.x, command.y, command.width, command.height);
    } else if (command.type === "stroke") {
      ctx.strokeStyle = command.color;
      ctx.lineWidth = command.lineWidth;
      ctx.strokeRect(command.x, command.y, command.width, command.height);
    } else if (command.type === "board") {
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#050505";
      ctx.lineWidth = 0.45;
      ctx.fillRect(command.x, command.y, command.width, command.height);
      ctx.strokeRect(command.x, command.y, command.width, command.height);
    } else if (command.type === "text") {
      drawFittedText(ctx, command);
    }
  }
}

export function renderCanvasModel(model, createCanvas) {
  const canvas = createCanvas(Math.round(model.widthMm * model.pxPerMm), Math.round(model.heightMm * model.pxPerMm));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available.");
  drawCanvasModel(ctx, model);
  return canvas;
}
