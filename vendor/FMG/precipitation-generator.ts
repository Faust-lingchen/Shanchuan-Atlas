// Shanchuan Atlas adaptation of FMG's wind bands. Distances are measured
// on the map with a long side of 1800 units, independent of raster size.
import { Lattice } from "@/model/graph/lattice";
import { SEA_LEVEL } from "@/utils/height-utils";
import { minmax } from "@/utils/number-utils";

// precipitation modifier per 5° latitude band
// x4 = 0-5 latitude: wet through the year (rising zone)
// x2 = 5-20 latitude: wet summer (rising zone), dry winter (sinking zone)
// x1 = 20-30 latitude: dry all year (sinking zone)
// x2 = 30-50 latitude: wet winter (rising zone), dry summer (sinking zone)
// x3 = 50-60 latitude: wet all year (rising zone)
// x2 = 60-70 latitude: wet summer (rising zone), dry winter (sinking zone)
// x1 = 70-85 latitude: dry all year (sinking zone)
// x0.5 = 85-90 latitude: dry all year (sinking zone)
const LATITUDE_MODIFIER = [4, 2, 2, 2, 1, 1, 2, 2, 2, 2, 3, 3, 2, 2, 1, 1, 1, 0.5];

const RAIN_STEP = 5.5;
const LIFT_RADIUS = 1.8; // in reference steps, independent of graph density
const MONSOON_CAPACITY = 95;
function rainGain(precipitation: number): number {
  return 1.495 * precipitation / 100;
}
function rainWarmth(t: number): number {
  return 0.20 + 0.80 / (1 + Math.exp(-(t + 4) * 0.21));
}
function rainLatitude(phi: number): number {
  // Sample at band centres. Interpolation avoids a jump every five degrees.
  const x = minmax(Math.abs(phi) / 5 - 0.5, 0, LATITUDE_MODIFIER.length - 1);
  const i = Math.floor(x), j = Math.min(i + 1, LATITUDE_MODIFIER.length - 1);
  return LATITUDE_MODIFIER[i] + (x - i) * (LATITUDE_MODIFIER[j] - LATITUDE_MODIFIER[i]);
}
function rainWind(phi: number, winds: number[], component: "x" | "y", reverse: boolean): number {
  // Blend adjacent wind directions across each boundary. Use incoming
  // components, so an eastbound wind moves from low to high column numbers.
  const band = minmax((90 - phi) / 30, 0, 6), edge = Math.round(band);
  const t = minmax(0.5 + 2 * (band - edge), 0, 1), mix = t * t * (3 - 2 * t);
  const sign = (k: number) => {
    const v = winds[minmax(k, 0, 5)];
    if (component === "x") return v > 40 && v < 140 ? 1 : v > 220 && v < 320 ? -1 : 0;
    return v > 100 && v < 260 ? 1 : v > 280 || v < 80 ? -1 : 0;
  };
  const part = (k: number) => Math.max(0, (reverse ? -1 : 1) * sign(k));
  return part(edge - 1) * (1 - mix) + part(edge) * mix;
}
type RainReceiver = (i: number, rate: number, fraction: number, line: number) => void;

class RainTransport {
  h: ArrayLike<number>;
  height: Float32Array;
  warmth: Float32Array;
  lat: Float64Array;
  constructor(h: ArrayLike<number>, temp: ArrayLike<number>) {
    this.h = h;
    this.height = Float32Array.from(h, z => z < SEA_LEVEL ? 0 : (z - 18) ** options.map.units.height.exponent / 1000);
    this.warmth = Float32Array.from(temp, rainWarmth);
    const {latN, latT} = options.map.geography.coordinates;
    this.lat = Float64Array.from({length: grid.cellsY}, (_, j) => latN - (j + 0.5) * latT / grid.cellsY);
  }

  // Carry a front across the map. Neighbouring air columns exchange a
  // small, symmetric share before each step, without wrapping at an edge.
  pass(horizontal: boolean, reverse: boolean, capacity: Float64Array, receive: RainReceiver,
       monsoon = false, current = 0) {
    const { cellsX: cols, cellsY: rows, spacing, sampling } = grid;
    const {dx, dy} = Lattice.getSteps(sampling, spacing);
    const ds = (horizontal ? dx : dy) / RAIN_STEP;
    const width = horizontal ? rows : cols, steps = horizontal ? cols : rows;
    const across = horizontal ? cols : 1, along = (horizontal ? 1 : cols) * (reverse ? -1 : 1);
    const start = reverse ? -(steps - 1) * along : 0;
    const half = LIFT_RADIUS / ds;
    // A constant diffusion coefficient in map coordinates. Exchange is
    // symmetric, including at the two edges, and cannot create water.
    const side = (horizontal ? dy : dx) / RAIN_STEP;
    const exchange = Math.min(0.23, 0.09 * ds / (side * side));
    const uptake = -Math.expm1(-0.135 * ds);
    const recharge = 12 / MONSOON_CAPACITY * ds * (1 + current * 0.45);
    const {h, height, warmth} = this;
    let air = new Float64Array(width), output = new Float64Array(width);
    for (let j = 0; j < width; j++) {
      const i = start + j * across;
      air[j] = capacity[j] * (monsoon ? 4 / MONSOON_CAPACITY : (h[i] < SEA_LEVEL ? 0.96 : 0.23) * warmth[i]);
    }
    for (let s = 0; s < steps; s++) {
      const a = Math.min(s, half), b = Math.min(steps - 1 - s, half);
      // Interpolate both ends of the slope window. Rounding its radius
      // to whole cells would make the rain shadow jump at half-cell steps.
      const span = (a + b) * ds || 1;
      const up0 = Math.floor(a) * along, up1 = Math.ceil(a) * along, fu = a % 1;
      const down0 = Math.floor(b) * along, down1 = Math.ceil(b) * along, fd = b % 1;
      for (let j = 0, i = start + s * along; j < width; j++, i += across) {
        const q = air[j] + exchange * ((air[j - 1] ?? air[j]) + (air[j + 1] ?? air[j]) - 2 * air[j]);
        if (h[i] < SEA_LEVEL) {
          output[j] = monsoon ? Math.min(capacity[j], q + capacity[j] * recharge * warmth[i])
            : q + (capacity[j] * warmth[i] - q) * uptake;
          continue;
        }
        // Smooth over a fixed geographical distance. Steep slopes condense
        // progressively more water but no single cell empties the entire front.
        const up = height[i - up0] + fu * (height[i - up1] - height[i - up0]);
        const down = height[i + down0] + fd * (height[i + down1] - height[i + down0]);
        const slope = Math.max(0, down - up) / span;
        const lift = 0.5 * Math.tanh(slope / 0.5);
        const k = monsoon ? 0.05657 + 0.28 * lift : (0.55 + 0.45 * warmth[i]) / 22 + 0.32 * lift;
        const loss = q * -Math.expm1(-k * ds);
        output[j] = q - loss;
        // Subtract mass, publish intensity. Fraction controls seasonal replacement.
        receive(i, loss / ds, capacity[j] ? Math.min(1, q / capacity[j]) : 0, j);
      }
      const swap = air; air = output; output = swap;
    }
  }
}

class PrecipitationModule {
  generate(): RainTransport {
    const c = grid.cells, transport = new RainTransport(c.h, c.temp);
    c.prec = this.compute(c.h, c.temp, transport);
    return transport;
  }

  compute(h: ArrayLike<number>, temp: ArrayLike<number>, flow = new RainTransport(h, temp)): Float32Array {
    const { cellsX: cols, cellsY: rows } = grid;
    const {winds, precipitation} = options.map.climate;
    const {latN, latS, latT} = options.map.geography.coordinates;
    const rain = new Float32Array(h.length);
    // This reference gain matches the previous standard grid. It no
    // longer changes when the user increases the number of cells.
    const modifier = rainGain(precipitation);
    const oceanLoad = 5 * modifier;
    for (let i = 0; i < h.length; i++) if (h[i] < SEA_LEVEL) rain[i] = oceanLoad * flow.warmth[i];
    const capacity = flow.lat.map(phi => Math.min(255, 120 * modifier * rainLatitude(phi)));
    for (const reverse of [false, true]) {
      const weight = flow.lat.map(phi => rainWind(phi, winds, "x", reverse));
      if (weight.some(Boolean)) flow.pass(true, reverse, capacity, (i, rate, _, j) => {
        rain[i] += rate * weight[j];
      });
    }
    let north = 0, south = 0;
    for (const phi of flow.lat) {
      north += rainWind(phi, winds, "y", true);
      south += rainWind(phi, winds, "y", false);
    }
    if (north + south) {
      const broad = minmax((latT - 50) / 20, 0, 1);
      const typical = LATITUDE_MODIFIER.reduce((s, v) => s + v, 0) / LATITUDE_MODIFIER.length;
      for (const reverse of [false, true]) {
        const share = (reverse ? north : south) / (north + south);
        if (!share) continue;
        const edge = rainLatitude(reverse ? latS : latN);
        const supply = 60 * modifier * share * (edge * (1 - broad) + typical * broad);
        flow.pass(false, reverse, new Float64Array(cols).fill(supply), (i, rate) => { rain[i] += rate; });
      }
    }
    return rain;
  }
}

export const Precipitation = new PrecipitationModule();
