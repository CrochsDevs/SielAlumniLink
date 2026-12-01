import AutoGrowTextarea from '../../components/ui/AutoGrowTextarea';
import { OTHER_PREFIX } from '../../utils/survey-answers';

export default function SurveyChoiceAnswer({ question, index, value, onChange, disabled }) {
  const options = question.options || [];
  const multiple = question.type === 'checkbox';
  const selections = multiple ? (Array.isArray(value) ? value : value ? [value] : []) : [String(value || '')];
  const otherValue = selections.find(item => item.startsWith(OTHER_PREFIX) || (item && !options.includes(item)));
  const otherSelected = question.allowOther === true && otherValue !== undefined;
  const otherText = otherValue?.startsWith(OTHER_PREFIX) ? otherValue.slice(OTHER_PREFIX.length) : otherValue || '';
  const choose = (option, checked) => onChange(multiple
    ? checked ? [...selections.filter(item => item !== option), option] : selections.filter(item => item !== option)
    : option);
  const selectOther = checked => {
    const standard = selections.filter(item => item !== otherValue);
    onChange(multiple ? checked ? [...standard, OTHER_PREFIX] : standard : OTHER_PREFIX);
  };
  const editOther = text => onChange(multiple
    ? [...selections.filter(item => item !== otherValue), OTHER_PREFIX + text]
    : OTHER_PREFIX + text);
  const optionStyle = 'flex items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100';
  return <div className="space-y-2" role="group" aria-labelledby={`survey-question-label-${index}`}>
    {question.type === 'dropdown' ? <select id={`survey-answer-${index}`} aria-labelledby={`survey-question-label-${index}`} value={otherSelected ? 'other' : options.includes(String(value)) ? `option-${options.indexOf(String(value))}` : ''}
      required={question.required !== false} disabled={disabled} onChange={event => {
        if (event.target.value === 'other') selectOther(true);
        else onChange(event.target.value ? options[Number(event.target.value.slice(7))] : '');
      }} className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
      <option value="">Select an answer</option>
      {options.map((option, oi) => <option key={oi} value={`option-${oi}`}>{option}</option>)}
      {question.allowOther && <option value="other">Other</option>}
    </select> : <>
      {options.map((option, oi) => <label key={oi} className={optionStyle}>
        <input type={multiple ? 'checkbox' : 'radio'} name={`survey-choice-${index}`} value={option}
          checked={selections.includes(option)} disabled={disabled} onChange={event => choose(option, event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
        <span className="min-w-0 whitespace-pre-wrap break-words">{option}</span>
      </label>)}
      {question.allowOther && <label className={optionStyle}>
        <input type={multiple ? 'checkbox' : 'radio'} name={`survey-choice-${index}`} checked={otherSelected} disabled={disabled}
          onChange={event => selectOther(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
        <span>Other</span>
      </label>}
    </>}
    {otherSelected && <AutoGrowTextarea aria-label={`Question ${index + 1}: please specify Other`} value={otherText} required disabled={disabled}
      placeholder="Please specify your answer..." onChange={event => editOther(event.target.value)}
      className="min-h-11 w-full resize-none overflow-hidden whitespace-pre-wrap break-words rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 shadow-sm focus:border-brand dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100" />}
  </div>;
}
