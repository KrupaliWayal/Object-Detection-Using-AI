import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "./ui";

export default function PasswordInput({
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
}) {
  const [show, setShow] = useState(false);

  return (
    <Input
      label={label}
      type={show ? "text" : "password"}
      autoComplete={autoComplete}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      error={error}
      rightElement={
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          aria-label={show ? "Hide password" : "Show password"}
          title={show ? "Hide password" : "Show password"}
          className="rounded-[6px] p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      }
    />
  );
}
