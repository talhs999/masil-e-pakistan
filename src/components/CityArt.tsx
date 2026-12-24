'use client';

import { useEffect, useRef } from 'react';

export default function CityArt() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function draw() {
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = w * 2;
      canvas.height = h * 2;
      const c = canvas.getContext('2d');
      if (!c) return;
      c.scale(2, 2);
      c.translate(w / 2, h * 0.56);
      const scale = Math.min(w / 410, h / 200);
      c.scale(scale, scale);

      const poly = (pts: [number, number][], color: string) => {
        c.fillStyle = color;
        c.beginPath();
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.fill();
      };
      const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      };

      // Warm Karachi sun
      oval(94, -52, 44, 44, '#efce75');

      // City skyline
      for (let i = 0; i < 15; i++) {
        const x = -195 + i * 27;
        const y = 22 - ((i * 19) % 52);
        c.fillStyle = '#a4bc92';
        c.fillRect(x, y, 20, 54 - y);
        for (let j = y + 6; j < 48; j += 10) {
          c.fillStyle = '#e2e9ca';
          c.fillRect(x + 4, j, 4, 4);
          c.fillRect(x + 12, j, 4, 4);
        }
      }

      // Courtyard & Mazar-e-Quaid silhouette
      poly(
        [
          [-188, 52],
          [-26, 11],
          [187, 52],
          [25, 99],
        ],
        '#8ba874'
      );
      for (let i = 0; i < 3; i++) {
        const z = i * 5;
        poly(
          [
            [-82 + z, 50 - z],
            [1, 25 - z],
            [88 - z, 46 - z],
            [2, 73 - z],
          ],
          '#f4efd3'
        );
        poly(
          [
            [-82 + z, 50 - z],
            [2, 73 - z],
            [2, 78 - z],
            [-82 + z, 55 - z],
          ],
          '#8ea484'
        );
        poly(
          [
            [2, 73 - z],
            [88 - z, 46 - z],
            [88 - z, 51 - z],
            [2, 78 - z],
          ],
          '#456f53'
        );
      }
      oval(1, -25, 29, 29, '#f8f3dc');
      poly(
        [
          [-58, 36],
          [-51, -18],
          [3, -29],
          [3, 54],
        ],
        '#f7f1da'
      );
      poly(
        [
          [3, -29],
          [54, -16],
          [64, 37],
          [3, 54],
        ],
        '#c2c7a5'
      );
      for (const [x, y] of [
        [-27, 13],
        [28, 15],
      ]) {
        poly(
          [
            [x - 8, y + 22],
            [x - 8, y],
            [x, y - 12],
            [x + 8, y],
            [x + 8, y + 19],
          ],
          '#446450'
        );
      }
      for (const [x, y] of [
        [-130, 46],
        [113, 51],
        [147, 42],
        [-103, 59],
        [-151, 35],
      ]) {
        c.fillStyle = '#667951';
        c.fillRect(x - 2, y - 20, 4, 20);
        oval(x, y - 21, 9, 16, '#456f53');
      }
    }

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" />;
}
