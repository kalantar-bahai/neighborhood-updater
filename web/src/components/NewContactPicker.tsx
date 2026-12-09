// Before archiving their family's contact (CONTACT_MUST_STAY, owner's Q172): pick who becomes the contact instead.
export function NewContactPicker({ name, choices, value, disabled, onChange }: {
  name: string; choices: { id: string; name: string }[]; value: string | null; disabled: boolean;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <legend style={{ fontSize: 13, fontWeight: 600, color: '#2d3748', padding: 0, marginBottom: 4 }}>
        {name} is their family&apos;s contact. Who should be the contact instead?
      </legend>
      {choices.map(c => (
        <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: 14, cursor: disabled ? 'default' : 'pointer' }}>
          <input type="radio" name="new-contact" checked={value === c.id} disabled={disabled} onChange={() => onChange(c.id)} style={{ width: 18, height: 18 }} />
          {c.name}
        </label>
      ))}
    </fieldset>
  );
}
