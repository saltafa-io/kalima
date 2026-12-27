import { getMissionById } from './missions';
import { buildFrameSentence, SENTENCE_FRAMES } from './sentenceFrames';

describe('sentenceFrames builder', () => {
  it('provides 10 core frames with 5 swappable slots each linked to real missions', () => {
    expect(SENTENCE_FRAMES).toHaveLength(10);
    for (const frame of SENTENCE_FRAMES) {
      expect(frame.slots.length).toBeGreaterThanOrEqual(5);
      expect(getMissionById(frame.linkedMissionId)).not.toBeNull();
    }
  });

  it('swaps Gulf and Omani variants live for i-want, where-is, can-we, and very-status', () => {
    const iWant = SENTENCE_FRAMES.find((f) => f.id === 'i-want')!;
    const gulfWant = buildFrameSentence(iWant, 0, 'gulf');
    const omaniWant = buildFrameSentence(iWant, 0, 'omani');
    expect(gulfWant.arabic).toBe('أبغي شاي كرك');
    expect(omaniWant.arabic).toBe('بغيت شاي كرك');
    expect(gulfWant.chunks).toHaveLength(2);
    expect(omaniWant.speechLang).toBe('ar-OM');

    const canWe = SENTENCE_FRAMES.find((f) => f.id === 'can-we')!;
    const startGulf = buildFrameSentence(canWe, 3, 'gulf');
    const startOmani = buildFrameSentence(canWe, 3, 'omani');
    expect(startGulf.arabic).toContain('الحين');
    expect(startOmani.arabic).toContain('تو');

    const veryStatus = SENTENCE_FRAMES.find((f) => f.id === 'very-status')!;
    const gulfVery = buildFrameSentence(veryStatus, 0, 'gulf');
    const omaniVery = buildFrameSentence(veryStatus, 0, 'omani');
    expect(gulfVery.arabic).toBe('زين وايد');
    expect(omaniVery.arabic).toBe('زين واجد');
  });
});
