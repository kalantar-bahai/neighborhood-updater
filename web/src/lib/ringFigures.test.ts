import { describe, expect, it } from 'vitest';
import { ringFigures } from './ringFigures';

const value = (key: string) => `v:${key}`;

describe('the figures of the three circles', () => {
  it('have the residents as the outermost ring on a nucleus', () => {
    const r = ringFigures({ value, named: () => 1 });
    expect(r.diagramData.map(d => d.label)).toEqual(['Residing', 'Connected', 'Participating', 'Helping Others', 'Accompanying']);
    expect(r.rainbowLabels).toHaveLength(9);
    expect(r.rainbowLabels[8]).toMatchObject({ label: 'Population/Residing', value: 'v:totalPop' });
    expect(r.alignedResiding).toMatchObject({ label: 'Residing', value: 'v:totalPop' });
  });
  it('have no residents where the page has no such figure', () => {
    const r = ringFigures({ value, residing: false });
    expect(r.diagramData.map(d => d.label)).toEqual(['Connected', 'Participating', 'Helping Others', 'Accompanying']);
    expect(r.rainbowLabels.map(l => l.value)).not.toContain('v:totalPop');
    expect(r.rainbowLabels).toHaveLength(8);
    expect(r.alignedResiding).toBeUndefined();
  });
  it('name people only for the figures that have a list', () => {
    const { rainbowLabels } = ringFigures({ value, named: () => 4 });
    expect(rainbowLabels.filter(l => l.named === undefined).map(l => l.label)).toEqual(['Participating', 'Population/Residing']);
  });
  it('can be tapped only when there is something to do', () => {
    expect(ringFigures({ value }).rainbowLabels.every(l => l.onClick === undefined)).toBe(true);
  });
});
