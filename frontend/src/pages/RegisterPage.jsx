import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ScanSearch } from "lucide-react";
import PasswordInput from "../components/PasswordInput.jsx";
import { Button, Card, Input } from "../components/ui";
import { useAuth } from "../context/AuthContext.jsx";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address (for example, name@gmail.com).");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      await register(trimmedEmail, password);
      navigate("/detect", { replace: true });
    } catch (err) {
      setError(err.message || "Could not register.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center">
      <div className="w-full rounded-[16px] bg-gradient-to-b from-[var(--accent-soft)]/50 to-transparent p-px">
        <Card className="p-6 sm:p-8 shadow-[var(--shadow-md)]">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[10px] bg-[var(--accent)] text-white shadow-xs">
              <ScanSearch size={22} />
            </div>
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
              Create account
            </h1>
            <p className="mt-1 text-[15px] text-[var(--text-secondary)]">
              Register to keep your own private detection history.
            </p>
          </div>

          <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@gmail.com"
            />

            <PasswordInput
              label="Password (minimum 8 characters)"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />

            {error && (
              <div className="flex items-start gap-2 rounded-[8px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[14px] text-[var(--danger)]">
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" loading={submitting} className="mt-1 w-full">
              {submitting ? "Creating account..." : "Register"}
            </Button>

            <p className="mt-2 text-center text-[14px] text-[var(--text-secondary)]">
              Already have an account?{" "}
              <Link to="/login" className="font-medium text-[var(--accent-text)] hover:underline">
                Log in
              </Link>
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
