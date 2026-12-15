import { describe, expect, it } from "vitest";
import { ZONE_BY_ID, ZONES } from "../src/data/zones";
import { MAP_H, MAP_W } from "../src/lib/geo";
import { FAMILIES, FAMILY_OF, MAJOR_MW, mixOf, placed, PLANT_META, PLANTS, plantsOf, stepOf, ZONE_MIX, ZOOM_STEPS } from "../src/lib/plants";

const named = (name: string, kind?: string) => PLANTS.filter((p) => p.name === name && (!kind || p.kind === kind));

describe("power plants: the data", () => {
  it("holds only plants of the stated size, in a known zone, on the map, largest first", () => {
    expect(PLANTS.length).toBeGreaterThan(500);
    expect(PLANT_META.minMW).toBe(100);
    for (const p of PLANTS) {
      expect(p.mw).toBeGreaterThanOrEqual(PLANT_META.minMW);
      expect(ZONE_BY_ID[p.zone]).toBeTruthy();
      expect(FAMILY_OF[p.kind]).toBe(p.family);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(MAP_W);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(MAP_H);
    }
    expect(PLANTS.every((p, i) => i === 0 || PLANTS[i - 1].mw >= p.mw)).toBe(true);
    expect(new Set(PLANTS.map((p) => p.id)).size).toBe(PLANTS.length);
  });
  it("has the five nuclear sites of Sweden and Finland and none elsewhere", () => {
    const nuclear = PLANTS.filter((p) => p.kind === "nuclear");
    expect(nuclear.map((p) => `${p.name} ${p.zone} ${p.units}`).sort()).toEqual(["Forsmark SE3 3", "Loviisa FI 2", "Olkiluoto FI 3", "Oskarshamn SE3 1", "Ringhals SE3 2"]);
    // Net capacities are a little lower than the table's figures; each site is within 8% of the operator's.
    const net: Record<string, number> = { Forsmark: 3271, Ringhals: 2193, Oskarshamn: 1400, Olkiluoto: 3380, Loviisa: 1014 };
    for (const p of nuclear) expect(Math.abs(p.mw / net[p.name!] - 1)).toBeLessThan(0.08);
  });
  it("carries the corrections made by hand", () => {
    expect(named("Opole", "coal")[0]).toMatchObject({ zone: "PL", mw: 3342, fixed: true });
    expect(named("Turów", "lignite")[0]).toMatchObject({ mw: 1950, fixed: true });
    expect(named("Neurath", "lignite")[0]).toMatchObject({ mw: 2200, units: 2, fixed: true });
    expect(named("Jänschwalde", "lignite")[0]).toMatchObject({ mw: 2140, units: 4 });
    expect(named("Kozienice")).toHaveLength(1);
    expect(named("Nordjyllandsværket", "coal")[0]).toMatchObject({ zone: "DK1", mw: 411 });
    expect(named("Meri-Pori", "coal")[0]).toMatchObject({ zone: "FI", mw: 565 });
    expect(named("Stenungsund")).toHaveLength(0);
    expect(named("Vianden")).toHaveLength(1);
  });
  it("puts well-known plants in the right zone", () => {
    const zone = (n: string) => named(n)[0]?.zone;
    expect(zone("Harsprånget")).toBe("SE1");
    expect(zone("Stornorrfors")).toBe("SE2");
    expect(zone("Karlshamnsverket")).toBe("SE4");
    expect(zone("Kvilldal")).toBe("NO2");
    expect(zone("Svartisen")).toBe("NO4");
    expect(zone("Kriegers Flak")).toBe("DK2");
    expect(zone("Anholt")).toBe("DK1");
    expect(zone("Vianden")).toBe("DE-LU");
    expect(zone("Bełchatów")).toBe("PL");
  });
  it("gives wind and solar parks the ground they cover, and nothing else", () => {
    for (const p of PLANTS) {
      if (p.kind === "wind" || p.kind === "sun") {
        expect(p.area, p.name ?? "").toBeTruthy();
        expect(p.area!.km2).toBeGreaterThan(0.5);
        expect(p.area!.km2).toBeLessThan(400);
        expect(p.area!.d.startsWith("M")).toBe(true);
      } else expect(p.area).toBeNull();
    }
    // Parks added up from registered units carry a measured outline; the others a circle from their capacity.
    expect(PLANTS.filter((p) => p.area?.measured).every((p) => p.grouped)).toBe(true);
    const markbygden = PLANTS.find((p) => p.name === "Markbygden")!;
    expect(markbygden.area!.measured).toBe(false);
    expect(markbygden.area!.km2).toBeCloseTo(Math.PI * 5.08 ** 2, 0);
  });
  it("adds each zone up to its plants", () => {
    for (const z of ZONES) {
      const mix = ZONE_MIX[z.id];
      const plants = plantsOf(z.id);
      expect(mix.count).toBe(plants.length);
      expect(mix.total).toBe(plants.reduce((s, p) => s + p.mw, 0));
      expect(FAMILIES.reduce((s, f) => s + mix.by[f].mw, 0)).toBe(mix.total);
    }
    expect(mixOf(PLANTS).count).toBe(PLANTS.length);
  });
});

describe("power plants: what is drawn at each zoom", () => {
  it("picks the zoom step", () => {
    expect(stepOf(1)).toBe(-1);
    expect(stepOf(ZOOM_STEPS[0] - 0.01)).toBe(-1);
    expect(stepOf(ZOOM_STEPS[0])).toBe(0);
    expect(stepOf(12)).toBe(ZOOM_STEPS.length - 1);
  });
  it("gathers every plant in its zone's box when zoomed out", () => {
    const lay = placed(-1);
    expect(lay.free).toHaveLength(0);
    expect(lay.clusters).toHaveLength(0);
    const spots = new Set(PLANTS.filter((p) => p.zone === "SE3").map((p) => lay.at.get(p.id)!.join()));
    expect(spots.size).toBe(1);
  });
  it("shows each plant exactly once at every step, on its own or in a group led by its largest plant", () => {
    let before = 0;
    for (let s = 0; s < ZOOM_STEPS.length; s++) {
      const lay = placed(s);
      const seen = new Map<number, number>();
      for (const p of lay.free) seen.set(p.id, (seen.get(p.id) ?? 0) + 1);
      for (const c of lay.clusters) {
        expect(c.members.length).toBeGreaterThan(1);
        expect(c.lead).toBe(c.members[0]);
        expect(c.members.every((m) => m.mw <= c.lead.mw)).toBe(true);
        expect(c.major).toBe(c.lead.mw >= MAJOR_MW);
        for (const m of c.members) {
          seen.set(m.id, (seen.get(m.id) ?? 0) + 1);
          expect(lay.at.get(m.id)).toEqual([c.lead.x, c.lead.y]);
        }
      }
      expect(seen.size).toBe(PLANTS.length);
      expect([...seen.values()].every((n) => n === 1)).toBe(true);
      for (const p of lay.free) expect(lay.at.get(p.id)).toEqual([p.x, p.y]);
      // Zooming in opens groups up: never fewer things on the map than at the step before.
      const drawn = lay.free.length + lay.clusters.length;
      expect(drawn).toBeGreaterThanOrEqual(before);
      before = drawn;
      // A name is only given to a plant that is visible as itself.
      const visible = new Set([...lay.free.map((p) => p.id), ...lay.clusters.filter((c) => c.major).map((c) => c.lead.id)]);
      for (const id of lay.labelled) expect(visible.has(id)).toBe(true);
    }
    expect(placed(ZOOM_STEPS.length - 1).free.length).toBeGreaterThan(PLANTS.length * 0.6);
  });
  it("keeps the major plants visible from the first step", () => {
    const lay = placed(0);
    const visible = new Set([...lay.free.map((p) => p.id), ...lay.clusters.filter((c) => c.major).map((c) => c.lead.id)]);
    for (const name of ["Forsmark", "Ringhals", "Olkiluoto", "Bełchatów", "Kozienice"]) expect(visible.has(named(name)[0].id)).toBe(true);
  });
});
