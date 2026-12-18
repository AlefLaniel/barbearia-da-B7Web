interface BookingDatePickerProps {
  value: string;
  minDate: string;
  onChange: (date: string) => void;
}

const DATE_INPUT_ID = 'booking-date';

export function BookingDatePicker({ value, minDate, onChange }: BookingDatePickerProps) {
  function handleChange(nextValue: string) {
    if (!nextValue || nextValue < minDate) {
      return;
    }
    onChange(nextValue);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={DATE_INPUT_ID} className="text-sm font-medium text-stone-800">
        Data do atendimento
      </label>
      <input
        id={DATE_INPUT_ID}
        type="date"
        value={value}
        min={minDate}
        onChange={(event) => handleChange(event.target.value)}
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-stone-950 sm:max-w-xs"
      />
    </div>
  );
}
