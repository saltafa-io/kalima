import {
  DEFAULT_LEARNING_PREFS,
  parseLearningPrefs,
  serializeLearningPrefs,
} from './useLearningPrefs';

describe('useLearningPrefs helpers', () => {
  it('falls back to defaults on null or malformed JSON', () => {
    expect(parseLearningPrefs(null)).toEqual(DEFAULT_LEARNING_PREFS);
    expect(parseLearningPrefs('{bad json')).toEqual(DEFAULT_LEARNING_PREFS);
    expect(parseLearningPrefs('null')).toEqual(DEFAULT_LEARNING_PREFS);
  });

  it('merges valid boolean fields and ignores wrong types', () => {
    const parsed = parseLearningPrefs(
      JSON.stringify({
        showHarakat: false,
        showTransliteration: 'yes',
        autoPlayQuiz: true,
        autoHearBuilder: 1,
      })
    );
    expect(parsed).toEqual({
      showHarakat: false,
      showTransliteration: true,
      autoPlayQuiz: true,
      autoHearBuilder: false,
    });
  });

  it('round-trips serialized preferences cleanly', () => {
    const sample = {
      showHarakat: false,
      showTransliteration: false,
      autoPlayQuiz: true,
      autoHearBuilder: true,
    };
    expect(parseLearningPrefs(serializeLearningPrefs(sample))).toEqual(sample);
  });
});
