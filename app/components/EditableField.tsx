import { useEffect, useRef, useState } from 'react';

interface EditableFieldProps {
  value: string | number | null;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  onCommit: (value: string) => void;
}

export function EditableField({
  value,
  placeholder,
  className,
  multiline,
  onCommit,
}: EditableFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const display = value !== null && value !== undefined ? String(value) : '';

  function startEdit() {
    setDraft(display);
    setEditing(true);
  }

  useEffect(() => {
    if (!editing) return;
    if (multiline) {
      textareaRef.current?.focus();
    } else {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing, multiline]);

  function commit() {
    setEditing(false);
    onCommit(draft);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !multiline) {
      e.preventDefault();
      commit();
    }
    if (e.key === 'Escape') {
      setEditing(false);
    }
  }

  if (editing) {
    const shared = {
      value: draft,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: handleKeyDown,
      className: `editable-input${multiline ? ' multiline' : ''} ${className ?? ''}`,
    };
    return multiline
      ? <textarea ref={textareaRef} {...shared} rows={2} />
      : <input ref={inputRef} {...shared} />;
  }

  return (
    <span
      className={`editable-span ${className ?? ''} ${!display ? 'is-placeholder' : ''}`}
      onClick={startEdit}
      title="Click to edit"
    >
      {display || placeholder || ''}
    </span>
  );
}
