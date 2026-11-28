// Sketnix smooth tapered laser pointer engine for Canvas2D

export type LaserPoint = [x: number, y: number, timestamp: number];

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

function add([ax, ay, ar]: LaserPoint, [bx, by, br]: LaserPoint): LaserPoint {
  return [ax + bx, ay + by, ar + br];
}

function sub([ax, ay, ar]: LaserPoint, [bx, by, br]: LaserPoint): LaserPoint {
  return [ax - bx, ay - by, ar - br];
}

function smul([x, y, r]: LaserPoint, s: number): LaserPoint {
  return [x * s, y * s, r * s];
}

function norm([x, y, r]: LaserPoint): LaserPoint {
  const len = Math.sqrt(x ** 2 + y ** 2);
  if (len === 0) return [0, 0, r];
  return [x / len, y / len, r];
}

function rot([x, y, r]: LaserPoint, rad: number): LaserPoint {
  return [Math.cos(rad) * x - Math.sin(rad) * y, Math.sin(rad) * x + Math.cos(rad) * y, r];
}

function plerp(a: LaserPoint, b: LaserPoint, t: number): LaserPoint {
  return add(a, smul(sub(b, a), t));
}

function angle(p: LaserPoint, p1: LaserPoint, p2: PointLike) {
  return Math.atan2(p2[1] - p[1], p2[0] - p[0]) - Math.atan2(p1[1] - p[1], p1[0] - p[0]);
}

type PointLike = [number, number, number];

function normAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function mag([x, y]: LaserPoint) {
  return Math.sqrt(x ** 2 + y ** 2);
}

function dist([ax, ay]: LaserPoint, [bx, by]: LaserPoint): number {
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
}

function runLength(ps: LaserPoint[]): number {
  if (ps.length < 2) return 0;
  let len = 0;
  for (let i = 1; i <= ps.length - 1; i++) {
    len += dist(ps[i - 1], ps[i]);
  }
  len += dist(ps[ps.length - 2], ps[ps.length - 1]);
  return len;
}

export class SketnixLaserStroke {
  static readonly DECAY_TIME = 1000;
  static readonly DECAY_LENGTH = 50;
  static readonly CORNER_MAX_ANGLE = 75;
  static readonly MAX_TAIL_LENGTH = 50;

  originalPoints: LaserPoint[] = [];
  private stablePoints: LaserPoint[] = [];
  private tailPoints: LaserPoint[] = [];
  private isFresh = true;

  keepHead = true;
  size = 5;
  streamline = 0.4;

  private get lastPoint(): LaserPoint {
    return this.tailPoints[this.tailPoints.length - 1] ?? this.stablePoints[this.stablePoints.length - 1];
  }

  addPoint(point: LaserPoint) {
    const last = this.originalPoints[this.originalPoints.length - 1];
    if (last && last[0] === point[0] && last[1] === point[1]) return;

    this.originalPoints.push(point);

    if (this.isFresh) {
      this.isFresh = false;
      this.stablePoints.push(point);
      return;
    }

    const smoothed = this.streamline > 0 ? plerp(this.lastPoint, point, 1 - this.streamline) : point;
    this.tailPoints.push(smoothed);

    if (runLength(this.tailPoints) > SketnixLaserStroke.MAX_TAIL_LENGTH) {
      this.stabilizeTail();
    }
  }

  close() {
    this.stabilizeTail();
    this.keepHead = false;
  }

  private stabilizeTail() {
    this.stablePoints.push(...this.tailPoints);
    this.tailPoints = [];
  }

  private sizeMapping(pressure: number, currentIndex: number, totalLength: number) {
    const t = Math.max(0, 1 - (performance.now() - pressure) / SketnixLaserStroke.DECAY_TIME);
    const l =
      (SketnixLaserStroke.DECAY_LENGTH -
        Math.min(SketnixLaserStroke.DECAY_LENGTH, totalLength - currentIndex)) /
      SketnixLaserStroke.DECAY_LENGTH;
    return Math.min(easeOut(l), easeOut(t));
  }

  private getSize(sizeOverride: number, pressure: number, index: number, totalLength: number) {
    return sizeOverride * this.sizeMapping(pressure, index, totalLength);
  }

  getStrokeOutline(sizeOverride = this.size): LaserPoint[] {
    if (this.isFresh) return [];

    const points = [...this.stablePoints, ...this.tailPoints];
    const len = points.length;
    if (len === 0) return [];

    if (len === 1) {
      const c = points[0];
      const s = this.getSize(sizeOverride, c[2], 0, len);
      if (s < 0.5) return [];
      const ps: LaserPoint[] = [];
      for (let theta = 0; theta <= Math.PI * 2; theta += Math.PI / 16) {
        ps.push(add(c, smul(rot([1, 0, 0], theta), s)));
      }
      ps.push(add(c, smul([1, 0, 0], s)));
      return ps;
    }

    if (len === 2) {
      const c = points[0];
      const n = points[1];
      const cSize = this.getSize(sizeOverride, c[2], 0, len);
      const nSize = this.getSize(sizeOverride, n[2], 0, len);
      if (cSize < 0.5 || nSize < 0.5) return [];
      const ps: LaserPoint[] = [];
      const pAngle = angle(c, [c[0], c[1] - 100, c[2]], n);
      for (let theta = pAngle; theta <= Math.PI + pAngle; theta += Math.PI / 16) {
        ps.push(add(c, smul(rot([1, 0, 0], theta), cSize)));
      }
      for (let theta = Math.PI + pAngle; theta <= Math.PI * 2 + pAngle; theta += Math.PI / 16) {
        ps.push(add(n, smul(rot([1, 0, 0], theta), nSize)));
      }
      ps.push(ps[0]);
      return ps;
    }

    const forwardPoints: LaserPoint[] = [];
    const backwardPoints: LaserPoint[] = [];
    let speed = 0;
    let prevSpeed = 0;
    let visibleStartIndex = 0;

    for (let i = 1; i < len - 1; i++) {
      const p = points[i - 1];
      const c = points[i];
      const n = points[i + 1];
      const d = dist(p, c);
      speed = prevSpeed + (d - prevSpeed) * 0.2;
      const cSize = this.getSize(sizeOverride, c[2], i, len);

      if (cSize === 0) {
        visibleStartIndex = i + 1;
        continue;
      }

      const dirPC = norm(sub(p, c));
      const dirNC = norm(sub(n, c));
      const p1dirPC = rot(dirPC, Math.PI / 2);
      const p2dirPC = rot(dirPC, -Math.PI / 2);
      const p1dirNC = rot(dirNC, Math.PI / 2);
      const p2dirNC = rot(dirNC, -Math.PI / 2);

      const p1PC = add(c, smul(p1dirPC, cSize));
      const p2PC = add(c, smul(p2dirPC, cSize));
      const p1NC = add(c, smul(p1dirNC, cSize));
      const p2NC = add(c, smul(p2dirNC, cSize));

      const ftdir = add(p1dirPC, p2dirNC);
      const btdir = add(p2dirPC, p1dirNC);

      const paPC = add(c, smul(mag(ftdir) === 0 ? dirPC : norm(ftdir), cSize));
      const paNC = add(c, smul(mag(btdir) === 0 ? dirNC : norm(btdir), cSize));

      const cAngle = normAngle(angle(c, p, n));
      const variance = speed > 35 ? 0.5 : 1;
      const dAngle = (SketnixLaserStroke.CORNER_MAX_ANGLE / 180) * Math.PI * variance;

      if (Math.abs(cAngle) < dAngle) {
        const tAngle = Math.abs(normAngle(Math.PI - cAngle));
        if (tAngle === 0) continue;

        if (cAngle < 0) {
          backwardPoints.push(p2PC, paNC);
          for (let theta = 0; theta <= tAngle; theta += tAngle / 4) {
            forwardPoints.push(add(c, rot(smul(p1dirPC, cSize), theta)));
          }
          for (let theta = tAngle; theta >= 0; theta -= tAngle / 4) {
            backwardPoints.push(add(c, rot(smul(p1dirPC, cSize), theta)));
          }
          backwardPoints.push(paNC, p1NC);
        } else {
          forwardPoints.push(p1PC, paPC);
          for (let theta = 0; theta <= tAngle; theta += tAngle / 4) {
            backwardPoints.push(add(c, rot(smul(p1dirPC, -cSize), -theta)));
          }
          for (let theta = tAngle; theta >= 0; theta -= tAngle / 4) {
            forwardPoints.push(add(c, rot(smul(p1dirPC, -cSize), -theta)));
          }
          forwardPoints.push(paPC, p2NC);
        }
      } else {
        forwardPoints.push(paPC);
        backwardPoints.push(paNC);
      }

      prevSpeed = speed;
    }

    if (visibleStartIndex >= len - 2) {
      if (this.keepHead) {
        const c = points[len - 1];
        const ps: LaserPoint[] = [];
        for (let theta = 0; theta <= Math.PI * 2; theta += Math.PI / 16) {
          ps.push(add(c, smul(rot([1, 0, 0], theta), sizeOverride)));
        }
        ps.push(add(c, smul([1, 0, 0], sizeOverride)));
        return ps;
      }
      return [];
    }

    const first = points[visibleStartIndex];
    const second = points[visibleStartIndex + 1];
    const penultimate = points[len - 2];
    const ultimate = points[len - 1];

    const dirFS = norm(sub(second, first));
    const dirPU = norm(sub(penultimate, ultimate));
    const ppdirFS = rot(dirFS, -Math.PI / 2);
    const ppdirPU = rot(dirPU, Math.PI / 2);

    const startCapSize = this.getSize(sizeOverride, first[2], 0, len);
    const startCap: LaserPoint[] = [];
    const endCapSize = this.keepHead
      ? sizeOverride
      : this.getSize(sizeOverride, penultimate[2], len - 2, len);
    const endCap: LaserPoint[] = [];

    if (startCapSize > 0.1) {
      for (let theta = 0; theta <= Math.PI; theta += Math.PI / 16) {
        startCap.unshift(add(first, rot(smul(ppdirFS, startCapSize), -theta)));
      }
      startCap.unshift(add(first, smul(ppdirFS, -startCapSize)));
    } else {
      startCap.push(first);
    }

    for (let theta = 0; theta <= Math.PI * 3; theta += Math.PI / 16) {
      endCap.push(add(ultimate, rot(smul(ppdirPU, -endCapSize), -theta)));
    }

    const outline = [...startCap, ...forwardPoints, ...endCap.reverse(), ...backwardPoints.reverse()];
    if (startCap.length > 0) outline.push(startCap[0]);
    return outline;
  }
}

export type UserLaserState = {
  color: string;
  current?: SketnixLaserStroke;
  past: SketnixLaserStroke[];
};

export function drawLaserOutline(
  context: CanvasRenderingContext2D,
  outline: LaserPoint[],
  color: string
) {
  if (outline.length < 3) return;
  context.save();
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(outline[0][0], outline[0][1]);
  for (let i = 0; i < outline.length - 1; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[i + 1];
    context.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  context.closePath();
  context.fill();
  context.restore();
}

