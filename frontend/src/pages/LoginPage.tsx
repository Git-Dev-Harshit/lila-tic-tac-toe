import { useState } from "react";
import { getSavedUsername } from "../hooks/useNakama";

export function LoginPage({ onLogin }: { onLogin: (name: string) => void }) {
  const [name, setName] = useState(getSavedUsername());
  const [touched, setTouched] = useState(false);

  const isValid = name.trim().length >= 2;

  const submit = () => {
    if (isValid) onLogin(name.trim());
    else setTouched(true);
  };

  return (
    <div className="page-center">
      <div className="card login-card">
        <div className="logo">LILA</div>
        <p className="subtitle">Multiplayer Tic-Tac-Toe</p>

        <h1>Welcome</h1>
        <p className="subtitle" style={{ marginBottom: 24 }}>
          Enter a name to start playing
        </p>

        <div className="input-group">
          <input
            type="text"
            placeholder="Your display name"
            value={name}
            maxLength={20}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && submit()}
            autoFocus
          />
          {touched && !isValid && (
            <p className="error-text">Name must be at least 2 characters</p>
          )}
          <button className="btn-primary btn-full" onClick={submit}>
            Play Now
          </button>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
